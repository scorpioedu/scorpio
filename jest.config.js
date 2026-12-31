const base = require("./jest.base.cjs");

// Public discovery stays offline even on a developer checkout with private files or live flags.
module.exports = {
  ...base,
  testPathIgnorePatterns: [
    ...base.testPathIgnorePatterns,
    "<rootDir>/tests/private/",
    "\\.live\\.test\\.ts$",
  ],
};
