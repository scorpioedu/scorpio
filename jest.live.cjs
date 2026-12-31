const base = require("./jest.base.cjs");
const testMatch = [];
if (process.env.RUN_CLAUDE_LIVE === "1")
  testMatch.push("<rootDir>/__tests__/claude-live.live.test.ts");
if (process.env.RUN_GRADING_EVAL === "1")
  testMatch.push("<rootDir>/__tests__/grading-eval.live.test.ts");
if (!testMatch.length)
  throw new Error(
    "Live AI is off. Explicitly set RUN_CLAUDE_LIVE=1 or RUN_GRADING_EVAL=1 to permit paid requests.",
  );
module.exports = { ...base, testMatch };
