# DESIGN.md — Moqa

> Committed visual world for the 2026 rebuild. This replaces the previous look
> (light grey wash, `border + shadow` ghost cards, icon/heading/text card grid,
> gradient-text headings, Exo 2 display face). That look is evidence and
> anti-reference, not authority.

## Product truth (unchanged)

Moqa gives a developer a throwaway HTTP endpoint, shows them exactly what hit
it, and lets them script what it replies. Core objects: **endpoint** and
**request**. Core moment: **a request lands and you see it immediately**.

## Concept: The Instrument

A precision instrument for watching HTTP traffic. The chrome is machined and
quiet; **the data is the only thing allowed to be loud.** Every pixel of
decoration we skip is attention returned to a payload.

Consequences, in priority order:

1. Real request data is the hero on every surface, marketing included.
2. Colour means something or it is absent.
3. One authored motion moment — a request arriving. Everything else is a
   150–250 ms state change.

## Modes per surface

| Surface | Mode | Visitor's success |
|---|---|---|
| `/` | Persuade | Believes Moqa will show them their payload in seconds |
| `/docs` | Read | Finds the curl command and the config field they need |
| `/auth/*` | Operate | Gets in without friction |
| `/dashboard` | Operate | Reads a payload, edits a response, without pausing |

## Colour

Restrained. Layered neutrals carry the whole interface; the accent is reserved.

- **`--surface`** page, **`--panel`** content, **`--elevated`** overlays.
  App chrome sits one step off the content surface.
- **Primary action is ink** (`--primary`): near-black on light, near-white on dark. It never fails contrast and it reads as minimal SaaS.
- **Accent — signal orange** (`--accent`, 22 92% 52%). Inherited from Moqa's
  identity, retuned for contrast. Used **only** for: current selection, live
  state, and the focus ring. Never a background wash, never decoration. For
  orange *text* use `--accent-strong` on `--accent-soft`.
- **Method colours** are data encoding, not flavour. GET teal, POST green,
  PUT amber, PATCH violet, DELETE red. Each ships a `-fg` paired token that
  clears 4.5:1 on its own chip in both themes.
- **Status families** for 2xx/3xx/4xx/5xx response codes.

Secondary text is tinted from the foreground hue, never neutral grey on a
coloured surface.

## Type

One family for UI, one for data. No display face.

- **Inter** — all UI. Fixed rem scale, ratio ~1.14. Tracking `-0.02em` from
  `text-2xl` up, never past `-0.03em`.
- **JetBrains Mono** — URLs, payloads, headers, methods, status codes,
  timestamps. Monospace here is measurement, not costume.
- `font-variant-numeric: tabular-nums` on every timestamp, status code and
  count, so columns of data don't jitter.
- Prose measure 68ch on `/docs`. Data panels may run dense.

## Elevation

**Declared once.** A border *or* a shadow, never both on the same element.

- Structure (panels, list rows, inputs): `1px` border, no shadow.
- True overlays only (dialog, dropdown, toast): layered shadow with a real
  y-offset and soft blur, no border.
- Radii: `10px` controls, `14px` panels, full pill only for status chips
  under 28px tall.

## Motion

One authored moment: **a request arriving.** The new row sweeps a brief accent
highlight that settles to nothing, and the live indicator breathes while a
stream is connected. Both respect `prefers-reduced-motion`.

Everything else: 150–250 ms, `cubic-bezier(0.16, 1, 0.3, 1)`, from an
already-visible default. No page-load choreography — the dashboard loads into
a task.

## Browser surfaces

These ship themed, not defaulted: text selection, caret colour, focus-visible
ring, custom scrollbars on data panels, link underline offset, and tabular
numerals. This is non-optional.

## Bans for this project

Carried from the craft floor plus the specific failures of the old build:

- No eyebrow/kicker above a heading.
- No grid of same-size icon + heading + text cards as page structure.
- No gradient text. Emphasis is weight and size.
- No `border + shadow` on one element.
- No glass/blur as decoration.
- No nested cards.
- No Unicode glyphs or emoji standing in for icons — Lucide only, one stroke
  weight (1.5px at 16–20px).
