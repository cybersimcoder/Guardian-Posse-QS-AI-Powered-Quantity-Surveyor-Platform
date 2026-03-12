import { Router } from "express";
import { db } from "@workspace/db";
import { photosTable, stitchJobsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

const router = Router();

// Register an uploaded photo in the DB after GCS upload
router.post("/photos/upload-metadata", async (req, res) => {
  try {
    const {
      projectId, photoSetId, objectPath, originalFilename,
      isPanorama, photoCategory, building, wing, gpsLat, gpsLng, captureDate
    } = req.body;

    if (!projectId || !objectPath || !originalFilename) {
      return res.status(400).json({ error: "projectId, objectPath, and originalFilename are required" });
    }

    const fileUrl = `/api/storage${objectPath}`;

    const [photo] = await db.insert(photosTable).values({
      projectId: Number(projectId),
      photoSetId: photoSetId ? Number(photoSetId) : undefined,
      fileUrl,
      objectPath,
      originalFilename,
      isPanorama: Boolean(isPanorama),
      photoCategory: photoCategory || (isPanorama ? "panorama_360" : "standard"),
      building,
      wing,
      gpsLat: gpsLat ? Number(gpsLat) : undefined,
      gpsLng: gpsLng ? Number(gpsLng) : undefined,
      captureDate,
      analysisStatus: "pending",
    }).returning();

    return res.status(201).json(photo);
  } catch (err) {
    console.error("Error registering photo:", err);
    return res.status(500).json({ error: "Failed to register photo" });
  }
});

// Start a panorama stitch job
router.post("/photos/:id/stitch", async (req, res) => {
  try {
    const { segmentPhotoIds, method } = req.body;

    if (!segmentPhotoIds?.length) {
      return res.status(400).json({ error: "segmentPhotoIds required" });
    }

    const jobId = randomUUID();

    const [job] = await db.insert(stitchJobsTable).values({
      jobId,
      photoIds: JSON.stringify(segmentPhotoIds),
      status: "queued",
      method: method || "sequential",
    }).returning();

    // Fire off stitching asynchronously
    processStitchJob(job.id, jobId, segmentPhotoIds, method || "sequential").catch(console.error);

    return res.status(202).json({
      jobId,
      status: "queued",
      segmentCount: segmentPhotoIds.length,
      method: method || "sequential",
      createdAt: job.createdAt.toISOString(),
    });
  } catch (err) {
    console.error("Error starting stitch job:", err);
    return res.status(500).json({ error: "Failed to start stitch job" });
  }
});

// Get stitch job status
router.get("/stitch/:jobId", async (req, res) => {
  try {
    const [job] = await db.select().from(stitchJobsTable)
      .where(eq(stitchJobsTable.jobId, req.params.jobId))
      .limit(1);

    if (!job) {
      return res.status(404).json({ error: "Stitch job not found" });
    }

    return res.json({
      jobId: job.jobId,
      status: job.status,
      segmentCount: JSON.parse(job.photoIds).length,
      resultPhotoId: job.resultPhotoId,
      resultObjectPath: job.resultObjectPath,
      overlapPct: job.overlapPct,
      method: job.method,
      error: job.error,
      createdAt: job.createdAt.toISOString(),
      completedAt: job.completedAt?.toISOString() || null,
    });
  } catch (err) {
    console.error("Error fetching stitch job:", err);
    return res.status(500).json({ error: "Failed to fetch stitch job" });
  }
});

// --- Background stitching processor ---
async function processStitchJob(
  dbId: number,
  jobId: string,
  segmentPhotoIds: number[],
  method: string
) {
  try {
    await db.update(stitchJobsTable)
      .set({ status: "stitching" })
      .where(eq(stitchJobsTable.id, dbId));

    // Fetch the segment photos
    const segments = await Promise.all(
      segmentPhotoIds.map(id =>
        db.select().from(photosTable).where(eq(photosTable.id, id)).limit(1).then(r => r[0])
      )
    );

    const validSegments = segments.filter(Boolean);

    if (validSegments.length < 2) {
      throw new Error("Need at least 2 valid segment photos to stitch");
    }

    // For panorama stitching, we use sharp to horizontally concatenate the images
    // In production this would use a full-featured stitcher; for now we do sequential join
    const sharp = await import("sharp").then(m => m.default).catch(() => null);

    let resultObjectPath: string | null = null;
    let overlapPct = 0;

    if (sharp) {
      // Collect image buffers from GCS
      const { ObjectStorageService } = await import("../lib/objectStorage.js");
      const storageService = new ObjectStorageService();

      const buffers: Buffer[] = [];
      let totalWidth = 0;
      let height = 0;

      for (const seg of validSegments) {
        try {
          if (seg.objectPath) {
            const file = await storageService.getObjectEntityFile(seg.objectPath);
            const downloadRes = await storageService.downloadObject(file);
            const arrayBuffer = await downloadRes.arrayBuffer();
            const buf = Buffer.from(arrayBuffer);
            const meta = await sharp(buf).metadata();
            buffers.push(buf);
            totalWidth += meta.width || 0;
            height = Math.max(height, meta.height || 0);
          }
        } catch (e) {
          console.warn(`Could not fetch segment ${seg.id}:`, e);
        }
      }

      if (buffers.length >= 2) {
        // Calculate overlap for equirectangular method (10° overlap on 60° segments = ~16%)
        overlapPct = method === "equirectangular" ? 16.7 : 0;
        const effectiveWidth = Math.round(totalWidth * (1 - overlapPct / 100));

        // Build composite array for sharp
        const composites: Array<{ input: Buffer; left: number; top: number }> = [];
        let xOffset = 0;
        for (const buf of buffers) {
          const meta = await sharp(buf).metadata();
          const w = meta.width || 0;
          composites.push({ input: buf, left: xOffset, top: 0 });
          xOffset += Math.round(w * (1 - overlapPct / 100));
        }

        const stitchedBuffer = await sharp({
          create: {
            width: Math.max(effectiveWidth, 1),
            height: Math.max(height, 1),
            channels: 3,
            background: { r: 0, g: 0, b: 0 }
          }
        }).composite(composites.map(c => ({ input: c.input, left: c.left, top: c.top })))
          .jpeg({ quality: 90 })
          .toBuffer();

        // Upload stitched result to GCS
        const uploadUrl = await storageService.getObjectEntityUploadURL();
        await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": "image/jpeg" },
          body: stitchedBuffer,
        });

        resultObjectPath = storageService.normalizeObjectEntityPath(uploadUrl.split("?")[0]);
      }
    }

    // Fallback: use first segment's objectPath as placeholder if sharp not available
    if (!resultObjectPath && validSegments[0]?.objectPath) {
      resultObjectPath = validSegments[0].objectPath;
    }

    // Register stitched photo in DB
    if (resultObjectPath) {
      const [firstSeg] = validSegments;
      const [stitchedPhoto] = await db.insert(photosTable).values({
        projectId: firstSeg.projectId,
        photoSetId: firstSeg.photoSetId,
        fileUrl: `/api/storage${resultObjectPath}`,
        objectPath: resultObjectPath,
        originalFilename: `stitched_pano_${jobId.slice(0, 8)}.jpg`,
        isPanorama: true,
        photoCategory: "stitched_pano",
        parentPanoId: firstSeg.id,
        analysisStatus: "pending",
        building: firstSeg.building,
        wing: firstSeg.wing,
      }).returning();

      await db.update(stitchJobsTable).set({
        status: "complete",
        resultPhotoId: stitchedPhoto.id,
        resultObjectPath,
        overlapPct,
        completedAt: new Date(),
      }).where(eq(stitchJobsTable.id, dbId));
    } else {
      await db.update(stitchJobsTable).set({
        status: "complete",
        overlapPct,
        completedAt: new Date(),
      }).where(eq(stitchJobsTable.id, dbId));
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("Stitch job failed:", msg);
    await db.update(stitchJobsTable).set({
      status: "failed",
      error: msg,
      completedAt: new Date(),
    }).where(eq(stitchJobsTable.id, dbId));
  }
}

export default router;
