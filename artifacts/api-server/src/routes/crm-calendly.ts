import { Router } from "express";
import { CalendlyReadError, listCalendlyMeetings } from "../services/calendlyMeetings.js";

// Mounted beneath crmRouter's existing authenticated, shared-workspace boundary.
export const crmCalendlyRouter = Router();
crmCalendlyRouter.get("/meetings", async (req, res) => {
  try {
    res.setHeader("Cache-Control", "private, no-store");
    return res.json(await listCalendlyMeetings(req.query));
  } catch (error) {
    if (error instanceof CalendlyReadError) return res.status(error.status).json({ error: error.message });
    return res.status(503).json({ error: "The online Calendly connection is unavailable. Your saved CRM logs are unchanged." });
  }
});
