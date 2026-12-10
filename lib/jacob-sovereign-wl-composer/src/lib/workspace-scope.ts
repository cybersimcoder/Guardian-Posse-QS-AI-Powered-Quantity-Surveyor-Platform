import { DEFAULT_WORKSPACE_CONFIG, type WorkspaceConfig } from './data';

/**
 * Local PREVIEW configuration, scoped by signed-in owner and preview workspace slug.
 * The slug here only selects a local preview profile. It does not activate,
 * authenticate or authorize any real customer workspace (see /customer-access).
 * The legacy browser-global keys are intentionally never read or imported.
 */
export type KV = Pick<Storage, 'getItem' | 'setItem'>;

const PREFIX = 'sovereign_wl_preview_v3';
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export const ownerId = (userId: string | null | undefined) => (userId ? `u:${userId}` : 'anon');
export const activeKey = (owner: string) => `${PREFIX}:active:${owner}`;
export const configKey = (owner: string, slug: string) => `${PREFIX}:config:${owner}:${slug}`;
export const validSlug = (slug: unknown): slug is string => typeof slug === 'string' && SLUG.test(slug);

export function defaultConfig(): WorkspaceConfig {
  return { ...DEFAULT_WORKSPACE_CONFIG, updatedAt: new Date().toISOString() };
}

function readConfig(storage: KV, owner: string, slug: string): WorkspaceConfig | null {
  try {
    const raw = storage.getItem(configKey(owner, slug));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return { ...DEFAULT_WORKSPACE_CONFIG, ...parsed, workspaceSlug: slug };
  } catch { return null; }
}

export function loadWorkspace(storage: KV, owner: string): WorkspaceConfig {
  try {
    const slug = storage.getItem(activeKey(owner));
    if (validSlug(slug)) { const found = readConfig(storage, owner, slug); if (found) return found; }
  } catch { /* storage unavailable */ }
  return defaultConfig();
}

export function saveWorkspace(storage: KV, owner: string, config: WorkspaceConfig): void {
  if (!validSlug(config.workspaceSlug)) return; // in-progress slug stays in memory only
  try {
    storage.setItem(configKey(owner, config.workspaceSlug), JSON.stringify(config));
    storage.setItem(activeKey(owner), config.workspaceSlug);
  } catch { /* quota or privacy mode */ }
}

/** Apply an edit. Changing the slug switches profiles; module/automation selections never travel between slugs. */
export function applyUpdate(storage: KV, owner: string, prev: WorkspaceConfig, updates: Partial<WorkspaceConfig>): WorkspaceConfig {
  const now = new Date().toISOString();
  let next: WorkspaceConfig = { ...prev, ...updates, updatedAt: now };
  if (updates.workspaceSlug !== undefined && updates.workspaceSlug !== prev.workspaceSlug) {
    const stored = validSlug(updates.workspaceSlug) ? readConfig(storage, owner, updates.workspaceSlug) : null;
    next = stored ?? {
      ...next,
      enabledModuleIds: [...DEFAULT_WORKSPACE_CONFIG.enabledModuleIds],
      enabledAutomationIds: [...DEFAULT_WORKSPACE_CONFIG.enabledAutomationIds],
      automationModes: { ...DEFAULT_WORKSPACE_CONFIG.automationModes },
    };
  }
  saveWorkspace(storage, owner, next);
  return next;
}
