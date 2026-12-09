import { useEffect, useState } from "react";
import { WakeLockController, type WakeLockStatus, browserWakeLockEnv } from "./wakeLock.ts";

export function useWakeLock(enabled: boolean): WakeLockStatus {
  const [status, setStatus] = useState<WakeLockStatus>(() => ("wakeLock" in navigator ? "inactive" : "unsupported"));
  useEffect(() => {
    if (!enabled) return;
    const controller = new WakeLockController(browserWakeLockEnv(), setStatus);
    void controller.enable();
    return () => {
      void controller.disable();
    };
  }, [enabled]);
  return status;
}

export const WAKE_LOCK_TEXT: Record<WakeLockStatus, string> = {
  active: "Ecrã mantido ligado enquanto esta página estiver visível.",
  inactive: "Ecrã ligado: inativo. Volta a esta página para reativar.",
  denied: "O navegador recusou manter o ecrã ligado. Ajusta o bloqueio automático nas definições do telemóvel enquanto cozinhas.",
  unsupported: "Este navegador não consegue manter o ecrã ligado. Ajusta o bloqueio automático nas definições do telemóvel enquanto cozinhas.",
};
