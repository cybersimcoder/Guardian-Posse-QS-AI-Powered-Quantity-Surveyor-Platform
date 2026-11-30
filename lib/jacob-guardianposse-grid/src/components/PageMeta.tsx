import { Helmet } from "react-helmet-async";

interface PageMetaProps {
  title: string;
  description?: string;
  path?: string;
}

const BASE = "https://guardianposse.com/guardianposse-grid";
const SITE = "Guardian Posse™";
const DEFAULT_DESC =
  "Guardian Posse™ · Nucleus PCM^RTOS — critical infrastructure AI governance. Cryptographic chain-of-custody for DoD, OT/ICS, and regulated industries. 890+ inventions, 38 USPTO filings.";

export function PageMeta({ title, description = DEFAULT_DESC, path = "" }: PageMetaProps) {
  const full = `${title} | ${SITE}`;
  const canonical = `${BASE}${path}`;
  return (
    <Helmet>
      <title>{full}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      <meta property="og:title" content={full} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:site_name" content={SITE} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={full} />
      <meta name="twitter:description" content={description} />
    </Helmet>
  );
}
