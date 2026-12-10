import { hash } from "./production-dependency-inputs.mjs";

const packages = [
  ["@azure/msal-node", "7.1.1", "@azure+msal-node@7.1.1", "c1dbba16c004a1a222ee5135a563b3a8a35821ea7fad66a1774c3931a0b3d322"],
  ["@clerk/backend", "3.23.1", "@clerk+backend@3.23.1_react-dom@19.1.4_react@19.1.4__react@19.1.4", "86633c13041da34aabb87431036810b4e9850a99c83cf14d1144dfc1bc75a436"],
  ["@google-cloud/storage", "7.19.0", "@google-cloud+storage@7.19.0", "00e8483c2c98209a2f054ee3f67fb9d4666921e6175e47f675baee32f19a9a00"],
  ["gtoken", "7.1.0", "gtoken@7.1.0", "0925167cc590953b07575b64f80ec0ff5407631bbdd016f279fceb612b4c8de7"],
  ["jose", "6.2.4", "jose@6.2.4", "25d0c4953fd08fa978a2ed9bc1fb9bccae33d4dfd0d4a3ee3f232dad68c0f769"],
  ["twilio", "5.3.2", "twilio@5.3.2", "16fe265c50c5c6d0e8201f5d362ea7acfeb0e728230d8543bbe26cab0167ff2a"],
];
const files = [
  [0, "src/config/Configuration.ts", 8888, "6a0d99d1677a35922bce0cb97b23fc0787b454f1ef2f1562a6836e80762ea104", 1],
  [0, "types/config/Configuration.d.ts", 5981, "0d9b0b2b9b82e97786f86efc07cf62b74dc46bfcb4d90387cd306cd0aa2516ed", 1],
  [1, "dist/fixtures/index.d.ts", 8892, "ecb1bfbd1693ee86aab0ac89edc0b230edbd5d21e394d14fe33797d11bab8953", 1],
  [2, "build/cjs/src/storage.js", 47308, "d6f84f6f3ee2fd451faa07f4df297c54e1603c89c85440aac240b870de726e45", 1],
  [2, "build/cjs/src/storage.d.ts", 27046, "d90b7e433245817ff6432383b21fcc994c122a0c05594197ac2854352935e811", 1],
  [2, "build/esm/src/storage.js", 46395, "9e96ffa93fa87716af4acf291be86ff8feed951c17b0a1c171da2fa2b4ee7267", 1],
  [2, "build/esm/src/storage.d.ts", 27046, "d90b7e433245817ff6432383b21fcc994c122a0c05594197ac2854352935e811", 1],
  [3, "README.md", 5527, "9fa01d5857ddf1c44e258d456f8898a49262330cba90c983c07e428696f66957", 1],
  [4, "dist/webapi/key/import.js", 2371, "b4e122bd70624cdbca8ca2e002e85540ac6f20e2c5c72c2b4b93e8e8ba4f2f5d", 1],
  [5, "lib/rest/chat/v1/credential.d.ts", 13650, "22f2330239f6181a71695084f320e4e565d8b94f43976b0f57fb0f80ddfcfba1", 2],
  [5, "lib/rest/chat/v2/credential.d.ts", 13571, "e4ea825f5d7e8b96fcc9d46ce8ef1f7885f6b6b2aaa12451272dde9569cdec7b", 2],
  [5, "lib/rest/conversations/v1/credential.d.ts", 13457, "ec4d3cba1093aa99ee9721880ca0ade04730244629e7ed42f9a4f3d36f3838a3", 2],
  [5, "lib/rest/notify/v1/credential.d.ts", 13681, "87f719002581d1d0f5dc42f20fd6464f9516a6fa52f5f417668cedc7dc32eede", 2],
];

export function isolatedContentScope() {
  return {
    sourceCommit: "95342caa4488df5faa8bd62ce59a665c7ee7bf40",
    rootLockSha256: "112dd79a798e1ab1ed508fa45c532397bff6a61eb55610bfb01b95127f647dcc",
    provenanceReportSha256: "e4981a58946cbb4cb0ec2e2d4d4be9eb4fa76db73b379e94370e15047d71ea97",
    omissionBasis: "UNEXPORTED_DECLARATION_NO_LITERAL_FIXTURES_REFERENCE_IN_SIBLING_JS_TS_JSON_NOT_RUNTIME_CLOSURE",
    rules: files.map(([index, suffix, size, sha256, markerCount]) => {
      const [packageName, packageVersion, snapshot, manifestSha256] = packages[index];
      const prefix = `node_modules/.pnpm/${snapshot}/node_modules/${packageName}`;
      return { path: `${prefix}/${suffix}`, size, sha256, markerCount,
        manifestPath: `${prefix}/package.json`, manifestSha256, packageName, packageVersion,
        disposition: index === 1 ? "OMIT_EXACT_FIXTURE" : "RETAIN_EXACT_DELIMITER" };
    }),
  };
}

export function isolatedContentPolicy(scope = isolatedContentScope()) {
  return { schema: "gp.source-only.isolated-content-policy.v1",
    scopeSha256: hash(Buffer.from(JSON.stringify(scope))), approval: "NOT_GRANTED",
    productionAuthorized: false, runtimeCompatibilityVerified: false, releaseReady: false };
}
