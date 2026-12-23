---
"volleybro": patch
---

### Changed

#### UI

- Close an open drawer, or collapse the expanded rally list, with the back gesture on Android. It left the page.
- Close the date picker when a message above it is pressed or closed. It stayed open.

#### Accessibility

- Close the drawer or dialog under a message with `Esc` and leave the message on screen. `Esc` closed the message first.
- Put focus on a dialog itself when it opens by touch. It went to the first control.
- Leave the date picker with `Tab` after its last control. `Tab` stayed inside it.
- Move to a message with `F6` instead of `F8`.
- Continue with `Tab` inside the open drawer after closing a message. Focus returned to the button used before.

### Fixed

#### Record

- Scroll the expanded rally list right after pulling it up on the recording page.

#### Accessibility

- Move focus into the new-game, theme, team and rally list drawers when they open.
- Name the close button of a message for screen readers.
