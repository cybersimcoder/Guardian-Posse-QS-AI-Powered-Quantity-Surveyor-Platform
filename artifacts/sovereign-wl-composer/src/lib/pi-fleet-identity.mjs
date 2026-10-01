// These decoded, server-issued claims are ONLY presentation/cache keys. The
// API still authenticates and resolves owner scope for every request.
export function fleetIdentitySubject(token) {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (payload.source === 'platform' && typeof payload.sub === 'string' && payload.sub) {
      return `platform:${payload.sub}`;
    }
    if (payload.source === 'clerk' && typeof payload.clerkUserId === 'string' &&
        /^user_[A-Za-z0-9_-]+$/.test(payload.clerkUserId)) {
      return `clerk:${payload.clerkUserId}`;
    }
    return null;
  } catch {
    return null;
  }
}

export function sameFleetIdentity(requestIdentity, currentIdentity) {
  return Boolean(requestIdentity?.subject && requestIdentity.token &&
    requestIdentity.subject === currentIdentity?.subject &&
    requestIdentity.token === currentIdentity.token);
}