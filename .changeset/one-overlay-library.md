---
"volleybro": patch
---

### Changed

#### UI

- Close an open drawer, or collapse the expanded rally list, with the back gesture on Android. It left the page.

#### Accessibility

- Close the drawer or dialog under a message with `Esc` and leave the message on screen. `Esc` closed the message first.
- Put focus on a dialog itself when it opens by touch. It went to the first control.
- Leave the date picker with `Tab` after its last control. `Tab` stayed inside it.
- Move to a message with `F6` instead of `F8`.

### Fixed

#### Game

- Keep the new game open when a press outside closes its date picker.

#### Record

- Scroll the expanded rally list right after pulling it up on the recording page.

#### Accessibility

- Move focus into the new-game, theme, team and rally list drawers when they open.
- Name the close button of a message for screen readers.
