import SiteMeta from "@/components/SiteMeta";
import jacobArtwork from "@/assets/jacob-nuclear-landing.png";
import overwatchEmblem from "@/assets/guardian-posse-overwatch.webp";

/** Public introduction only. Workspace access still uses the existing gates. */
export default function JacobWelcome({ loginHref }: { loginHref: string }) {
  return (
    <main
      className="flex min-h-screen min-h-[100svh] items-center justify-center px-6 py-8 text-center sm:py-12"
      style={{ background: "radial-gradient(ellipse at 20% 35%, #0a3037 0%, transparent 60%), #081a15", color: "#ffffff" }}
    >
      <SiteMeta title="Jacob" description="Log in to your Jacob workspace." path="/" />
      <div className="grid w-full max-w-4xl items-center gap-8 md:grid-cols-2 md:gap-14">
        <section aria-label="Guardian Posse Cyber Pi2 Overwatch" className="flex flex-col items-center md:border-r md:border-cyan-300/20 md:pr-14">
          <img
            src={overwatchEmblem}
            alt="Guardian Posse eagle emblem"
            width={480}
            height={396}
            fetchPriority="high"
            className="w-56 max-w-full object-contain sm:w-80"
            style={{ mixBlendMode: "screen", filter: "drop-shadow(0 0 24px #00d9ff26)" }}
          />
          <h2 className="mt-3 text-3xl font-semibold tracking-[0.15em] sm:text-4xl" style={{ color: "#66efff" }}>
            OVERWATCH
          </h2>
          <p className="mt-3 text-base font-medium tracking-wide sm:text-lg" style={{ color: "#ffdb58" }}>
            Guardian Posse Cyber Pi2
          </p>
        </section>
        <div className="flex flex-col items-center gap-5">
          <img
            src={jacobArtwork}
            alt="Jacob character"
            className="h-48 w-48 max-w-full object-contain sm:h-64 sm:w-64"
            width={288}
            height={288}
            fetchPriority="high"
          />
          <h1 className="m-0 text-6xl font-semibold tracking-tight" style={{ color: "#ffffff" }}>
            Jacob
          </h1>
          <a
            href={loginHref}
            className="inline-flex min-h-14 w-56 max-w-full items-center justify-center rounded-xl px-8 py-4 text-xl font-semibold transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white motion-reduce:transform-none"
            style={{ background: "#ffdb58", color: "#10251b" }}
          >
            Log in
          </a>
        </div>
      </div>
    </main>
  );
}
