import { Project, Photo, Question, Measurement, BoqItem, ProgressClaim } from "@workspace/api-client-react";

export const DEMO_PROJECTS: Project[] = [
  {
    id: 1,
    name: "Project Liano (10001 Lima Road)",
    address: "10001 Lima Road, Austin, TX",
    clientName: "Nexus Construction",
    status: "active",
    photoCount: 1046,
    lastUpdateDate: new Date().toISOString(),
    overallCompletion: 42.5,
    createdAt: new Date(Date.now() - 30 * 86400000).toISOString()
  },
  {
    id: 2,
    name: "Vertex Tower B",
    address: "400 Skyline Blvd, Seattle, WA",
    clientName: "Pinnacle Dev",
    status: "active",
    photoCount: 412,
    lastUpdateDate: new Date(Date.now() - 2 * 86400000).toISOString(),
    overallCompletion: 18.2,
    createdAt: new Date(Date.now() - 60 * 86400000).toISOString()
  }
];

export const DEMO_QUESTIONS: Question[] = [
  {
    id: 101,
    projectId: 1,
    questionText: "How many cable tray hangers are visible in Wing A?",
    status: "answered",
    answerValue: 48,
    answerUnit: "each",
    confidence: 87,
    agentBreakdown: [
      { agentName: "SecuritySentinel", model: "Grok Vision", value: 47, confidence: 82, reasoning: "Counted 47 distinct vertical supports." },
      { agentName: "AiOracle", model: "GPT-4o", value: 49, confidence: 88, reasoning: "Identified 49 hangers, 2 partially obscured." },
      { agentName: "DataWizard", model: "Gemini 2.5 Flash", value: 48, confidence: 91, reasoning: "Counted 48 hangers using spatial mapping." },
      { agentName: "ComplianceChief", model: "Claude 3.5", value: 48, confidence: 85, reasoning: "Verified 48 hangers meeting installation code." }
    ],
    consensusStats: {
      mean: 48.0,
      median: 48,
      stdDev: 0.82,
      agreementLevel: "STRONG"
    },
    askedAt: new Date(Date.now() - 3600000).toISOString(),
    answeredAt: new Date(Date.now() - 3550000).toISOString()
  }
];

export const DEMO_MEASUREMENTS: Measurement[] = [
  {
    id: 1001,
    projectId: 1,
    category: "count",
    itemType: "Cable Tray Hangers",
    measuredValue: 48,
    unit: "each",
    consensusConfidence: 87,
    verified: true,
    flaggedForReview: false,
    measuredAt: new Date(Date.now() - 86400000).toISOString(),
    sovereign144Hash: "8f4c2b9a7d3e1f..."
  },
  {
    id: 1002,
    projectId: 1,
    category: "linear",
    itemType: "HVAC Ductwork",
    measuredValue: 350,
    unit: "linear_ft",
    consensusConfidence: 92,
    verified: true,
    flaggedForReview: false,
    measuredAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    sovereign144Hash: "a1b2c3d4e5f6g7..."
  },
  {
    id: 1003,
    projectId: 1,
    category: "count",
    itemType: "Sprinkler Heads",
    measuredValue: 12,
    unit: "each",
    consensusConfidence: 62,
    verified: false,
    flaggedForReview: true,
    measuredAt: new Date(Date.now() - 120000).toISOString()
  }
];

export const DEMO_BOQ: BoqItem[] = [
  {
    id: 1,
    projectId: 1,
    itemCode: "E-101",
    description: "Cable Tray Hangers (Type A)",
    trade: "Electrical",
    unit: "ea",
    plannedQuantity: 1200,
    measuredQuantity: 450,
    approvedQuantity: 400,
    completionPct: 37.5,
    unitRate: 45.00
  },
  {
    id: 2,
    projectId: 1,
    itemCode: "M-205",
    description: "HVAC Main Trunk Line",
    trade: "Mechanical",
    unit: "lf",
    plannedQuantity: 2500,
    measuredQuantity: 1200,
    approvedQuantity: 1200,
    completionPct: 48.0,
    unitRate: 120.00
  },
  {
    id: 3,
    projectId: 1,
    itemCode: "S-001",
    description: "Structural Steel Framing",
    trade: "Structural",
    unit: "ton",
    plannedQuantity: 500,
    measuredQuantity: 480,
    approvedQuantity: 480,
    completionPct: 96.0,
    unitRate: 2500.00
  }
];
