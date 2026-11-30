import { useState, useEffect, useCallback } from "react";
import { MarsameSurvey, MarsameItem, MarsameMeasurement, MarsameNcr } from "./logic";
import { z } from "zod";

export interface MarsameStoreData {
  surveys: MarsameSurvey[];
  items: MarsameItem[];
  measurements: MarsameMeasurement[];
  ncrs: MarsameNcr[];
}

const STORE_KEY = "kojie_marsame_offline_v1";

const storeSchema = z.object({
  surveys: z.array(z.object({ id: z.string(), surveyName: z.string(), regulatoryFramework: z.string() }).passthrough()),
  items: z.array(z.object({ id: z.string(), surveyId: z.string(), itemName: z.string() }).passthrough()),
  measurements: z.array(z.object({ id: z.string(), itemId: z.string(), value: z.number(), netValue: z.number() }).passthrough()),
  ncrs: z.array(z.object({ id: z.string(), itemId: z.string(), measurementId: z.string(), status: z.string() }).passthrough()),
});

export function validateStoreData(value: unknown): MarsameStoreData {
  const parsed = storeSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid MARSAME backup: ${parsed.error.issues[0]?.message ?? "schema mismatch"}`);
  }
  return parsed.data as unknown as MarsameStoreData;
}

function getInitialData(): MarsameStoreData {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      return validateStoreData(JSON.parse(raw));
    }
  } catch (e) {
    console.error("Failed to load MARSAME store data", e);
  }
  return { surveys: [], items: [], measurements: [], ncrs: [] };
}

export function useMarsameStore() {
  const [data, setData] = useState<MarsameStoreData>(getInitialData);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      setPersistenceError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown storage error";
      setPersistenceError(`Local save failed: ${message}. Export a JSON backup before leaving this page.`);
    }
  }, [data]);

  const addSurvey = useCallback((survey: Omit<MarsameSurvey, "id" | "createdAt" | "updatedAt">) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const newSurvey: MarsameSurvey = { ...survey, id, createdAt: now, updatedAt: now };
    setData((prev) => ({ ...prev, surveys: [...prev.surveys, newSurvey] }));
    return newSurvey;
  }, []);

  const updateSurvey = useCallback((id: string, updates: Partial<Omit<MarsameSurvey, "id" | "createdAt" | "updatedAt">>) => {
    setData((prev) => ({
      ...prev,
      surveys: prev.surveys.map(s => s.id === id ? { ...s, ...updates, updatedAt: new Date().toISOString() } : s),
    }));
  }, []);

  const deleteSurvey = useCallback((id: string) => {
    setData((prev) => ({
      surveys: prev.surveys.filter(s => s.id !== id),
      items: prev.items.filter(i => i.surveyId !== id),
      // we could cascade delete items' measurements and ncrs here
      measurements: prev.measurements.filter(m => !prev.items.some(i => i.surveyId === id && i.id === m.itemId)),
      ncrs: prev.ncrs.filter(n => !prev.items.some(i => i.surveyId === id && i.id === n.itemId)),
    }));
  }, []);

  const addItem = useCallback((item: Omit<MarsameItem, "id" | "createdAt" | "updatedAt" | "releaseStatus">) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const newItem: MarsameItem = { ...item, id, releaseStatus: "pending", createdAt: now, updatedAt: now };
    setData((prev) => ({ ...prev, items: [...prev.items, newItem] }));
    return newItem;
  }, []);

  const updateItem = useCallback((id: string, updates: Partial<Omit<MarsameItem, "id" | "createdAt" | "updatedAt">>) => {
    setData((prev) => ({
      ...prev,
      items: prev.items.map(i => i.id === id ? { ...i, ...updates, updatedAt: new Date().toISOString() } : i),
    }));
  }, []);

  const deleteItem = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      items: prev.items.filter(i => i.id !== id),
      measurements: prev.measurements.filter(m => m.itemId !== id),
      ncrs: prev.ncrs.filter(n => n.itemId !== id),
    }));
  }, []);

  const addMeasurement = useCallback((meas: Omit<MarsameMeasurement, "id">) => {
    const id = crypto.randomUUID();
    const newMeas: MarsameMeasurement = { ...meas, id };
    setData((prev) => ({ ...prev, measurements: [...prev.measurements, newMeas] }));
    return newMeas;
  }, []);

  const deleteMeasurement = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      measurements: prev.measurements.filter(m => m.id !== id),
      ncrs: prev.ncrs.filter(n => n.measurementId !== id),
    }));
  }, []);

  const addNcr = useCallback((ncr: Omit<MarsameNcr, "id" | "createdAt">) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const newNcr: MarsameNcr = { ...ncr, id, createdAt: now };
    setData((prev) => ({ ...prev, ncrs: [...prev.ncrs, newNcr] }));
    return newNcr;
  }, []);

  const updateNcr = useCallback((id: string, updates: Partial<Omit<MarsameNcr, "id" | "createdAt">>) => {
    setData((prev) => ({
      ...prev,
      ncrs: prev.ncrs.map(n => n.id === id ? { ...n, ...updates } : n),
    }));
  }, []);

  const resetStore = useCallback(() => {
    setData({ surveys: [], items: [], measurements: [], ncrs: [] });
  }, []);

  const importData = useCallback((newData: unknown) => {
    setData(validateStoreData(newData));
  }, []);

  return {
    data,
    persistenceError,
    addSurvey, updateSurvey, deleteSurvey,
    addItem, updateItem, deleteItem,
    addMeasurement, deleteMeasurement,
    addNcr, updateNcr,
    resetStore, importData,
  };
}
