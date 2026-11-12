import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "src/services/verigateNucleusExchange.test.ts",
      "src/services/verigateNucleusCanonical.test.ts",
      "src/services/verigateNucleusAuthority.test.ts",
      "src/services/verigateNucleusTransport.test.ts",
      "src/services/verigateNucleusOperational.test.ts",
      "src/routes/verigate-nucleus-operator.test.ts",
      "src/services/pcmRoundTripSandbox.test.ts",
      "scripts/nucleus-verigate-exercise.test.ts",
    ],
    pool: "threads", restoreMocks: true, clearMocks: true, testTimeout: 30_000,
  },
});
