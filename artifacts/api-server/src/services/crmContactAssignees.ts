import { ADMIN_EMAILS, SUPER_ADMINS } from "@workspace/admin-emails";
import { z } from "zod/v4";

// Assignment is workflow metadata, not an ownership transfer or permission grant.
export const CRM_CONTACT_ASSIGNEES = [...new Set(
  [...ADMIN_EMAILS, ...SUPER_ADMINS].map(email => email.trim().toLowerCase()),
)].sort();
export const crmContactAssigneeInput = z.string().trim().toLowerCase()
  .transform(value => value || null).nullable()
  .refine(value => value === null || CRM_CONTACT_ASSIGNEES.includes(value), "Choose a configured admin or Unassigned.")
  .optional();
