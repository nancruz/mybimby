import { useEffect } from "react";
import { useRoute, href } from "./lib/router.ts";
import { useOnline } from "./lib/useOnline.ts";
import { runSync } from "./lib/syncStore.ts";
import { Library } from "./pages/Library.tsx";
import { RecipeDetail } from "./pages/RecipeDetail.tsx";
import { Cook } from "./pages/Cook.tsx";
import { Settings } from "./pages/Settings.tsx";
import { UpdateBanner } from "./components/UpdateBanner.tsx";
import { IconPot } from "./components/Icons.tsx";

export function App() {
  const route = useRoute();
  const online = useOnline();

  useEffect(() => {
    // Sync at start-up and whenever the app comes back to the foreground. Failures keep the
    // previous library and are shown in the status.
    const sync = () => {
      if (navigator.onLine && document.visibilityState === "visible") void runSync();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  useEffect(() => {
    document.getElementById("main")?.focus();
  }, [route.name]);

  return (
    <>
      <a className="skip" href="#main">
        Saltar para o conteúdo
      </a>
      <header className="topbar">
        <a className="brand" href={href.library()}>
          <IconPot className="brand-icon" />
          MyBimby
        </a>
        <nav aria-label="Principal">
          <a href={href.library()} aria-current={route.name === "library" ? "page" : undefined}>
            Receitas
          </a>
          <a href={href.settings()} aria-current={route.name === "settings" ? "page" : undefined}>
            Definições
          </a>
        </nav>
        {!online && (
          <span className="offline" role="status">
            Offline
          </span>
        )}
      </header>
      <UpdateBanner />
      <main id="main" tabIndex={-1}>
        {route.name === "library" && <Library />}
        {route.name === "recipe" && <RecipeDetail id={route.id} />}
        {route.name === "cook" && <Cook sessionId={route.sessionId} />}
        {route.name === "settings" && <Settings />}
        {route.name === "notFound" && (
          <div className="stack">
            <h1>Página não encontrada</h1>
            <a href={href.library()}>Voltar às receitas</a>
          </div>
        )}
      </main>
    </>
  );
}
