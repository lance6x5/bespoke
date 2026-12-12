# Design

Brief: a tailor's atelier, made to measure. Elegant, exact, a little witty. The subject is measurement, so the page is the tailor's bench: pattern paper, tape measures, chalk and thread. Everything is tokenized in `src/ui/styles.css`; component rules use the tokens, never raw colors.

## Themes

Both follow the device setting (`prefers-color-scheme`); there is no toggle.

| Token | Light: manila pattern paper | Dark: navy suiting | Role |
|-------|------|------|------|
| `--paper` | `#E8DCBE` | `#1A2130` | Page: spot-and-cross pattern paper, or suiting with a faint chalk pinstripe |
| `--paper-2` | `#F4ECD8` | `#232C3E` | The pattern pieces each step sits on |
| `--field-bg` | `#FBF7EC` | `#121826` | Fields and notes |
| `--ink` | `#27231F` | `#EEE7D7` | Charcoal ink / chalk-white text (11.5:1 and 13.1:1 on paper) |
| `--ink-soft` | `#5B5040` | `#AEB5C2` | Secondary text (5.8:1 and 7.8:1 on paper) |
| `--tape` | `#F2C12E` | `#F2C12E` | Tape-measure yellow: rulers, the primary swatch, highlights; always with `--tape-ink` text (9.2:1 / 9.5:1) |
| `--thread` | `#A02A1E` | `#F39A88` | Thread red: warnings and errors (6.3:1 and 6.5:1 on the pieces) |
| `--focus` | `#1E4D8C` | `#F2C12E` | 3 px focus ring: blue tailor's chalk / tape yellow |

Color is never the only signal: pass, warn and fail each carry a check, "!" or "×".

## Type

- Cormorant Garamond (400, 400 italic, 600) for headings, the witty asides and big numbers on the measurement ticket.
- Karla (400, 600) for interface text, with tabular figures for measurements.
- Both are bundled in `fonts/` (see THIRD-PARTY-NOTICES.md) with `font-display: swap`; nothing is fetched from elsewhere.

## Motifs

- **Tape measure** across the masthead, along the crop frame's top and left edges (numbered in the target's pixels), along the finished proof, and as the slider track with a red-headed pin.
- **Pattern pieces**: each step is a piece of tissue with a tracing-wheel dotted outline, notches and a "Piece 1 · cut 1" tag.
- **Measurement ticket**: the target's width, height, file size (its "weight") and format, on a tag with an eyelet.
- **Sewn-in label**: a result that fits is a woven label whose stitching is sewn in as it appears; one that doesn't gets thread-red unpicked stitching and an "Alterations" note.
- **Swatches**: buttons are fabric swatches with a twill weave and stitched edges; the chosen Photo/Signature swatch is charcoal (light) or chalk (dark) cloth.
- **Cutting mat** under the crop frame; scissors on the drop zone's cut line.

## Shape and motion

Square-ish corners (3 px at most), dotted and dashed lines instead of shadows and cards. Controls are at least 48 px tall. Motion is 150–300 ms for feedback (swatch lift and press, drop-zone highlight, pieces laid down when they appear) and about 700 ms for the tape unrolling and the label being sewn. With reduced motion, everything shows its final state at once.

## Layout

One column on phones: Image, Target, Crop, Result. From 960 px wide, Image and Target sit on the left and Crop and Result on the right.

Adapted from the design tokens of the Silverlight DevTech photo tools.
