import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import next from "@next/eslint-plugin-next";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import prettier from "eslint-config-prettier/flat";
import globals from "globals";

export default defineConfig([
  globalIgnores([
    ".next/**",
    ".next-e2e/**",
    "out/**",
    "next-env.d.ts",
    "node_modules/**",
  ]),
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  { files: ["**/*.{ts,tsx}"], ...next.configs["core-web-vitals"] },
  { files: ["**/*.{ts,tsx}"], ...reactHooks.configs.flat.recommended },
  prettier,
]);
