import { PROJECT_PATH, MARSSIM_SCOPE_NOTE } from "./brandBaseline";
import { Trefoil } from "./Trefoil";

/** Project-first explainer. Render inside a `.gp-nuclear-brand` scope. */
export function ProjectPath({
  hrefs = {}, resolve = (h: string) => h, heading = "How a project moves through Guardian Posse", showScopeNote = true, onIntake,
}: {
  /** Called on the intake link, e.g. QS rememberStartProjectIntent to survive sign-in. */
  onIntake?: () => void;
  hrefs?: Partial<Record<string, string>>;
  resolve?: (href: string) => string;
  heading?: string;
  showScopeNote?: boolean;
}) {
  return (
    <section aria-labelledby="gp-project-path-title" data-testid="section-project-path" className="gp-project-path-section">
      <p className="gp-nuclear-eyebrow"><Trefoil size={22} /> Start with the project, not the technology</p>
      <h2 id="gp-project-path-title" className="gp-project-path-title">{heading}</h2>
      <ol className="gp-project-path">
        {PROJECT_PATH.map((s) => (
          <li key={s.id} className="gp-project-step" data-testid={`step-project-${s.id}`}>
            <span className="gp-project-step-num" aria-hidden="true">{s.n}</span>
            <h3>{s.title}</h3>
            <p>{s.body}</p>
            <a href={resolve(hrefs[s.id] ?? s.href)} data-testid={`link-project-${s.id}`}
              onClick={s.id === "intake" ? onIntake : undefined}>{s.linkLabel}</a>
          </li>
        ))}
      </ol>
      {showScopeNote && <p className="gp-scope-note" style={{ marginTop: "1.25rem" }} data-testid="text-marssim-scope">{MARSSIM_SCOPE_NOTE}</p>}
    </section>
  );
}
