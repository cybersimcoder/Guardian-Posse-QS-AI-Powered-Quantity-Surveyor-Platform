export type WorkspaceSection = "reviews" | "email";

/** Old Inbox query context (tab, scoutId, messageId, ...) is preserved verbatim; only `section=email` is added. */
export function legacyInboxToReviews(search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  params.set("section", "email");
  return `/app/reviews?${params.toString()}`;
}

/** Explicit `section` wins; Inbox-only context implies the email section; otherwise Draft Reviews. */
export function parseSection(search: string): WorkspaceSection {
  const params = new URLSearchParams(search);
  const explicit = params.get("section");
  if (explicit === "email" || explicit === "reviews") return explicit;
  if (params.has("draft")) return "reviews";
  if (params.has("scoutId") || params.has("messageId") || params.has("tab")) return "email";
  return "reviews";
}
