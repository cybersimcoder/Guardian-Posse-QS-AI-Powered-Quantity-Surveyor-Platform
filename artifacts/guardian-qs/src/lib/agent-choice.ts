import { useSyncExternalStore } from "react";

/** Appearance & workspace mode preference: never an account or permission bypass. */
export type AgentChoice = "jacob" | "jill" | "gp";
export const AGENT_CHOICE_KEY = "gp.agent-appearance";
const CHANGE_EVENT = "gp:agent-appearance";
let temporaryChoice: AgentChoice | null = null;
let persistenceError: string | null = null;

function parseAgentChoice(raw: string | null): AgentChoice {
  if (raw === "jill") return "jill";
  if (raw === "gp") return "gp";
  return "jacob";
}

export function getAgentChoice(): AgentChoice {
  if (temporaryChoice) return temporaryChoice;
  try {
    return parseAgentChoice(window.localStorage.getItem(AGENT_CHOICE_KEY));
  } catch {
    return "jacob";
  }
}

export function chooseAgent(agent: AgentChoice): boolean {
  let saved = false;
  temporaryChoice = agent;
  try {
    window.localStorage.setItem(AGENT_CHOICE_KEY, agent);
    temporaryChoice = null;
    persistenceError = null;
    saved = true;
  } catch {
    persistenceError = "Your browser couldn’t save this agent choice. This appearance lasts only until you reload.";
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return saved;
}

function subscribe(listener: () => void) {
  const storageChanged = (event: StorageEvent) => {
    if (event.key === AGENT_CHOICE_KEY || event.key === null) {
      temporaryChoice = null;
      persistenceError = null;
      listener();
    }
  };
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener("storage", storageChanged);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener("storage", storageChanged);
  };
}

export function useAgentChoice() {
  const agent = useSyncExternalStore(subscribe, getAgentChoice, () => "jacob" as AgentChoice);
  const error = useSyncExternalStore(subscribe, () => persistenceError, () => null);
  const name = agent === "gp" ? "GP" : agent === "jill" ? "Jill" : "Jacob";
  return { agent, name, chooseAgent, error };
}
