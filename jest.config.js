import { createDefaultPreset } from "ts-jest";

const tsJestTransformCfg = createDefaultPreset().transform;

/** @type {import("jest").Config} **/
export default {
  testEnvironment: "jsdom",
  moduleNameMapper: {
    "^rebuttal-protocol/(.*)$": "<rootDir>/protocol/$1",
  },
  transform: {
    ...tsJestTransformCfg,
    "^.+\\.js$": ["ts-jest", { tsconfig: { allowJs: true } }],
    "^.+\\.(html)$": "jest-transform-stub",
  },
  roots: [
    "<rootDir>/test",
  ],
  transformIgnorePatterns: [
    "/node_modules/(?!(uuid)/)",
  ],
};
