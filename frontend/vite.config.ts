import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    tailwindcss(),
    sveltekit({
      compilerOptions: {
        // Force runes mode for the project, except for libraries. Can be removed in svelte 6.
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
      },

      // Fully client-side SPA: a static fallback page is generated and the app
      // is rendered entirely in the browser. The parent application will own
      // all API / WebSocket integration.
      adapter: adapter({
        fallback: "index.html",
      }),
    }),
  ],
});
