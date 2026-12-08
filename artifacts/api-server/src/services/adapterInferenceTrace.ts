import { z } from "zod";
import { RequestGovernedCloudConsultationResponse } from "@workspace/api-zod";

/** Internal receipt contract, not a change to the existing cloud response API. */
export const adapterInferenceTrace = RequestGovernedCloudConsultationResponse.shape.trace.extend({
  schema: z.literal("gp.inference.adapter-execution.v1"),
  provider: z.enum(["openai", "grok", "grok-fast", "local"]),
  projectId: z.number().int().positive().nullable(),
  sourceRefs: z.array(z.string()),
  sourcesHash: z.string().regex(/^[a-f0-9]{64}$/),
  providerPayloadHash: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  requestRoute: z.string(),
}).strict();
export type AdapterInferenceTrace = z.infer<typeof adapterInferenceTrace>;
