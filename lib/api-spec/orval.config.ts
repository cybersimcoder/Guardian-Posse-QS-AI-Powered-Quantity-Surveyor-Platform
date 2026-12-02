import { defineConfig, InputTransformerFn } from "orval";
import path from "path";

const root = path.resolve(__dirname, "..", "..");
const apiClientReactSrc = path.resolve(root, "lib", "api-client-react", "src");
const apiZodSrc = path.resolve(root, "lib", "api-zod", "src");

// Our exports make assumptions about the title of the API being "Api" (i.e. generated output is `api.ts`).
const titleTransformer: InputTransformerFn = (config) => {
  config.info ??= {};
  config.info.title = "Api";

  return config;
};

const documentsTransformer: InputTransformerFn = (config) => {
  config.info.title = "Api";
  config.paths = Object.fromEntries(Object.entries(config.paths ?? {}).filter(([key]) =>
    key.startsWith("/white-label-documents/")));
  return config;
};

export default defineConfig({
  "documents-client": {
    input: {
      target: "./openapi.yaml",
      parserOptions: { externalRefs: { allow: ["./customer-communications.yaml", "./white-label-documents.yaml", "./jacob-cmmc.yaml"] } },
      override: { transformer: documentsTransformer },
    },
    output: {
      target: path.resolve(apiClientReactSrc, "documents/api.ts"),
      client: "react-query", mode: "split", baseUrl: "/api", clean: true,
      override: {
        fetch: { includeHttpResponseReturnType: false },
        mutator: { path: path.resolve(apiClientReactSrc, "custom-fetch.ts"), name: "customFetch" },
      },
    },
  },
  "documents-zod": {
    input: {
      target: "./openapi.yaml",
      parserOptions: { externalRefs: { allow: ["./customer-communications.yaml", "./white-label-documents.yaml", "./jacob-cmmc.yaml"] } },
      override: { transformer: documentsTransformer },
    },
    output: {
      target: path.resolve(apiZodSrc, "documents/api.ts"),
      client: "zod", mode: "split", clean: true,
      override: { zod: { version: 4 } },
    },
  },
  "api-client-react": {
    input: {
      target: "./openapi.yaml",
      parserOptions: { externalRefs: { allow: ["./customer-communications.yaml", "./white-label-documents.yaml", "./jacob-cmmc.yaml"] } },
      override: {
        transformer: titleTransformer,
      },
    },
    output: {
      workspace: apiClientReactSrc,
      target: "generated",
      client: "react-query",
      mode: "split",
      baseUrl: "/api",
      clean: true,
      prettier: true,
      override: {
        fetch: {
          includeHttpResponseReturnType: false,
        },
        mutator: {
          path: path.resolve(apiClientReactSrc, "custom-fetch.ts"),
          name: "customFetch",
        },
      },
    },
  },
  zod: {
    input: {
      target: "./openapi.yaml",
      parserOptions: { externalRefs: { allow: ["./customer-communications.yaml", "./white-label-documents.yaml", "./jacob-cmmc.yaml"] } },
      override: {
        transformer: titleTransformer,
      },
    },
    output: {
      workspace: apiZodSrc,
      client: "zod",
      target: "generated",
      schemas: { path: "generated/types", type: "typescript" },
      mode: "split",
      clean: true,
      prettier: true,
      override: {
        zod: {
          version: 4,
          coerce: {
            query: ['boolean', 'number', 'string'],
            param: ['boolean', 'number', 'string'],
          },
        },
        useDates: true,
      },
    },
  },
});
