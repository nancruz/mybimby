import { useSyncExternalStore } from "react";

export type Route =
  | { name: "library" }
  | { name: "recipe"; id: string }
  | { name: "cook"; sessionId: string }
  | { name: "settings" }
  | { name: "notFound" };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, "") || "/";
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.length === 0) return { name: "library" };
  if (parts[0] === "receita" && parts[1]) return { name: "recipe", id: parts[1] };
  if (parts[0] === "cozinhar" && parts[1]) return { name: "cook", sessionId: parts[1] };
  if (parts[0] === "definicoes") return { name: "settings" };
  return { name: "notFound" };
}

export const href = {
  library: () => "#/",
  recipe: (id: string) => `#/receita/${encodeURIComponent(id)}`,
  cook: (sessionId: string) => `#/cozinhar/${encodeURIComponent(sessionId)}`,
  settings: () => "#/definicoes",
};

export function navigate(to: string): void {
  window.location.hash = to;
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (cb) => {
      window.addEventListener("hashchange", cb);
      return () => window.removeEventListener("hashchange", cb);
    },
    () => window.location.hash,
  );
  return parseHash(hash);
}
