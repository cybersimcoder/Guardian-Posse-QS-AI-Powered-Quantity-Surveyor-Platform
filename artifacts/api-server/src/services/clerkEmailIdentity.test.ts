import { describe, expect, it } from "vitest";
import { ADMIN_EMAILS } from "@workspace/admin-emails";
import { resolveClerkEmailIdentity } from "./clerkEmailIdentity.js";

const admin = ADMIN_EMAILS[0];

describe("Clerk email identity for admin access", () => {
  it("grants Talent Scout admin to a verified Casey Williams address", () => {
    const email = "casey.williams@brownfederalservices.com";
    expect(resolveClerkEmailIdentity({
      primaryEmailAddressId: "casey",
      emailAddresses: [
        { id: "casey", emailAddress: email, verification: { status: "verified" } },
      ],
    })).toEqual({ email, isAdmin: true });
    expect(resolveClerkEmailIdentity({
      primaryEmailAddressId: "casey",
      emailAddresses: [
        { id: "casey", emailAddress: email, verification: { status: "unverified" } },
      ],
    }).isAdmin).toBe(false);
  });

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

  it("does not treat an unverified primary address as an API identity", () => {
    expect(resolveClerkEmailIdentity({
      primaryEmailAddressId: "primary",
      emailAddresses: [{ id: "primary", emailAddress: admin, verification: { status: "unverified" } }],
    })).toEqual({ email: null, isAdmin: false });
  });

  it("prefers a verified primary address to other verified non-admin addresses", () => {
    expect(resolveClerkEmailIdentity({
      primaryEmailAddressId: "primary",
      emailAddresses: [
        { id: "secondary", emailAddress: "secondary@example.com", verification: { status: "verified" } },
        { id: "primary", emailAddress: "primary@example.com", verification: { status: "verified" } },
      ],
    })).toEqual({ email: "primary@example.com", isAdmin: false });
  });

  it("falls back to a verified secondary address when no verified primary exists", () => {
    expect(resolveClerkEmailIdentity({
      primaryEmailAddressId: "primary",
      emailAddresses: [
        { id: "primary", emailAddress: "unverified@example.com", verification: { status: "unverified" } },
        { id: "secondary", emailAddress: "verified-secondary@example.com", verification: { status: "verified" } },
      ],
    })).toEqual({ email: "verified-secondary@example.com", isAdmin: false });
  });
});