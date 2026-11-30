import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildExportHtml, filterUnselectedVaultCandidates } from "./CandidatePack";

describe("Candidate Pack Resume Vault selection", () => {
  it("exports a scout-only pack as safe multiline text", () => {
    const html = buildExportHtml({ id: 1, name: '<img src=x onerror="bad()">',
      role_title: "Engineer", client_company: null, description: "Client notes\nSCOUT SNAPSHOT — Saved\n<script>bad()</script>",
      status: "draft", members: [], created_at: "", updated_at: "" }, false);
    expect(html).toContain("SCOUT SNAPSHOT — Saved");
    expect(html).toContain("white-space:pre-wrap");
    expect(html).not.toContain('<img src=x onerror="bad()">');
    expect(html).not.toContain("<script>bad()</script>");
    expect(html).toContain("&lt;script&gt;bad()");
  });
  it("filters an already selected resume by resume_id even when its contact_id is null", () => {
    const candidates = [
      {
        resume_id: 81,
        contact_id: null,
        filename: "candidate-a.pdf",
        candidate_name: "Candidate A",
        candidate_title: null,
        candidate_company: null,
        candidate_email: null,
        candidate_linkedin: null,
        created_at: "2026-01-01T00:00:00.000Z",
      },
      {
        resume_id: 82,
        contact_id: null,
        filename: "candidate-b.pdf",
        candidate_name: "Candidate B",
        candidate_title: null,
        candidate_company: null,
        candidate_email: null,
        candidate_linkedin: null,
        created_at: "2026-01-02T00:00:00.000Z",
      },
    ];
    const members = [
      { resume_id: 81, contact_id: null },
      { resume_id: null, contact_id: null }, // pre-migration membership remains valid
    ];

    expect(filterUnselectedVaultCandidates(candidates, members).map(candidate => candidate.resume_id)).toEqual([82]);
  });

  it("keeps the existing pipeline source available alongside the vault selector", () => {
    const source = readFileSync(resolve(process.cwd(), "src/pages/app/CandidatePack.tsx"), "utf8");
    expect(source).toContain('selectionSource === "pipeline"');
    expect(source).toContain('fetch(`${API_BASE}/api/recruiting/pipeline`');
    expect(source).toContain("addPipelineCandidate(row)");
  });

  it("paginates and searches the complete Resume Vault without presenting scout fit as pack BEM/FIT", () => {
    const source = readFileSync(resolve(process.cwd(), "src/pages/app/CandidatePack.tsx"), "utf8");
    expect(source).toContain('new URLSearchParams({ page: String(page), pageSize: "50" })');
    expect(source).toContain('params.set("search", search.trim())');
    expect(source).toContain("vaultHasMore");
    expect(source).toContain(">Previous</button>");
    expect(source).toContain(">Next</button>");
    expect(source).not.toContain("fit_score");
    expect(source).not.toContain("FIT {candidate.");
  });
});