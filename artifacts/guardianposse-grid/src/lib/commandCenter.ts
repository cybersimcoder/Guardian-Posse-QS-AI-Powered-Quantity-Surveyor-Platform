// Command center action catalogue for the Jacob-led PCM RTOS home.
//
// Every entry points at an action that already exists. Grid actions open in
// place; Evidence and QS actions open in their home app so they keep that
// app's sign-in, approval steps and receipts. Listing an action here grants it
// no new authority. Full reasoning: docs/command-center/ACTION_INVENTORY.md
export type CommandApp = "grid" | "evidence" | "qs";
export type CommandDataState = "live" | "simulated" | "guide";

export interface CommandAction {
  id: string;
  label: string;
  /** Plain-English line Jacob uses to describe the action. */
  jacobSays: string;
  app: CommandApp;
  /** Path inside the hosting app (Grid routes are wouter-relative). */
  path: string;
  /** Who may run it today, in plain words. */
  gate: string;
  data: CommandDataState;
}

export interface CommandGroup { id: "spiderclaw" | "compliance" | "evidence"; label: string; summary: string; actions: CommandAction[] }

export const COMMAND_GROUPS: CommandGroup[] = [
  {
    id: "spiderclaw",
    label: "SpiderClaw",
    summary: "Watch enrolled platforms and run scoped security checks.",
    actions: [
      { id: "spiderclaw-platforms", label: "SpiderClaw platforms", app: "grid", path: "/spiderclaw-compliance", data: "live",
        jacobSays: "See which platforms report to SpiderClaw and the receipts they have sent.",
        gate: "Viewing is open; enrolling or training requires a signed-in account. Heartbeats use the platform token." },
      { id: "spiderclaw-pentest", label: "SpiderClaw field checks", app: "grid", path: "/zeroclaw", data: "live",
        jacobSays: "Review findings from enrolled Pi nodes and send a scoped check.",
        gate: "Sending a check needs the pentest bridge key; findings are read-only." },
      { id: "spiderclaw-autoreport", label: "SpiderClaw report & POAM", app: "grid", path: "/spiderclaw-autoreport", data: "live",
        jacobSays: "Read stored SpiderClaw receipts and OTComply posture, plus an illustrative POAM walkthrough.",
        gate: "SpiderClaw receipts are read-only; OTComply posture needs a signed-in account." },
      { id: "get-spiderclaw", label: "Get SpiderClaw", app: "grid", path: "/get-spiderclaw", data: "guide",
        jacobSays: "Read how SpiderClaw is installed and what it needs.",
        gate: "Information only." },
    ],
  },
  {
    id: "compliance",
    label: "Compliance",
    summary: "Check your current compliance posture and OT controls.",
    actions: [
      { id: "compliance-console", label: "Compliance console", app: "grid", path: "/compliance", data: "live",
        jacobSays: "Read your OTComply posture as the server reports it.",
        gate: "Needs a signed-in account." },
      { id: "compliance-hub", label: "Compliance hub", app: "grid", path: "/compliance-hub", data: "guide",
        jacobSays: "Find the right compliance tool for your framework.",
        gate: "Information only." },
      { id: "ot-managed-compliance", label: "OT managed compliance", app: "grid", path: "/ot-managed-compliance", data: "guide",
        jacobSays: "See how managed OT compliance is scoped and delivered.",
        gate: "Information only." },
      { id: "ot-compliance-l2", label: "OT compliance Level 2", app: "grid", path: "/ot-compliance-l2", data: "guide",
        jacobSays: "Walk through Level 2 controls for OT networks.",
        gate: "Runs in your browser; nothing is submitted." },
      { id: "compliance-agent", label: "Compliance agent dashboard", app: "grid", path: "/bo-agent-dashboard", data: "live",
        jacobSays: "View stored SpiderClaw platform receipts and your OTComply posture.",
        gate: "SpiderClaw receipts are read-only; OTComply posture needs a signed-in account." },
    ],
  },
  {
    id: "evidence",
    label: "Evidence",
    summary: "Collect evidence, ask Jacob, and review your audit trail.",
    actions: [
      { id: "jacob-evidence", label: "Ask Jacob about evidence", app: "evidence", path: "/jacob", data: "live",
        jacobSays: "Ask me a general CMMC or FedRAMP evidence question. A person still reviews the answer.",
        gate: "Needs a signed-in account; private records are never sent with the question." },
      { id: "cmmc-l2", label: "CMMC Level 2 evidence", app: "evidence", path: "/cmmc-l2", data: "live",
        jacobSays: "Track evidence against the CMMC Level 2 practices.",
        gate: "Needs a signed-in account in the Evidence app." },
      { id: "fedramp", label: "FedRAMP evidence", app: "evidence", path: "/fedramp", data: "live",
        jacobSays: "Organise FedRAMP evidence for review.",
        gate: "Needs a signed-in account in the Evidence app." },
      { id: "evidence-workspace", label: "Evidence workspace", app: "evidence", path: "/evidence/workspace", data: "live",
        jacobSays: "Collect and organise evidence files for a project.",
        gate: "Needs a signed-in account; uploads stay with their owner." },
      { id: "audit-evidence", label: "Your audit trail", app: "qs", path: "/audit-evidence", data: "live",
        jacobSays: "Open the full audit record behind every line in the activity log.",
        gate: "Needs a signed-in account; shows your own records only." },
    ],
  },
];

/** Resolve an off-Grid action to an absolute URL on this host. */
export function externalActionHref(app: Exclude<CommandApp, "grid">, path: string): string {
  return app === "evidence" ? `/ai-governance-evidence${path}` : path;
}
