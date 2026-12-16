"use strict";

// Source-contract definitions for the separately selected local build checks.
// Command strings are inspected as data, never executed by this file. These
// definitions do not import application/package modules or launch processes,
// services, providers, installers, proofs or native workers.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const MANIFEST_PATH = path.resolve(__dirname, "../package.json");
const SHARED_DECLARATIONS = "pnpm run typecheck:libs";
const SDK_BUILD = "pnpm --filter @guardian-posse/nucleus-sdk run build";
const CONSUMER_TYPECHECK =
  'pnpm -r --filter "./artifacts/**" --filter "./scripts" --if-present run typecheck';
const EXPECTED_ROOT_BUILD =
  "pnpm run test:mac-nucleus-build && pnpm run typecheck && pnpm -r --if-present run build";
const EXPECTED_HOSTED_BUILD = [
  SDK_BUILD,
  "pnpm run test:mac-nucleus-build",
  "pnpm run typecheck",
  'pnpm -r --filter "./artifacts/**" --if-present run build',
].join(" && ");

function readScripts() {
  // Read the candidate's manifest only, regardless of the runner's cwd.
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")).scripts;
}

function assertBuildOrder(scripts) {
  assert.equal(scripts["typecheck:libs"], "tsc --build");
  assert.equal(
    scripts.typecheck,
    [SHARED_DECLARATIONS, SDK_BUILD, CONSUMER_TYPECHECK].join(" && "),
  );
  assert.equal(scripts.build, EXPECTED_ROOT_BUILD);
  assert.equal(scripts["build:vercel"], EXPECTED_HOSTED_BUILD);
}

test("shared declarations and Nucleus compilation precede consumer typechecking", () => {
  assertBuildOrder(readScripts());
});

test("all preparation stages use fail-fast sequencing", () => {
  assert.deepEqual(
    readScripts().typecheck.split(" && "),
    [SHARED_DECLARATIONS, SDK_BUILD, CONSUMER_TYPECHECK],
  );
});

test("the existing artifact and scripts consumer filters remain unchanged", () => {
  assert.equal(readScripts().typecheck.split(" && ")[2], CONSUMER_TYPECHECK);
});

test("the root Mac safety, typecheck and recursive build sequence is preserved", () => {
  assert.equal(readScripts().build, EXPECTED_ROOT_BUILD);
});

test("the hosted command prepares SDK consumers and retains the Mac software safety gate", () => {
  assert.equal(readScripts()["build:vercel"], EXPECTED_HOSTED_BUILD);
});

test("the hosted recursive build selects artifacts rather than offline native packaging", () => {
  assert.equal(
    readScripts()["build:vercel"].split(" && ")[3],
    'pnpm -r --filter "./artifacts/**" --if-present run build',
  );
});

// Mutations become in-memory negative controls only in an explicitly selected,
// separately authorized run of this file. They create
// no fixture files, generated SDK outputs, dependency links or external calls.
const rejectedVariants = [
  {
    name: "missing SDK preparation",
    change: {
      typecheck: [SHARED_DECLARATIONS, CONSUMER_TYPECHECK].join(" && "),
    },
  },
  {
    name: "SDK compilation after its consumers",
    change: {
      typecheck: [SHARED_DECLARATIONS, CONSUMER_TYPECHECK, SDK_BUILD].join(" && "),
    },
  },
  {
    name: "missing shared declaration preparation",
    change: {
      typecheck: [SDK_BUILD, CONSUMER_TYPECHECK].join(" && "),
    },
  },
  {
    name: "semicolon continuation after a preparation failure",
    change: {
      typecheck: `${SHARED_DECLARATIONS} && ${SDK_BUILD}; ${CONSUMER_TYPECHECK}`,
    },
  },
  {
    name: "fallback to consumer typechecking after an SDK build failure",
    change: {
      typecheck: `${SHARED_DECLARATIONS} && ${SDK_BUILD} || ${CONSUMER_TYPECHECK}`,
    },
  },
  {
    name: "background SDK compilation racing consumer typechecking",
    change: {
      typecheck: `${SHARED_DECLARATIONS} && ${SDK_BUILD} & ${CONSUMER_TYPECHECK}`,
    },
  },
  {
    name: "broadened consumer scope",
    change: {
      typecheck: `${SHARED_DECLARATIONS} && ${SDK_BUILD} && pnpm -r --if-present run typecheck`,
    },
  },
  {
    name: "removal of the scripts consumer filter",
    change: {
      typecheck: `${SHARED_DECLARATIONS} && ${SDK_BUILD} && pnpm -r --filter "./artifacts/**" --if-present run typecheck`,
    },
  },
  {
    name: "removal of the root Mac safety stage",
    change: {
      build: "pnpm run typecheck && pnpm -r --if-present run build",
    },
  },
  {
    name: "root application build before typechecking",
    change: {
      build: "pnpm run test:mac-nucleus-build && pnpm -r --if-present run build && pnpm run typecheck",
    },
  },
  {
    name: "shared declaration command changed",
    change: {
      "typecheck:libs": "tsc --build --dry",
    },
  },
  {
    name: "hosted build broadened to offline native packaging",
    change: {
      "build:vercel": `${SDK_BUILD} && pnpm run test:mac-nucleus-build && pnpm run typecheck && pnpm -r --if-present run build`,
    },
  },
  {
    name: "hosted build omits the Mac software safety gate",
    change: {
      "build:vercel": `${SDK_BUILD} && pnpm run typecheck && pnpm -r --filter "./artifacts/**" --if-present run build`,
    },
  },
];

for (const variant of rejectedVariants) {
  test(`rejects ${variant.name}`, () => {
    const scripts = readScripts();
    // A valid control is required before evaluating the single mutation, so
    // an unrelated source regression cannot masquerade as mutation rejection.
    assertBuildOrder(scripts);
    assert.throws(
      () => assertBuildOrder({ ...scripts, ...variant.change }),
      assert.AssertionError,
    );
  });
}
