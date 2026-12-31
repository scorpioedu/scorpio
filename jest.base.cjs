/** @type {import("jest").Config} **/
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  // Node 22 loads domutils v4 through htmlparser2's require(). Jest needs the
  // ESM package and its nested dependencies compiled for its CommonJS runtime.
  transformIgnorePatterns: [
    "<rootDir>/node_modules/",
    "<rootDir>/functions/node_modules/(?!domutils/)",
  ],
  transform: {
    "functions/node_modules/domutils/.+\\.js$": [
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
