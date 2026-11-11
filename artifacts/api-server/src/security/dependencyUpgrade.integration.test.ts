import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { CreateProjectBody, GetProjectParams } from "@workspace/api-zod";

// Resolve the same MSAL instance used by the SQL Server connector, not a
// separately installed test dependency. All credentials and replies are synthetic.
const require = createRequire(import.meta.url);
const mssqlRequire = createRequire(require.resolve("mssql"));
const tediousRequire = createRequire(mssqlRequire.resolve("tedious"));
const identityRequire = createRequire(tediousRequire.resolve("@azure/identity"));
const msal = identityRequire("@azure/msal-node");

describe("patched validation and Microsoft authentication dependencies", () => {
  it("preserves generated request validation and numeric path coercion", () => {
    expect(CreateProjectBody.parse({ name: "Synthetic migration fixture" }))
      .toEqual({ name: "Synthetic migration fixture" });
    expect(CreateProjectBody.safeParse({ name: 3 }).success).toBe(false);
    expect(GetProjectParams.parse({ id: "42" })).toEqual({ id: 42 });
    expect(GetProjectParams.safeParse({ id: "not-an-id" }).success).toBe(false);
    expect(GetProjectParams.safeParse({ id: "1.5" }).success).toBe(false);
  });

  it("preserves string-keyed metadata and bounded collection rejection", () => {
    const metadata = z.record(z.string(), z.unknown());
    expect(metadata.parse({ enabled: true, count: 2, nested: { label: "fixture" } }))
      .toEqual({ enabled: true, count: 2, nested: { label: "fixture" } });
    expect(metadata.safeParse(null).success).toBe(false);
    expect(z.array(z.string()).max(2).safeParse(Array(10_000).fill("fixture")).success).toBe(false);
  });

  it.each(["client_credentials", "authorization_code"])(
    "retains the connector's MSAL %s token flow without external traffic",
    async (grant) => {
      expect(msal.version).toBe("7.1.1");
      const tenant = "11111111-1111-4111-8111-111111111111";
      const authority = `https://login.microsoftonline.com/${tenant}`;
      const tokenEndpoint = `${authority}/oauth2/v2.0/token`;
      const sendGetRequestAsync = vi.fn(async () => {
        throw new Error("Unexpected discovery/network request in isolated fixture");
      });
      const sendPostRequestAsync = vi.fn(async (_url: string, _options: { body: string }) => {
        return {
          headers: {}, status: 200,
          body: {
            access_token: "synthetic-access-token-not-valid",
            token_type: "Bearer", expires_in: 3600,
            scope: "https://database.windows.net/.default",
            client_info: Buffer.from(JSON.stringify({ uid: "synthetic-user", utid: tenant })).toString("base64url"),
          },
        };
      });
      const client = new msal.ConfidentialClientApplication({
        auth: {
          clientId: "22222222-2222-4222-8222-222222222222",
          clientSecret: "synthetic-client-secret-not-valid",
          authority,
          authorityMetadata: JSON.stringify({
            authorization_endpoint: `${authority}/oauth2/v2.0/authorize`,
            token_endpoint: tokenEndpoint, issuer: `${authority}/v2.0`,
            end_session_endpoint: `${authority}/oauth2/v2.0/logout`,
          }),
        },
        system: { networkClient: { sendGetRequestAsync, sendPostRequestAsync } },
      });
      const scopes = ["https://database.windows.net/.default"];
      const result = grant === "client_credentials"
        ? await client.acquireTokenByClientCredential({ scopes })
        : await client.acquireTokenByCode({
          scopes, code: "synthetic-code-not-valid", redirectUri: "https://application.invalid/callback",
        });
      expect(result.accessToken).toBe("synthetic-access-token-not-valid");
      expect(sendPostRequestAsync).toHaveBeenCalledTimes(1);
      const [url, options] = sendPostRequestAsync.mock.calls[0];
      const target = new URL(url);
      expect(target.origin + target.pathname).toBe(tokenEndpoint);
      expect(new URLSearchParams(options.body).get("grant_type")).toBe(grant);
      expect(sendGetRequestAsync).not.toHaveBeenCalled();
    },
  );
});
