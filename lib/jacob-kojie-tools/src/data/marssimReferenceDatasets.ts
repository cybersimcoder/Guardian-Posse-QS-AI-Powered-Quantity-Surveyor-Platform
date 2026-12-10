import type { MarssimLocation } from "@/lib/marssimWrs";

export const WRS_ROCS = [
  { id: "th228", label: "Th-228" },
  { id: "th230", label: "Th-230" },
  { id: "th232", label: "Th-232" },
  { id: "u233_234", label: "U-233/234" },
  { id: "u235_236", label: "U-235/236" },
  { id: "u238", label: "U-238" },
  { id: "am241", label: "Am-241" },
  { id: "np237", label: "Np-237" },
  { id: "pu238", label: "Pu-238" },
  { id: "pu239_240", label: "Pu-239/240" },
  { id: "tc99", label: "Tc-99" },
] as const;

export const NRC_SURFACE_SOIL_SCREENING_DCGLS: Record<(typeof WRS_ROCS)[number]["id"], number> = {
  th228: 4.7,
  th230: 1.8,
  th232: 1.1,
  u233_234: 9.11,
  u235_236: 8,
  u238: 14,
  am241: 2.1,
  np237: 0.0918,
  pu238: 2.5,
  pu239_240: 2.3,
  tc99: 19,
};

export const SUPPLIED_FIXED_SCREENING_DCGLS: Record<(typeof WRS_ROCS)[number]["id"], number> = {
  th228: 3,
  th230: 3,
  th232: 3,
  u233_234: 30,
  u235_236: 30,
  u238: 30,
  am241: 3,
  np237: 30,
  pu238: 3,
  pu239_240: 3,
  tc99: 30,
};

export const SUPPLIED_SCREENING_BASIS = {
  label: "User-supplied fixed screening levels",
  units: "pCi/g",
  source: "Kojie_1789581972504.docx, embedded DCGL VALUES table",
  qualification:
    "The supplied document provides screening levels but no regulatory citation, dose model, scenario, license basis, or approval record. The values are calculation inputs, not independently verified governing DCGLs.",
  combinedChannelRule:
    "The document lists U-235 = 30 pCi/g; the workbook reports U-235/236 as one channel, so 30 pCi/g is transcribed to that combined channel.",
} as const;

export const NRC_SCREENING_BASIS = {
  label: "NRC unrestricted-release surface-soil screening basis",
  units: "pCi/g",
  source:
    "NUREG-1757 Vol. 2 Rev. 2, Table H.2; NUREG/CR-5512 Vol. 3, Table 6.91 (Pcrit = 0.10) for U-233, U-236, Np-237, and Pu-240.",
  qualification:
    "Applicable only when the surface-soil screening scenario and its modeling assumptions fit the evaluated unit. These screening values are not evidence of site or regulator approval.",
  combinedChannelRule:
    "Combined assay channels use the more restrictive component value: U-233/234 uses U-233 = 9.11 pCi/g; U-235/236 uses U-235 = 8 pCi/g; Pu-239/240 uses 2.3 pCi/g.",
} as const;

const rows: Array<[string, ...number[]]> = [
  ["BKGDPT31-04-2",1.31,1,1.4,1.03,.048,1.32,0,0,0,0,0],
  ["BKGDPT31-04-4",1.68,2.81,1.37,2.03,.112,2.25,0,0,0,0,0],
  ["BKGDPT32-04-10",1.23,1.09,1.06,1.06,.077,.95,0,0,0,0,0],
  ["BKGDPT32-04-12",1.24,1.46,1.19,1.27,.065,1.4,0,0,0,0,0],
  ["BKGDPT32-04-2",1.45,1.57,1.17,1.39,.096,1.23,0,0,0,0,0],
  ["BKGDPT32-04-4",1.08,1.13,1.38,1.06,.129,1,0,0,0,0,0],
  ["BKGDPT32-04-6",1.33,1.32,1.19,1.38,.064,1.2,0,0,0,0,0],
  ["BKGDPT32-04-8",1.28,1.16,1.05,.84,.061,1.01,0,0,0,0,0],
  ["BKGDPT33-04-2",1.34,.95,1.05,.88,.08,.99,0,0,0,0,0],
  ["BKGDPT33-04-4",1.34,1.05,1.22,.89,.063,1.04,0,0,0,0,0],
  ["BKGDPT33-04-6",1.45,1.02,1.26,.97,.051,.97,0,0,0,0,0],
  ["BKGDPT34-04-10",1.18,1.25,1.27,1.24,.054,1.18,0,0,0,0,0],
  ["BKGDPT34-04-12",1.46,1.24,1.56,.99,.074,.95,0,0,0,0,0],
  ["BKGDPT34-04-14",1.49,1.18,1.42,1.05,.048,1.18,0,0,0,0,0],
  ["BKGDPT34-04-2",1.3,1.36,1.33,1.09,.059,1.11,0,0,0,0,0],
  ["BKGDPT34-04-4",1.27,1.19,1.42,1.37,.083,1.35,0,0,0,0,0],
  ["BKGDPT34-04-6",1.33,1.15,1.39,1.4,.071,1.14,0,0,0,0,0],
  ["BKGDPT34-04-8",1.46,1.26,1.53,1.3,.074,1.1,0,0,0,0,0],
  ["BKGDPT35-04-10",1.25,1.39,.98,1.22,.042,1.37,0,0,0,0,0],
  ["BKGDPT35-04-12",1.01,1.33,1.03,1.29,.108,1.25,0,0,0,0,0],
  ["BKGDPT35-04-14",1.2,1.33,1.22,1.33,.076,1.42,0,0,0,0,0],
];

function toLocations(source: Array<[string, ...number[]]>): MarssimLocation[] {
  return source.map(([id, ...measurements]) => ({
    id,
    values: Object.fromEntries(WRS_ROCS.map((roc, index) => [roc.id, measurements[index]])),
  }));
}

export const UPLOADED_REFERENCE = toLocations(rows);

export const REFERENCE_DATASETS = [
  {
    id: "uploaded-background",
    label: "Uploaded workbook — Background",
    available: true,
    locations: UPLOADED_REFERENCE,
    provenance: "WRS_data_only_1789567710823.xlsx, Background worksheet, 21 rows",
  },
  ...Array.from({ length: 6 }, (_, index) => ({
    id: `pending-${index + 2}`,
    label: `Reference dataset ${index + 2} — not supplied`,
    available: false,
    locations: [] as MarssimLocation[],
    provenance: "Source data not supplied",
  })),
];

const sampleSurveyRows: Array<[string, ...number[]]> = [
  ["5UA-G01-01",1.67,1.66,1.64,1.42,-.0217,1.94,.00247,-.0246,.0987,.0338,-.429],
  ["5UA-G01-01",2.03,1.25,1.1,1.3,.14,1.62,.301,.114,.103,.283,-.691],
  ["5UA-G02-01",.712,1.33,.422,1.39,.323,1.07,.0779,-.209,.0613,.00245,.27],
  ["5UA-G02-01",1.14,2.46,1.2,.779,.15,1.25,.13,-.0595,-.0145,.0604,.731],
  ["5UA-G03-01",1.13,1.68,1.1,1.45,.177,1.59,.251,.0598,.0478,.213,.724],
  ["5UA-G03-01",1.43,1.13,.992,1.38,.257,1.54,.0191,-.0136,.04,.0273,-.48],
  ["5UA-G04-01",1.06,1.57,.953,1.4,.0369,1.77,0,.0952,.257,.0473,.52],
  ["5UA-G04-01",1.57,1.92,1.16,1.55,.0545,1.69,.122,.13,.0227,-.0126,.753],
  ["5UA-G05-01",1.06,2.29,1.38,1.65,-.0267,1.92,-.296,.00172,-.0166,.0692,1.21],
  ["5UA-G05-01",1.18,2.31,1.43,1.83,.167,1.31,0,-.0231,-.0127,0,.777],
  ["5UA-G06-01",1.14,1.57,.991,.708,.046,1.11,.372,-.0259,.0514,.103,.409],
];

export const UPLOADED_SURVEY_SAMPLE = toLocations(sampleSurveyRows);

export function locationsToTsv(locations: MarssimLocation[]): string {
  const header = ["Location", ...WRS_ROCS.map((roc) => roc.label)].join("\t");
  return [
    header,
    ...locations.map((row) => [row.id, ...WRS_ROCS.map((roc) => row.values[roc.id])].join("\t")),
  ].join("\n");
}