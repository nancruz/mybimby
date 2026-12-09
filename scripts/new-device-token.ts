/**
 * Generates a random per-device read token and its SHA-256 hash.
 * The token is shown ONCE: enter it on the device. Only the hash goes into the Worker secret.
 */
import { createHash, randomBytes } from "node:crypto";

const label = process.argv[2] ?? "device";
const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token, "utf8").digest("hex");
console.log(`Device label: ${label}`);
console.log(`Token (give to the device, do not store elsewhere): ${token}`);
console.log(`SHA-256 (add to TOKEN_SHA256_ALLOWLIST, keep a note "${label}" next to it): ${hash}`);
