/** Configuration only; a configured provider is not a successful model call. */
export function isRecruitingDraftModelConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.AI_PROVIDER_DEFAULT ?? "").trim().toLowerCase() === "local" ||
    Boolean(env.OPENAI_API_KEY || env.OPENROUTER_API_KEY ||
      (env.AI_INTEGRATIONS_OPENAI_API_KEY && env.AI_INTEGRATIONS_OPENAI_BASE_URL) ||
      (env.AI_INTEGRATIONS_OPENROUTER_API_KEY && env.AI_INTEGRATIONS_OPENROUTER_BASE_URL));
}
