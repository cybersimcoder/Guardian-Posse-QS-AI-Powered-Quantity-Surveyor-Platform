import { Link } from "wouter";
import { PageMeta } from "@/components/PageMeta";
import DefenseRecordedChecks from "./DefenseRecordedChecks";
import DefenseTestProcedure from "./DefenseTestProcedure";
import DefenseTelemetryModals from "./DefenseTelemetryModals";
import VerigateOperationalEvidenceCard from "./VerigateOperationalEvidenceCard";
import "./DefenseCase.css";

/** Retains operational validation at the legacy URL, without its scripted replay. */
export default function DefenseCase() {
  return <main id="grid-main" className="defense-case" data-testid="page-defense-case">
    <PageMeta title="Fleet Verification — Guardian Posse Grid"
      description="Inspect recorded checks, compare test-source definitions and review operational evidence. No live enforcement or production acceptance is inferred." />
    <div className="dc-shell">
      <nav className="dc-top" aria-label="Fleet verification navigation">
        <span className="dc-brand">Guardian Posse Grid / Verification</span>
        <Link href="/pi-fleet" className="dc-back">Back to Pi Fleet</Link>
      </nav>
      <header className="dc-hero">
        <div>
          <p className="dc-kicker">Operational checks and evidence</p>
          <h1>Fleet verification</h1>
          <p className="dc-lead">Inspect recorded results and the procedure behind them.
            Run or refresh only the checks you explicitly select.</p>
        </div>
        <aside className="dc-hero-note">
          <strong>Evidence has a scope.</strong>
          Source tests, retained records and live target acceptance are distinct.
          This page does not authorize active security operations.
        </aside>
      </header>
      <DefenseTelemetryModals />
      <DefenseRecordedChecks />
      <DefenseTestProcedure />
      <VerigateOperationalEvidenceCard />
    </div>
  </main>;
}
