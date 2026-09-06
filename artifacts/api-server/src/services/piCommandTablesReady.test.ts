import { beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.hoisted(() => vi.fn());
vi.mock("@workspace/db", () => ({ db:{ execute } }));
vi.mock("drizzle-orm", () => ({
  sql:(strings:TemplateStringsArray,...values:unknown[]) => ({ strings,values,toString:()=>strings.join("?") }),
}));

describe("Pi command table readiness", () => {
  beforeEach(() => execute.mockReset().mockResolvedValue({rows:[]}));

  it("creates base tables before additive scope migration and is process-idempotent", async () => {
    vi.resetModules();
    const { ensurePiCommandTablesReady } = await import("./piCommandTablesReady.js");
    await ensurePiCommandTablesReady();
    const firstCount=execute.mock.calls.length;
    await ensurePiCommandTablesReady();
    expect(execute).toHaveBeenCalledTimes(firstCount);
    const ddl=execute.mock.calls.map(([q]) => q.strings.join("?"));
    const nodes=ddl.findIndex(x=>x.includes("CREATE TABLE IF NOT EXISTS fpe_pi_nodes"));
    const commands=ddl.findIndex(x=>x.includes("CREATE TABLE IF NOT EXISTS fpe_pi_commands"));
    const scope=ddl.findIndex(x=>x.includes("ADD COLUMN IF NOT EXISTS project_id"));
    expect(nodes).toBe(0);
    expect(commands).toBeGreaterThan(nodes);
    expect(scope).toBeGreaterThan(commands);
    expect(ddl.join("\n")).toContain("ON DELETE SET NULL");
    expect(ddl.join("\n")).not.toMatch(/UPDATE\s+fpe_pi_nodes/i);
  });

  it("allows retry after a readiness failure and logs diagnostic code/cause", async () => {
    vi.resetModules();
    const log=vi.spyOn(console,"error").mockImplementation(()=>{});
    execute.mockRejectedValueOnce(Object.assign(new Error("missing dependency"),{code:"42P01"}));
    const { ensurePiCommandTablesReady } = await import("./piCommandTablesReady.js");
    await expect(ensurePiCommandTablesReady()).rejects.toThrow("missing dependency");
    execute.mockResolvedValue({rows:[]});
    await expect(ensurePiCommandTablesReady()).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith("[pi-command-tables] readiness failed",expect.objectContaining({code:"42P01",cause:"missing dependency"}));
  });
});