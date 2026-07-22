import { Helmet } from "react-helmet-async";

interface PageMetaProps {
  title: string;
  description?: string;
  path?: string;
}

const BASE = "https://kojie.works/guardianposse-grid";
const SITE = "Guardian Posse — NucleusRTOS";

export function PageMeta({ title, description, path = "" }: PageMetaProps) {
  const full = `${title} | ${SITE}`;
  const canonical = `${BASE}${path}`;
  return (
    <Helmet>
      <title>{full}</title>
      {description && <meta name="description" content={description} />}
      <link rel="canonical" href={canonical} />
      <meta property="og:title" content={full} />
      <meta property="og:url" content={canonical} />
      {description && <meta property="og:description" content={description} />}
      <meta name="twitter:title" content={full} />
      {description && <meta name="twitter:description" content={description} />}
    </Helmet>
  );
}
