/**
 * TM6 manual-operation limits used by the semantic validator.
 * Each limit cites its reference in docs/tm6-rules.md. Values marked "verify" still need
 * confirmation against the official Vorwerk TM6 manual before relying on them.
 */
export const TM6 = {
  /** Manual temperature range in °C (verify). Higher temperatures are guided-only modes. */
  minCelsius: 37,
  maxCelsius: 120,
  /** Numeric speed range and increment (verify increment). */
  minSpeed: 0.5,
  maxSpeed: 10,
  speedStep: 0.5,
  /** Manual timer maximum in seconds, 99 min (verify). Used for a warning, not an error. */
  maxDurationSeconds: 99 * 60,
  /** Manual: Turbo must not be used with hot food/liquid above 60 °C. */
  turboMaxFoodCelsius: 60,
  /** Turbo pulse durations commonly offered by the machine, in seconds (verify). */
  turboPulseSeconds: [0.5, 1, 2] as readonly number[],
} as const;
