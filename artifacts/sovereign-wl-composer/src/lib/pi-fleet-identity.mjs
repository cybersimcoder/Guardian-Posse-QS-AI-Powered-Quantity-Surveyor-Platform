// Platform-local auth is carried by gp_token. This decoded claim is ONLY a
// presentation/cache key; the API still authenticates and scopes every request.
export function platformSubject(token) {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.source === 'platform' && typeof payload.sub === 'string' && payload.sub
      ? `platform:${payload.sub}`
      : null;
  } catch {
    return null;
  }
}

export function sameFleetIdentity(requestIdentity, currentIdentity) {
  return Boolean(requestIdentity?.subject && requestIdentity.token &&
    requestIdentity.subject === currentIdentity?.subject &&
    requestIdentity.token === currentIdentity.token);
}