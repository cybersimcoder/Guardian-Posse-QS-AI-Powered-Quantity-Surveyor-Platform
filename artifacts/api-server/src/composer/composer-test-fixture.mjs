// Synthetic test-only inputs, never imported by the deployable entry.
export function syntheticEnvironment() {
  const key = "pk_live_" + Buffer.from("auth.composer.example$").toString("base64");
  return {
    VERCEL: "1", VERCEL_ENV: "production", GP_QS_COMPOSER_PRODUCTION_SIGNIN: "1",
    GP_QS_COMPOSER_VERCEL_TRANSPORT: "vercel-node-raw-v1",
    GP_COMPOSER_API_ENABLED: "1", GP_COMPOSER_ORIGIN: "https://composer.example",
    GP_COMPOSER_CLERK_ISSUER: "https://auth.composer.example",
    GP_COMPOSER_CLERK_PUBLISHABLE_KEY: key, GP_COMPOSER_CLERK_SECRET_KEY: "sk_live_synthetic_only",
    GP_COMPOSER_DATABASE_URL: "postgresql://synthetic:fixture@db.example/composer",
    GP_QS_MULTI_APP_PRODUCTION_HOSTED_ACCOUNT: "1",
    GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY: key,
    GP_QS_MULTI_APP_PRODUCTION_CLERK_ISSUER: "https://auth.composer.example",
    GP_QS_MULTI_APP_PRODUCTION_ORIGIN: "https://composer.example",
  };
}
