/**
 * Machine events authenticate in nucleus-field.ts, not through a browser
 * session. Keep the canonical paths and the two legacy aliases exact.
 * This only skips Clerk decoration; it never admits a signed event itself.
 */
export function isNucleusFieldSignedPost(method: string, url: string): boolean {
  return method === "POST" &&
    /^\/(?:api|api-server\/api)\/(?:nucleus|neurpac)\/field\/(?:heartbeat|receipt)$/
      .test(url.split("?")[0]!);
}
