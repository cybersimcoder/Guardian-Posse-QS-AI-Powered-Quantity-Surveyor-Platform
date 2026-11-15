import { defineConfig } from "vitest/config";
export default defineConfig({
  // A cloud-only source export does not contain native release archives.
  // Native delivery acceptance remains a separate, unchanged qualification.
  test: { include: ["qualification/cloudColdBoot.qualification.ts"], testTimeout: 280_000,
    hookTimeout: 30_000, fileParallelism: false, maxWorkers: 1 },
});
