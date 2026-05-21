import { runMigrations } from 'stripe-replit-sync';
import { getStripeSync } from './stripeClient';
import app from "./app";
import { startRelay } from "./lib/guardianPosseRelay.js";
import { createIndexes } from "./lib/createIndexes.js";
import { seedCalcWorkflows } from "./lib/seedCalcWorkflows.js";
import { seedCalcPhaseTags } from "./lib/seedCalcPhaseTags.js";
import { seedRecruiterData } from "./lib/seedRecruiterData.js";
import { startRecruitingScheduler } from "./lib/recruitingScheduler.js";
import { startRecruiterMailScheduler } from "./services/recruiterMailScheduler.js";
import { startFollowupSequencer } from "./services/followupSequencer.js";
import { registerDefaultAgents, heartbeat } from "./lib/agentRegistry.js";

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

  // Register the default agent roster so /api/agents/health is populated
  // before any background worker emits its first heartbeat.
  registerDefaultAgents();

  app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
    // Start the Guardian Posse relay after server is up
    startRelay().catch(err => console.error("[Relay] Start failed (non-fatal):", err));
    startRecruitingScheduler();
    heartbeat("recruiting-scheduler", { startedAt: new Date().toISOString() });
    // Recruiter Gmail inbox poller — turns replies into pipeline 'replied'
    // transitions. No-op when GMAIL_EMAIL / GMAIL_APP_PASSWORD aren't set.
    startRecruiterMailScheduler();
    startFollowupSequencer();
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
