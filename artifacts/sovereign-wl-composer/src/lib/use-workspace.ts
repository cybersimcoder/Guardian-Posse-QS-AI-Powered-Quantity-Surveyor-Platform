import { useState, useEffect, useCallback } from 'react';
import type { WorkspaceConfig } from './data';
import { useCustomerSession } from './customer-api';
import { applyUpdate, loadWorkspace, ownerId } from './workspace-scope';

const CHANGE_EVENT = 'gp-wl-preview-changed';
const store = () => (typeof localStorage === 'undefined' ? null : localStorage);
const memory = { getItem: () => null, setItem: () => undefined };

/** Local preview store scoped to the signed-in owner and the preview workspace slug. */
export function useWorkspaceStore() {
  const session = useCustomerSession();
  const owner = ownerId(session.userId);
  const [state, setState] = useState(() => ({ owner, config: loadWorkspace(store() ?? memory, owner) }));
  const [mounted, setMounted] = useState(false);
  let current = state;
  if (state.owner !== owner) { current = { owner, config: loadWorkspace(store() ?? memory, owner) }; setState(current); }

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    const reload = (e?: Event) => {
      const detail = (e as CustomEvent<string> | undefined)?.detail;
      if (detail && detail !== owner) return;
      setState({ owner, config: loadWorkspace(store() ?? memory, owner) });
    };
    window.addEventListener(CHANGE_EVENT, reload);
    window.addEventListener('storage', reload);
    return () => { window.removeEventListener(CHANGE_EVENT, reload); window.removeEventListener('storage', reload); };
  }, [owner]);

  const updateConfig = useCallback((updates: Partial<WorkspaceConfig>) => {
    setState(prev => {
      if (prev.owner !== owner) return prev;
      const config = applyUpdate(store() ?? memory, owner, prev.config, updates);
      queueMicrotask(() => window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: owner })));
      return { owner, config };
    });
  }, [owner]);

  const toggleModule = useCallback((moduleId: string, enabled: boolean) => {
    setState(prev => {
      if (prev.owner !== owner) return prev;
      const set = new Set(prev.config.enabledModuleIds);
      if (enabled) set.add(moduleId); else set.delete(moduleId);
      const config = applyUpdate(store() ?? memory, owner, prev.config, { enabledModuleIds: Array.from(set) });
      queueMicrotask(() => window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: owner })));
      return { owner, config };
    });
  }, [owner]);

  const toggleAutomation = useCallback((automationId: string, enabled: boolean) => {
    setState(prev => {
      if (prev.owner !== owner) return prev;
      const set = new Set(prev.config.enabledAutomationIds);
      if (enabled) set.add(automationId); else set.delete(automationId);
      const config = applyUpdate(store() ?? memory, owner, prev.config, { enabledAutomationIds: Array.from(set) });
      queueMicrotask(() => window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: owner })));
      return { owner, config };
    });
  }, [owner]);

  const setAutomationMode = useCallback((automationId: string, mode: 'available' | 'planned' | 'dry-run') => {
    setState(prev => {
      if (prev.owner !== owner) return prev;
      const config = applyUpdate(store() ?? memory, owner, prev.config, { automationModes: { ...prev.config.automationModes, [automationId]: mode } });
      queueMicrotask(() => window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: owner })));
      return { owner, config };
    });
  }, [owner]);

  return { config: current.config, isLoaded: mounted && session.isLoaded, updateConfig, toggleModule, toggleAutomation, setAutomationMode };
}
