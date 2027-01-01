import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import eslint from "@eslint/js";
import jest from "eslint-plugin-jest";
import { importX } from "eslint-plugin-import-x";

export default defineConfig([
  globalIgnores(["dist/**", "*.mjs", "*.js", "protocol/**"]),
  eslint.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["test/*.ts"],
        },
      },
    },
  },
  {
    files: ["**/*.ts"],
    plugins: {
      "import-x": importX,
    },
    rules: {
      "import-x/first": "error",
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          args: "all",
          argsIgnorePattern: "^_",
          caughtErrors: "all",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          varsIgnorePattern: "^_",
        },
      ],
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/naming-convention": [
        "error",
        {
          selector: "default",
          format: ["snake_case"],
          leadingUnderscore: "allow",
        },
        {
          selector: "variable",
          modifiers: ["const"],
          format: ["snake_case", "UPPER_CASE"],
          leadingUnderscore: "allow",
        },
        {
          selector: "typeLike",
          format: ["PascalCase"],
        },
        {
          selector: "enumMember",
          format: ["UPPER_CASE"],
        },
        {
          selector: [
            "objectLiteralProperty",
            "objectLiteralMethod",
            "typeProperty",
            "classicAccessor",
          ],
          format: null,
        },
      ],
    },
  },
  {
    files: ["**/*.test.ts"],
    ...jest.configs["flat/recommended"],
    rules: {
      ...jest.configs["flat/recommended"].rules,
      "@typescript-eslint/unbound-method": "off",
      "jest/unbound-method": "error",
      "jest/consistent-test-it": "warn",
      "jest/expect-expect": "warn",
      "jest/max-nested-describe": 1,
      "jest/no-standalone-expect": "warn",
      "jest/prefer-expect-assertions": "warn",
      "jest/prefer-importing-jest-globals": "error",
      "jest/prefer-lowercase-title": "warn",
      "jest/prefer-to-have-length": "warn",
      "jest/require-to-throw-message": "warn",
      "jest/no-done-callback": "off",
    },
  },
]);
