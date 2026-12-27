---
"volleybro": patch
---

### Changed

#### Navigation

- Switching tabs shows the new tab at once, without a slide animation

### Fixed

#### Navigation

- Going back within a tab returns to where you had scrolled, instead of the top of the page
- Pressing a tab for the first time no longer waits on an empty screen for the server
- Going back from a match opened right after switching tabs no longer lands on the previous tab, unless one page had stayed open for more than five minutes
- Pulling to refresh starts anywhere on the page, also below short content
- After a match, each tab returns to the page and the position you left it at
- Pressing another tab before the first one has loaded no longer loses your scroll position or the press
- Pressing 球隊 a few minutes after opening a team or player page no longer jumps back to the tab you were on
