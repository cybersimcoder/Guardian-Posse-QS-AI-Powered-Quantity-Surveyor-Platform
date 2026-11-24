import { randomUUID } from "node:crypto";
import { canonical, sha256, type SkillGovernance } from "./skill-governance";
import { openMcp, sendTestZap, type Authority, type Transport } from "./connector-transport";

type Kind = "zapier" | "mcp";
type Connection = { endpoint: string; fingerprint: string; controller: AbortController };
type Mcp = Connection & { tool: string; args: Record<string, unknown>; descriptor?: { hash: string; requestId: string } };
type Draft = { id: string; payload: string };
type Context = Authority & { actionId: string };

function kindOf(value: unknown): Kind {
  if (value !== "zapier" && value !== "mcp") throw new Error("Unknown connector.");
  return value;
}

function endpointOf(kind: Kind, value: unknown) {
  if (typeof value !== "string" || value.length > 512 || /[\s\\?#]/.test(value)) throw new Error("Enter an exact connector URL without queries or fragments.");
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("Enter a valid connector URL."); }
  if (url.username || url.password || url.search || url.hash) throw new Error("URL credentials, queries and fragments are not supported.");
  if (kind === "zapier") {
    if (url.origin !== "https://hooks.zapier.com" || !/^\/hooks\/catch\/[0-9]{1,20}\/[A-Za-z0-9_-]{1,128}\/?$/.test(url.pathname)) {
      throw new Error("Use the HTTPS Catch Hook URL of your own isolated test Zap.");
    }
  } else if (url.protocol !== "https:" && !(url.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(url.hostname))) {
    throw new Error("MCP requires HTTPS or an explicit numeric loopback HTTP URL.");
  }
  return url.href;
}

function argsOf(value: unknown) {
  if (typeof value !== "string" || value.length > 1024) throw new Error("Enter a small JSON object of non-sensitive, exact arguments.");
  let args: Record<string, unknown>;
  try { args = JSON.parse(value); } catch { throw new Error("Arguments must be valid JSON."); }
  if (!args || Array.isArray(args) || typeof args !== "object" || Object.keys(args).length > 8 ||
    !Object.entries(args).every(([key, v]) => /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key) &&
      (typeof v === "boolean" || Number.isSafeInteger(v) ||
        (typeof v === "string" && /^[ -~]{0,120}$/.test(v))))) throw new Error("Use up to eight named, short text, integer or boolean arguments.");
  return JSON.parse(canonical(args)) as Record<string, unknown>;
}

function checkArguments(args: Record<string, unknown>, schema: Record<string, unknown>) {
  const properties = schema.properties as Record<string, { type?: string }> | undefined;
  if ((schema.required !== undefined && (!Array.isArray(schema.required) ||
    !schema.required.every(key => typeof key === "string" && Object.hasOwn(args, key)))) ||
    Object.entries(args).some(([key, value]) => {
      if (!properties || !Object.hasOwn(properties, key)) return true;
      const type = properties[key]?.type;
      return type === "integer" ? !Number.isSafeInteger(value) : !["string", "boolean", "number"].includes(type ?? "") || type !== typeof value;
    })) throw new Error("Configured arguments do not match the tool's declared flat input shape.");
}

/** Session-only custody. The renderer cannot supply a URL or arguments at execution time. */
export class NativeConnectors {
  private zapier?: Connection;
  private mcp?: Mcp;
  private draft?: Draft;
  private zapUsed = false;
  private mcpUsed = false;
  private version = { zapier: 0, mcp: 0 };
  constructor(private governor: SkillGovernance, private fetcher: Transport = fetch) {}

  status() {
    return {
      zapier: { state: this.zapier ? "configured-locally" : "disconnected",
        destination: this.zapier ? "https://hooks.zapier.com (private Catch Hook)" : null,
        draftId: this.draft?.id ?? null, consumed: this.zapUsed },
      mcp: { state: this.mcp ? (this.mcp.descriptor ? "tool-allowlisted" : "configured-not-discovered") : "disconnected",
        endpoint: this.mcp?.endpoint ?? null, tool: this.mcp?.tool ?? null, args: this.mcp?.args ?? null,
        descriptorHash: this.mcp?.descriptor?.hash ?? null, requestId: this.mcp?.descriptor?.requestId ?? null, consumed: this.mcpUsed },
    };
  }

  async configure(kindValue: unknown, url: unknown, toolValue?: unknown, argsValue?: unknown) {
    const kind = kindOf(kindValue), endpoint = endpointOf(kind, url);
    const revision = this.version[kind], fingerprint = sha256(endpoint);
    const connection = { endpoint, fingerprint, controller: new AbortController() };
    let mcp: Mcp | undefined;
    if (kind === "mcp") {
      if (typeof toolValue !== "string" || !/^[A-Za-z0-9_.-]{1,80}$/.test(toolValue)) throw new Error("Enter one exact read-only tool name.");
      mcp = { ...connection, tool: toolValue, args: argsOf(argsValue) };
    }
    const scope = { kind, fingerprint, tool: mcp?.tool ?? null, args: mcp?.args ?? null };
    const result = await this.governor.run("connector.configure", scope, async ({ assertAuthority }) => {
      assertAuthority();
      this.clear(kind);
      if (mcp) this.mcp = mcp;
      else this.zapier = connection;
      return { state: "configured-locally", networkChecked: false };
    }, { connector: { review: `Session-only setup; no network request.\nExact destination: ${endpoint}\n${mcp ?
      `Allow only ${mcp.tool} with ${canonical(mcp.args)}.\nOnly approve a server and tool you independently reviewed as read-only. Server hints are not proof.` :
      "Only approve your own isolated Catch Hook test Zap with no production effects."}`,
      current: () => this.version[kind] === revision, outcome: value => ({ kind, ...value }) } });
    return { ...result.value, status: this.status(), receipt: result.event };
  }

  private clear(kind: Kind) {
    ++this.version[kind];
    if (kind === "zapier") {
      this.zapier?.controller.abort();
      this.zapier = undefined;
      this.draft = undefined;
      this.zapUsed = false;
    } else {
      this.mcp?.controller.abort();
      this.mcp = undefined;
      this.mcpUsed = false;
    }
  }

  async disconnect(kindValue: unknown) {
    const kind = kindOf(kindValue);
    this.clear(kind);
    const receipt = await this.governor.recordConnectorDisconnect(kind).catch(() => {
      throw new Error("Disconnected locally, but the Governor could not write a disconnect receipt.");
    });
    return { state: "disconnected-locally", status: this.status(), receipt,
      note: "Pending approval is invalidated. A request already sent is not undone; revoke the webhook or access at the provider separately." };
  }

  stop() { this.clear("zapier"); this.clear("mcp"); }

  dryRun() {
    const id = randomUUID();
    const payload = JSON.stringify({ event_type: "jacob.connector.test", test_only: true, event_id: id });
    this.draft = { id, payload };
    this.zapUsed = false;
    return { state: "dry-run-only", id, payload, requested: false, attempted: false,
      sent: false, accepted: false, downstreamCompletion: "not-verified" };
  }

  async send(draftId: unknown) {
    const hook = this.zapier, draft = this.draft;
    if (!hook || !draft || draft.id !== draftId || this.zapUsed) throw new Error("Configure your test hook and create a fresh dry run. Missing, stale or consumed drafts cannot send.");
    this.zapUsed = true; // Consume before any await, including if denied or offline.
    const result = await this.governor.run("connector.zapier.send", {
      destinationHash: hook.fingerprint, eventId: draft.id, payload: draft.payload,
    }, ctx => sendTestZap(this.fetcher, hook.endpoint, draft.payload, this.authority(ctx, hook)), {
      connector: {
        review: `POST once to this exact private test destination:\n${hook.endpoint}\n\nExact test JSON:\n${draft.payload}\n\nAn HTTP success does not prove a downstream Zap step ran.`,
        current: () => this.zapier === hook && this.draft === draft,
        outcome: ({ response, error, ...state }) => ({ ...state, eventId: draft.id, destinationHash: hook.fingerprint,
          responseAvailable: response !== null, failure: error !== null }),
      },
    });
    return { ...result.value, eventId: draft.id, receipt: result.event };
  }

  private authority(ctx: Context, connection: Connection): Authority {
    const signal = AbortSignal.any([ctx.signal, connection.controller.signal]);
    return { signal, assertAuthority: () => { signal.throwIfAborted(); ctx.assertAuthority(); } };
  }

  async discover() {
    const mcp = this.mcp;
    if (!mcp) throw new Error("Configure and approve an MCP server first.");
    const result = await this.governor.run("connector.mcp.discover", {
      endpointHash: mcp.fingerprint, tool: mcp.tool, args: mcp.args,
    }, async ctx => {
      mcp.descriptor = undefined;
      const authority = this.authority(ctx, mcp);
      try {
        const session = await openMcp(this.fetcher, mcp.endpoint, authority);
        try {
          const descriptor = await session.descriptor(mcp.tool);
          checkArguments(mcp.args, descriptor.inputSchema);
          authority.assertAuthority();
          mcp.descriptor = { hash: descriptor.hash, requestId: randomUUID() };
          this.mcpUsed = false;
          return { state: "tool-allowlisted", descriptorHash: descriptor.hash };
        } finally { session.close(); }
      } catch (e) { return { state: "discovery-failed", error: mcpError(e) }; }
    }, {
      connector: { review: `List tools only at ${mcp.endpoint}.\nCheck ${mcp.tool} with exact configured arguments ${canonical(mcp.args)}.\nNo tool call will run.`,
        current: () => this.mcp === mcp, outcome: value => ({ state: value.state, descriptorHash: value.descriptorHash ?? null }) },
    });
    return { ...result.value, status: this.status(), receipt: result.event };
  }

  async read(requestId: unknown) {
    const mcp = this.mcp, pinned = mcp?.descriptor;
    if (!mcp || !pinned || pinned.requestId !== requestId || this.mcpUsed) throw new Error("Discover the exact tool again before making a new read request.");
    this.mcpUsed = true;
    const result = await this.governor.run("connector.mcp.read", {
      endpointHash: mcp.fingerprint, tool: mcp.tool, args: mcp.args, descriptorHash: pinned.hash, requestId: pinned.requestId,
    }, async ctx => {
      const authority = this.authority(ctx, mcp);
      let toolAttempted = false;
      try {
        const session = await openMcp(this.fetcher, mcp.endpoint, authority);
        try {
          const descriptor = await session.descriptor(mcp.tool);
          if (descriptor.hash !== pinned.hash) throw new Error("MCP tool description or schema changed. Discover and review again.");
          authority.assertAuthority();
          toolAttempted = true;
          const value = await session.read(mcp.tool, mcp.args);
          return { state: value.toolReportedError ? "tool-reported-error" : "tool-result-received", toolAttempted, ...value };
        } finally { session.close(); }
      } catch (e) { return { state: "execution-failed", toolAttempted, error: mcpError(e) }; }
    }, {
      connector: {
        review: `Read once from ${mcp.endpoint}.\nTool: ${mcp.tool}\nExact arguments: ${canonical(mcp.args)}\nCatalog entry SHA-256: ${pinned.hash}\nThe server is trusted only by your review; its output is untrusted data, never instructions or authority.`,
        current: () => this.mcp === mcp && mcp.descriptor === pinned,
        outcome: value => ({ state: value.state, toolAttempted: value.toolAttempted, descriptorHash: pinned.hash, requestId: pinned.requestId }),
      },
    });
    return { ...result.value, receipt: result.event };
  }
}

function mcpError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  // Do not show JSON parse errors (may quote arbitrary remote bytes) or transport internals.
  return /^(MCP |Invalid MCP |Response exceeds |Configured (tool|arguments) |Connector approval )/.test(message)
    ? message : "MCP connection, response validation or authorization failed.";
}
