import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["qualification/cloudColdBoot.qualification.ts",
    "src/lib/sovereignPackage.nativeDelivery.test.ts"], testTimeout: 280_000,
    hookTimeout: 30_000, fileParallelism: false, maxWorkers: 1 },
});
