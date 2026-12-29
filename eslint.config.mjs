import js from "@eslint/js";
import { createConnectorEslintConfig } from "@bitsentry/connector-sdk/eslint";
import globals from "globals";

export default [
  ...createConnectorEslintConfig({
    tsconfigRootDir: import.meta.dirname,
    ignores: ["build/**"],
  }),
  {
    ...js.configs.recommended,
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: globals.node,
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
];
