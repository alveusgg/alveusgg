import { adapterOas } from "@kubb/adapter-oas";
import type { UserConfig } from "@kubb/core";
import { parserTs } from "@kubb/parser-ts";
import { pluginFetch } from "@kubb/plugin-fetch";
import { pluginTs } from "@kubb/plugin-ts";
import { pluginZod } from "@kubb/plugin-zod";

import openapi from "./openapi.json" with { type: "json" };

// The config runs in Node, but the package's tsconfig leaves out Node's types.
declare const process: { env: Record<string, string | undefined> };

// The Kubb CLI sends anonymous usage telemetry unless this is set. It reads the
// variable when sending, after loading this config.
process.env.KUBB_DISABLE_TELEMETRY = "1";

type Operation = {
  requestBody?: { required?: boolean; content?: Record<string, unknown> };
};

// Copy the spec so the patches below don't touch the imported module.
const spec = structuredClone(openapi) as unknown as {
  paths: Record<string, Record<string, Operation>>;
};

for (const operations of Object.values(spec.paths)) {
  for (const operation of Object.values(operations)) {
    // hono-openapi never marks request bodies as required, but the control
    // API rejects every missing JSON body: most schemas have required
    // fields, and the two that don't (`/ptz/load`, `/ptz/rptz`) use a Zod
    // refinement requiring at least one field, which OpenAPI can't express.
    if (operation.requestBody?.content?.["application/json"]) {
      operation.requestBody.required = true;
    }
  }
}

export default {
  input: spec,
  output: {
    path: "src/generated",
    clean: true,
    format: "prettier",
  },
  adapter: adapterOas({ integerType: "number" }),
  parsers: [parserTs()],
  plugins: [
    pluginTs({ output: { path: "types.ts" } }),
    pluginZod({ output: { path: "zod.ts" }, inferred: true }),
    pluginFetch({
      output: { path: "sdk.ts" },
      // Match the previous client: failed requests resolve with `error`
      // rather than throwing, unless a call passes `throwOnError: true`.
      throwOnErrorDefault: false,
      validator: { response: "zod" },
    }),
  ],
} satisfies UserConfig;
