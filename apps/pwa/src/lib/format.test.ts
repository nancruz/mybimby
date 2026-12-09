import { describe, expect, it } from "vitest";
import { formatAmount, formatDuration, formatSpeed, formatTemperature } from "./format.ts";

describe("pt-PT formatting", () => {
  it("formats amounts without converting units", () => {
    expect(formatAmount({ kind: "exact", value: 1.5, unit: "colher de chá" })).toBe("1,5 colher de chá");
    expect(formatAmount({ kind: "range", min: 15, max: 20, unit: "g" })).toBe("15–20 g");
    expect(formatAmount({ kind: "text", text: "q.b." })).toBe("q.b.");
  });
  it("formats durations", () => {
    expect(formatDuration(0.5)).toBe("0,5 seg");
    expect(formatDuration(180)).toBe("3 min");
    expect(formatDuration(3_900)).toBe("1 h 5 min");
  });
  it("never shows unset temperature as zero and keeps Varoma distinct", () => {
    expect(formatTemperature({ kind: "none" })).toBe("Sem aquecimento");
    expect(formatTemperature({ kind: "varoma" })).toBe("Varoma");
    expect(formatTemperature({ kind: "celsius", value: 37 })).toBe("37 °C");
  });
  it("formats speeds", () => {
    expect(formatSpeed({ kind: "spoon" })).toBe("Vel. colher");
    expect(formatSpeed({ kind: "progressive", from: 5, to: 10 })).toMatch(/5 → 10/);
  });
});
