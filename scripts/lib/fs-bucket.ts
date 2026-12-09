import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import type { CatalogBucket } from "@mybimby/worker/handler";

/** Filesystem-backed stand-in for the R2 binding (local mock only). Reads on every request. */
export function fsBucket(rootDir: string): CatalogBucket {
  const root = resolve(rootDir);
  const pathFor = (key: string): string | null => {
    const full = resolve(join(root, key));
    return full.startsWith(root + sep) ? full : null;
  };
  const meta = (full: string) => {
    const bytes = readFileSync(full);
    return { bytes, size: statSync(full).size, httpEtag: `"${createHash("sha256").update(bytes).digest("hex").slice(0, 32)}"` };
  };
  return {
    async get(key) {
      const full = pathFor(key);
      try {
        if (!full) return null;
        const { bytes, size, httpEtag } = meta(full);
        return { body: new Uint8Array(bytes), size, httpEtag };
      } catch {
        return null;
      }
    },
    async head(key) {
      const full = pathFor(key);
      try {
        if (!full) return null;
        const { size, httpEtag } = meta(full);
        return { size, httpEtag };
      } catch {
        return null;
      }
    },
  };
}
