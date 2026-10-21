// Lint do PouPei (vibe-coding-toolkit 790a895, adotado em 19/10/2026).
// JavaScript puro de navegador; tudo em "warn" até a dívida antiga zerar (contagem em docs/quality.md).
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";

import quality from "./eslint-rules/index.cjs";

export default defineConfig([
  js.configs.recommended,
  {
    files: ["app.js", "pub/**/*.js"],
    languageOptions: { sourceType: "script", globals: { ...globals.browser, XLSX: "readonly" } },
  },
  {
    files: ["sw.js"],
    languageOptions: { sourceType: "script", globals: { ...globals.serviceworker } },
  },
  {
    files: ["app.js", "sw.js", "pub/**/*.js"],
    plugins: { quality },
    rules: {
      "no-unused-vars": "warn",
      "no-useless-assignment": "warn",
      "quality/max-lines": ["warn", { max: 350 }],
    },
  },
  {
    files: ["eslint-rules/**/*.cjs"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node } },
  },
  {
    files: ["eslint-rules/**/*.mjs", "*.config.mjs"],
    languageOptions: { globals: { ...globals.node } },
  },
  globalIgnores(["node_modules/**", "vendor/**", "arte/**", "graphify-out/**", "servidor/**"]),
]);
