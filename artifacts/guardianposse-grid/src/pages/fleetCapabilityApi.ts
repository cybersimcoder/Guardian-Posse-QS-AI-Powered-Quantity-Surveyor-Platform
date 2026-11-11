import type { QueryClient } from "@tanstack/react-query";
import { API_BASE } from "../lib/api";

export const PRODUCT_IDS = ["sovereign-pi", "pen-testing-pi", "spiderclaw", "pcm-cybersecurity", "ai-governor", "verigate", "nucleus"] as const;
export type ProductId = typeof PRODUCT_IDS[number];
export interface FleetCapabilityNode {
  nodeId: string;
  label: string;
  role: string;
  productIds: ProductId[];
  revision: number;
  updatedAt: string;
  retired: boolean;
}
export interface FleetCapabilityChange {
  nodeId: string;
  revision: number;
  previousProductIds: ProductId[];
  productIds: ProductId[];
  action: string;
  changedAt: string;
  actorSubject?: string;
}
export interface FleetCapabilityCatalogEntry {
  id: ProductId;
  label: string;
  controlBoundary: string;
}
export interface FleetCapabilities {
  capturedAt: string;
  nodes: FleetCapabilityNode[];
  changes: FleetCapabilityChange[];
  historyTruncated?: boolean;
  catalog: FleetCapabilityCatalogEntry[];
}
export type CapabilityDraft = Pick<FleetCapabilityNode, "label" | "role" | "productIds" | "retired"> & { expectedRevision: number };

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const date = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
export const validNodeId = (value: string) => /^[A-Za-z0-9._:-]{2,128}$/.test(value);
const products = (value: unknown): value is ProductId[] =>
  Array.isArray(value) && value.every(id => typeof id === "string" && PRODUCT_IDS.includes(id as ProductId))
  && new Set(value).size === value.length;
const revision = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const node = (value: unknown): value is FleetCapabilityNode => object(value)
  && typeof value.nodeId === "string" && validNodeId(value.nodeId)
  && typeof value.label === "string" && value.label.trim().length > 0 && value.label.length <= 160
  && typeof value.role === "string" && value.role.trim().length > 0 && value.role.length <= 100
  && products(value.productIds) && revision(value.revision) && date(value.updatedAt) && typeof value.retired === "boolean";

/** A partially deployed or malformed contract is an error, never an empty governance board. */
export function parseFleetCapabilities(value: unknown): FleetCapabilities {
  if (!object(value) || !date(value.capturedAt) || !Array.isArray(value.nodes)
    || (value.historyTruncated !== undefined && typeof value.historyTruncated !== "boolean")
    || !value.nodes.every(node) || new Set(value.nodes.map((entry: FleetCapabilityNode) => entry.nodeId)).size !== value.nodes.length
    || !Array.isArray(value.changes) || !value.changes.every((entry: unknown) => object(entry)
      && typeof entry.nodeId === "string" && validNodeId(entry.nodeId)
      && revision(entry.revision) && products(entry.previousProductIds) && products(entry.productIds)
      && typeof entry.action === "string" && entry.action.length > 0 && date(entry.changedAt)
      && (entry.actorSubject === undefined || typeof entry.actorSubject === "string"))
    || !Array.isArray(value.catalog) || !value.catalog.every((entry: unknown) => object(entry)
      && typeof entry.id === "string" && PRODUCT_IDS.includes(entry.id as ProductId)
      && typeof entry.label === "string" && entry.label.trim().length > 0
      && typeof entry.controlBoundary === "string" && entry.controlBoundary.trim().length > 0)
    || new Set(value.catalog.map((entry: FleetCapabilityCatalogEntry) => entry.id)).size !== value.catalog.length
    || value.catalog.length !== PRODUCT_IDS.length
    || !PRODUCT_IDS.every(id => (value.catalog as FleetCapabilityCatalogEntry[]).some(entry => entry.id === id))) {
    throw new Error("Invalid fleet capability response");
  }
  return value as unknown as FleetCapabilities;
}

export const fleetCapabilityQueryKey = (owner: string) => ["fleet-capabilities-mine", owner] as const;
export function clearOtherFleetCapabilityOwners(client: QueryClient, owner: string | null): void {
  client.removeQueries({ predicate: query => query.queryKey[0] === "fleet-capabilities-mine" && (!owner || query.queryKey[1] !== owner) });
}

export async function fetchFleetCapabilities(getToken: () => Promise<string | null>): Promise<FleetCapabilities> {
  const token = await getToken();
  if (!token) throw new Error("Sign in to read fleet capabilities");
  const response = await fetch(`${API_BASE}telemetry/fleet-capabilities/mine`, {
    credentials: "include", headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Fleet capabilities unavailable (HTTP ${response.status})`);
  return parseFleetCapabilities(await response.json());
}

export class FleetRevisionConflict extends Error {
  constructor() { super("Revision conflict. The latest configuration has been fetched; review it before saving again."); }
}

export async function putFleetCapability(nodeId: string, draft: CapabilityDraft, getToken: () => Promise<string | null>): Promise<FleetCapabilityNode> {
  if (!validNodeId(nodeId) || !node({ ...draft, nodeId, revision: draft.expectedRevision, updatedAt: new Date().toISOString() }))
    throw new Error("Enter a valid node ID, label, role, products, and revision");
  const token = await getToken();
  if (!token) throw new Error("Sign in to change fleet capabilities");
  const response = await fetch(`${API_BASE}telemetry/fleet-capabilities/mine/${encodeURIComponent(nodeId)}`, {
    method: "PUT", credentials: "include",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });
  if (response.status === 409 || response.status === 412) throw new FleetRevisionConflict();
  if (!response.ok) throw new Error(`Configuration not saved (HTTP ${response.status})`);
  const body: unknown = await response.json();
  if (!object(body) || !node(body.node) || body.node.nodeId !== nodeId) throw new Error("Invalid fleet capability write response");
  return body.node;
}