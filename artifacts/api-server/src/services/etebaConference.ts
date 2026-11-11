import type { NewConventionTrip } from "@workspace/db/schema";

// Retain the established ID: existing interactions and Grid CRM links reference it.
export const ETEBA_TRIP: NewConventionTrip = {
  id: "doe-oct-2026",
  name: "ETEBA 2026",
  venue: "Venue to be confirmed",
  city: "Knoxville, TN",
  startDate: "2026-10-27",
  endDate: "2026-10-29",
  boothNumber: "TBD",
  description: "ETEBA contact gathering and demonstrations for electric utilities, power operations and energy-sector partners.",
  status: "upcoming",
};

/** Correct only this identified conference; retain contact/history/receipt custody. */
export function etebaCorrection(trip: NewConventionTrip): Partial<NewConventionTrip> {
  if (trip.id !== ETEBA_TRIP.id) return {};
  const patch: Partial<NewConventionTrip> = {};
  for (const key of ["name", "city", "startDate", "endDate"] as const)
    if (trip[key] !== ETEBA_TRIP[key]) patch[key] = ETEBA_TRIP[key];
  // Never invent a Knoxville venue or overwrite a venue the operator supplied.
  if (trip.venue === "Walter E. Washington Convention Center") patch.venue = ETEBA_TRIP.venue;
  if (trip.description?.startsWith("Guardian Posse PCM^RTOS sovereign data-center demo booth."))
    patch.description = ETEBA_TRIP.description;
  return patch;
}
