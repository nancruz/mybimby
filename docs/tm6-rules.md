# TM6 operation rules used by the validator

Schema validity is **not** cooking-safety validation. These rules only catch settings that are impossible or clearly inconsistent for a TM6 in manual operation. Every recipe PR still needs human review.

Rules apply only when a recipe lists `"TM6"` in `compatibleModels`. Implementation: `packages/recipe-contract/src/semantic.ts`, limits in `src/tm6.ts`.

| Rule | Level | Reference | Status |
|---|---|---|---|
| Temperature `none` is distinct from 0 °C; Varoma is its own kind, never a Celsius number | schema | SPEC.md §4 | decided |
| Manual Celsius range 37–120 °C; higher (e.g. 160 °C high-temperature) is guided-only, so rejected | error | TM6 manual, temperature setting | **verify** against official manual |
| Numeric speed 0.5–10 in steps of 0.5; gentle stir is `spoon` | error | TM6 manual p.30 (speed table: gentle stir, stirring 1–3, mixing/blending 4–10, Turbo) | range confirmed via mirror; **verify** 0.5 step |
| Progressive speed must increase and stay in range | error | same | decided |
| Standard mode needs a speed; reverse needs a speed | error | same | decided |
| Missing duration in standard mode | warning | source may legitimately say "until…" | decided |
| Knead (dough) mode: no temperature, no speed, duration required | error | TM6 dough mode | **verify** |
| Turbo: no heating, no speed, no reverse, pulse 0.5/1/2 s, optional `repetitions` | error | TM6 manual p.30: "Do not use Turbo for hot food or liquid over 60 °C"; "3–4 short bursts of 0.5 seconds" | 60 °C rule confirmed via mirror; **verify** pulse set |
| Turbo always adds a review warning (food temperature cannot be checked) | warning | same | decided |
| Heating (>60 °C or Varoma) with top speed > 6 | warning | manual: raise speed gradually when blending hot food; risk of scalding | review aid only |
| Duration > 99 min in one operation | warning | TM6 manual timer limit | **verify** |
| `mode: "other"` (sous-vide, fermentation, slow cook, high temperature, kettle, …) | error (blocks publication) | SPEC.md §4: unsupported/ambiguous modes block publication | decided; adding a mode needs owner approval and a schema change |

References:
- Vorwerk TM6 instruction manual (official PDF): https://www.vorwerk.com/gb/en/c/dam-home/service/instruction-manuals/TM6_digital_manual_MGB-en-GB_prefill_20190207.pdf (not reachable from the build environment on 2026-12-09; rules marked **verify** must be checked by the owner).
- Manual page 30 mirror: https://manualslib.mx/manual/380440/Thermomix-Tm6.html?page=30
- Vorwerk safety instructions: https://thermomix.com/thermomix-safety-instructions
