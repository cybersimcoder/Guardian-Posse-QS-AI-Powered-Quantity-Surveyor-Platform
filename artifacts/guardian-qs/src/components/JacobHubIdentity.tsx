import type { ReactNode } from "react";
import { Link } from "wouter";
import jacobArtwork from "@/assets/jacob-nuclear-landing.png";
import "./JacobHubIdentity.css";

/** Presentation-only Jacob identity block. It reports no status or readiness. */
export function JacobHubIdentity({
  current,
  eyebrow,
  title,
  titleAs = "h1",
  lede,
  children,
  "data-testid": testId,
}: {
  current: "hub" | "monitor";
  eyebrow: string;
  title: ReactNode;
  titleAs?: "h1" | "h2";
  lede: ReactNode;
  children?: ReactNode;
  "data-testid"?: string;
}) {
  const Title = titleAs;
  return (
    <section className="jacob-hub-id" data-testid={testId} aria-label="Jacob workstation identity">
      <div className="jacob-hub-id__art">
        <img
          src={jacobArtwork}
          alt="Jacob, the Guardian Posse workstation companion, in yellow-and-navy workwear"
          width={478}
          height={845}
          decoding="async"
          draggable={false}
          data-testid="img-jacob-hub-identity"
        />
      </div>
      <div>
        <p className="jacob-hub-id__eyebrow">{eyebrow}</p>
        <Title className="jacob-hub-id__title">{title}</Title>
        <p className="jacob-hub-id__lede">{lede}</p>
        <p className="jacob-hub-id__note">Use the service observations below to review current activity. Opening a view does not connect or enroll a device.</p>
        <p className="jacob-hub-id__attr">Guardian Posse (GP) · operator-owned workstation</p>
        {children}
        <nav aria-label="Jacob workstation views" className="jacob-hub-id__nav">
          <Link href="/kojie" className="jacob-hub-id__link" aria-current={current === "hub" ? "page" : undefined} data-testid="link-jacob-hub">
            Hub
          </Link>
          <Link href="/jacob" className="jacob-hub-id__link" data-testid="link-jacob-entry">
            Jacob entry
          </Link>
          <Link
            href="/lsoa-dashboard"
            className="jacob-hub-id__link"
            aria-current={current === "monitor" ? "page" : undefined}
            data-testid="link-jacob-monitor"
            onClick={(event) => {
              if (current === "monitor") {
                const target = document.getElementById("lsoa-monitor-workspace");
                if (target) {
                  event.preventDefault();
                  target.scrollIntoView({ behavior: "smooth", block: "start" });
                }
              }
            }}
          >
            Desktop Agent Monitor
          </Link>
        </nav>
      </div>
    </section>
  );
}

export default JacobHubIdentity;
