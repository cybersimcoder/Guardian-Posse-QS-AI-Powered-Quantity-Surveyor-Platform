import test from "node:test";
import assert from "node:assert/strict";
import { cloudBrowserBuildEnvironment } from "./cloud-browser-auth.mjs";

test("cloud build removes inherited hosted selectors instead of replacing them with invalid empty values", () => {
  const input = { VITE_GP_AUTH_MODE: "clerk", VITE_GP_LOCAL_OPERATOR_ACCESS: "loopback",
    VITE_GP_MULTI_APP_PRODUCTION_AUTH: "1", VITE_GP_MULTI_APP_ORIGIN: "https://hosted.example.test",
    VITE_GP_MULTI_APP_CLERK_ISSUER: "https://identity.example.test", VITE_CLERK_PUBLISHABLE_KEY: "public-fixture" };
  const actual = cloudBrowserBuildEnvironment(input);
  assert.equal(actual.VITE_GP_AUTH_MODE, "local");
  assert.equal(actual.VITE_GP_CLOUD_LOCAL_AUTH, "password");
  assert.notEqual(actual.VITE_GP_LOCAL_OPERATOR_ACCESS, "loopback");
  assert.equal(actual.VITE_GP_MULTI_APP_PRODUCTION_AUTH, "0");
  assert.equal(Object.hasOwn(actual, "VITE_GP_MULTI_APP_ORIGIN"), false);
  assert.equal(Object.hasOwn(actual, "VITE_GP_MULTI_APP_CLERK_ISSUER"), false);
  assert.equal(input.VITE_GP_AUTH_MODE, "clerk");
});
