// Jest normally succeeds when a suite contains skipped cases. Surface accidental
// skips, focused tests and unfinished cases in CI without blocking local -t filters.
class NoSkippedTests {
  onRunComplete(_contexts, result) {
    const skipped = result.numPendingTests + result.numTodoTests;
    if (skipped || result.numPendingTestSuites) {
      this.error = new Error("Unexpected skipped or todo Jest tests: " + skipped);
      console.error(this.error.message);
    }
  }
  getLastError() {
    return this.error;
  }
}
module.exports = NoSkippedTests;
