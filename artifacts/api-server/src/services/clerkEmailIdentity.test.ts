import { describe, expect, it } from "vitest";
import { ADMIN_EMAILS } from "@workspace/admin-emails";
import { resolveClerkEmailIdentity } from "./clerkEmailIdentity.js";

const admin = ADMIN_EMAILS[0];

describe("Clerk email identity for admin access", () => {
  it("recognizes a verified secondary admin email and uses it for the API session", () => {
    expect(resolveClerkEmailIdentity({
      primaryEmailAddressId: "primary",
      emailAddresses: [
        { id: "primary", emailAddress: "recruiter@example.com", verification: { status: "verified" } },
        { id: "secondary", emailAddress: admin, verification: { status: "verified" } },
      ],
    })).toEqual({ email: admin, isAdmin: true });
  });

  it("does not grant admin from an unverified secondary address", () => {
    expect(resolveClerkEmailIdentity({
      primaryEmailAddressId: "primary",
      emailAddresses: [
        { id: "primary", emailAddress: "recruiter@example.com", verification: { status: "verified" } },
        { id: "secondary", emailAddress: admin, verification: { status: "unverified" } },
      ],
    })).toEqual({ email: "recruiter@example.com", isAdmin: false });
  });

  it("does not treat an unverified primary admin address as verified", () => {
    expect(resolveClerkEmailIdentity({
      primaryEmailAddressId: "primary",
      emailAddresses: [{ id: "primary", emailAddress: admin, verification: { status: "unverified" } }],
    })).toEqual({ email: admin, isAdmin: false });
  });
});