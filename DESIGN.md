# Design

Brief: a calm, precise tailor's bench. The subject is measurement: a frame with ruler ticks, exact numbers, a file cut to size. All the boldness goes into the crop frame; everything else stays quiet.

## Colors

| Token        | Hex       | Role |
|--------------|-----------|------|
| `--ink`      | `#14181F` | Text; the crop frame's halo; the selected segment |
| `--paper`    | `#F4F5F2` | Cool matte page background |
| `--white`    | `#FFFFFF` | Fields, drop zone and notes, lifted off the paper |
| `--graphite` | `#545D69` | Secondary text, ticks, hairline rules (6.1:1 on paper) |
| `--register` | `#00739F` | The one accent: primary buttons (white text 5.3:1; 4.9:1 as text on paper), focus ring, links, the pass check |
| `--hold`     | `#9A5200` | Warnings (5.4:1 on paper), always with a "!" |
| `--stop`     | `#B3261E` | Errors (6.0:1 on paper), always with a "×" |

Color is never the only signal: pass, warn and fail each carry ✓, ! or ×.

## Type

- System UI stack for text and buttons. No webfonts, so nothing is fetched.
- System mono stack with tabular figures for measurements only: "200 × 230 px", "37.4 KB", "86%".

## Shape

Square corners (2 px at most), 1 px hairline rules and ruler ticks instead of cards and shadows. Controls are at least 48 px tall (44 px minimum), with a 3 px visible focus ring.

## Layout

One column on phones: Image, Target, Crop, Result. From 960 px wide, Image and Target sit on the left and Crop and Result on the right.

```
┌───────────────┬──────────────────────────────┐
│ 1 Image       │ 3 Crop                       │
│ [Choose][Take]│  ┌┬┬┬┬┬┬┬┬┬┬┐                │
│               │  ┤  image   ├  ← fixed frame │
│ 2 Target      │  ┤  under   ├    with ticks  │
│ Form rules ▾  │  └┴┴┴┴┴┴┴┴┴┴┘                │
│ Photo|Signat. │  [−] ───●──── [+]  Reset     │
│ W  H  unit DPI│  Crop: 812 × 934 px          │
│ min KB max KB │  [Make the file]             │
│ format        │ 4 Result                     │
│               │  ┌─────┐ ✓ Fits: 37.4 KB      │
│               │  │proof│ Size 200 × 230 px    │
│               │  └─────┘ [Download] [Share]  │
└───────────────┴──────────────────────────────┘
```

Adapted from the design tokens of the Silverlight DevTech photo tools.
