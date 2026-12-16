import { commandPrivateMeeting, type PrivateMeetingCommand } from "@workspace/api-client-react";

export const isPrivateMeeting = (id: string) => id.startsWith("private-");
export function meetingWorkspace(input = window.location.href): string {
  try {
    const value = new URL(input, window.location.origin).searchParams.get("workspace") || "";
    return /^[a-z0-9][a-z0-9-]{0,62}$/.test(value) ? value : "";
  } catch { return ""; }
}
export async function privateMeetingCommand(workspace: string, body: PrivateMeetingCommand, token: string | null) {
  if (!token || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(workspace)) {
    throw new Error("A cloud workspace sign-in and a valid workspace are required. Local accounts do not grant private access.");
  }
  try {
    return await commandPrivateMeeting(workspace, body, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new Error("Private access denied or unavailable. Check approved membership, room expiry and revocation. Guest access was not enabled.");
  }
}
