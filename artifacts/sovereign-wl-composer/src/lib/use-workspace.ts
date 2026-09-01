import { useState, useEffect, useCallback } from 'react';
import { WorkspaceConfig, DEFAULT_WORKSPACE_CONFIG } from './data';

const STORAGE_KEY = 'sovereign_wl_workspace_config';

export function useWorkspaceStore() {
  const [config, setConfig] = useState<WorkspaceConfig>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed to parse stored workspace config', e);
    }
    return DEFAULT_WORKSPACE_CONFIG;
  });

  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setIsLoaded(true);
  }, []);

  const updateConfig = useCallback((updates: Partial<WorkspaceConfig>) => {
    setConfig(prev => {
      const next = { ...prev, ...updates, updatedAt: new Date().toISOString() };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleModule = useCallback((moduleId: string, enabled: boolean) => {
    setConfig(prev => {
      const current = new Set(prev.enabledModuleIds);
      if (enabled) {
        current.add(moduleId);
      } else {
        current.delete(moduleId);
      }
      const next = { 
        ...prev, 
        enabledModuleIds: Array.from(current),
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleAutomation = useCallback((automationId: string, enabled: boolean) => {
    setConfig(prev => {
      const current = new Set(prev.enabledAutomationIds);
      if (enabled) {
        current.add(automationId);
      } else {
        current.delete(automationId);
      }
      const next = { 
        ...prev, 
        enabledAutomationIds: Array.from(current),
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const setAutomationMode = useCallback((automationId: string, mode: 'available' | 'planned' | 'dry-run') => {
    setConfig(prev => {
      const next = {
        ...prev,
        automationModes: {
          ...prev.automationModes,
          [automationId]: mode
        },
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return {
    config,
    isLoaded,
    updateConfig,
    toggleModule,
    toggleAutomation,
    setAutomationMode
  };
}
