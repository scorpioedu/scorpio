// Admin 14 uses jose, and its Storage client dynamically imports node-fetch via
// teeny-request. Compile this chain for Jest's CommonJS runtime in both installs.
const adminModules = "jose|teeny-request|node-fetch|data-uri-to-buffer|fetch-blob|formdata-polyfill";

/** @type {import("jest").Config} **/
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  transformIgnorePatterns: [
    `<rootDir>/node_modules/(?!(?:${adminModules})/)`,
    `<rootDir>/functions/node_modules/(?!(?:domutils|${adminModules})/)`,
  ],
  transform: {
    [`node_modules/(?:domutils|${adminModules})/.+\\.js$`]: [
      "ts-jest",
      { tsconfig: { allowJs: true, module: "CommonJS" } },
    ],
  },
  setupFiles: ["<rootDir>/jest.env.cjs"],
  // src/lib/content/spec.ts is the problem-spec module, not a test, though its name matches jest's "spec" pattern.
  testPathIgnorePatterns: [
    "/node_modules/",
    "/tests/security/",
    "/.firebase/",
    "/.claude/",
    "/e2e/",
    "/src/lib/content/spec\\.ts$",
  ],
  modulePathIgnorePatterns: ["<rootDir>/.next/", "<rootDir>/.next-gate/", "<rootDir>/.claude/"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    // Animated icons ship as ESM-only subpaths; tests get a still stand-in.
    "^@animateicons/react/lucide/.+$": "<rootDir>/__mocks__/animated-icon.cjs",
  },
};
