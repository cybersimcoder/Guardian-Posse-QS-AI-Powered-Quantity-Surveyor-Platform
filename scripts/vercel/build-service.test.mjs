import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  readServiceMap, validateServiceMap, createBuildPlan, runBuildPlan,
} from "./build-service.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const map = readServiceMap();

test("read API runtime credentials and deployment selectors never reach any frontend child", () => {
  const environment = {
    PATH: "/test-only",
    GP_QS_READ_API_ENABLED: "1",
    GP_QS_READ_API_DEPLOYMENT_BUILD: "1",
    GP_QS_READ_API_VERCEL_TRANSPORT: "vercel-node-raw-v1",
    GP_QS_READ_API_CLERK_SECRET_KEY: "synthetic-private-marker",
    GP_QS_READ_API_DATABASE_URL: "synthetic-private-database-marker",
    GP_QS_READ_API_SESSION_SECRET: "synthetic-private-session-marker",
    GP_QS_READ_API_UNKNOWN: "must-not-be-inherited",
  };
  const before = { ...environment };
  for (const service of map.services) {
    let calls = 0;
    runBuildPlan(createBuildPlan(service.name), (_command, _args, options) => {
      calls++;
      assert.ok(Object.keys(options.env).every(name => !name.startsWith("GP_QS_READ_API_")));
      return { status: 0 };
    }, environment);
    assert.equal(calls, 5);
  }
  assert.deepEqual(environment, before);
});

for (const service of map.services) {
  test(`${service.name}: isolated plan selects only this frontend after preparation`, () => {
    const plan = createBuildPlan(service.name);
    assert.equal(plan.prefix, service.prefix);
    assert.equal(plan.output, `artifacts/${service.name}/dist/public`);
    assert.deepEqual(plan.steps, [
      { name: "shared-declarations", args: ["run", "typecheck:libs"] },
      { name: "nucleus-sdk", args: ["--filter", "@guardian-posse/nucleus-sdk", "run", "build"] },
      { name: "mac-software-safety", args: ["run", "test:mac-nucleus-build"] },
      { name: "frontend-typecheck", args: ["--filter", `@workspace/${service.name}`, "run", "typecheck"] },
      { name: "frontend-build", args: ["--filter", `@workspace/${service.name}`, "run", "build"] },
    ]);
    const calls = [];
    const originalEnv = { PATH: "/test-only", NODE_ENV: "development", BASE_PATH: "/wrong/" };
    runBuildPlan(plan, (command, args, options) => {
      calls.push({ command, args, options });
      return { status: 0 };
    }, originalEnv);
    assert.equal(calls.length, 5);
    for (let i = 0; i < calls.length; i++) {
      const call = calls[i];
      assert.equal(call.command, "pnpm");
      assert.deepEqual(call.args, plan.steps[i].args);
      assert.equal(call.options.shell, false);
      assert.equal(call.options.cwd, root);
      assert.equal(call.options.env.BASE_PATH, service.prefix);
      assert.equal(call.options.env.PORT, "5173");
      if (i === 4) {
        assert.equal(call.options.env.NODE_OPTIONS, "--max-old-space-size=4096");
      } else {
        assert.ok(!Object.hasOwn(call.options.env, "NODE_OPTIONS"));
      }
    }
    assert.equal(calls[2].options.env.NODE_ENV, "test");
    assert.equal(calls[4].options.env.NODE_ENV, "production");
    assert.equal(originalEnv.BASE_PATH, "/wrong/");
    assert.equal(originalEnv.NODE_ENV, "development");
  });
}

for (const inheritedOptions of [
  undefined,
  "",
  "--max-old-space-size=2048",
  "--max-old-space-size=8192",
  "--require=/fixture-only/unapproved-preload.cjs --max-old-space-size=8192",
]) {
  test(`fixed frontend heap does not propagate inherited Node options (${JSON.stringify(inheritedOptions)})`, () => {
    const environment = {
      PATH: "/test-only",
      NODE_ENV: "development",
      BASE_PATH: "/not-the-selected-app/",
      PORT: "9999",
      PRESERVE_FIXTURE_ONLY: "unchanged",
    };
    if (inheritedOptions !== undefined) environment.NODE_OPTIONS = inheritedOptions;
    const before = { ...environment };
    const calls = [];
    // Fake capture only: no command, preload, package or frontend is evaluated.
    runBuildPlan(createBuildPlan("autospec"), (command, args, options) => {
      calls.push({ command, args, options });
      return { status: 0 };
    }, environment);
    assert.equal(calls.length, 5);
    for (let i = 0; i < calls.length; i++) {
      assert.equal(calls[i].command, "pnpm");
      assert.equal(calls[i].options.shell, false);
      assert.equal(calls[i].options.env.PATH, before.PATH);
      assert.equal(calls[i].options.env.PRESERVE_FIXTURE_ONLY, "unchanged");
      assert.equal(calls[i].options.env.BASE_PATH, "/autospec/");
      assert.equal(calls[i].options.env.PORT, "5173");
      if (i === 4) {
        assert.equal(calls[i].options.env.NODE_OPTIONS, "--max-old-space-size=4096");
      } else {
        assert.ok(!Object.hasOwn(calls[i].options.env, "NODE_OPTIONS"));
      }
    }
    assert.equal(calls[0].options.env.NODE_ENV, "development");
    assert.equal(calls[2].options.env.NODE_ENV, "test");
    assert.equal(calls[4].options.env.NODE_ENV, "production");
    assert.deepEqual(environment, before);
  });
}

for (const name of ["api-server", "../api-server", "guardian-qs; anything", "--filter", "", null]) {
  test(`rejects a non-frontend selector ${JSON.stringify(name)} before a build can be planned`, () => {
    assert.throws(() => createBuildPlan(name), assert.AssertionError);
  });
}

for (let failureIndex = 0; failureIndex < 5; failureIndex++) {
  for (const outcome of [{ status: 1 }, { status: null, signal: "SIGTERM" }, { error: new Error("fixture-only") }]) {
    test(`failure at stage ${failureIndex} stops later launches (${outcome.signal || (outcome.error ? "spawn-error" : "exit")})`, () => {
      let calls = 0;
      assert.throws(() => runBuildPlan(createBuildPlan("autospec"), () => {
        return calls++ === failureIndex ? outcome : { status: 0 };
      }, {}), /build stopped/);
      assert.equal(calls, failureIndex + 1);
    });
  }
}

for (const mutate of [
  plan => { plan.output = "../outside"; },
  plan => { plan.prefix = "/"; },
  plan => { plan.steps[4].args = ["run", "dev"]; },
  plan => { plan.steps.splice(2, 1); },
  plan => { plan.steps.push({ name: "extra", args: ["install"] }); },
]) {
  test(`tampered plan is rejected without launching a child (${mutate.toString()})`, () => {
    const plan = createBuildPlan("autospec");
    mutate(plan);
    let calls = 0;
    assert.throws(() => runBuildPlan(plan, () => { calls++; return { status: 0 }; }, {}));
    assert.equal(calls, 0);
  });
}

for (const [name, mutate] of [
  ["unknown frontend", m => { m.services[0].name = "api-server"; }],
  ["duplicate frontend", m => { m.services[1] = { ...m.services[0] }; }],
  ["wrong Talent Scout prefix", m => { m.services.find(s => s.name === "kojie-talent-scout").prefix = "/kojie-talent-scout/"; }],
  ["missing frontend", m => { m.services.pop(); }],
  ["root output", m => { m.frontendOutput = "."; }],
  ["binding expansion", m => { m.bindings.push({ service: "api-server" }); }],
  ["readiness promotion", m => { m.productionReady = true; }],
  ["API enabled claim", m => { m.withheldServices[0].status = "READY"; }],
  ["unknown top-level field", m => { m.command = "anything"; }],
  ["unknown service field", m => { m.services[0].command = "anything"; }],
  ["provenance drift", m => { m.sourceBaseline = "0".repeat(40); }],
]) {
  test(`service map rejects ${name} with an independent valid control`, () => {
    validateServiceMap(structuredClone(map));
    const changed = structuredClone(map);
    mutate(changed);
    assert.throws(() => validateServiceMap(changed));
  });
}

// Synthetic SDK-shaped input, not an authentic instance key.
const previewFixtureKey = `pk_test_${Buffer.from("fixture-only.clerk.accounts.dev$").toString("base64")}`;
const previewFixture = {
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "feat/self-service-signin-email-20261107",
  GP_QS_PREVIEW_HOSTED_ACCOUNT: "1",
  GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY: previewFixtureKey,
  PATH: "/synthetic-only",
};

for (const service of map.services) {
  test(`${service.name}: preview inputs reach only the Guardian QS frontend-build child`, () => {
    const environment = { ...previewFixture, UNRELATED_FIXTURE: "retained" };
    const before = { ...environment };
    const calls = [];
    runBuildPlan(createBuildPlan(service.name), (_command, _args, options) => {
      calls.push(options.env);
      return { status: 0 };
    }, environment);
    assert.equal(calls.length, 5);
    for (const [i, env] of calls.entries()) {
      assert.ok(!Object.hasOwn(env, "GP_QS_PREVIEW_HOSTED_ACCOUNT"));
      assert.ok(!Object.hasOwn(env, "GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY"));
      assert.equal(env.UNRELATED_FIXTURE, "retained");
      if (service.name === "guardian-qs" && i === 4) {
        assert.equal(env.VITE_GP_AUTH_MODE, "clerk");
        assert.equal(env.VITE_GP_CLERK_TRANSPORT, "direct");
        assert.equal(env.VITE_CLERK_PUBLISHABLE_KEY, previewFixtureKey);
      } else {
        for (const name of ["VITE_GP_AUTH_MODE", "VITE_GP_CLERK_TRANSPORT", "VITE_CLERK_PUBLISHABLE_KEY"]) {
          assert.ok(!Object.hasOwn(env, name));
        }
        assert.ok(!Object.values(env).includes(previewFixtureKey));
      }
    }
    assert.deepEqual(environment, before);
  });
}

for (const enabled of [undefined, "0"]) {
  test(`preview disabled (${enabled}): preserve existing child configuration`, () => {
    const environment = {
      VITE_GP_AUTH_MODE: "local", VITE_CLERK_PUBLISHABLE_KEY: "synthetic-existing",
    };
    if (enabled !== undefined) environment.GP_QS_PREVIEW_HOSTED_ACCOUNT = enabled;
    runBuildPlan(createBuildPlan("guardian-qs"), (_command, _args, options) => {
      assert.equal(options.env.VITE_GP_AUTH_MODE, "local");
      assert.equal(options.env.VITE_CLERK_PUBLISHABLE_KEY, "synthetic-existing");
      assert.ok(!Object.hasOwn(options.env, "GP_QS_PREVIEW_HOSTED_ACCOUNT"));
      return { status: 0 };
    }, environment);
  });
}

for (const [name, overrides] of [
  ["production", { VERCEL_ENV: "production" }],
  ["local environment", { VERCEL_ENV: undefined }],
  ["other branch", { VERCEL_GIT_COMMIT_REF: "master" }],
  ["missing branch", { VERCEL_GIT_COMMIT_REF: undefined }],
  ["unknown flag", { GP_QS_PREVIEW_HOSTED_ACCOUNT: "true" }],
  ["missing input", { GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY: undefined }],
  ["empty input", { GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY: "" }],
  ["malformed input", { GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY: "synthetic-invalid" }],
  ["noncanonical base64", { GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY: "pk_test_A" }],
  ["non-Clerk host", { GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from("fixture.invalid$").toString("base64")}` }],
  ["production instance", { GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY: "pk_live_synthetic" }],
  ["local identity conflict", { VITE_GP_AUTH_MODE: "local" }],
  ["managed transport conflict", { VITE_GP_CLERK_TRANSPORT: "managed" }],
  ["global key conflict", { VITE_CLERK_PUBLISHABLE_KEY: "synthetic-existing" }],
  ["proxy conflict", { VITE_CLERK_PROXY_URL: "https://fixture.invalid/proxy" }],
  ["orphaned input", { GP_QS_PREVIEW_HOSTED_ACCOUNT: undefined }],
  ["disabled with input", { GP_QS_PREVIEW_HOSTED_ACCOUNT: "0" }],
]) {
  test(`preview refuses ${name} before any child, without disclosing inputs`, () => {
    let launches = 0;
    const environment = { ...previewFixture, ...overrides };
    const before = { ...environment };
    assert.throws(() => runBuildPlan(createBuildPlan("guardian-qs"), () => {
      launches++;
      return { status: 0 };
    }, environment), { message: "Scoped hosted-account preview configuration refused" });
    assert.equal(launches, 0);
    assert.deepEqual(environment, before);
  });
}

test("explicit compatible identity settings do not transfer the scoped key to preparation", () => {
  const calls = [];
  runBuildPlan(createBuildPlan("guardian-qs"), (_command, _args, options) => {
    calls.push(options.env);
    return { status: 0 };
  }, { ...previewFixture, VITE_GP_AUTH_MODE: "clerk", VITE_GP_CLERK_TRANSPORT: "direct" });
  for (const env of calls.slice(0, 4)) assert.ok(!Object.hasOwn(env, "VITE_CLERK_PUBLISHABLE_KEY"));
  assert.equal(calls[4].VITE_CLERK_PUBLISHABLE_KEY, previewFixtureKey);
});

test("import and plan definitions contain no API module import or package installation", () => {
  const source = fs.readFileSync(path.join(root, "scripts/vercel/build-service.mjs"), "utf8");
  const imports = [...source.matchAll(/^import .+ from "([^"]+)";$/gm)].map(match => match[1]);
  assert.deepEqual(imports, [
    "node:assert/strict", "node:fs", "node:path", "node:url", "node:child_process",
    "./customer-production-env.mjs",
    "./multi-app-production-env.mjs",
  ]);
  const production = fs.readFileSync(path.join(root, "scripts/vercel/customer-production-env.mjs"), "utf8");
  assert.doesNotMatch(production, /\bimport\s*(?:\(|[{*])|\bfrom\s+["']|\bprocess\.env\b/);
  for (const service of map.services) {
    for (const step of createBuildPlan(service.name).steps) {
      assert.ok(!step.args.includes("install"));
      assert.ok(!step.args.includes("dev"));
      assert.ok(!step.args.includes("start"));
      assert.ok(!step.args.includes("@workspace/api-server"));
    }
  }
});

const composerKey = "pk_live_" + Buffer.from("clerk.example.test$").toString("base64");
const composerEnv = {
  GP_QS_MULTI_APP_PRODUCTION_HOSTED_ACCOUNT: "1",
  GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY: composerKey,
  GP_QS_MULTI_APP_PRODUCTION_CLERK_ISSUER: "https://clerk.example.test",
  GP_QS_MULTI_APP_PRODUCTION_ORIGIN: "https://example.test",
};
function composerBuildEnvs(service, extra) {
  const calls = [];
  runBuildPlan(createBuildPlan(service), (c, a, o) => { calls.push(o.env); return { status: 0 }; },
    { PATH: process.env.PATH, VERCEL: "1", VERCEL_ENV: "production", ...composerEnv, ...extra });
  return calls;
}
test("Composer sign-in gate is default off: no identity reaches the Composer build", () => {
  for (const env of composerBuildEnvs("sovereign-wl-composer", {})) {
    assert.equal(env.VITE_CLERK_PUBLISHABLE_KEY, undefined);
    assert.equal(env.GP_QS_COMPOSER_PRODUCTION_SIGNIN, undefined);
  }
});
test("Composer gate on injects identity only into the Composer frontend-build step", () => {
  const calls = composerBuildEnvs("sovereign-wl-composer", { GP_QS_COMPOSER_PRODUCTION_SIGNIN: "1" });
  calls.forEach((env, i) => {
    assert.equal(env.GP_QS_COMPOSER_PRODUCTION_SIGNIN, undefined);
    assert.equal(env.VITE_CLERK_PUBLISHABLE_KEY, i === calls.length - 1 ? composerKey : undefined);
  });
  assert.equal(calls.at(-1).VITE_GP_MULTI_APP_ORIGIN, "https://example.test");
});
test("Composer gate never leaks identity into another non-QS frontend", () => {
  for (const env of composerBuildEnvs("autospec", { GP_QS_COMPOSER_PRODUCTION_SIGNIN: "1" })) {
    assert.equal(env.VITE_CLERK_PUBLISHABLE_KEY, undefined);
  }
});
test("Composer gate fails closed without a validated identity or with a bad value", () => {
  assert.throws(() => runBuildPlan(createBuildPlan("sovereign-wl-composer"), () => ({ status: 0 }),
    { PATH: process.env.PATH, VERCEL: "1", VERCEL_ENV: "production", GP_QS_COMPOSER_PRODUCTION_SIGNIN: "1" }));
  for (const bad of ["true", "2", " 1"]) {
    let calls = 0;
    assert.throws(() => runBuildPlan(createBuildPlan("sovereign-wl-composer"), () => { calls++; return { status: 0 }; },
      { PATH: process.env.PATH, VERCEL: "1", VERCEL_ENV: "production", ...composerEnv, GP_QS_COMPOSER_PRODUCTION_SIGNIN: bad }));
    assert.equal(calls, 0);
  }
});

test("isolated Composer backend configuration never reaches any frontend build child", () => {
  const backend = {
    GP_COMPOSER_API_ENABLED: "1", GP_COMPOSER_ORIGIN: "https://example.test",
    GP_COMPOSER_CLERK_ISSUER: "https://clerk.example.test",
    GP_COMPOSER_CLERK_SECRET_KEY: "synthetic-private-value-not-a-key",
    GP_COMPOSER_DATABASE_URL: "synthetic-private-value-not-a-connection",
    GP_COMPOSER_FUTURE_PRIVATE_INPUT: "synthetic-private-value",
    GP_QS_COMPOSER_VERCEL_TRANSPORT: "vercel-node-raw-v1",
    GP_QS_COMPOSER_DEPLOYMENT_BUILD: "1",
  };
  for (const service of ["sovereign-wl-composer", "guardian-qs", "autospec"]) {
    for (const env of composerBuildEnvs(service, backend)) {
      assert.deepEqual(Object.keys(env).filter(k => k.startsWith("GP_COMPOSER_")), []);
      assert.equal(env.GP_QS_COMPOSER_VERCEL_TRANSPORT, undefined);
      assert.equal(env.GP_QS_COMPOSER_DEPLOYMENT_BUILD, undefined);
    }
  }
});
