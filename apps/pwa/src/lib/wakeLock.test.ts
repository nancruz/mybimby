import { describe, expect, it, vi } from "vitest";
import { WakeLockController, type WakeLockEnv } from "./wakeLock.ts";

function makeEnv(opts: { supported?: boolean; deny?: boolean } = {}) {
  let visibility: DocumentVisibilityState = "visible";
  const listeners = new Set<() => void>();
  const sentinels: { released: boolean; release: () => Promise<void>; fire: () => void }[] = [];
  const request = vi.fn(async () => {
    if (opts.deny) throw new DOMException("denied", "NotAllowedError");
    let onRelease = () => {};
    const s = {
      released: false,
      async release() {
        s.released = true;
        onRelease();
      },
      addEventListener(_t: "release", cb: () => void) {
        onRelease = cb;
      },
      fire() {
        s.released = true;
        onRelease();
      },
    };
    sentinels.push(s);
    return s;
  });
  const env: WakeLockEnv = {
    wakeLock: opts.supported === false ? undefined : { request },
    document: {
      get visibilityState() {
        return visibility;
      },
      addEventListener: (_: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
    } as unknown as WakeLockEnv["document"],
  };
  const setVisibility = (v: DocumentVisibilityState) => {
    visibility = v;
    listeners.forEach((l) => l());
  };
  return { env, request, sentinels, setVisibility, listeners };
}

describe("WakeLockController", () => {
  it("reports unsupported without the API", async () => {
    const { env } = makeEnv({ supported: false });
    const c = new WakeLockController(env);
    await c.enable();
    expect(c.status).toBe("unsupported");
  });

  it("acquires, re-acquires after the page becomes visible again, and releases on exit", async () => {
    const { env, request, sentinels, setVisibility, listeners } = makeEnv();
    const statuses: string[] = [];
    const c = new WakeLockController(env, (s) => statuses.push(s));
    await c.enable();
    expect(c.status).toBe("active");
    // Browser releases the lock when hidden.
    setVisibility("hidden");
    sentinels[0]!.fire();
    expect(c.status).toBe("inactive");
    setVisibility("visible");
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(c.status).toBe("active");
    await c.disable();
    expect(sentinels[1]!.released).toBe(true);
    expect(c.status).toBe("inactive");
    expect(listeners.size).toBe(0);
    expect(statuses).toEqual(["active", "inactive", "active", "inactive"]);
  });

  it("reports denied when the request fails", async () => {
    const { env } = makeEnv({ deny: true });
    const c = new WakeLockController(env);
    await c.enable();
    expect(c.status).toBe("denied");
  });

  it("does not request while hidden", async () => {
    const { env, request, setVisibility } = makeEnv();
    setVisibility("hidden");
    const c = new WakeLockController(env);
    await c.enable();
    expect(request).not.toHaveBeenCalled();
  });
});
