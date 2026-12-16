import { randomBytes, randomUUID, createHash } from "node:crypto";
import { pool } from "@workspace/db";

export type MeetingActor = { clerkUserId: string; email: string };
export type MeetingMember = MeetingActor & { memberId: number; role: string };
type PrivateRoom = {
  id: string; workspace: string; owner: string; members: MeetingMember[];
  expiresAt: number; revoked: boolean;
};
type Ticket = { room: string; actor: string; expiresAt: number };
export class MeetingAccessError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const deny = (): never => { throw new MeetingAccessError(403, "private_meeting_access_denied"); };
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const isPrivateMeeting = (id: string) => id.startsWith("private-");
async function bounded<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Membership verification deadline")), 2_000);
    })]);
  } finally { clearTimeout(timer); }
}

/** Process-local, bounded leases. Restart loses ALL rooms/tickets (denial, never
 * guest fallback). Do not distribute signaling across replicas without a shared
 * atomic admission store. No bearer credentials or meeting contents are logged.
 */
export class PrivateMeetings {
  private rooms = new Map<string, PrivateRoom>();
  private tickets = new Map<string, Ticket>();
  private listeners = new Set<(room: string) => void>();
  constructor(
    private directory: (workspace: string) => Promise<MeetingMember[]> = workspaceMembers,
    private now = Date.now,
  ) {}
  onEnd(fn: (room: string) => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private end(room: PrivateRoom) {
    room.revoked = true;
    for (const [key, ticket] of this.tickets) if (ticket.room === room.id) this.tickets.delete(key);
    for (const fn of this.listeners) fn(room.id);
  }
  private sweep() {
    for (const [id, r] of this.rooms) if (r.revoked || r.expiresAt <= this.now()) {
      this.end(r); this.rooms.delete(id);
    }
    for (const [key, t] of this.tickets) if (t.expiresAt <= this.now()) this.tickets.delete(key);
  }
  async members(workspace: string, actor: MeetingActor) {
    const members = await bounded(this.directory(workspace));
    if (!members.some(m => m.clerkUserId === actor.clerkUserId && m.email === actor.email)) deny();
    return members;
  }
  async create(workspace: string, actor: MeetingActor, peerMemberId: number) {
    this.sweep();
    const members = await this.members(workspace, actor);
    const owner = members.find(m => m.clerkUserId === actor.clerkUserId && m.email === actor.email)!;
    const peer = members.find(m => m.memberId === peerMemberId && m.clerkUserId !== owner.clerkUserId);
    if (!peer || owner.role === "viewer") throw new MeetingAccessError(403, "private_meeting_access_denied");
    if (this.rooms.size >= 128) throw new MeetingAccessError(429, "private_room_limit");
    const room: PrivateRoom = { id: `private-${randomUUID()}`, workspace, owner: owner.clerkUserId,
      members: [owner, peer], expiresAt: this.now() + 30 * 60_000, revoked: false };
    this.rooms.set(room.id, room);
    return this.describe(room, actor.clerkUserId);
  }
  private describe(room: PrivateRoom, actor: string) {
    return { roomId: room.id, workspace: room.workspace, expiresAt: room.expiresAt,
      canRevoke: room.owner === actor, cuiAllowed: false as const,
      participants: room.members.map(m => ({ memberId: m.memberId, email: m.email })) };
  }
  async valid(roomId: string): Promise<boolean> {
    const room = this.rooms.get(roomId);
    if (!room || room.revoked) return false;
    try {
      const members = await bounded(this.directory(room.workspace));
      if (room.revoked || room.expiresAt <= this.now() || !room.members.every(old =>
        members.some(m => m.memberId === old.memberId && m.clerkUserId === old.clerkUserId && m.email === old.email))) {
        this.end(room); return false;
      }
      return true;
    } catch { this.end(room); return false; }
  }
  async inspect(workspace: string, id: string, actor: MeetingActor) {
    const room = this.rooms.get(id);
    if (!room || room.workspace !== workspace || !room.members.some(m =>
      m.clerkUserId === actor.clerkUserId && m.email === actor.email)) deny();
    if (!await this.valid(id)) deny();
    return this.describe(room!, actor.clerkUserId);
  }
  async issue(workspace: string, id: string, actor: MeetingActor) {
    await this.inspect(workspace, id, actor);
    this.sweep();
    if (this.tickets.size >= 512) throw new MeetingAccessError(429, "private_ticket_limit");
    const ticket = randomBytes(32).toString("base64url"), expiresAt = this.now() + 30_000;
    this.tickets.set(hash(ticket), { room: id, actor: actor.clerkUserId, expiresAt });
    return { ticket, expiresAt };
  }
  async consume(id: string, ticket: string): Promise<string | null> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(ticket)) return null;
    const key = hash(ticket), lease = this.tickets.get(key);
    // Delete synchronously before awaiting membership: concurrent replay loses.
    this.tickets.delete(key);
    if (!lease || lease.room !== id || lease.expiresAt <= this.now() || !await this.valid(id)) return null;
    return lease.actor;
  }
  async revoke(workspace: string, id: string, actor: MeetingActor) {
    await this.inspect(workspace, id, actor);
    const room = this.rooms.get(id)!;
    if (room.owner !== actor.clerkUserId) deny();
    this.end(room);
    return { revoked: true };
  }
}

async function workspaceMembers(workspace: string): Promise<MeetingMember[]> {
  const { rows } = await pool.query(`SELECT m.id AS "memberId", m.clerk_user_id AS "clerkUserId",
    LOWER(m.email) AS email, m.role FROM white_label_workspace_members m
    JOIN white_label_partners p ON p.slug=m.partner_slug
    WHERE m.partner_slug=$1 AND m.status='active' AND m.clerk_user_id IS NOT NULL
      AND m.email IS NOT NULL AND p.status IN ('active','onboarding')`, [workspace]);
  return rows;
}
export const privateMeetings = new PrivateMeetings();
