import { useState, useEffect, useCallback } from 'react';
import { WorkspaceConfig, DEFAULT_WORKSPACE_CONFIG } from './data';

const STORAGE_KEY = 'sovereign_wl_workspace_config_v2';
const LEGACY_STORAGE_KEY = 'sovereign_wl_workspace_config';

function loadWorkspaceConfig(): WorkspaceConfig {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return { ...DEFAULT_WORKSPACE_CONFIG, ...JSON.parse(stored) };
    }

    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as Partial<WorkspaceConfig>;
      const migrated = {
        ...DEFAULT_WORKSPACE_CONFIG,
        ...parsed,
        organizationName:
          parsed.organizationName === 'Acme Corporation'
            ? DEFAULT_WORKSPACE_CONFIG.organizationName
            : parsed.organizationName ?? DEFAULT_WORKSPACE_CONFIG.organizationName,
        workspaceSlug:
          parsed.workspaceSlug === 'acme-corp'
            ? DEFAULT_WORKSPACE_CONFIG.workspaceSlug
            : parsed.workspaceSlug ?? DEFAULT_WORKSPACE_CONFIG.workspaceSlug,
        tagline:
          parsed.tagline === 'Secure Operations Command'
            ? DEFAULT_WORKSPACE_CONFIG.tagline
            : parsed.tagline ?? DEFAULT_WORKSPACE_CONFIG.tagline,
        logoText:
          parsed.logoText === 'ACME'
            ? DEFAULT_WORKSPACE_CONFIG.logoText
            : parsed.logoText ?? DEFAULT_WORKSPACE_CONFIG.logoText,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch (error) {
    console.warn('Failed to parse stored workspace config', error);
  }

  return DEFAULT_WORKSPACE_CONFIG;
}

export function useWorkspaceStore() {
  const [config, setConfig] = useState<WorkspaceConfig>(() => {
    return loadWorkspaceConfig();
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
