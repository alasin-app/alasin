// SPDX-License-Identifier: MIT
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", ".alasin/", ".wrangler/", ".local/", "deployments/", "node_modules/", "coverage/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
    },
  },
  {
    files: ["src/web/**"],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      // Text reaches the page only through Preact, which escapes it: no HTML strings (Security Model).
      "no-restricted-syntax": [
        "error",
        { selector: "MemberExpression[property.name=/^(innerHTML|outerHTML)$/]", message: "Build elements with Preact instead of setting HTML." },
        { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: "Build elements with Preact instead of inserting HTML." },
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: "Build elements with Preact instead of setting HTML." },
      ],
    },
  },
  {
    files: ["src/web/**", "src/worker/**", "src/shared/**"],
    rules: { "no-console": ["error", { allow: ["warn", "error"] }] },
  },
);
