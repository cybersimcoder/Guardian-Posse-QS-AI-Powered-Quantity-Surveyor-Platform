import { createHash } from "node:crypto";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
export type ChatReceiptContext = {
  sessionId: string;
  modelName: string;
  approvedModel?: {
    approvalId: string; preparationId: string; ollamaDigest: string;
    adapterOutputSha256: string; evaluationMetadataSha256: string; postTrainingEvaluationSha256: string;
  };
};
export type ChatReceiptProjection = ChatReceiptContext & {
  instructionHash: string;
  resultHash: string;
  regulationPackVersion: string;
  regulationPackHash: string;
  retrievedSources: Array<{ sourceId: string; sourceHash: string; citation: string; title: string }>;
};

/** Whitelisted existing receipt metadata only; never persist prompt/output bytes. */
export function projectChatReceipt(context: ChatReceiptContext, instruction: string, value: {
  response: string; pack: { packVersion: string; packHash: string };
  sources: Array<{ sourceId: string; sourceHash: string; citation: string; sourceTitle: string }>;
}): ChatReceiptProjection {
  const approved = context.approvedModel;
  return {
    sessionId: context.sessionId, modelName: context.modelName,
    instructionHash: hash(instruction), resultHash: hash(value.response),
    regulationPackVersion: value.pack.packVersion, regulationPackHash: value.pack.packHash,
    retrievedSources: value.sources.map(source => ({ sourceId: source.sourceId, sourceHash: source.sourceHash,
      citation: source.citation, title: source.sourceTitle })),
    ...(approved ? { approvedModel: {
      approvalId: approved.approvalId, preparationId: approved.preparationId, ollamaDigest: approved.ollamaDigest,
      adapterOutputSha256: approved.adapterOutputSha256, evaluationMetadataSha256: approved.evaluationMetadataSha256,
      postTrainingEvaluationSha256: approved.postTrainingEvaluationSha256,
    } } : {}),
  };
}

export type CompletedChat = {
  actionId: string; chainHash: string; timestamp: string;
  projection?: ChatReceiptProjection;
};

/** Runs only against authenticated completions, never repeats a model call. */
export async function recoverCompletedChatReceipts(
  completed: CompletedChat[],
  existingIds: Set<string>,
  append: (chat: CompletedChat & { projection: ChatReceiptProjection }) => Promise<void>,
) {
  const missing: string[] = [];
  let recovered = 0;
  for (const chat of completed) {
    if (existingIds.has(chat.actionId)) continue;
    if (!chat.projection) { missing.push(chat.actionId); continue; }
    await append({ ...chat, projection: chat.projection });
    existingIds.add(chat.actionId);
    recovered++;
  }
  return { recovered, missing };
}
