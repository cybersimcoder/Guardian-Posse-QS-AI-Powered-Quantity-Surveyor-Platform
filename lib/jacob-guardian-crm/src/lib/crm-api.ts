import { getGpSessionToken } from "@/lib/gp-auth";

const CRM_API_PATH = /^\/api\/crm(?:\/|$)/;
const CRM_UPLOAD_REQUEST_PATH = "/api/storage/uploads/request-url";
const CONVENTION_CONTACT_PATH = /^\/api\/convention\/(?:unlinked-summary|sync-all-contacts|trips\/[A-Za-z0-9_-]+\/(?:interactions|sync-contacts))$/;

/**
 * Authenticated transport for Guardian CRM API requests. Credentials are only
 * attached to same-origin CRM routes, convention contact routes, and the CRM's upload-URL endpoint; callers
 * must upload to the returned storage URL directly without forwarding headers.
 */
export async function crmFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input.toString(), window.location.origin);
  const isAllowedPath = CRM_API_PATH.test(url.pathname) || url.pathname === CRM_UPLOAD_REQUEST_PATH ||
    CONVENTION_CONTACT_PATH.test(url.pathname);
  if (url.origin !== window.location.origin || !isAllowedPath) {
    throw new Error("CRM credentials may only be sent to same-origin CRM API endpoints.");
  }

  const token = getGpSessionToken();
  if (!token) throw new Error("Your authenticated CRM session is not ready. Please retry after signing in.");

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...init, headers, credentials: "same-origin" });
}