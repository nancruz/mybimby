import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { registerServiceWorker } from "./lib/pwa.ts";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void registerServiceWorker();
// Ask the browser not to evict offline data (best effort; Safari may still apply its own policy).
void navigator.storage?.persist?.().catch(() => false);
