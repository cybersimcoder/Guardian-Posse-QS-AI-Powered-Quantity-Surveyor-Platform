import { Project } from "@workspace/api-client-react";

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

