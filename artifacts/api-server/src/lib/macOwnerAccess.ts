import protocol from "./macOwnerProtocol.cjs";
import { localOperatorRuntimeEnabled } from "./localOperatorAccess.js";

export function validMacOwnerClaims(p: Record<string, unknown>): boolean {
  if (!localOperatorRuntimeEnabled() || p.source !== "platform" || p.macOwner !== true ||
    p.localOperator !== undefined || p.scope !== "installation-owner" ||
    p.identityKind !== "authenticated-local-owner" ||
    p.isAdmin !== true || p.purpose !== undefined || p.action !== undefined ||
    !["admin", "superAdmin"].includes(String(p.role))) return false;
  try {
    const pin = protocol.readPin();
    return p.sub === pin.ownerUserId && p.installationId === pin.installationId &&
      p.ownerKeyId === pin.keyId && typeof p.email === "string" && typeof p.name === "string";
  } catch { return false; }
}

export { protocol as macOwnerProtocol };
