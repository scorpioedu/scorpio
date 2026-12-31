const base = require("./jest.base.cjs");
module.exports = {
  ...base,
  testMatch: ["<rootDir>/tests/private/**/*.test.ts"],
  setupFiles: [...base.setupFiles, "<rootDir>/tests/helpers/course-content.ts"],
  reporters: ["default", "<rootDir>/tests/no-skipped-tests.cjs"],
};
