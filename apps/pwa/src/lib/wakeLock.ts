/**
 * Screen Wake Lock with feature detection. Requested only while cooking and visible,
 * re-acquired when the page becomes visible again, released on exit. Never guaranteed.
 */
export type WakeLockStatus = "unsupported" | "inactive" | "active" | "denied";

interface Sentinel {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: "release", cb: () => void): void;
}

interface WakeLockApi {
  request(type: "screen"): Promise<Sentinel>;
}

export interface WakeLockEnv {
  wakeLock?: WakeLockApi;
  document: Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;
}

export class WakeLockController {
  status: WakeLockStatus;
  private sentinel: Sentinel | null = null;
  private wanted = false;
  private readonly env: WakeLockEnv;
  private readonly onChange: (s: WakeLockStatus) => void;
  private readonly onVisibility = () => {
    if (this.env.document.visibilityState === "visible" && this.wanted) void this.acquire();
  };

  constructor(env: WakeLockEnv, onChange: (s: WakeLockStatus) => void = () => {}) {
    this.env = env;
    this.onChange = onChange;
    this.status = env.wakeLock ? "inactive" : "unsupported";
  }

  private set(status: WakeLockStatus) {
    this.status = status;
    this.onChange(status);
  }

  async enable(): Promise<void> {
    if (!this.env.wakeLock) return;
    this.wanted = true;
    this.env.document.addEventListener("visibilitychange", this.onVisibility);
    await this.acquire();
  }

  private async acquire(): Promise<void> {
    if (!this.env.wakeLock || !this.wanted) return;
    if (this.env.document.visibilityState !== "visible") return;
    if (this.sentinel && !this.sentinel.released) return;
    try {
      const sentinel = await this.env.wakeLock.request("screen");
      if (!this.wanted) {
        await sentinel.release();
        return;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener("release", () => {
        if (this.sentinel === sentinel) {
          this.sentinel = null;
          if (this.status === "active") this.set("inactive");
        }
      });
      this.set("active");
    } catch {
      this.set("denied");
    }
  }

  async disable(): Promise<void> {
    this.wanted = false;
    this.env.document.removeEventListener("visibilitychange", this.onVisibility);
    const s = this.sentinel;
    this.sentinel = null;
    if (s && !s.released) await s.release().catch(() => {});
    if (this.env.wakeLock) this.set("inactive");
  }
}

export function browserWakeLockEnv(): WakeLockEnv {
  const nav = navigator as Navigator & { wakeLock?: WakeLockApi };
  return { wakeLock: "wakeLock" in nav ? nav.wakeLock : undefined, document };
}
