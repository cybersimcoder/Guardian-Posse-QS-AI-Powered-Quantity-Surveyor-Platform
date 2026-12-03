import "./_group.css";
import "./Jill.css";

import { useEffect, useRef, useState } from "react";

const jillArtwork = "/__mockup/images/jill-workspace/jill-companion.webp";
const overwatchEmblem = "/__mockup/images/jill-workspace/guardian-posse-overwatch.webp";

/** Local design preview for the Jill companion welcome page. */
export function Jill() {
  const [loginOpen, setLoginOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const loginButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!loginOpen) return;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLoginOpen(false);
      if (event.key === "Tab") {
        const controls = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (!controls?.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      loginButtonRef.current?.focus();
    };
  }, [loginOpen]);

  return (
    <main className="jill-page">
      <div className="jill-grain" aria-hidden="true" />
      <div className="jill-shell">
        <header className="jill-overwatch" aria-label="Guardian Posse Overwatch">
          <div className="jill-emblem-frame">
            <img
              src={overwatchEmblem}
              alt="Original Guardian Posse eagle emblem"
              width={480}
              height={396}
              fetchPriority="high"
            />
          </div>
          <div className="jill-overwatch-copy">
            <span className="jill-overline">GUARDIAN POSSE</span>
            <h2>OVERWATCH</h2>
            <p>Cyber Pi2</p>
          </div>
        </header>

        <section className="jill-welcome" aria-labelledby="jill-title">
          <div className="jill-portrait-wrap">
            <span className="jill-orbit jill-orbit-one" aria-hidden="true" />
            <span className="jill-orbit jill-orbit-two" aria-hidden="true" />
            <div className="jill-portrait">
              <img
                src={jillArtwork}
                alt="Jill, a friendly field-engineering robot companion in violet and fuchsia workwear"
                width={1024}
                height={1024}
                fetchPriority="high"
              />
            </div>
            <span className="jill-spark jill-spark-top" aria-hidden="true" />
            <span className="jill-spark jill-spark-bottom" aria-hidden="true" />
          </div>
          <div className="jill-intro">
            <span className="jill-preview"><span aria-hidden="true" /> Design preview</span>
            <p className="jill-kicker">A new companion for complex work</p>
            <h1 id="jill-title">Meet <em>Jill.</em></h1>
            <p className="jill-description">
              Field engineering and evidence review, made easier to navigate.
              A thoughtful partner beside Jacob—never in his place.
            </p>
            <button ref={loginButtonRef} className="jill-login" type="button" onClick={() => setLoginOpen(true)}>
              <span>Log in</span>
              <span className="jill-arrow" aria-hidden="true">↗</span>
            </button>
            <p className="jill-footnote">A clear path through the complicated.</p>
          </div>
        </section>
        <footer className="jill-footer">
          <span>GUARDIAN POSSE</span>
          <span className="jill-footer-rule" aria-hidden="true" />
          <span>JILL WORKSPACE CONCEPT</span>
        </footer>
      </div>

      {loginOpen && (
        <div
          className="jill-dialog-scrim"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLoginOpen(false);
          }}
        >
          <section
            ref={dialogRef}
            className="jill-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="jill-dialog-title"
            aria-describedby="jill-dialog-copy"
          >
            <span className="jill-dialog-mark" aria-hidden="true">J</span>
            <button
              ref={closeButtonRef}
              className="jill-dialog-close"
              type="button"
              aria-label="Close login preview"
              onClick={() => setLoginOpen(false)}
            >
              ×
            </button>
            <p className="jill-dialog-eyebrow">DESIGN PREVIEW</p>
            <h2 id="jill-dialog-title">Jill is a concept.</h2>
            <p id="jill-dialog-copy">
              This welcome page is a visual preview only. Sign-in is not connected,
              and Jill is not installed or running.
            </p>
            <button className="jill-dialog-done" type="button" onClick={() => setLoginOpen(false)}>
              Got it
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
