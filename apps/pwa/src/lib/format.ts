import type { Amount, MachineOperation, Speed, Temperature } from "@mybimby/recipe-contract";

const num = (n: number) => n.toLocaleString("pt-PT", { maximumFractionDigits: 2 });

export function formatAmount(a: Amount): string {
  switch (a.kind) {
    case "exact":
      return `${num(a.value)} ${a.unit}`;
    case "range":
      return `${num(a.min)}–${num(a.max)} ${a.unit}`;
    case "text":
      return a.text;
  }
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${num(seconds)} seg`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.round(seconds % 60);
  const parts: string[] = [];
  if (h) parts.push(`${h} h`);
  if (m) parts.push(`${m} min`);
  if (s) parts.push(`${s} seg`);
  return parts.join(" ");
}

export function formatTemperature(t: Temperature): string {
  switch (t.kind) {
    case "none":
      return "Sem aquecimento";
    case "celsius":
      return `${num(t.value)} °C`;
    case "varoma":
      return "Varoma";
  }
}

export function formatSpeed(s: Speed): string {
  switch (s.kind) {
    case "none":
      return "—";
    case "numeric":
      return `Vel. ${num(s.value)}`;
    case "spoon":
      return "Vel. colher";
    case "progressive":
      return `Vel. ${num(s.from)} → ${num(s.to)} (progressiva)`;
  }
}

export function formatMode(op: MachineOperation): string {
  switch (op.mode) {
    case "standard":
      return "Normal";
    case "knead":
      return "Modo amassar";
    case "turbo":
      return op.repetitions ? `Turbo × ${op.repetitions}` : "Turbo";
    case "other":
      return op.modeLabel ?? "Outro modo";
  }
}

export function formatTotalTime(seconds: number | null): string {
  return seconds === null ? "—" : formatDuration(seconds);
}

export function formatDateTime(epochMs: number | null): string {
  if (epochMs === null) return "nunca";
  return new Date(epochMs).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" });
}
