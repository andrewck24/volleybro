---
name: VolleyBro
description: A calm, clear and efficient sideline recording tool.
colors:
  background: "hsl(230, 20%, 95.6%)"
  foreground: "hsl(0, 0%, 0%)"
  card: "hsl(330, 10%, 98.45%)"
  card-foreground: "hsl(0, 0%, 0%)"
  popover: "hsl(230, 14%, 97%)"
  popover-foreground: "hsl(0, 0%, 0%)"
  primary: "hsl(192, 77.46%, 27.84%)"
  primary-foreground: "hsl(330, 10%, 96.08%)"
  secondary: "hsl(230, 18%, 93.8%)"
  secondary-foreground: "hsl(0, 2.04%, 9.61%)"
  muted: "hsl(230, 14%, 90.4%)"
  muted-foreground: "hsl(0, 0%, 38.43%)"
  accent: "hsl(230, 20%, 95.6%)"
  accent-foreground: "hsl(0, 2.04%, 9.61%)"
  court: "hsl(13.01, 96.51%, 66.27%)"
  court-foreground: "hsl(192 70% 8%)"
  court-back-zone: "hsl(12.93, 96.67%, 76.47%)"
  destructive: "hsl(13, 85%, 42%)"
  destructive-foreground: "hsl(330, 10%, 96.08%)"
  destructive-text: "hsl(13, 85%, 42%)"
  away: "hsl(13, 60%, 40%)"
  away-foreground: "hsl(330, 10%, 96.08%)"
  away-text: "hsl(13, 60%, 40%)"
  error: "hsl(13, 60%, 40%)"
  error-foreground: "hsl(330, 10%, 96.08%)"
  error-text: "hsl(13, 60%, 40%)"
  primary-text: "hsl(192, 77.46%, 27.84%)"
  success: "hsl(152, 60%, 36%)"
  success-foreground: "hsl(330, 10%, 96.08%)"
  warning: "hsl(38, 92%, 50%)"
  warning-foreground: "hsl(0, 0%, 0%)"
  info: "hsl(210, 70%, 50%)"
  info-foreground: "hsl(330, 10%, 96.08%)"
  border: "hsl(230, 14%, 88.2%)"
  input: "hsl(230, 14%, 88.2%)"
  ring: "hsl(192, 77.46%, 27.84%)"
  chart-1: "hsl(192, 77%, 28%)"
  chart-2: "hsl(13, 97%, 66%)"
  chart-3: "hsl(210, 65%, 45%)"
  chart-4: "hsl(38, 92%, 50%)"
  chart-5: "hsl(270, 40%, 55%)"
  dark-background: "hsl(217.2, 84%, 4.9%)"
  dark-foreground: "hsl(217.2, 10%, 96.08%)"
  dark-card: "hsl(217.2, 20.6%, 14.5%)"
  dark-card-foreground: "hsl(330, 10%, 96.08%)"
  dark-popover: "hsl(217.2, 28%, 10%)"
  dark-popover-foreground: "hsl(330, 10%, 96.08%)"
  dark-primary: "hsl(192, 77.46%, 27.84%)"
  dark-primary-foreground: "hsl(330, 10%, 96.08%)"
  dark-secondary: "hsl(217.2, 32.6%, 27.5%)"
  dark-secondary-foreground: "hsl(330, 10%, 96.08%)"
  dark-muted: "hsl(217.2, 10.6%, 32%)"
  dark-muted-foreground: "hsl(215, 20.2%, 78%)"
  dark-accent: "hsl(192, 5%, 5.5%)"
  dark-accent-foreground: "hsl(330, 10%, 96.08%)"
  dark-destructive-text: "hsl(13.01, 96.51%, 66.27%)"
  dark-away-text: "hsl(13.01, 96.51%, 66.27%)"
  dark-error-text: "hsl(13.01, 96.51%, 66.27%)"
  dark-primary-text: "hsl(192, 70%, 50%)"
  dark-success: "hsl(152, 55%, 45%)"
  dark-success-foreground: "hsl(217.2, 10%, 96.08%)"
  dark-warning: "hsl(38, 90%, 55%)"
  dark-warning-foreground: "hsl(0, 0%, 0%)"
  dark-info: "hsl(210, 65%, 55%)"
  dark-info-foreground: "hsl(217.2, 10%, 96.08%)"
  dark-border: "hsl(217.2, 32.6%, 30.5%)"
  dark-input: "hsl(217.2, 32.6%, 27.5%)"
  dark-ring: "hsl(192, 70%, 50%)"
  dark-chart-1: "hsl(192, 70%, 45%)"
  dark-chart-2: "hsl(13, 90%, 70%)"
  dark-chart-3: "hsl(210, 60%, 55%)"
  dark-chart-4: "hsl(38, 85%, 60%)"
  dark-chart-5: "hsl(270, 45%, 65%)"
typography:
  display:
    fontFamily: Saira, Noto Sans TC, sans-serif
    fontSize: 3rem
    fontWeight: 700
  heading:
    fontFamily: Saira, Noto Sans TC, sans-serif
    fontSize: 1.25rem
    fontWeight: 600
  body:
    fontFamily: Saira, Noto Sans TC, sans-serif
    fontSize: 1rem
    fontWeight: 400
  body-list:
    fontFamily: Saira, Noto Sans TC, sans-serif
    fontSize: 1.0625rem
    fontWeight: 500
  subheadline:
    fontFamily: Saira, Noto Sans TC, sans-serif
    fontSize: 0.9375rem
    fontWeight: 400
  label:
    fontFamily: Saira, Noto Sans TC, sans-serif
    fontSize: 0.875rem
    fontWeight: 500
  meta:
    fontFamily: Saira, Noto Sans TC, sans-serif
    fontSize: 0.75rem
    fontWeight: 400
rounded:
  sm: 4px
  md: 6px
  lg: 0.5rem
  xl: 12px
spacing:
  base: 0.25rem
  sm: 0.5rem
  md: 1rem
  lg: 1.5rem
  xl: 2rem
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    typography: "{typography.label}"
    height: 2.25rem
    padding: 0.5rem 0.875rem
  button-destructive:
    backgroundColor: "{colors.destructive}"
    textColor: "{colors.destructive-foreground}"
    rounded: "{rounded.md}"
    height: 2.25rem
    padding: 0.5rem 0.875rem
  button-court:
    backgroundColor: "{colors.court}"
    textColor: "{colors.court-foreground}"
    rounded: "{rounded.md}"
    height: 2.25rem
    padding: 0.5rem 0.875rem
  input:
    backgroundColor: transparent
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    height: 2.25rem
    padding: 0.25rem 0.75rem
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.lg}"
    padding: 0.5rem 1rem
  chip:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    rounded: "{rounded.md}"
    padding: 0.125rem 0.5rem
  navigation:
    backgroundColor: "{colors.background}"
    textColor: "{colors.primary-text}"
    rounded: "{rounded.md}"
---

# Design System: VolleyBro

## Overview

**Creative North Star: "The Calm Sideline Tool"**

**Key Characteristics:**

- Calm
- Clear
- Efficient

Calm, clear and efficient. A recorder works one-handed with divided attention; scores and the next action lead, while supporting detail stays quiet. Teal anchors the interface and coral makes the court recognizable. Tonal surfaces, flat content and compact, legible controls keep the hierarchy clear.

This file is the authoritative design entry point. Keep it self-contained while it stays concise. Introduce a supplement only when a topic creates a meaningful reading burden and can be read independently; list its path, scope and reading trigger here. No supplements are currently required. Read the relevant sections for the task; Landing's narrative and composition belong in its [surface brief](.impeccable/surfaces/src-app-page-tsx.md).

Frontmatter holds normative tokens. Unprefixed colors map to light-mode CSS properties; a `dark-` prefix supplies a dark-mode override, with unlisted colors inherited from light. Alias colors are resolved to their concrete HSL value for portable tools. Runtime values live in `src/app/globals.css`; a consistency check requires both representations to agree. Blueprint renders this document and live samples; it never owns separate rules.

`.impeccable/design.json` is a committed, generated extension of this document, never edited by hand. YAML blocks in the relevant chapters carry extensions the frontmatter schema cannot represent. Regenerate with `node scripts/design-document.ts --write`; verify with `node scripts/design-document.ts --check`. Agents normally read this document instead of the generated sidecar.

Apple [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines) inform clarity, hierarchy, accessible interaction and feedback. Apply them gradually when a page is redesigned; they do not authorize a whole-app redesign. SwiftUI correspondences below describe concepts and interaction roles only, not API choices or native implementation.

HIG-informed principles guide usability and accessibility. VolleyBro's token roles, surface layers, radii and component sizes are project policies; they are not Apple requirements. Web performance restrictions apply to custom PWA code, not native system animations. Documenting these principles does not establish that the shipped app meets them; verify each affected surface when applying them.

## Colors

### Brand identity

Teal `primary` is the interface brand color: primary actions, the brand ground and launch splash. Coral `court` is the mark and court color, distinct from danger. The V mark comes from the Saira Stencil One lowercase v: its right arm stays coral; neutral parts use currentColor on light/dark grounds and ivory on teal. The logo-symbol is the V and the logo-type is the VolleyBro wordmark. Geometry and assets live in `src/components/brand/` and `public/brand/`.

The Blueprint logo components mirror the frozen mark geometry from `src/components/brand/`; update their copies only when that geometry changes. Generate raster icons from `public/brand/logo-symbol.svg` with `node scripts/generate-icons.ts`: standard icons use a 60% mark, maskable icons use 45% to fit the 80% safe zone, all on primary teal, and `favicon.ico` combines 32px and 16px versions.

### Semantic roles

| Token family                   | Role                                                                                                                       |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| primary / primary-text         | Interface teal; text and icons use the text variant, brighter in dark mode                                                 |
| court / court-foreground       | Brand coral court, V mark, opponent statistics bar, libero badge and selected opponent move; near-black teal text on coral |
| court-back-zone                | Lighter coral back zone of the recording court                                                                             |
| destructive / destructive-text | Vivid red for danger actions and their text, and an opponent win in a result card (see Dialog kinds)                       |
| away / away-text               | Muted red for opponent, loss and leaving; a substitution OUT means leaving the court, paired with the teal IN arrow        |
| error / error-text             | Muted red for errors; Alert and Toast use a faint error background and error text                                          |
| success / warning / info       | Confirmation / caution / neutral information                                                                               |
| chart-1 … chart-5              | Teal and coral anchor a palette extended by blue, amber and violet                                                         |
| foreground / muted-foreground  | Main / supporting text                                                                                                     |
| border / input                 | Semantic separators / control edges                                                                                        |
| ring                           | Focus-visible states only; `primary` in light mode and `primary-text` in dark mode                                         |

Away and error share a value today but remain separate semantic tokens. Use text variants on cards and neutral surfaces; use the paired foreground on a filled semantic surface. `court-foreground` on `court` reaches 6.67:1; near-white on coral fails AA, so never substitute `destructive-foreground`. Target at least 4.5:1 for normal text and 3:1 for meaningful icons; the executable contrast check guards the adopted pairs, not every possible feedback or chart pairing.

Charts use the CSS custom properties `--chart-1` through `--chart-5` rather than literal colors.

Following HIG [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility), never communicate a score outcome, selection, error or substitution direction through color alone. Pair color with a visible label, icon or shape, and expose its meaning to assistive technology. Token separation does not replace these cues.

## Typography

Saira is the primary Latin heading/body face; Noto Sans TC is the CJK fallback in `--font-sans`. Saira Stencil One is reserved for the existing V mark. Use semantic roles and the Tailwind rem scale, never arbitrary `text-[Npx]` literals.

Blueprint, the documentation site, sets code — code blocks, annotated diffs and inline code — in Sarasa Mono TC, Regular and Bold, so one CJK glyph is exactly two Latin cells wide; its prose and headings keep the faces above. It self-hosts the official release as `unicode-range` woff2 slices; a page downloads only the slices its characters need.

The floor is `text-xs` (0.75rem); body and description copy is at least `text-sm`. Item rows follow HIG list type: `ItemTitle` is `text-body-list` (17px) and `ItemDescription` is `text-subheadline` (15px), both theme tokens in `globals.css`; global `body` stays `text-base`. Text directly on court or free-zone surfaces is at least `text-base`. Reserve `text-xs` for badges, meta labels and the Beta mark. App components retain their context-specific sizes. A digit in a fixed-size badge may be smaller only when the same number appears elsewhere.

Show team names, and player names in the new-match roster and on a team's lineup page, on one line with a trailing ellipsis when they exceed the available width. Keep the start of the name visible and keep the complete text in the DOM. In detail views such as 賽事資訊 and 隊伍資訊, let the full name wrap within the available width.

Following HIG [Typography](https://developer.apple.com/design/human-interface-guidelines/typography) and [Layout](https://developer.apple.com/design/human-interface-guidelines/layout), support text enlargement and adaptive layout. For the PWA, verify text at 200% enlargement: content and controls must remain readable and operable without clipping or overlap; rows may grow and horizontal groups may stack. The installed app does not zoom its pages, as a native app does not, so it must let people enlarge its text instead. In a browser, do not add a new limit on zoom, and keep the landing page zoomable. The [PWA Feature](blueprint/content/features/platform/pwa/index.mdx) records the limit the app pages keep and which browsers follow it. Gestures must work on a zoomed page. A repeated badge value does not waive legibility or resizing checks. Native correspondence is semantic text styles and Dynamic Type, not a CSS-pixel-to-point conversion.

| Role            | Tailwind specimen                                            |
| --------------- | ------------------------------------------------------------ |
| display / score | text-5xl font-bold; scores use tabular-nums and leading-none |
| stat-figure     | text-3xl font-bold tabular-nums                              |
| heading         | text-xl font-semibold                                        |
| subheading      | text-lg font-medium                                          |
| entry           | text-2xl font-medium tabular-nums                            |
| body            | text-base font-normal                                        |
| item title      | text-body-list font-medium (17px, HIG Body)                  |
| item subtitle   | text-subheadline (15px, HIG Subheadline)                     |
| label           | text-sm font-medium                                          |
| meta            | text-xs text-muted-foreground                                |

The specimens demonstrate the current scale; the frontmatter captures its reusable primitives. SwiftUI correspondence: semantic text styles, readable secondary labels and stable-width score digits.

## Layout

The phone at the sideline is the reference device, followed by the laptop after a match. Preserve scanability in dense recording and list surfaces. Spacing follows Tailwind's 0.25rem base; use numeric utilities such as `p-2`, `gap-4` and `pb-21`, rather than arbitrary pixel spacing. Safe-area or computed layout expressions remain valid when a numeric utility cannot represent them.

Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.

Common app specimens include court/panel gaps (`gap-1` / `gap-2`), the drawer peek reservation (`pb-21`) and the header's safe-area inset. These are examples, not new global spacing tokens. SwiftUI correspondence: layout spacing, safe-area handling and adaptive layouts.

### Page width

Page chrome and page content share one width: `--page-max-width` in `globals.css`, exposed as `max-w-page` (49rem, 784px). The shared `Header`, the `(workspace)` layout, `TabContainer` and the `lg` Dialog size all use it, so their outer edges line up at every width; never write a literal width for a page-level box. Inner edges share tokens too: use the `gutter` spacing utilities, such as `px-gutter`, for the 1rem horizontal inset of the header row, of `DialogHeader`, of `DialogBody`, of the recording page header and of its entry panel, progress bar and summary drawer, so header buttons line up with the content's first edge and with each other across a page and the dialog above it, and `--page-inset-start` (0 by default, `--nav-rail-width` once `TabContainer` shows the side rail at `md`) is the left offset of both the header and the tab content. The mobile bottom navigation bar and the recording page header keep their own widths; below 360px the recording page header keeps its gutter and shrinks its score figures, team names and height instead, so its icon buttons stay round. It takes its height from its content, and when enlarged text leaves the row under 18rem wide the score moves to a second row under the buttons. On phones (below `sm`) the court spans the full viewport width wherever it renders, including inside a `DialogBody`, which drops its gutter around a direct `Court` child; the court keeps its own 8px frame and every other block keeps the gutter.

### Breakpoints

These are the existing Tailwind defaults, not a new application-specific scale.

```yaml
breakpoints:
  - { name: sm, value: 40rem }
  - { name: md, value: 48rem }
  - { name: lg, value: 64rem }
  - { name: xl, value: 80rem }
  - { name: 2xl, value: 96rem }
```

One app-specific variant sits below them: `narrow` (under 22.5rem, 360px, in `globals.css`), used only where a fixed-width row cannot fit a 320px phone, such as the recording page header.

## Elevation & Depth

Three distinct tonal layers express depth; no two share a value within a theme. Light surfaces become lighter as they rise; dark surfaces also rise toward lighter values.

| Layer | Token      | Role                                                                     |
| ----- | ---------- | ------------------------------------------------------------------------ |
| 0     | background | Page body only                                                           |
| 0.5   | popover    | Non-overlay floats: Popover, Select, Dropdown and Tooltip                |
| 1     | card       | Card, Item and every modal-class surface: Dialog, AlertDialog and Drawer |

All modal surfaces use `card`; the `bg-black/80` dimming scrim separates them from the page, keeping a Drawer's in-flow peek continuous with card surfaces. A Card inside a modal shares that fill and takes no other background layer: spacing and headings group its content. An edit window's form Card drops its surface and padding inside `EditDialogContainer`, so the form sits on the dialog at the page gutter.

The large Drawer sheet is `calc(100dvh - var(--safe-area-inset-top))` tall, so its top edge sits just below the status bar. The recording page's summary drawer expands to 85% of that height, so the score stays in view above it. Centered dialogs keep 16px of footer padding. Full-height dialogs and bottom drawers reserve any additional space the bottom safe area requires beyond the existing spacing of the body or footer.

### Surfaces and stacking

| Situation                                                     | Surface                                            |
| ------------------------------------------------------------- | -------------------------------------------------- |
| A decision to confirm, or a notice that blocks                | `AlertDialog`                                      |
| A form (new game excepted), a sheet or a detail               | `Dialog`                                           |
| One setting of a page or sheet                                | Setting editor, a `Dialog` above its page or sheet |
| Team switcher, theme picker, new game and the rally summaries | Bottom `Drawer`                                    |
| A choice for one field, or a short status detail              | `Select` or `Popover`                              |
| An outcome not shown in place                                 | Toast                                              |

Modal surfaces stack in the order they open, and closing one uncovers the one beneath: a setting editor above its sheet and its question above the editor, the rally edit dialog above the summary it was opened from, and a discard confirmation above its form. A popover or select opens above the dialog that holds it, the expanded recording summary covers the recording controls, and a toast sits above everything.

### Flat content

Only layers above content are elevated: Dialog, Drawer and Sheet, Popover, Select and Menu content, Toast, the mobile floating nav and its action button, the Landing floating header, the sign-in sheet and glass controls. Everything in content casts no shadow: Button, Item, Card, Badge, the SegmentedPicker and Switch thumbs, Input, the Select trigger and the recording move buttons. Landing objects keep their own shadows.

Fill separates a control from its surroundings. Where the two fills match or nearly match, a 1px inset hairline takes over:

| Element                                                            | Hairline |
| ------------------------------------------------------------------ | -------- |
| `default` or `outline` Item inside a Card, Panel, Dialog or Drawer | yes      |
| `secondary` Button, and `segmented` Button that is not selected    | yes      |
| Item or Card directly on the page, muted or selected Item          | no       |
| Card inside a Panel, Dialog or Drawer, and tinted move buttons     | no       |

The shared component derives the line from the surrounding surface; callers do not choose it. A new surface filled with `card` joins the `in-card-surface` variant in `globals.css`.

### Edge technique

Do not convey depth with a decorative ring or border. Ring-instead-of-border is a formal edge technique for controls and small media; `outline` Buttons draw it inset. Semantic-color rings may express selected or invalid states; `--ring` stays reserved for focus-visible. Keep semantic borders for table rows, accordion separators and tab indicators. They divide content or indicate state; they do not create container elevation.

Following HIG [Materials](https://developer.apple.com/design/human-interface-guidelines/materials), preserve readable foregrounds when transparency is reduced or contrast is increased. Where the browser exposes these preferences, adapt glass and translucent surfaces (the `opaque` variant in `globals.css` matches `prefers-reduced-transparency` and `prefers-contrast: more`); provide a sufficiently opaque fallback and stronger separation when needed. Verify against the underlying content in both themes. Functional edges needed for accessibility take precedence over the ban on decorative rings. These are requirements for affected surfaces, not claims that existing CSS already handles every preference.

### Shadows

```yaml
shadows:
  - name: shadow-sm
    value: "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)"
    purpose: Glass controls floating above content.
  - name: shadow-md
    value: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)"
    purpose: Non-overlay floating surfaces.
```

SwiftUI correspondence: layered backgrounds, floating controls and modal presentation. PWA status bar, body-backdrop and launch-splash behavior belong to the [PWA Feature](blueprint/content/features/platform/pwa/index.mdx), not to another surface layer.

## Shapes

Use concentric corners: `inner-radius = outer-radius - padding`. Equal radii on tightly nested elements produce mismatched curves. For example, `rounded-xl` (12px) with `p-2` (8px) needs a 4px inner radius (`rounded-sm`). The base is `--radius: 0.5rem`; sm/md/lg/xl subtract 4px, subtract 2px, retain the base, or add 4px respectively. At a 16px root, sm is 4px. The modal surfaces (Drawer, Dialog, AlertDialog) and the sign-in sheet share the 12px (`rounded-xl`) corner, and surfaces stacked with one of them follow it.

Incumbent Landing examples: header shell 16/6/10, theme switcher 10/4/6, entry card 12/6/6, demo tray 20/8/12, stats slide 16/8/8 or 24/16/8 (outer/padding/inner in px). These are incumbent examples, not a universal shape rule.

## Components

### Flowcharts

Use `InteractiveFlowchart` in a Feature when readers need to select a node and inspect its authored details. It owns interaction state and its declared node and edge data.

### Buttons and controls

Actions use medium radius (`rounded-md`) and a clear label. Height follows the size rule below: 44px under touch, 36 or 40 under a fine pointer. Buttons are flat: filled variants keep only their fill, so the primary fill marks the main action; `outline` and `outline-destructive` draw their edge with an inset ring that stays distinguishable from the `card` fill in both themes; `secondary` and unselected `segmented` carry the hairline (see Flat content); `ghost` and `link` have no edge.

Button sizes are `default`, `lg` and `icon`. Under `pointer: coarse` all three are 44px tall; under `pointer: fine` they are 36, 40 and 36×36. Buttons are for actions only; list rows use Item.

Use `h-control` for the default height (36px, 44px on touch), `size-control` for square icon controls, and `h-control-lg` for the large height (40px, 44px on touch). Use these spacing utilities for matching skeletons and header spacers. Use the underlying CSS variables in formulas such as calendar day sizing and toast padding. Calendar day cells use `min(--control-size, width/7)`, so they drop to about 40px only on viewports under about 348px. Use the `.touch-target` utility for a small control that must keep its visual size, such as an inline text action or the theme switch: it grows the tap area to `--control-size` on touch through a pseudo-element that takes no layout space, so siblings need a gap of at least `--control-size` minus their visual size to keep those areas from intersecting. Use a real control size when the control is a button, since a hit area cannot grow the visible target. The one exception is a button straddling a container edge with no room for `--control-size`, such as the landing stats carousel arrows: it stays 32px and uses `.touch-target`. Page headers (including the game overview header, but not the recording page header), the containers they push down and dialog headers (`DialogHeader`, as its minimum height) use `--header-height` (`--control-size` plus 1rem: 52px, 60px on touch), so their controls keep 8px above and below.

| Context                                   | Size / rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page primary action and every form submit | lg, including submits inside dialogs                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| In-section action and AlertDialog actions | default                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Buttons side by side                      | Same size; variant shows importance (default/destructive over outline/secondary), except a confirmation's destructive action (see Dialog kinds)                                                                                                                                                                                                                                                                                                                                   |
| Header/back/close icon control            | icon with the circular `glass` variant: 44×44 CSS px for touch, 36 under pointer: fine, no outline                                                                                                                                                                                                                                                                                                                                                                                |
| Back / close glyph                        | RiArrowLeftSLine / RiCloseLine                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Segmented choice                          | `SegmentedPicker` for up to about 5 short options in a header: one 32px recessed `background` track, 44×28 segments with a 44px tap area, and a `primary` thumb that slides under the choice (at least 3:1 against the track in both themes). Longer sets (statistics by set) use a centered-title pager with previous/next text buttons. Other single-select uses: Button `segmented` variant, secondary at rest, primary when `aria-pressed` or radio checked; 44px under touch |
| On/off setting                            | `Switch` at the trailing end of an Item row that is its label, so the whole row toggles; a `muted-foreground` track when off and `primary` when on, with a `card` thumb when off and a `primary-foreground` thumb when on (at least 3:1 against the track in both themes)                                                                                                                                                                                                         |
| Recording scoring-move buttons            | Rows of equal height that fill the panel, at least 44px; the two losing sides stack with 對方失分 on top, the six opponent faults use two columns                                                                                                                                                                                                                                                                                                                                 |
| Navigation FAB and Landing CTAButton      | Own their sizes                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

Option buttons in match settings reserve equal space on both sides of centered text: a check on the left marks selection and a gray information icon on the right marks an unavailable option. An unavailable option stays keyboard reachable, announces its reason, and opens that reason in a Popover without selecting it.

A full bench is stated once beside the list heading, in the new-match roster and on a team's lineup page: the entries that cannot be added are `disabled` and refer to the notice through `aria-describedby`, and at default text size the notice appears without moving the content below.

A destructive entry on a page that only opens a confirmation is a full-width `ghost-destructive` Button, never the filled `destructive`, with no red heading above it; the confirmation is an `AlertDialog` whose action follows Dialog kinds. An entry disabled until a precondition holds uses `ghost`, so it reads gray, and ties its reason below as muted text through `aria-describedby`. Like `outline-destructive`, `ghost-destructive` is its neutral base variant with destructive text; its hover is set in Hover and states.

Glass belongs only to floating header, back and close controls; other icon actions keep their semantic fills and keyboard focus. The glass control is a circle (`rounded-full`) in an iOS 26 Liquid Glass-inspired material: a translucent fill (`white/60` in light, `white/10` in dark), backdrop blur, a 1px inner highlight edge, a soft shadow and a foreground-colored glyph. Under reduced transparency or more contrast the fill becomes opaque `background` with a visible `foreground/40` edge. This does not require a whole-app glass redesign. HIG motivates the touch-target rule; CSS px are the web project's units, not native points. SwiftUI correspondence: primary actions, toolbar controls, dismiss actions and segmented selection.

### Dialog kinds

- **Confirmation** (`AlertDialog`): no header controls; a left-aligned title and description; it closes only through its footer actions or when its task completes (a setting editor's question also on `Esc`), with Cancel on the leading side of a row (bottom of a stack) and the default action trailing (top of a stack). On phones two buttons share one row at equal width; the footer stacks them only when one label does not fit half the row on one line, or when there are three or more. A destructive action uses the `outline-destructive` button and never the filled primary: it takes the same base variant as Cancel with destructive text, named `<cancel variant>-destructive` (Cancel is `outline`, so the two match except for the text color).
- **Form** (`Dialog`): the page header's three areas, close leading and the title centered, with the primary action in `DialogFooter`.
- **Setting editor** (`Dialog` above the page or sheet that holds its row): the fields represented by that row, with a text 取消 leading, the title centered and a text 完成 trailing in `primary-text`, and no footer. Its question before a change to a result is a Confirmation that shows result cards: the winning half has a tinted panel, an underline and a colored score, `primary` when we win and `destructive` when the opponent wins, with 勝方 for screen readers; a set in progress is unmarked, and a draw says 和局 with no side tinted.
- **Result screen** (a setting editor): its top box states the winner with a 2px border, `primary` when we win, `destructive` when the opponent wins and `muted-foreground` for 和局. A choice that differs from the stored result is a preview: the border is dashed and the box says 預覽，尚未儲存, so neither the color nor the line style is the only sign. Rows that end a set or a match show their label in `destructive-text`.

The new match window asks before it closes a layer with unsaved input, except 賽制. 繼續編輯 keeps that layer and its draft open.

A dialog that carries an action closes only after the action succeeds; the question of a setting editor also closes when the save fails, and the editor under it keeps the input. Only its body scrolls, so the header stays in view, and a later step of a multi-step dialog puts back in the leading area. A setting editor cannot be closed while it saves; a saved change closes it; a sheet shows 已儲存 in its header, or closes too when the change ends or opens the set on the recording page. A question that leads to another page stays visible and busy until that page has opened.

### Item-first data surfaces

Prefer Item composition for scannable data rows and for tappable list rows such as menu, setting and picker rows (`render` with a button or link, `min-h-11`; a selected row sets `aria-pressed`, which Item styles as primary): flat `bg-card`, with the hairline inside a card-filled surface (see Flat content). Use semantic Separator elements between content. Small ItemMedia blocks may use an inset ring to define their edges. Keep fetching and loading ownership in the component that owns the data; the [Components Feature](blueprint/content/features/platform/design-system/components/index.mdx) documents behavioral composition.

### Hover and states

`background` is the page plane; `accent` is hover/highlight only. Hover must darken relative to rest rather than dissolve into the page background.

| Context                      | Rest                | Hover / selected   | Avoid                                                           |
| ---------------------------- | ------------------- | ------------------ | --------------------------------------------------------------- |
| On body                      | card or transparent | hover:bg-muted/50  | hover:bg-accent or accent opacity variants                      |
| Inside card/modal            | card                | hover:bg-accent/30 | full hover:bg-accent                                            |
| Ghost on body                | transparent         | hover:bg-muted/50  | hover:bg-accent                                                 |
| Outline, outline-destructive | background          | hover:bg-muted/40  | a tint above muted/40, which drops destructive text below 4.5:1 |
| Ghost-destructive            | transparent         | hover:bg-muted/30  | a tint above muted/30                                           |
| Selected navigation on body  | transparent         | bg-muted/60        | bg-accent/80                                                    |

Item uses muted/50 or muted/40; ghost Button and AccordionTrigger use muted/50, outline and outline-destructive Buttons muted/40, ghost-destructive muted/30; active NavLink uses muted/60. Keyboard focus is one rule everywhere: a solid 2px `ring-ring` on `focus-visible`, never on pointer focus; fields, menu items and rows (Item and entry rows) draw it inset, so no scroll container can clip it, and primary-filled controls (default and segmented Buttons, SegmentedPicker items, the Switch) offset it by 2px so it never merges with their fill. A box that clips its content leaves such a control at least 4px on each clipped side; where the layout has no padding there, add it and cancel it with an equal negative margin, so nothing moves. Where focusing a control could scroll it flush with the edge of a scroll box, that box also sets a 4px scroll padding. A selected Item adds a 2px `primary-foreground` line inside its ring for the same reason. A failed entry row hides its red ring while it has keyboard focus; the error icon and its label stay. Over the coral court, where `ring` falls below 3:1, the stats carousel dots use `court-foreground` instead, and the button in the `foreground`-filled score tip uses `background`. Inputs keep error feedback; never remove keyboard focus to avoid a ring. Navigation keeps active and inactive states distinguishable. SwiftUI correspondence: input focus, validation feedback and selection state.

### Detail and alignment

- Align an icon with the text beside it. When the text wraps, center the icon on the first line, for example in a dialog title of two lines.
- Loading and state changes do not shift the layout. Reserve the space of what appears later, for example a fixed-width slot for a row's error icon. An alert or a form message is new content and may move what follows it.
- A floating component, such as a [Popover](#surfaces-and-stacking) or a tooltip, lies over the content and never changes its layout.
- Use a component from `src/components/ui/` first, then add the one from shadcn/ui, before writing one by hand, so that components are written the same way. For example, use the [Button](#buttons-and-controls) for a dialog action.

## Do's and Don'ts

Follow Apple HIG for hierarchy, feedback and accessibility when applying these rules. VolleyBro's token and delivery choices remain project-specific. Web animation restrictions concern custom PWA implementation only; native implementations follow their platform guidance.

### Do

- Do prioritize the score and next action over decoration; see [Layout](https://developer.apple.com/design/human-interface-guidelines/layout).
- Do use semantic color pairs, verify contrast in both themes and provide non-color cues.
- Do support text enlargement and readable materials, including reduced-transparency and increased-contrast preferences.
- Do respect reduced motion by showing the static end state. HIG [Motion](https://developer.apple.com/design/human-interface-guidelines/motion) also permits suitable fades; VolleyBro adopts the stricter default.
- Do adopt HIG gradually as a page is redesigned.
- Do keep route-specific strategy in its surface brief.

### Don't

- Don't animate layout properties; custom PWA motion uses transform and opacity only.
- Don't reuse the `destructive` token family for opponent data or errors, except an opponent win in a result card; this does not prohibit red error feedback.
- Don't give in-content elements a shadow or a decorative ring; preserve functional accessibility edges and keyboard focus.
- Don't use `accent` as a page or resting surface background.
- Don't use a full-width Button as a list row; use Item.

### Motion extensions

These values belong to Landing only; they do not create global app motion tokens.

```yaml
motion:
  - name: landing-entry-transform
    value: 500ms
    purpose: Landing entry-row transform; landing scope only.
  - name: ease-landing
    value: cubic-bezier(0.2, 0.8, 0.2, 1)
    purpose: Landing easing; landing scope only.
```
