/**
 * PostHog analytics — gracefully no-ops when VITE_POSTHOG_KEY is absent.
 * Add VITE_POSTHOG_KEY to secrets (get a free key at app.posthog.com) to
 * activate session recording, page-view tracking, and user identity linking.
 */
import posthog from "posthog-js";

const PH_KEY  = import.meta.env.VITE_POSTHOG_KEY  as string | undefined;
const PH_HOST = import.meta.env.VITE_POSTHOG_HOST as string | undefined;

let _ready = false;

export function initPostHog() {
  if (!PH_KEY || _ready) return;
  _ready = true;
  posthog.init(PH_KEY, {
    api_host: PH_HOST ?? "https://us.i.posthog.com",
    person_profiles: "identified_only",
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    session_recording: { maskAllInputs: false },
  });
}

export function identifyUser(
  userId: string,
  props?: { email?: string; name?: string; app?: string },
) {
  if (!_ready) return;
  posthog.identify(userId, props);
}

export function resetUser() {
  if (!_ready) return;
  posthog.reset();
}

export function trackEvent(event: string, props?: Record<string, unknown>) {
  if (!_ready) return;
  posthog.capture(event, props);
}

export { posthog };
