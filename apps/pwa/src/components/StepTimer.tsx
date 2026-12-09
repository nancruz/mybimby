import { useEffect, useRef, useState } from "react";
import { type TimerState, createTimer, formatClock, isExpired, pauseTimer, remainingMs, resetTimer, startTimer } from "../lib/timer.ts";

interface Props {
  durationSeconds: number;
  state: TimerState | undefined;
  onChange: (t: TimerState) => void;
}

function beep(): void {
  // Best effort, foreground only. Never guaranteed (locked screens, muted devices).
  try {
    if (document.visibilityState !== "visible") return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
    osc.onended = () => void ctx.close();
  } catch {
    // Ignore: visual alert still shown.
  }
}

export function StepTimer({ durationSeconds, state, onChange }: Props) {
  const timer = state ?? createTimer(durationSeconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const rang = useRef(false);

  useEffect(() => {
    if (timer.status !== "running") return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [timer.status]);

  const expired = isExpired(timer, now);
  useEffect(() => {
    if (expired && !rang.current) {
      rang.current = true;
      beep();
    }
    if (!expired) rang.current = false;
  }, [expired]);

  const left = remainingMs(timer, now);
  return (
    <section className={`timer ${expired ? "timer-expired" : ""}`} aria-label="Temporizador">
      <p className="timer-clock" aria-live="off">
        {formatClock(left)}
      </p>
      {expired && (
        <p role="alert" className="timer-alert">
          ⏰ Tempo terminado!
        </p>
      )}
      <div className="row">
        {timer.status === "running" && !expired ? (
          <button type="button" className="btn" onClick={() => onChange(pauseTimer(timer, Date.now()))}>
            Pausar
          </button>
        ) : (
          !expired && (
            <button type="button" className="btn btn-primary" onClick={() => onChange(startTimer(timer, Date.now()))}>
              {timer.status === "paused" ? "Retomar" : "Iniciar temporizador"}
            </button>
          )
        )}
        <button type="button" className="btn" onClick={() => onChange(resetTimer(timer))} disabled={timer.status === "idle"}>
          Repor
        </button>
      </div>
      <p className="muted small">Auxiliar apenas: programa o tempo na Bimby. Pode não tocar com o ecrã bloqueado ou em segundo plano.</p>
    </section>
  );
}
