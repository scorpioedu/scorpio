import { watchLoginCheck } from "./login-check";

function setup() {
  const script = new EventTarget();
  let finish!: () => void;
  const warmup = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const wait = watchLoginCheck(warmup, script);
  return { wait, script, finish };
}

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

it("detects script failure both before and during submission", async () => {
  const { wait, script } = setup();
  const inFlight = wait();
  script.dispatchEvent(new Event("error"));
  await expect(inFlight).resolves.toBe("script failed");
  await expect(wait()).resolves.toBe("script failed");
  expect(jest.getTimerCount()).toBe(0);
});

it("expires only the current attempt and permits an explicit retry", async () => {
  const { wait, finish } = setup();
  const expired = wait();
  jest.advanceTimersByTime(8000);
  await expect(expired).resolves.toBe("slow");
  const retry = wait();
  finish();
  await expect(retry).resolves.toBe("continue");
  await expect(expired).resolves.toBe("slow");
  expect(jest.getTimerCount()).toBe(0);
});

it("continues when a cached token becomes available despite a failed script", async () => {
  const { wait, script, finish } = setup();
  script.dispatchEvent(new Event("error"));
  finish();
  await Promise.resolve();
  await expect(wait()).resolves.toBe("continue");
});

it("leaves a settled token exchange to Firebase and ignores later script errors", async () => {
  const script = new EventTarget();
  const wait = watchLoginCheck(Promise.reject(new Error("exchange denied")), script);
  await expect(wait()).resolves.toBe("continue");
  script.dispatchEvent(new Event("error"));
  await expect(wait()).resolves.toBe("continue");
  expect(jest.getTimerCount()).toBe(0);
});

it("bounds a stalled check even if the SDK does not insert a script", async () => {
  const wait = watchLoginCheck(new Promise<void>(() => {}), null);
  const pending = wait();
  jest.advanceTimersByTime(7999);
  expect(jest.getTimerCount()).toBe(1);
  jest.advanceTimersByTime(1);
  await expect(pending).resolves.toBe("slow");
  expect(jest.getTimerCount()).toBe(0);
});
