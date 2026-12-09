# Rendering mitigations (`?fx=`)

Set by the inline script in `index.html` as `html[data-fx="…"]`; the rules are
at the end of `src/index.css`. They exist because Safari (WebKit) blinks every
map pin and the panel scrollbar after a video leaves fullscreen, while Chrome
on the same Mac does not. Measurements show no JS loop, so this is WebKit
compositing.

Safari gets the **safe set** by default: `noblur noanim nowc onelayer`.
Other browsers get nothing unless asked. With `?fx=` present, a small
`fx: …` tag shows at the top of the page.

| flag | what it does |
| --- | --- |
| `orig` | Start from nothing (original rendering, even in Safari). |
| `safe` | Start from the safe set (any browser). |
| `noblur` | No `backdrop-filter` anywhere; the glass panels become opaque paper. |
| `noanim` | No infinite pin pulses (only selected, spoken and arriving pins keep theirs) and no looping legend or question hints. |
| `nowc` | Removes Mapbox's `will-change: transform` from every marker (one layer per pin, 100+). |
| `onelayer` | Gives the canvas container one composited layer, so the pins paint into it instead of one layer each. |
| `noshadow` | Diagnostic: pins and clusters lose their soft blurred shadows (ring kept). |
| `novideo` | Diagnostic: gallery clips stay on their poster and never play. |

Combine flags with commas, e.g. `?fx=orig,noblur`. To bisect in Safari, start
from `?fx=orig` (should flicker) and add one flag at a time.
