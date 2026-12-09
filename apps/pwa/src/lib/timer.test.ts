import { describe, expect, it } from "vitest";
import { createTimer, formatClock, isExpired, pauseTimer, remainingMs, resetTimer, startTimer } from "./timer.ts";

describe("deadline-based timer", () => {
  it("counts down from an absolute deadline, not ticks", () => {
    const t = startTimer(createTimer(60_000), 1_000);
    expect(t.endsAt).toBe(61_000);
    expect(remainingMs(t, 31_000)).toBe(30_000);
    // A long gap (background throttling / reload) does not drift.
    expect(remainingMs(t, 1_000_000)).toBe(0);
    expect(isExpired(t, 61_000)).toBe(true);
  });

  it("pauses, resumes and resets", () => {
    let t = startTimer(createTimer(10_000), 0);
    t = pauseTimer(t, 4_000);
    expect(t.status).toBe("paused");
    expect(remainingMs(t, 999_999)).toBe(6_000);
    t = startTimer(t, 10_000);
    expect(t.endsAt).toBe(16_000);
    t = resetTimer(t);
    expect(t).toEqual(createTimer(10_000));
  });

  it("is idempotent for repeated start/pause", () => {
    const t = startTimer(createTimer(5_000), 0);
    expect(startTimer(t, 2_000)).toBe(t);
    const p = pauseTimer(t, 1_000);
    expect(pauseTimer(p, 3_000)).toBe(p);
  });

  it("formats as a clock", () => {
    expect(formatClock(65_000)).toBe("01:05");
    expect(formatClock(3_600_000 + 1_000)).toBe("1:00:01");
    expect(formatClock(400)).toBe("00:01");
  });
});
