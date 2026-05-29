import { runMigrations } from 'stripe-replit-sync';
import { getStripeSync } from './stripeClient';
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import app from "./app";
import { startRelay } from "./lib/guardianPosseRelay.js";
import { createIndexes } from "./lib/createIndexes.js";
import { seedCalcWorkflows } from "./lib/seedCalcWorkflows.js";
import { seedCalcPhaseTags } from "./lib/seedCalcPhaseTags.js";
import { seedRecruiterData } from "./lib/seedRecruiterData.js";
import { seedSmithEastRateCard } from "./lib/seedSmithEastRateCard.js";
import { startRecruitingScheduler } from "./lib/recruitingScheduler.js";
import { startRecruiterMailScheduler } from "./services/recruiterMailScheduler.js";
import { startFollowupSequencer } from "./services/followupSequencer.js";
import { startLegalVerifyStabilityScheduler } from "./services/legalVerifyStabilityScheduler.js";
import { registerDefaultAgents, heartbeat } from "./lib/agentRegistry.js";
import { attachMediaStreamServer } from "./voice/mediaStream.js";

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.warn('DATABASE_URL not set — skipping Stripe init');
    return;
  }
  try {
    console.log('Initializing Stripe schema...');
    await runMigrations({ databaseUrl });
    console.log('Stripe schema ready');

    // Defensive: stripe-replit-sync can report migrations succeeded while
    // leaving the schema half-built (e.g. _migrations table populated but
    // accounts table missing). Verify the table actually exists before we
    // try to use it, otherwise syncBackfill() crashes loudly on every boot.
    const checkResult = await db.execute(
      sql`SELECT to_regclass('stripe.accounts') IS NOT NULL AS exists`
    );
    const exists = Boolean((checkResult.rows[0] as { exists?: boolean } | undefined)?.exists);
    if (!exists) {
      console.error(
        '[Stripe] Schema appears half-built (stripe.accounts missing after migrations). ' +
        'Skipping webhook setup and syncBackfill. ' +
        'To repair: POST /api/stripe/admin/reset-schema (auth required) — drops and rebuilds the stripe schema.'
      );
      return;
    }

    const stripeSync = await getStripeSync();

    const domains = process.env.REPLIT_DOMAINS?.split(',')[0];
    if (domains) {
      const webhookUrl = `https://${domains}/api-server/api/stripe/webhook`;
      await stripeSync.findOrCreateManagedWebhook(webhookUrl);
      console.log('Webhook configured:', webhookUrl);
    }

    stripeSync.syncBackfill().then(() => console.log('Stripe data synced')).catch(err => console.error('Stripe sync error:', err));
  } catch (error) {
    console.error('Stripe init error (non-fatal):', error);
  }
}

async function main() {
  const rawPort = process.env["PORT"];
  if (!rawPort) throw new Error("PORT environment variable is required but was not provided.");
  const port = Number(rawPort);
  if (Number.isNaN(port) || port <= 0) throw new Error(`Invalid PORT value: "${rawPort}"`);

  await initStripe();
  await createIndexes();
  await seedCalcWorkflows();
  await seedCalcPhaseTags();
  await seedRecruiterData();
  await seedSmithEastRateCard();

  // Register the default agent roster so /api/agents/health is populated
  // before any background worker emits its first heartbeat.
  registerDefaultAgents();

  const server = app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
    // Start the Guardian Posse relay after server is up
    startRelay().catch(err => console.error("[Relay] Start failed (non-fatal):", err));
    startRecruitingScheduler();
    heartbeat("recruiting-scheduler", { startedAt: new Date().toISOString() });
    // Recruiter Gmail inbox poller — turns replies into pipeline 'replied'
    // transitions. No-op when GMAIL_EMAIL / GMAIL_APP_PASSWORD aren't set.
    startRecruiterMailScheduler();
    startFollowupSequencer();
    // Auto-refresh stability badges: periodically re-replay stale live runs so
    // drift surfaces without an admin clicking "Replay stale runs."
    startLegalVerifyStabilityScheduler();
  });

  // Twilio Media Streams WebSocket — attaches to the same http.Server
  // via the `upgrade` event so it bypasses the Express middleware chain
  // entirely (helmet/CORS/rate-limit never see WS upgrades). The actual
  // STT/LLM/TTS pipeline arrives in Phase B2; B1 is handshake + frame
  // dispatch + liveness.
  attachMediaStreamServer(server);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
