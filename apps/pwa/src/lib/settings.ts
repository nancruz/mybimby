import { type MyBimbyDb, db } from "./db.ts";

/** Token kept in memory only when the user did not consent to store it on the device. */
let memoryToken: string | null = null;

export const DEFAULT_API_BASE: string = typeof __DEFAULT_API_BASE__ === "string" ? __DEFAULT_API_BASE__ : "http://localhost:8787";

export interface Pairing {
  apiBase: string;
  token: string | null;
  tokenStored: boolean;
}

export async function getPairing(database: MyBimbyDb = db): Promise<Pairing> {
  const [api, tok] = await Promise.all([database.settings.get("apiBase"), database.settings.get("token")]);
  return {
    apiBase: api?.value ?? DEFAULT_API_BASE,
    token: tok?.value ?? memoryToken,
    tokenStored: Boolean(tok),
  };
}

export function isValidApiBase(value: string): boolean {
  try {
    const url = new URL(value);
    const localhost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    return url.protocol === "https:" || (url.protocol === "http:" && localhost);
  } catch {
    return false;
  }
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

export async function savePairing(apiBase: string, token: string, storeToken: boolean, database: MyBimbyDb = db): Promise<void> {
  if (!isValidApiBase(apiBase)) throw new Error("invalid_api_base");
  if (!TOKEN_PATTERN.test(token)) throw new Error("invalid_token");
  await database.transaction("rw", database.settings, async () => {
    await database.settings.put({ key: "apiBase", value: apiBase.replace(/\/+$/, "") });
    if (storeToken) await database.settings.put({ key: "token", value: token });
    else await database.settings.delete("token");
  });
  memoryToken = storeToken ? null : token;
}

/** Unpair: forget the credential on this device. Downloaded recipes stay until the library is cleared. */
export async function unpair(database: MyBimbyDb = db): Promise<void> {
  memoryToken = null;
  await database.settings.delete("token");
}

export function _resetMemoryTokenForTests(): void {
  memoryToken = null;
}
