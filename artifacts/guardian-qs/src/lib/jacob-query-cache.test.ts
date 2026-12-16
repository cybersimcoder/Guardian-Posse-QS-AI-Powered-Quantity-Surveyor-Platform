import { describe, it, expect } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { admitJacobQueryClient, clearJacobModuleCaches } from "./jacob-query-cache";

describe("Jacob module cache custody", () => {
  it("rejects a preexisting cache with no verified actor binding", () => {
    const client = new QueryClient();
    client.setQueryData(["records"], ["unbound"]);
    admitJacobQueryClient(client, "actor-a");
    expect(client.getQueryData(["records"])).toBeUndefined();
  });
  it("preserves a cache for its exact actor and discards it before another actor can reuse it", () => {
    const client = new QueryClient();
    admitJacobQueryClient(client, "actor-a:session-1");
    client.setQueryData(["records"], ["private-a"]);
    admitJacobQueryClient(client, "actor-a:session-1");
    expect(client.getQueryData(["records"])).toEqual(["private-a"]);
    admitJacobQueryClient(client, "actor-b:session-1");
    expect(client.getQueryData(["records"])).toBeUndefined();
  });
  it("clears clients retained by modules which are no longer mounted", () => {
    const first = new QueryClient(), second = new QueryClient();
    admitJacobQueryClient(first, "actor-a");
    admitJacobQueryClient(second, "actor-a");
    first.setQueryData(["first"], ["private"]);
    second.setQueryData(["second"], ["private"]);
    clearJacobModuleCaches();
    expect(first.getQueryData(["first"])).toBeUndefined();
    expect(second.getQueryData(["second"])).toBeUndefined();
  });
  it("cancels old work instead of allowing it to repopulate a new actor's cache", async () => {
    const client = new QueryClient();
    admitJacobQueryClient(client, "actor-a");
    let aborted = false;
    const pending = client.fetchQuery({ queryKey: ["pending"], queryFn: ({ signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => { aborted = true; reject(new Error("cancelled")); });
    }) }).catch(() => undefined);
    admitJacobQueryClient(client, "actor-b");
    await pending;
    expect(aborted).toBe(true);
    expect(client.getQueryData(["pending"])).toBeUndefined();
  });
});
