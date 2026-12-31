const { transform, transformIgnorePatterns } = require("./jest.base.cjs");
module.exports = {
  transform,
  transformIgnorePatterns,
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["**/tests/security/*.test.cjs", "**/tests/security/*.test.ts"],
  testTimeout: 30000,
  testPathIgnorePatterns: ["/node_modules/", "/.claude/"],
  modulePathIgnorePatterns: ["<rootDir>/.next/", "<rootDir>/.next-gate/", "<rootDir>/.claude/"],
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
};
