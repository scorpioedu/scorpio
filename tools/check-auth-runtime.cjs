// Exercise the deployed server bundle where CommonJS cannot require ESM-only modules.
// All calls are anonymous and stop at authentication, before any database writes.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");

async function main() {
  const host = "127.0.0.1";
  const port = "34791";
  const server = spawn(
    process.execPath,
    ["--no-experimental-require-module", ".next/standalone/server.js"],
    {
      env: { ...process.env, HOSTNAME: host, PORT: port },
      stdio: "inherit",
    },
  );
  try {
    for (const [path, body] of [
      ["request-access", { action: "list" }],
      ["register", {}],
      ["email-code/verify", {}],
    ]) {
      const url = `http://${host}:${port}/api/auth/${path}`;
      for (let attempt = 0; ; attempt++) {
        assert.equal(server.exitCode, null, "Standalone server exited before the auth check");
        let response;
        try {
          response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            redirect: "error",
            signal: AbortSignal.timeout(15000),
          });
        } catch (error) {
          if (error.cause?.code !== "ECONNREFUSED" || attempt >= 60) throw error;
          await delay(250);
          continue;
        }
        assert.equal(response.status, 401, `${path} returned HTTP ${response.status}`);
        assert.equal(typeof (await response.json()).error, "string");
        console.log(`${path} loaded and required authentication`);
        break;
      }
    }
  } finally {
    server.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
