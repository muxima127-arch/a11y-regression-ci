import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["node_modules/", "dist/", ".browsers/", "a11y-report/", "demo/out/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
