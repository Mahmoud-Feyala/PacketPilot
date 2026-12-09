import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";
import { defineConfig, globalIgnores } from "eslint/config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// eslint-config-next@15 still ships the legacy (eslintrc) format, so it is
// adapted to flat config through FlatCompat.
const compat = new FlatCompat({ baseDirectory: __dirname });

const eslintConfig = defineConfig([
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  // Generated output and one-off spike/probe scripts are not app code.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "data/**",
    "docs/**",
    "screenshots/**",
    "scripts/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
