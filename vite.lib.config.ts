import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// One output file per component, so apps can import a single one without the rest
export default defineConfig({
  plugins: [react()],
  build: {
    lib: { entry: "src/index.ts", formats: ["es"] },
    minify: false,
    rollupOptions: {
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^@hugeicons\//],
      output: { preserveModules: true, preserveModulesRoot: "src", entryFileNames: "[name].js", banner: '"use client";' },
    },
  },
});
