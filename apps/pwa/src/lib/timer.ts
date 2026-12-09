/**
 * Deadline-based countdown: state stores an absolute end time, never a tick count, so it stays
 * correct across reloads, background throttling and app restarts. A convenience only: it does
 * not control the machine and cannot ring while the screen is locked.
 */
export type TimerStatus = "idle" | "running" | "paused";

export interface TimerState {
  durationMs: number;
  status: TimerStatus;
  /** Epoch ms when a running timer reaches zero. */
  endsAt: number | null;
  /** Remaining ms while idle/paused. */
  remainingMs: number;
}

export function createTimer(durationMs: number): TimerState {
  return { durationMs, status: "idle", endsAt: null, remainingMs: durationMs };
}

export function startTimer(t: TimerState, now: number): TimerState {
  if (t.status === "running") return t;
  const remaining = t.remainingMs > 0 ? t.remainingMs : t.durationMs;
  return { ...t, status: "running", endsAt: now + remaining, remainingMs: remaining };
}

export function pauseTimer(t: TimerState, now: number): TimerState {
  if (t.status !== "running" || t.endsAt === null) return t;
  return { ...t, status: "paused", endsAt: null, remainingMs: Math.max(0, t.endsAt - now) };
}

export function resetTimer(t: TimerState): TimerState {
  return createTimer(t.durationMs);
}

export function remainingMs(t: TimerState, now: number): number {
  return t.status === "running" && t.endsAt !== null ? Math.max(0, t.endsAt - now) : t.remainingMs;
}

export function isExpired(t: TimerState, now: number): boolean {
  return t.status === "running" && remainingMs(t, now) === 0;
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
