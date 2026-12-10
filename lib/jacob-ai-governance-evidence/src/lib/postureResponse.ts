import { z } from 'zod';

const count = z.number().finite().nonnegative();
const familySchema = z.object({
  abbrev: z.string(), name: z.string(), practices: count, met: count,
  score: z.number().finite(), poams: count, gpReceipt: z.string(),
});
const poamSchema = z.object({
  id: z.string(), control: z.string(), title: z.string(),
  priority: z.enum(['High', 'Medium', 'Low']), dueDate: z.string(),
  owner: z.string(), status: z.literal('Open'), gpReceipt: z.string(),
  notes: z.array(z.object({
    noteId: z.string(), poamId: z.string(), note: z.string(),
    author: z.string(), percentComplete: count, ts: z.string(),
  })),
  percentComplete: count, staleDays: count.nullable(),
});

/** The catalog-unavailable and selection-required API branches omit sync details. */
const postureSchema = z.object({
  schema: z.literal('cmmc-l2-evidence-posture/v1'),
  certification: z.literal(false),
  assessmentLabel: z.string(),
  selection: z.object({
    projectId: count.nullable(), pilotId: count.nullable(), selectionRequired: z.boolean(),
  }),
  available: z.object({
    projects: z.array(z.object({ id: count, name: z.string() })),
    pilots: z.array(z.object({
      id: count, projectId: count, systemName: z.string(), active: z.boolean(),
    })),
  }),
  catalog: z.object({
    sourceAuthority: z.object({
      authoritative: z.boolean(), current: z.boolean(), reason: z.string().nullable(),
    }),
  }),
  score: z.object({
    met: count, accepted: count, applicable: count, total: count,
    unassessed: count, percent: count,
  }).nullable(),
  stateCounts: z.object({
    accepted: count, missing: count, stale: count, unsupported: count,
    'active-poam': count, 'not-applicable': count,
  }).nullable(),
  families: z.array(familySchema),
  poams: z.object({ open: z.array(poamSchema), closedCount: count, active: count, overdue: count }),
  nextActions: z.array(z.string()),
  otcomply: z.object({ synced: z.boolean(), lastSync: z.string(), source: z.string() }).optional(),
  gpChainIntegrity: z.object({ chainRoot: z.string(), verifiedAt: z.string() }).optional(),
  famOic: z.array(z.object({
    id: z.string(), gp: z.string(), desc: z.string(), tag: z.string(),
  })).optional(),
}).superRefine((value, context) => {
  if (value.score && !value.selection.selectionRequired &&
      (!value.stateCounts || !value.otcomply || !value.gpChainIntegrity || !value.famOic)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Incomplete selected-pilot posture.' });
  }
});

export type PostureData = z.infer<typeof postureSchema>;
export type ControlFamily = z.infer<typeof familySchema>;
export type OpenPoam = z.infer<typeof poamSchema>;

export function parsePostureResponse(payload: unknown): PostureData {
  const parsed = postureSchema.safeParse(payload);
  if (!parsed.success) {
    // Do not echo provider payloads or infer a successful assessment from partial data.
    throw new Error('The evidence posture service returned an unexpected response. Refresh to try again.');
  }
  return parsed.data;
}
