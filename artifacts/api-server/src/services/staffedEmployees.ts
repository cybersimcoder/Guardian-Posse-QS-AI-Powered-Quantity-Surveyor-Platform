import type { StaffedEmployeeRow } from "@workspace/db";

export class StaffingError extends Error {
  constructor(public code: string, public status: number, message: string, public extra: Record<string, unknown> = {}) { super(message); }
}
export type AssignmentInput = {
  clientName: string; roleTitle: string; location: string; startDate: string | null; endDate: string | null;
  status: string; notes: string;
};
function calendarDate(value: string | null): string | null {
  if (value === null) return null;
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value + "T00:00:00Z")) ||
      new Date(value + "T00:00:00Z").toISOString().slice(0, 10) !== value)
    throw new StaffingError("invalid_assignment_date", 400, "Use a real YYYY-MM-DD date, or leave an unknown date blank.");
  return value;
}
export function assignmentFields(input: AssignmentInput) {
  const fields = {
    clientName: input.clientName.trim(), roleTitle: input.roleTitle.trim(), location: input.location.trim(),
    startDate: calendarDate(input.startDate), endDate: calendarDate(input.endDate),
    status: input.status, notes: input.notes.trim(),
  };
  if (fields.startDate && fields.endDate && fields.endDate < fields.startDate)
    throw new StaffingError("invalid_assignment_dates", 400, "End date cannot precede start date.");
  if (fields.status === "active" && (!fields.clientName || !fields.roleTitle || fields.endDate))
    throw new StaffingError("active_assignment_incomplete", 400, "An active assignment requires a client and role, and must not have an end date.");
  if (fields.status === "active" && fields.startDate && fields.startDate > new Date().toISOString().slice(0, 10))
    throw new StaffingError("active_assignment_not_started", 400, "A future assignment is not currently active. Keep it in Needs review until it starts.");
  return fields;
}
export function assignmentSnapshot(row: StaffedEmployeeRow) {
  return {
    contactId: row.contactId, clientName: row.clientName, roleTitle: row.roleTitle, location: row.location,
    startDate: row.startDate, endDate: row.endDate, status: row.status, notes: row.notes,
    preferredResumeId: row.preferredResumeId, version: row.version, archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}
export function employeeResponse(row: StaffedEmployeeRow, person: { fullName: string; email: string | null }) {
  return {
    ...assignmentSnapshot(row), id: row.id, fullName: person.fullName, email: person.email,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
  };
}
