/**
 * Starts the local Firebase Emulator Suite (Auth, Firestore, Storage), waits for
 * readiness, seeds the demo accounts/notifications, and launches Next.js dev
 * bound to those emulators on port 3100 (override with PORT or --port=N).
 *
 * Usage:
 *   npm run dev:local
 *   npm run dev:local -- --no-seed --port=3100
 */
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const EMULATOR_HOST = "127.0.0.1";
const EMULATOR_PORTS = { auth: 9099, firestore: 8080, storage: 9199 };
const PROJECT_ID = "demo-scorpio";

function parseArgs(argv) {
  let port = Number(process.env.PORT || 3100);
  let seed = true;
  for (const arg of argv) {
    if (arg === "--no-seed") seed = false;
    else if (arg.startsWith("--port=")) {
      const parsed = Number(arg.slice("--port=".length));
      if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) port = parsed;
    }
  }
  return { port, seed };
}

function isPortOpen(port, host = EMULATOR_HOST) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    const done = (open) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(500);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

async function waitForPorts(ports, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const checks = await Promise.all(ports.map((p) => isPortOpen(p)));
    if (checks.every(Boolean)) return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ports: ${ports.join(", ")}`);
}

function spawnGroup(command, args, env) {
  return spawn(command, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: "inherit",
    detached: process.platform !== "win32",
  });
}

function killGroup(child, signal = "SIGTERM") {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    if (process.platform !== "win32" && child.pid) {
      process.kill(-child.pid, signal);
    } else {
      child.kill(signal);
    }
  } catch {
    // Child already exited.
  }
}

function runOnce(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} exited with code ${code}`));
    });
  });
}

async function main() {
  const { port, seed } = parseArgs(process.argv.slice(2));

  if (await isPortOpen(port)) {
    throw new Error(`Port ${port} is already in use.`);
  }

  const emulatorEnv = {
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "true",
    NEXT_PUBLIC_FIREBASE_API_KEY: "demo-api-key",
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: `${PROJECT_ID}.firebaseapp.com`,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${PROJECT_ID}.appspot.com`,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
    NEXT_PUBLIC_FIREBASE_APP_ID: "1:000000000000:web:demo",
    NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_PORT: String(EMULATOR_PORTS.auth),
    NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_PORT: String(EMULATOR_PORTS.firestore),
    NEXT_PUBLIC_FIREBASE_STORAGE_EMULATOR_PORT: String(EMULATOR_PORTS.storage),
    FIREBASE_PROJECT_ID: PROJECT_ID,
    FIRESTORE_EMULATOR_HOST: `${EMULATOR_HOST}:${EMULATOR_PORTS.firestore}`,
    FIREBASE_AUTH_EMULATOR_HOST: `${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`,
    FIREBASE_STORAGE_EMULATOR_HOST: `${EMULATOR_HOST}:${EMULATOR_PORTS.storage}`,
    SCORPIO_BUILD_DIR: process.env.SCORPIO_BUILD_DIR || ".next-emulator",
  };

  let emulators = null;
  let nextDev = null;
  let shuttingDown = false;

  const shutdown = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    killGroup(nextDev, "SIGTERM");
    killGroup(emulators, "SIGTERM");
    setTimeout(() => {
      killGroup(nextDev, "SIGKILL");
      killGroup(emulators, "SIGKILL");
      process.exit(exitCode);
    }, 3000).unref();
  };

  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(sig, () => shutdown(0));
  }

  const alreadyRunning = (
    await Promise.all(Object.values(EMULATOR_PORTS).map((p) => isPortOpen(p)))
  ).every(Boolean);

  if (alreadyRunning) {
    console.log("[dev:local] Reusing already-running Firebase emulators.");
  } else {
    console.log("[dev:local] Starting Firebase emulators...");
    emulators = spawnGroup(
      "npx",
      ["firebase", "emulators:start", "--only", "auth,firestore,storage", "--project", PROJECT_ID],
      {},
    );
    emulators.once("exit", (code) => {
      if (!shuttingDown) {
        console.error(`[dev:local] Firebase emulators exited unexpectedly (${code ?? "signal"}).`);
        shutdown(code || 1);
      }
    });
    await waitForPorts(Object.values(EMULATOR_PORTS));
  }

  if (seed) {
    console.log("[dev:local] Seeding demo accounts and notifications...");
    await runOnce(process.execPath, ["tools/seed-emulator-demo.cjs"], emulatorEnv);
    await runOnce(process.execPath, ["tools/seed-teacher-demo.cjs"], emulatorEnv);
  }

  console.log(`[dev:local] Starting Next.js dev server at http://localhost:${port} ...`);
  nextDev = spawnGroup("npx", ["next", "dev", "--webpack", "-p", String(port)], emulatorEnv);
  nextDev.once("exit", (code) => {
    if (!shuttingDown) {
      shutdown(code ?? 0);
    }
  });
}

main().catch((err) => {
  console.error("[dev:local]", err instanceof Error ? err.message : err);
  process.exit(1);
});
