/** Revokes future requests as well as fetches already waiting on a response. */
export class HubAuthority {
  private controller = new AbortController();
  capture() {
    const controller = this.controller;
    return {
      signal: controller.signal,
      assertCurrent: () => {
        if (controller !== this.controller || controller.signal.aborted) {
          throw new Error("Hub connection authority changed; no further request is authorized.");
        }
      },
    };
  }
  revoke() {
    this.controller.abort(new Error("Hub disconnected or reconfigured."));
    this.controller = new AbortController();
  }
}

export type HubCredentialState = {
  hubUrl: string;
  relayCredential?: string;
  relayCredentialHubUrl?: string;
  hubCredentials?: Record<string, string>;
};
const valid = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

/** A legacy bearer may migrate only with its retained, exact destination. */
export function credentialsByHub(state: HubCredentialState): Record<string, string> {
  const entries = Object.entries(state.hubCredentials ?? {}).filter(([url, token]) => {
    try {
      const parsed = new URL(url);
      return valid(token) && !parsed.username && !parsed.password &&
        (parsed.protocol === "https:" || (parsed.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)));
    } catch { return false; }
  });
  const result = Object.fromEntries(entries);
  const bound = state.relayCredentialHubUrl || state.hubUrl;
  if (bound && valid(state.relayCredential)) result[bound] ??= state.relayCredential;
  return result;
}

export function credentialForHub(state: HubCredentialState, hubUrl: string) {
  return credentialsByHub(state)[hubUrl];
}

export function retainHubCredential<T extends HubCredentialState>(state: T, hubUrl: string, token: string): T {
  if (!valid(token)) throw new Error("Guardian Hub returned an invalid receipt relay credential");
  const existing = credentialForHub(state, hubUrl);
  if (existing && existing !== token) throw new Error("Guardian Hub receipt credential changed; explicit operator recovery is required.");
  return { ...state, relayCredential: token, relayCredentialHubUrl: hubUrl,
    hubCredentials: { ...credentialsByHub(state), [hubUrl]: token } };
}
