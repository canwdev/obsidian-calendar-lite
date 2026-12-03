import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";

const root = import.meta.dirname;

/** Copies the static plugin files next to the bundle so `dist/` can be dropped straight into a vault. */
function copyStaticFiles(): Plugin {
  return {
    name: "copy-static-files",
    closeBundle() {
      const out = resolve(root, "dist");
      mkdirSync(out, { recursive: true });
      for (const file of ["manifest.json", "styles.css"]) {
        copyFileSync(resolve(root, file), resolve(out, file));
      }
    },
  };
}

export default defineConfig({
  plugins: [vue(), copyStaticFiles()],
  // Library builds do not get this for free: without it Vue ships its dev build
  // and references `process`, which does not exist inside Obsidian.
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    "process.env": "{}",
  },
  build: {
    target: "es2018",
    sourcemap: false,
    copyPublicDir: false,
    outDir: "dist",
    emptyOutDir: true,
    lib: {
      entry: "src/main.ts",
      formats: ["cjs"],
      fileName: () => "main.js",
    },
    rollupOptions: {
      // Provided by Obsidian at runtime, never bundled.
      external: ["obsidian", "electron"],
      output: {
        exports: "default",
      },
    },
  },
});
