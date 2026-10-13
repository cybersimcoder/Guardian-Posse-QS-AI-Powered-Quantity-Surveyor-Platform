import { afterAll,beforeAll,describe,it,expect,vi } from "vitest";
import express from "express";
import http from "node:http";
import { db,pool,recruitingJobApplicationsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { generateToken,requireAuth } from "../middleware/security.js";
import { ensureCareerTables,savePersonalResume } from "../services/recruitingCareer.js";
import { deleteVaultDocument,cleanVaultOriginals } from "../services/recruitingVaultManagement.js";

vi.mock("../lib/objectStorage.js",()=>({
  ObjectStorageService:class {
    async deleteCandidateResumeObject() {}
    async storeCandidateResumeObject() {}
  },
}));
vi.mock("../lib/webSearch.js",()=>({
  serp:vi.fn(),synthesize:vi.fn(),geminiText:vi.fn(),webSearchCapabilities:()=>({}),
}));
import recruitingRouter from "./recruiting.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS!=="1")("Vault management against isolated PostgreSQL",()=>{
  const owner="vault-operator@example.test",other="vault-other@example.test";
  let server:http.Server,base:string,resume:number,application:number;
  async function request(path:string,method="GET",body?:unknown,actor:string|null=owner) {
    const r=await fetch(`${base}${path}`,{method,headers:{"Content-Type":"application/json",
      ...(actor ? {Authorization:`Bearer ${generateToken(actor,true)}`} : {"X-Recruiting-Session":"forged-workspace-session"})},
      body:body===undefined ? undefined : JSON.stringify(body)});
    return {status:r.status,body:await r.json()};
  }
  beforeAll(async()=>{
    const target=new URL(process.env.DATABASE_URL!);
    if(target.hostname!=="127.0.0.1" || target.port!=="56432" || target.pathname!=="/candidate_crm_bridge_tests"
      || process.env.SESSION_SECRET!=="test-only-candidate-crm-secret")throw new Error("Requires the dedicated disposable DB and test-only secret.");
    await ensureCareerTables();
    resume=Number((await db.execute(sql`INSERT INTO recruiting_resumes(owner_key,filename,parsed,extracted_text)
      VALUES (${owner},'original.pdf','{"fullName":"Disposable Candidate","email":"candidate@example.test","skills":["engineering"]}'::jsonb,
      'Disposable candidate with engineering and project management experience.') RETURNING id`)).rows[0].id);
    const [submitted]=await db.insert(recruitingJobApplicationsTable).values({
      ownerKey:owner,candidateName:"Disposable Candidate",candidateEmail:"candidate@example.test",jobTitle:"Engineer",
      resumeFilename:"submitted.pdf",notes:"Historical application note",status:"submitted",source:"operator_recorded",
      externalId:"vault-test-application",applyUrl:"https://example.test/engineer",
    }).returning({id:recruitingJobApplicationsTable.id});
    application=submitted.id;
    await savePersonalResume(owner,{filename:"my-resume.pdf",mimeType:"application/pdf",sizeBytes:500,
      extractedText:"Disposable personal resume with engineering and construction experience.",parsed:{fullName:"Disposable Operator",skills:["engineering"]}},
      {objectPath:"/objects/candidate-resumes/00000000-0000-0000-0000-000000000001",objectSha256:"a".repeat(64)});
    const app=express();app.use(express.json());app.use(requireAuth);app.use(recruitingRouter);
    server=http.createServer(app);await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
    base=`http://127.0.0.1:${(server.address() as any).port}`;
  },30_000);
  afterAll(async()=>{
    if(server)await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
    await pool.end();
  });
  it("requires authentication even with a forged owner/session header",async()=>{
    expect((await request(`/recruiting/vault/resume/scout/${resume}/metadata`,"GET",undefined,null)).status).toBe(401);
  });
  it("rejects foreign reads, edits and deletes without exposing metadata",async()=>{
    for(const sourceId of [`scout/${resume}`,`application/${application}`]) {
      for(const [method,body] of [["GET",undefined],["PATCH",{notes:"foreign"}]] as const)
        expect((await request(`/recruiting/vault/resume/${sourceId}/metadata`,method,body,other)).status).toBe(404);
      expect((await request(`/recruiting/vault/resume/${sourceId}`,"DELETE",undefined,other)).status).toBe(404);
    }
    expect((await request("/recruiting/vault/resume/primary/me/metadata","PATCH",{notes:"foreign"},other)).status).toBe(404);
    expect((await request("/recruiting/vault/resume/primary/me","DELETE",undefined,other)).status).toBe(404);
  });
  it("validates IDs, empty updates, unsafe labels and oversized notes",async()=>{
    for(const [path,body] of [
      ["primary/123",{notes:"bad"}],["__proto__/1",{notes:"bad"}],["scout/0",{notes:"bad"}],
      [`scout/${resume}`,{}],[`scout/${resume}`,{filename:"  "}],[`scout/${resume}`,{filename:"a/b.pdf"}],
      [`scout/${resume}`,{filename:"x".repeat(201)}],[`scout/${resume}`,{notes:"x".repeat(8001)}],
      [`scout/${resume}`,{owner_key:other,notes:"bad"}],
    ] as const)expect((await request(`/recruiting/vault/resume/${path}/metadata`,"PATCH",body)).status).toBe(400);
  });
  it("persists names/notes for all sources and allows notes to be cleared",async()=>{
    for(const key of [`scout/${resume}`,"primary/me",`application/${application}`]) {
      const r=await request(`/recruiting/vault/resume/${key}/metadata`,"PATCH",{filename:"Renamed in Vault.pdf",notes:"Review engineering experience"});
      expect(r.status).toBe(200);
      expect((await request(`/recruiting/vault/resume/${key}/metadata`)).body.metadata).toEqual(r.body.metadata);
      const detail=await request(`/recruiting/vault/resume/${key}`);
      expect(detail.body.record.filename).toBe("Renamed in Vault.pdf");
      expect(detail.body.record.vaultNotes).toBe("Review engineering experience");
      expect((await request(`/recruiting/vault/resume/${key}/metadata`,"PATCH",{notes:""})).body.metadata.notes).toBe("");
    }
    const search=await request("/recruiting/vault/search?q=Renamed%20in%20Vault");
    expect(search.status).toBe(200);expect(search.body.total).toBe(3);
    const original=await db.execute(sql`SELECT resume_filename,notes FROM recruiting_job_applications WHERE id=${application}`);
    expect(original.rows[0]).toMatchObject({resume_filename:"submitted.pdf",notes:"Historical application note"});
  });
  it("removes scout/primary/application entries while retaining application history",async()=>{
    for(const key of [`scout/${resume}`,"primary/me",`application/${application}`]) {
      const removed=await request(`/recruiting/vault/resume/${key}`,"DELETE");
      expect(removed.status).toBe(200);expect(removed.body).toMatchObject({removed:true,historyPreserved:true,fileCleanupPending:false});
      expect((await request(`/recruiting/vault/resume/${key}`)).status).toBe(404);
      expect((await request(`/recruiting/vault/resume/${key}/metadata`,"PATCH",{notes:"restore?"})).status).toBe(404);
      expect((await request(`/recruiting/vault/resume/${key}`,"DELETE")).status).toBe(200);
    }
    expect((await request("/recruiting/vault/search")).body.total).toBe(0);
    const history=await db.execute(sql`SELECT resume_filename,notes,status FROM recruiting_job_applications WHERE id=${application}`);
    expect(history.rows[0]).toMatchObject({resume_filename:"submitted.pdf",notes:"Historical application note",status:"submitted"});
  });
  it("keeps failed original-file cleanup durable and retries it without restoring the resume",async()=>{
    const path="/objects/candidate-resumes/00000000-0000-0000-0000-000000000002";
    const id=String((await db.execute(sql`INSERT INTO recruiting_resumes(owner_key,filename,object_path)
      VALUES (${owner},'cleanup.pdf',${path}) RETURNING id`)).rows[0].id);
    const failure=vi.fn().mockRejectedValue(new Error("storage unavailable"));
    expect((await deleteVaultDocument(owner,"scout",id,failure)).fileCleanupPending).toBe(true);
    expect((await db.execute(sql`SELECT 1 FROM recruiting_resumes WHERE id=${Number(id)}`)).rows).toHaveLength(0);
    const success=vi.fn().mockResolvedValue(undefined);
    await cleanVaultOriginals(owner,success);
    expect(success).toHaveBeenCalledWith(path);
    expect((await db.execute(sql`SELECT 1 FROM recruiting_resume_object_cleanup WHERE owner_key=${owner}`)).rows).toHaveLength(0);
  });
  it("allows a newly uploaded primary to reappear after deletion",async()=>{
    await savePersonalResume(owner,{filename:"replacement.pdf",mimeType:"application/pdf",sizeBytes:500,
      extractedText:"A replacement resume with sufficient text for a new professional summary.",parsed:{fullName:"Replacement"}},
      {objectPath:"/objects/candidate-resumes/00000000-0000-0000-0000-000000000003",objectSha256:"b".repeat(64)});
    const row=await request("/recruiting/vault/resume/primary/me");
    expect(row.status).toBe(200);expect(row.body.record.filename).toBe("replacement.pdf");expect(row.body.record.vaultNotes).toBe("");
  });
});
