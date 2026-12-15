import { defineConfig } from "orval";
import { env } from "process";

const apiBaseUrl = (env.PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/+$/, "");

export default defineConfig({
  backend: {
    input: `${apiBaseUrl}/openapi.json`,
    output: {
      mode: "split",
      target: "./src/api/backend.ts",
      schemas: "./src/api/model",
      client: "svelte-query",
      baseUrl: apiBaseUrl,
    },
  },
});