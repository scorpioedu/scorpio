import { toast, toastDuration, toastStore } from "@/lib/toast";

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  toastStore.release();
  for (const t of [...toastStore.get()]) toast.dismiss(t.id);
  jest.useRealTimers();
});

const titles = () => toastStore.get().map((t) => t.title);

describe("toast", () => {
  it("shows every status in order and closes each in its own time", () => {
    toast("plain");
    toast.success("good", { duration: 8000 });
    toast.warning("careful");
    expect(toastStore.get().map((t) => t.status)).toEqual(["neutral", "success", "warning"]);
    jest.advanceTimersByTime(4000);
    expect(titles()).toEqual(["good"]);
    jest.advanceTimersByTime(4000);
    expect(titles()).toEqual([]);
  });

  it("gives long messages longer, up to a limit", () => {
    expect(toastDuration("Saved")).toBe(4000);
    expect(toastDuration("x".repeat(100))).toBe(7000);
    expect(toastDuration("x".repeat(1000))).toBe(10_000);
  });

  it("stops the countdown while held and then gives back the time that was left", () => {
    toast("reading");
    jest.advanceTimersByTime(3000);
    toastStore.hold();
    jest.advanceTimersByTime(60_000);
    expect(titles()).toEqual(["reading"]);
    toast("arrived while held");
    toastStore.release();
    jest.advanceTimersByTime(1000);
    expect(titles()).toEqual(["arrived while held"]);
  });

  it("tells subscribers, and returns a new list only when something changed", () => {
    const seen = jest.fn();
    const stop = toastStore.subscribe(seen);
    const before = toastStore.get();
    expect(toastStore.get()).toBe(before);
    const id = toast.error("no");
    toast.dismiss(id);
    stop();
    toast.info("unheard");
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it("drops the oldest past the limit", () => {
    for (let i = 0; i < 10; i++) toast(`t${i}`);
    expect(titles()).toHaveLength(8);
    expect(titles()[0]).toBe("t2");
  });
});
