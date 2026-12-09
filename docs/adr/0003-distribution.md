# ADR 0003: Private catalog distribution (R2 + Worker), local mock

Status: superseded by ADR 0005 (2026-12-09). Never deployed. The Worker, R2 publishing, device tokens and pairing were removed.

## Decision
- Git `main` is the canonical recipe store. A deterministic builder produces `releases/{catalogVersion}/catalog.json` (immutable) and `manifest.json` (mutable pointer, published last).
- `catalogVersion` is the first 16 hex characters of the catalog SHA-256 (content hash). Versions are compared for equality only, never ordered.
- A Cloudflare Worker reads a private R2 bucket and serves only `GET`/`HEAD` for `/manifest.json` and `/releases/{version}/catalog.json`. Every request requires `Authorization: Bearer <device token>`; the Worker compares the SHA-256 of the token with the allowlist in the `TOKEN_SHA256_ALLOWLIST` secret. Revocation = remove the hash and redeploy the secret.
- Responses are `Cache-Control: private, no-store`; CORS is restricted to configured app origins.
- The same handler runs locally in `scripts/mock-server.ts` with a filesystem-backed bucket, so local development and E2E tests need no cloud account.
