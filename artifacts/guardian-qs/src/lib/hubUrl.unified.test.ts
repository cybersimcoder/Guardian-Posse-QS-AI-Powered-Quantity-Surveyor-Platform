import {afterEach,expect,it,vi} from "vitest";
import {hubAppOrigin,resolveHubUrl} from "./hubUrl";
afterEach(()=>vi.unstubAllEnvs());
it("keeps integrated native tools on their current origin rather than dormant legacy listeners",()=>{
  vi.stubEnv("VITE_JACOB_SINGLE_FRONTEND","1");
  expect(resolveHubUrl("/guardianposse-grid/pcm4")).toBe("/guardianposse-grid/pcm4");
  expect(resolveHubUrl("/kojie-tools/alara?project=example")).toBe("/kojie-tools/alara?project=example");
  expect(hubAppOrigin("/sovereign-wl-composer")).toBe("");
});
