# Wards lab — locked defaults (A7)

These are the locked defaults for the Wards feature, hard-wired into the main explorer’s Place Report (`/`, or `?area=Camden&tab=wards&ward=…`). The lab at `?page=wards-lab&concept=a7` stays available as a reference, with its variant switchers; the main prototype has no lab controls pill.

In the lab, a bare URL (no design params) still renders this configuration, and params are omitted when they match a default. The lab controls pill reads:

`A7 · N6A · W5 · K2 · P5`

## Control defaults

| Control | Id | Name |
| --- | --- | --- |
| Variant | `a7` | Tabbed list |
| Tabs | `t5` | Inset sweep |
| Badge | `b3g` | Pill |
| Search | `s2` | Raised field |
| Trend | `c1` | Aurora |
| Count | `n2` | Chip |
| Expand | `e4` | Joined |
| Graph / Overlay | `n6a` | Dashed ghost (no `G*` graph selected) |
| Was | `w5` | Footer key |
| Surface | `s3` | Tonal wash |
| List | `k2` | Docked header |
| Chip selected | `p5` | Pressed |

Place defaults used with the lab (not design tokens): council Camden, time window `6m`, light day. The Wards tab still needs `tab=wards`.

`DEFAULT_LAB_GRAPH` (`n6a`) and `DEFAULT_WAS` (`w5`) live in `TrendNarrative.tsx`. The other defaults already lived in their component files (`DEFAULT_EXPAND` `e4`, `DEFAULT_SURFACE` `s3`, `DEFAULT_STICK` `k2`, `DEFAULT_CHIPSEL` `p5`, plus hard-coded `t5` / `b3g` / `s2` / `c1` / `n2` in `WardsLab`). `DEFAULT_GRAPH` in `TrendGraphs.tsx` stays `g5` — it is only the g-series fallback when a narrative overlay is asked to render a `TrendGraph`.

## Locked rules

- **Alphabetical list.** Wards are always sorted A–Z (`en-GB` collator, ignore a leading “The”, treat `&` and other punctuation naturally). Search and arrow-key navigation follow this order. The list is not sorted by trend.
- **No Rising / Falling pills.** Those sort chips are not shown next to the Wards heading.
- **Centred count.** The `n2` count sits in a fixed tabular-nums slot (`w-9`) and is centred horizontally, and optically vertically, in the left segment of the chip — idle and selected (`p5`).
- **No expand chevron.** The collapse/expand arrow to the left of the count pill is gone. The row is still clickable; Enter / Space toggles collapse; Esc collapses, then clears the ward; `aria-expanded` / `aria-controls` remain on the row.
- **`p5` inner shadow.** The pressed chip has a soft even inset on all sides, plus a slightly darker / deeper inner shadow on the top edge than on the left, right and bottom. Visible in day and night.
- **No hover tooltip** on the trend chip. The expanded graph card is the only reading of the trend.
- **Headline text after the big number.** The copy column sits a fixed 13px from the number’s glyph edge (side bearing trimmed; not a fixed 3-digit slot). Label is 13px / 16px line-height, trend line 12px / 16px with a 4px gap, header locked at 40px so the graph below does not shift across windows or digit lengths. Same top offset in every window, day and night.
- **One-line copy.** Period wording is standardised so the trend line stays on one line: `issue(s) in the past …` / `New — none {than}` / `more|fewer than {than}` / `Up|Down {pct}% vs {than}`. `1y` and `all` use “past year” (not “last 12 months”).
