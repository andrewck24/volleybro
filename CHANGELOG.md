# VolleyBro CHANGELOG

## [0.24.0](https://github.com/andrewck24/volleybro/compare/v0.23.0...v0.24.0) 2027-01-02

### Added

#### Account

- View the sign-in email and change the account name from 帳號. 關於此 App shows the version and a feedback link.

### Changed

#### Record

- Change the side that won the last rally of a finished set; the score and the results follow, a set that is no longer over opens its recording page, and later sets are left as they were. This edit needs a connection: when it cannot be saved, the app says so and keeps every choice
- Open the next set from the between-sets screen in place of the previous set, so one back leads to the match overview
- Show no success message after a new set starts, since its recording page already shows it

#### Team

- Show no success message after a player is added, since the page of the new player opens

### Fixed

#### Record

- Show the court and the preview of an entry opened for editing when the score had already decided the set before it
- Lead the arrow of the recording page and the between-sets screen to the overview of the same match, and name it 比賽總覽 for screen readers
- Need no extra back after a set result is saved, a failed edit is saved or dropped, or 恢復本局 reopens a set
- Show the current match score and result on returning to the home page
- Show a match created from the home page in the match list when the user returns there, without a reload, including the first match of a team
- Open the recording page of a finished set when a higher target or 恢復本局 opens it again from the match overview, as a changed last rally already does
- Resume a match ended by hand when a higher target or a changed last rally opens one of its sets again, so that the set can be recorded
- Open a set ended or decided by hand when its target is raised, unless its score already decides it at the new target
- Keep the rally drawer of the recording page in its place, below a closing window, when a set opens again
- Close the settings on the recording page by themselves when a change ends or opens the set, and show the between-sets screen or go on recording
- Match the installed iPhone app's status bar to the recording header without changing the gaps between recording controls

#### Team

- Update the active team immediately after leaving, or show the welcome guide when no joined team remains

#### UI

- Make text inside separators readable in light and dark modes

## [0.23.0](https://github.com/andrewck24/volleybro/compare/v0.22.0...v0.23.0) 2026-12-30

### Added

#### Record

- Add 預選得失分動作 under 比賽設定 › 記錄偏好. It is off by default. When on, choosing an action of a player also chooses the most common action of the opponent or cause, which can be changed or cleared. It stays on the device for each account.

### Changed

#### Record

- Split 比賽設定 into the tabs 比賽 and 記錄偏好.
- **Breaking:** Store each rally as the action of each side. Matches recorded by an earlier version must be converted once with `scripts/migrations/rally-actions` before this version runs, and the version before it cannot read converted matches.
- **Breaking:** Rename `PUT /api/games/[gameId]/scoring` to `PUT /api/games/[gameId]/format`.
- Discard rallies that an earlier version left unsent on the device. Send them before updating.
- Show 輪轉 in the rows of 我方輪轉失誤 and 對方輪轉失誤, where they showed 接發.
- Refuse a rally whose two actions cannot belong together, and an action of ours without its player.
- Correct the court places of earlier rallies in a set when its first serve or starting lineup is corrected.
- Send our point as soon as the action is chosen. The fault of the opponent is optional.
- Record a loss without picking a player through 我方失分, and a fault of the opponent through 對方失分.
- Choose nothing in advance, except our own fault after a serve or setting fault.
- Record 我方輪轉失誤 through 我方失分, not from the actions of a player.
- Add or remove the player while editing a rally.
- Colour each button by the side that gains the point, and mark it + for a scoring action or − for a fault or a lost point.
- List 對方失分 above 我方失分.

## [0.22.0](https://github.com/andrewck24/volleybro/compare/v0.21.0...v0.22.0) 2026-12-27

### Added

#### Match

- Edit team names, match name and date, event groups, time and venue after creating a match. Saves keep changes made to other fields.
- Give each side a short name for the home list, match overview, recording header and result questions.

### Changed

#### Team

- Allow short names up to four full-width or eight narrow characters, including mixed names within the same limit.

#### Match

- Show every set and the add-set action in the match overview score card. Open a finished set's rally records and settings in one window.
- Open match settings from the overview header and show the full names of both teams.
- Use the match statistics card in the recording window. Start at the set being recorded and let the reader page through every set and the whole match.

#### UI

- Use the same corner radius on bottom drawers, dialogs and the recording page as on the sign-in sheet
- Use a smaller corner radius on the sign-in sheet at every screen width

#### Navigation

- Switching tabs shows the new tab at once, without a slide animation

### Removed

#### Match

- Remove the standalone set list page. Its previous address offers links to the match overview and home.

### Fixed

#### Team

- Restore each account's last selected team when signing back in on the same device
- Clear cached data on sign-out and sign-in so one account does not receive another's answers
- Fix a closed window opening again when returning to the 球隊 tab
- Keep the address and browser history unchanged when the windows for a new team, team, lineup or player open and close
- Close the window and open the new page after adding a player or creating a team in a window
- Keep what was typed when the full page button expands a new team or new player window

#### UI

- Show the latest data when browser back restores a page kept from before a change
- Round all four corners of the sign-in sheet on phones, so it looks complete when the browser toolbars lift it
- Keep every player card inside the court on short and wide screens, keep libero cards 0.8 times as wide as the cards on the court, and scale the number and position with the card.

#### Record

- Enable substitution confirmation only after an incoming player is selected, and show a message when no substitutes are available.
- Keep the substitution title and confirm button visible while the bench scrolls on short screens.
- Show the same red line warning icon in the recording header and record list when a record cannot be sent. The header also uses it when device storage is unavailable.

#### Navigation

- Going back within a tab returns to where you had scrolled, instead of the top of the page
- Pressing a tab for the first time no longer waits on an empty screen for the server
- Going back from a match opened right after switching tabs no longer lands on the previous tab, unless one page had stayed open for more than five minutes
- Pulling to refresh starts anywhere on the page, also below short content
- After a match, each tab returns to the page and the position you left it at
- Pressing another tab before the first one has loaded no longer loses your scroll position or the press
- Pressing 球隊 a few minutes after opening a team or player page no longer jumps back to the tab you were on

## [0.21.0](https://github.com/andrewck24/volleybro/compare/v0.20.1...v0.21.0) 2026-12-26

### Added

#### Navigation

- An address that does not exist shows a page in Chinese, with a way back to the match, team, settings or notifications it belongs to and to the home page

### Changed

#### Error pages

- A match, set, team or player that was deleted, or that you may not view, says so instead of offering a retry that cannot help
- A lost connection and a server problem have their own messages
- A failed sign-in always returns to the sign-in page, which says what happened
- An error page is not repeated by a message when something else fails for the same reason
- A window for editing a team, its lineup or a player says when the data can no longer be found

#### Landing page

- Clarify the zh-TW landing page and installation instructions, highlighting how to correct a recorded rally and omitting the role-permissions card; make feature rows equal in height
- Describe VolleyBro more accurately in search results and shared links

### Fixed

#### Match

- Keep the recording page and the match pages on screen when an update fails, and show one message instead

#### Team

- Keep the team, lineup and player pages, with unsaved changes, on screen when an update fails
- The window for editing a team no longer opens an empty form when the team cannot be read

#### Record

- Discard an unsent rally or substitution when you move to another game or set, so it can no longer be recorded there

#### Navigation

- The browser title matches the page or window you are on, including after a window is closed again on the settings or notifications tab
- The create and edit windows, the match pages and the sign-in page have titles of their own

#### Accessibility

- Show the whole keyboard focus ring on buttons and choices at the edge of a scrolling area, such as the serve choices in set settings

## [0.20.1](https://github.com/andrewck24/volleybro/compare/v0.20.0...v0.20.1) 2026-12-24

### Changed

#### Accessibility

- Move between collapsible section headers with `Tab`. The up and down arrow keys no longer do.
- Reach a tab that cannot be opened yet, such as 個人數據, with the arrow keys.
- Change the choice in a segmented picker with the up and down arrow keys too. `Home` and `End` no longer jump to the first or last choice of a group of choices.
- A double click on a field label can select its text.

### Fixed

#### Match

- Line up both teams' scores of each set on the home match list when a score is 0

## [0.20.0](https://github.com/andrewck24/volleybro/compare/v0.19.8...v0.20.0) 2026-12-24

### Added

#### Match

- Add or remove players for one match from its starting roster.

#### Record

- Change a set's target score and the match format while recording or afterwards, from 賽事資訊與設定. A set or match that ends or reopens because of it asks first, and no rally is lost.
- Choose the target score when starting a set, and the format with its target scores when creating a match.
- End the current set or the whole match by hand with the result you choose, including a draw, and undo it later. No rally is lost, and a chosen result stays when a rally is added or corrected afterwards.
- Play without a set limit.
- Mark matches and sets that ended early in the games list and in the list of sets.
- Between sets and in the list of sets, say when records of a set were not sent, with a way to send, fix or discard them.

### Changed

#### Match

- Create a match from one list of editable details and get a confirmation before discarding changes.

#### Record

- Open the statistics by tapping the score, and the match settings from their own button.
- The set scores of a match with many sets scroll sideways in the games list.
- Adding a set asks first when a set is still in progress, the match is over or the format has no further set, instead of being refused. When the new set exceeds the format, the match no longer has a set limit.
- Send pending match records from any signed-in page, including after reopening the app or reconnecting.
- Play a match of one set to 25 points. It ended at the deciding-set points before.
- Judge each set by the target score stored when it started. Matches recorded earlier keep their results.

#### UI

- Close an open drawer, or collapse the expanded rally list, with the back gesture on Android. It left the page.
- Close the date picker when a message above it is pressed or closed. It stayed open.

#### Accessibility

- Close the drawer or dialog under a message with `Esc`, reach the message with `F6`, and leave the date picker with `Tab`.

#### Auth

- Send pending records before sign-out and let the recorder retry, cancel, or keep remaining records on this device.

#### Team

- Transfer team ownership to any joined member. The new owner becomes an administrator, and the previous owner stays one.

### Fixed

#### Match

- Save the selected phase, group and age group and leave them unset by default.

#### Accessibility

- Keep the scores, the header buttons and the moves reachable with text enlarged to 200%.
- Move focus into a drawer when it opens, and name the close button of a message for screen readers.
- Allow the landing page to be zoomed in every browser.
- Keep the recording panel responding correctly on a page zoomed in a browser, and let a zoomed page pan back sideways.

#### Record

- Reject requests with more than 500 recording entries before writing any of them.
- Keep a rally on screen when it was recorded while 檢視設定 was being saved or a new set was starting. It disappeared until the match was loaded again. An edit made at that moment stays too.
- Keep the score header visible while the rally list is expanded on the recording page.
- Scroll the expanded rally list right after pulling it up on the recording page.
- Keep the rally’s recorder and editor when another member retries saving a set result.
- Show a match as in progress while a set that has rallies is in progress, even when one side has already won enough sets.

#### UI

- Show account search errors in the invitation form, including a retry message specific to account lookup when the server fails. Enable invitations once the current email search finds an account or confirms the email is unregistered.
- Make text fields and selects as tall as the buttons beside them on touch screens, and give the custom score field the same height as other fields with a mouse.
- Stop the match format row in the new match form from overlapping the section below it.
- Show a failed page load once, in the page with a retry button.
- Keep the new-game dialog on screen while moving to and from match info. The page behind it no longer slides over the dialog.

#### Team

- If a lineup save is rejected because the roster changed, refresh the roster from the confirmation and keep your other edits before saving again.
- Clear removed players from saved lineups when opening the team lineup editor, so the next edit can be saved.
- Keep lineup changes made while a save is being sent, leave them unsaved for the next save, and block a second save from the open editor until the first one finishes.
- Show the stored mode and position every time the libero replacement dialog opens, not a choice that was closed without confirming.
- Keep a team's roster readable when an admin cancels an invitation while the invitee is accepting it; the accept is now refused.
- Keep the new owner an administrator when a role change overlaps the ownership transfer.
- Keep the team owner a joined member when transferring ownership overlaps with the recipient leaving or being removed from the team.
- Preserve newer membership changes when invitations are created, cancelled, or rejected at the same time.
- Refresh the invitation or membership screen when an invitation action fails.
- Preserve a player's new invitation and lineups when a repeated request to leave the team arrives late.

#### Auth

- Keep the current page and account data when sign-out fails and show why the user is still signed in.

### Security

#### Infrastructure

- Update Next.js to apply security fixes for request routing, server actions and image optimization.

## [0.19.8](https://github.com/andrewck24/volleybro/compare/v0.19.7...v0.19.8) 2026-12-22

### Fixed

#### UI

- Keep keyboard focus on the next control inside dialogs and popovers when the focused element is removed, instead of jumping to the overlay container.
- Keep form validation errors from reappearing after a form is reset while validation is still running.
- Keep centred dialog buttons evenly spaced and clear the home indicator in full-height dialogs and drawers.

#### Accessibility

- Keep toast notifications announced to screen readers while a modal popover is open.
- Keep the whole keyboard focus outline visible on list rows and recording entries, including selected rows and rows at the edge of a scrolling list.

#### Record

- Let keyboard and screen reader users move between the rally summary, move buttons, and substitutes during recording, and keep them inside the summary while it is expanded.
- Keep the lineup and the serving team you are editing in the set settings dialog when the game data updates or you open a player's details, and load them again each time the dialog is opened.

#### Auth

- Recover session checks after the database becomes reachable. Keep pages open during a connection failure and let users retry loading Home instead of showing the invitation to join a team.

### Changed

#### UI

- Show buttons, rows and cards flat against the page, keeping shadows for dialogs, menus, toasts and navigation that sit above it. A thin inner line marks an edge where a control would blend into its surface.
- Use the same page background on the game overview and set list as on other screens, so that cards stand out.
- Download less CSS when opening the app.

## [0.19.7](https://github.com/andrewck24/volleybro/compare/v0.19.6...v0.19.7) 2026-12-09

### Fixed

#### Match

- Reject an invalid game list page size or set index with a validation error instead of a server error, and cap the game list page size at 50.

#### Record

- Reach and open the rows of the rally list and the set summary with the keyboard.

#### Accessibility

- Show keyboard focus as a clearly visible 2px ring in the app's teal across buttons, fields, list rows, menu items, tabs and toasts, in light and dark mode, and stop showing it after a mouse click on badges, toast actions and select fields.

#### UI

- Make taps outside dismissible dialogs close them reliably on iOS Safari.
- Keep Escape and Tab from dismissing or moving focus out of overlays while users compose text with an input method editor.

### Security

#### User

- Stop writing email addresses to server logs when a new account links pending invitations or a member search finds no account.

## [0.19.6](https://github.com/andrewck24/volleybro/compare/v0.19.5...v0.19.6) 2026-12-06

### Fixed

#### Record

- Keep the failure ring visible on the first and last rows of the rally list.

## [0.19.5](https://github.com/andrewck24/volleybro/compare/v0.19.4...v0.19.5) 2026-12-02

### Fixed

#### Auth

- Show a sign-in failed message when Google sign-in cannot start, instead of silently re-enabling the button.

#### Record

- Keep the rally edit open if the game has not loaded when the recorder taps the preview to submit.
- Keep long team names on one line in match summaries and let users read both full names in match information.
- Keep the rally preview within the screen on 320px-wide phones, where it overflowed sideways once a rally was ready to send; on screens narrower than 360px, rally rows use slightly smaller player numbers and icons so they fit
- A rally recorded while the previous one was still being saved on the device is no longer lost if the app closes at that moment.
- An edit the server refuses no longer stops later rallies of that set from being saved; its row offers 捨棄 to drop the edit.
- A rally the server refuses keeps the set's later rallies waiting instead of resending them all and failing again; its row offers 修正 to correct it.
- Leaving an unsaved edit now says whether it can be retried, discarded or must be corrected, instead of always suggesting a retry.
- Keep saving pending rallies and substitutions as the recorder moves between pages of the same game, without resending a write already in progress.
- Make the home result icon and border visible when a rally is ready to send in light and dark mode

#### UI

- Inset and round confirmation dialogs on phones so they match form dialogs.

### Changed

#### Record

- Extend the new game, set summary and expanded recording sheets to just below the status bar.
- Place the rally edit preview and retry control at the bottom of the screen, where recorders already submit rallies.
- Open a finished set's rally summary as a bottom sheet, like the one on the recording page; tapping a rally still opens it for editing.
- Leave the rally edit through its close button only, which stays unavailable while the edit is being saved.

#### UI

- Open New game as a bottom sheet, with its content aligned to the page edges like other sections.
- Show sign out, leave team, delete player and transfer ownership as red text buttons instead of solid red buttons; a transfer that needs an admin first shows in grey.
- Ask before signing out.
- Slide confirmation dialogs in and out from the bottom, matching form dialogs.
- Give every form dialog the same header as the page header: close on the left, the title centred, and even spacing above and below.
- Show confirmations without a close button, with the title and text left-aligned; they close only through their buttons.
- Show the lineup error and the unsaved set result as confirmations.
- Keep the recording page header's back and settings buttons round on narrow phones by showing smaller scores there.
- Show destructive buttons in confirmations, such as discarding changes, deleting, transferring or leaving a team, like the Cancel button but with red text, instead of a filled button.
- Give the floating glass buttons a lighter shadow.
- Make the recording page header shorter on narrow phones.
- Show team names in the recording page header without clipping letters that reach below the line.
- Open the team switcher as a bottom sheet.
- Open the theme picker as a bottom sheet with a Cancel button at the bottom.
- Put two short confirmation buttons side by side on phones, stacking them only when a label does not fit or there are three or more.
- Show team and player forms directly on the dialog, without a card, when opened over a page.
- Show the iOS install steps as a confirmation that closes only through its 「完成」 button.
- Align the set options start button with the rest of the dialog.
- Stretch the court to the screen edges on phones in the set options and lineup dialogs, as on the recording page.

## [0.19.4](https://github.com/andrewck24/volleybro/compare/v0.19.3...v0.19.4) 2026-11-24

### Fixed

#### UI

- Align the back button and title with the close button in the rally edit and match info edit dialogs.
- Align the page header with the page content on wide screens: the header row now spans the same width as the content below it, and its back button lines up with the content's left edge.
- Show the generic error message instead of a broken result when an API error reason happens to match a built-in name such as `constructor` or `toString`

#### Team

- An invitation sent to an email address now reaches the player's account even when linking failed at sign-up
- Inviting someone again no longer gives them two seats on the same team
- Open the active team from the team entry after it loads, including when the team tab is tapped immediately after launch.
- Show a failed add-player, edit-player or team form submit once, as an alert with its title and description above the submit button, instead of a toast plus a message that read like the last field's error.
- Leaving a team or removing a player no longer takes the player off the lineups when the membership change fails
- A team can no longer end up owned by a player who just left or was removed
- A team created from the in-app 建立球隊 dialog now becomes the active team right away and appears in the team switcher, so the 球隊 tab opens it and 新增賽事 is enabled without opening the team page first

#### Infrastructure

- Reject an entry write that changes an existing entry's sequence number.
- Store new team and game lineups without a database id; lineups saved earlier still load unchanged.
- Retry temporary database connection failures during atomic writes before returning an error.

#### Record

- Starting a new set now submits the selected set instead of overwriting an existing one
- Submit an edited rally from the Preview in the edit-entries dialog: tapping the completed Preview now saves the change and returns to the rally history, instead of doing nothing. A refused edit keeps the dialog open with the change shown and can be retried from the Preview.
- An edit can no longer change which side won a rally, because later rallies store their own scores: the move buttons of the other outcome explain why they do nothing, and the server refuses such a write.
- Fix the app crashing when you tap an entry in a finished set's record on the sets page: the entry editor now opens.

### Changed

#### UI

- Use accurate shared connection failure copy for timeout and network errors

## [0.19.3](https://github.com/andrewck24/volleybro/compare/v0.19.2...v0.19.3) 2026-11-10

### Fixed

#### Auth

- The sign-in page no longer bounces when pulled on iPhone

## [0.19.2](https://github.com/andrewck24/volleybro/compare/v0.19.1...v0.19.2) 2026-11-10

### Fixed

#### Auth

- The sign-in page fits the screen on iPhone and no longer scrolls

## [0.19.1](https://github.com/andrewck24/volleybro/compare/v0.19.0...v0.19.1) 2026-11-10

### Changed

#### UI

- A loading button without loading text keeps its label and shows the spinner in its icon's place, so its width holds

#### Team

- The lineup panel's substitute and unselected lists show each player like the players list, with an avatar, the name and the number, and the player info shows each field on its own row

#### Auth

- The sign-in page keeps the teal brand ground and presents Google sign-in on a sheet: docked to the bottom on phones, a floating card on tablets and a full-height panel on the right on wide screens, and stays usable with enlarged text
- The sign-in error page shares that layout, in Traditional Chinese, with a button back to sign-in

### Fixed

#### Auth

- A failed or cancelled Google sign-in returns to the sign-in page with a one-line message, or to the sign-in error page when the attempt cannot be identified, instead of an untranslated built-in error page

#### UI

- An alert's icon lines up with its first line of text, with or without a title

## [0.19.0](https://github.com/andrewck24/volleybro/compare/v0.18.5...v0.19.0) 2026-10-28

### Added

#### Record

- Show who recorded each entry and when, and who last edited it, in the expanded row of the match summary
- Edit a recorded substitution from the match summary; a change that would make a later substitution invalid is blocked before it is sent
- Record substitutions while offline; they apply on court at once and are sent when the connection returns

### Changed

#### Record

- Label the set's serve choice as 我方先發球 / 對方先發球
- Prefill the next set from the previous set's starting lineup instead of the lineup on court at its end

#### Team

- Ownership can be transferred only to an admin; the previous owner stays an admin

### Fixed

#### Record

- A resent substitution no longer fails or substitutes twice
- Stop a recording that conflicts with another device's from saving only part of its entries
- Keep offline entries for their original recorder when another user signs in

#### Team

- An interrupted team creation no longer leaves a team without an owner
- Prevent concurrent role changes from overwriting a new team owner
- Concurrent ownership transfers no longer leave a team with no owner or two owners
- Restrict email-based account lookup to team administrators

#### Auth

- Link pending invitations when profile creation fails during sign-up

## [0.18.5](https://github.com/andrewck24/volleybro/compare/v0.18.4...v0.18.5) 2026-10-26

### Fixed

#### Team

- Fix a failed team creation leaving behind a team with no owner
- Fix an ownership transfer that fails partway or runs twice at once leaving a team with two owners

### Changed

#### Infrastructure

- A decision record, including a new `decision` body or `supersededBy`, takes the delivery mode its size calls for; the developer still states the decision explicitly and the pull request names what it supersedes.
- Security risks for auth, session, production-gate or secrets work are settled before implementation and the diff gets its security check at the Pre-PR review; test-audit rules apply once, on the Standards axis.
- A bug fixed in passing stays within that bug, and its pull request is its Fast-path confirmation.
- Every pull request to `main`, including a single-commit Fast-path change, merges with a merge commit; squash merging is no longer used, so merged branches stay ancestors of `main` and commits keep their trailers.
- The production release now writes its recovery receipt in a separate job from the candidate's compatibility tests, so candidate code never runs next to the trusted controller; the receipt job is named `Record release recovery receipt`.
- The Vercel token reaches only the hotfix authorization job, not the authorization of normal and retry releases.

#### Record

- Summary drawer rows no longer swipe; tap a row to show its actions

## [0.18.4](https://github.com/andrewck24/volleybro/compare/v0.18.2...v0.18.4) 2026-10-26

### Fixed

#### Accessibility

- The team page now announces the team name as the page heading to screen readers.

## [0.18.3](https://github.com/andrewck24/volleybro/compare/v0.18.2...v0.18.3) 2026-10-26

### Changed

#### Infrastructure

- Commits on a `feat/`, `fix/` or `refactor/` branch now need a `Linear-Issue: <ID>` trailer; `Blueprint-Change: <slug>` is optional and only for a Change that has a Blueprint page.
- `pnpm check:workflow --change-shards <slug>` replaces `--sharded-change`, and the `--migration` alias is gone.

## [0.18.2](https://github.com/andrewck24/volleybro/compare/v0.18.0...v0.18.2) 2026-10-22

### Changed

#### Infrastructure

- Releases that change persisted data contracts without compatibility proof now ship as forward-only instead of being blocked; they cannot be rolled back or recovered to the previous production version.

### Security

#### Infrastructure

- The app now runs on the Node.js 24.22.1 security release.

## [0.18.1](https://github.com/andrewck24/volleybro/compare/v0.18.0...v0.18.1) 2026-10-21

### Changed

#### Team

- The lineup switcher in the lineup panel and the new-game dialog is a single compact row of choices that no longer outweighs its title; the highlight slides to the chosen lineup.

#### Match

- Match statistics move through the overview and each set with previous and next buttons around a centred title, so a five-set match no longer crowds the card header.

## [0.18.0](https://github.com/andrewck24/volleybro/compare/v0.17.1...v0.18.0) 2026-10-14

### Changed

#### Team

- Show a newly created team as the active team on the device that created it.
- Open a device with no saved active team on the user's first joined team, instead of the team the server last remembered.

### Removed

#### Team

- The server no longer stores the user's active team; each device keeps its own.

### Fixed

#### Team

- Stop the app freezing when the active team refuses a refresh while the team list still shows it first.

## [0.17.1](https://github.com/andrewck24/volleybro/compare/v0.17.0...v0.17.1) 2026-10-14

### Fixed

#### Team

- Stop the home and team pages intermittently timing out while loading the team's players, invitations and memberships.

#### Account

- Create a new user's profile reliably on first sign-in.

### Changed

#### Infrastructure

- `scripts/worktree-setup.sh` installs dependencies, and with them the git hooks, in a new worktree; agent tools run it when they create one, so commit checks no longer skip silently there.

## [0.17.0](https://github.com/andrewck24/volleybro/compare/v0.16.3...v0.17.0) 2026-10-14

### Changed

#### Landing

- Redesign the landing page as a volleyball court plan: a live rally feed in the hero, a four-step recording walkthrough on the real recording components, a stats court you can swipe through, a list of the seven supporting features, and a closing call to action on the court.
- Match the phone status bar to the landing page's background in light and dark mode.

#### UI

- Make buttons, icon controls, choices and list rows at least 44px tall on touch screens.
- Use one arrow for back and one cross for close in every header, drawn on a soft glass background without an outline.
- Size actions by role: page primary actions and form submits are large, in-section and confirmation actions are regular, and side-by-side buttons match.
- Show the serving-side choice, the stats set selector and the dark-mode choice as segmented options with a clear selected state.
- Show selectable and navigable lists as consistent rows: the user menu, substitute and position pickers, libero replace mode, the game date and the team switcher. The selected one is highlighted.

#### Record

- Lay out opponent errors in two columns so every reason fits without scrolling on common phones, with labels that scale down on narrow screens.

### Removed

#### Landing

- Remove the highlights and feature showcase sections, replaced by the recording walkthrough and stats court.

### Fixed

#### Landing

- Stop the landing page from scrolling sideways on phones; the stats carousel arrows stay inside the screen and no longer cover the figures.

#### UI

- Make error text and the leave-team, remove-player and transfer-ownership headings readable in light and dark mode, and show error alerts and toasts on a light tint with red text.
- Keep destructive buttons a vivid red, and draw opponent and loss marks and badges in a muted red with legible white text.
- Make teal text and icons readable on dark cards, including the rally list plus and minus icons, navigation labels, tabs and links.
- Make secondary grey text readable on muted backgrounds in dark mode.
- Make the radio button outline visible in dark mode.
- Show the selected opponent-move button on the recording panel, the opponent stat bar and the libero badge in the court coral with dark text.

#### Game

- Keep the game overview's loading header at the top of the screen, so the page no longer jumps when the game finishes loading.

## [0.16.3](https://github.com/andrewck24/volleybro/compare/v0.16.2...v0.16.3) 2026-10-06

### Security

- Update Better Auth with upstream authentication security fixes.
- Update Next.js to address the ImageResponse security advisory.
- Patch URI and IP address parsing vulnerabilities in transitive dependencies.

### Changed

- Update the required pnpm version to 12.9.1 for local development and CI.

## [0.16.2](https://github.com/andrewck24/volleybro/compare/v0.15.0...v0.16.2) 2026-10-03

### Fixed

- Restore production release operations with a project-scoped Vercel token.

## [0.16.1](https://github.com/andrewck24/volleybro/compare/v0.15.0...v0.16.1) 2026-10-03

### Fixed

- Recognize successful Vercel checks when authorizing releases, hotfixes, and eligible dependency updates.

## [0.16.0](https://github.com/andrewck24/volleybro/compare/v0.15.0...v0.16.0) 2026-10-03

### Changed

#### Team

- The team tab, the team switcher and the new Game dialog get to your team faster when you reopen the app, and switching teams is remembered on this device

- Use `fast/*` for clearly specified, bounded delivery without new product or architecture decisions, retaining verification and independent review.
- Prepare main-based integration with a separate test URL so daily merges no longer automatically deploy production after cutover.
- Require pnpm 12.8.1 for contributor setup and builds; existing frozen lockfiles remain supported.
- Let Blueprint gates use an installed Cloudflare CLI, downloading the pinned fallback only when the command is unavailable.
- Allow the configured release owner to authorize an isolated hotfix without a second human PR approval, while retaining independent Agent review and protected deployment QA.
- Review the complete published Proposal before implementation, support shared-design Sharded Changes beyond migrations, and assess existing verification evidence before adding tests.

#### Infrastructure

- Decision records are defined once, by the parser the Blueprint runs: the JSON Schema file and each record's `$schema` line are gone, an unknown field is rejected, and a record that fails names the field and the rule it broke
- The branch holding published Blueprint Change pages can no longer be deleted or force-pushed, and pulling it warns once its history passes 50 MB
- A pull request for a Change links to the Change page on the branch's Blueprint preview
- Installing dependencies now generates the Blueprint's content and route types, so its type check is clean in a fresh worktree before the first build
- The Changes index shows each Change as a card with its state and date, newest first across both page formats
- A Change's `facts.json` dates it by `startedAt` and `archivedAt`, replacing `mergedAt`
- `pnpm blueprint:gate <slug>` runs a Blueprint gate in one step: it refuses an unpushed branch, publishes the Change page, runs the gate check and prints the branch preview to compare; `--gate G1` sets a new G1 baseline for a page that already has a Review tab
- `check:workflow` drops its Spectra-era checks and the check on the Pre-PR section's wording
- The 22 Changes first written in the four-page or Spectra format are now single pages with Proposal and Review tabs, converted mechanically with their original text; a draft that never passed G1 shows as a draft and keeps its proposed decisions as page text
- When the Change page format changes, the same Change now converts every existing page instead of keeping a compatibility layer (ADR-0079)
- A Blueprint Migration Change is one page with a Review tab per shard; shard branches end in `-s<N>` and their commits carry a `Shard` trailer instead of `Migration`, and each shard's G2 checks only the scenarios assigned to it
- A Change page is written as one file per tab — `index.mdx` for the frontmatter, `proposal.mdx`, and `review.mdx` or `review-s<N>.mdx` — and the gate freezes each accepted file
- A Migration's header and card show its current shard, its gate, how many shards have merged and the totals; each shard's tab shows its own figures
- `pnpm blueprint:gate` starts a branch-preview build through the `cf` CLI after publishing, and prints the manual rebuild instruction when `cf` is not signed in
- `pnpm blueprint:changes:pull --force` refuses to overwrite a Change page with unpublished edits unless that page is named, as `--force <slug>`
- Republishing a Change page converted from an earlier format keeps its original facts instead of recomputing them
- After the first Pre-PR review round, each round reviews only the commits since the last reviewed one, with how earlier findings were handled; the round after an approach switch reviews the whole diff again
- A root cause found in two review rounds in a row switches the approach instead of patching cases
- The Blueprint Changes sidebar and the previous/next links follow the Changes index order, newest first by `archivedAt` and then `startedAt` (ADR-0078)
- A Blueprint Change is now one page with a Proposal tab and, from G2, a Review tab; it opens on Proposal and `#review` opens the Review tab
- The Review tab leads with what the developer must decide or do and where to focus the review, then deviations, a result per scenario and the test plan, with verification detail and findings collapsed
- Decision records render as collapsible cards; a superseded record links to the one that replaced it, and Feature pages anchor every record
- Figures on a Change page come from `facts.json`, written at every publish, and the gate check fails a Review missing a scenario result or a required section, or a Proposal changed after G1
- Changes first written as two pages are now single pages with Proposal and Review tabs
- Republishing a merged Change measures it by the commit that landed it on `dev` and records `mergedAt`
- Integration tests run on one in-memory MongoDB replica set per run, with a database of their own for each test file, so a transaction can be proven; a full run takes about 17 seconds instead of 85
- Integration tests are split into `test/integration/api/`, which reaches the database only through routes, and `test/integration/persistence/`, which tests database behaviour itself
- Every API route whose handler the repository writes has exactly one unit test file, `__tests__/route.test.ts`, which also holds its request-schema rejections; the Better Auth catch-all, whose handler a library generates, has none
- `pnpm check:workflow` fails on a test file whose suffix does not match its tier's directory
- `pnpm verify` no longer runs the workflow tests; `pnpm verify:all` runs them, and the integration tests, only when the diff reaches them, and no longer builds the Blueprint site
- Jest setup files moved under `test/setup/`
- Repository behaviour is proven against a real in-memory MongoDB in `test/integration/persistence/`, and the repositories' unit tests that only replayed a mocked model are gone
- Backend tests no longer replace `mongoose`, `mongodb` and `bson` with global stubs; a test that needs a fake states it itself
- Document-to-entity mapping and the player update `$set`/`$unset` split are pure functions with their own unit tests
- Component and hook tests answer HTTP with MSW and run the real hooks, SWR, Redux store and child components; the team, game, layout, auth and hook tests no longer mock `apiClient`, `fetch`, SWR or their own code
- A request that no MSW handler answers now fails the test, and the shared setup no longer replaces `fetch` globally
- The testing strategy documents how a test answers HTTP, holds a request in flight and isolates the SWR cache
- The landing, hook and auth tests run the real components, hooks, response class and DI container; no frontend test mocks `apiClient`, `fetch`, SWR or a module under `src/components` or `src/hooks` any more, except where the test file names the jsdom limitation
- The shared frontend setup no longer stubs `motion`; the real library runs in every test
- Linear labels now carry only the triage playbook's roles, mapped in `docs/agents/triage-labels.md`, and `agent:ready` is renamed `ready-for-agent`
- G1 waits at Todo with `ready-for-human` and In Review means only G2; a run that needs the developer swaps its label to `ready-for-human` and keeps its status
- An action the workflow assigns to the developer may be carried out by the agent once the developer consents, for one issue or a named batch; an unarmed issue is moved to In Progress by the agent without a second Symphony check
- After merge, a Change that was sent back at a gate or took more than three review rounds prompts a retro

#### CI

- A pull request's title is checked against the same Conventional Commits header as a commit subject
- A push to the Change-page store triggers a Blueprint production deploy

### Added

- Authorize isolated production hotfixes from the deployed revision and synchronize repairs without releasing unrelated integration work.
- Add scheduled dependency maintenance, native pnpm dependency graph submissions, and narrowly gated patch auto-merge with a consolidated release activation checklist.
- Add a guarded production release workflow that selects a fixed revision through the version PR, requires candidate QA and production smoke, and records a release only after success.

#### Infrastructure

- The Blueprint has a home page with entries to Features, Changes and the Design System, followed by the latest Changes
- A Change's figures show as badges, insertions and deletions apart, on its page and its card

### Fixed

#### Blueprint

- Search works on the deployed Blueprint, and finds decision records by number or title; Change pages are found by title and headings, not body text
- The agent-orchestration Feature page shows its decision records
- Change pages no longer show a table of contents that listed only the Proposal and never followed scrolling

#### Landing

- The call-to-action button shows the label and size its section gives it on desktop and when the app is already installed, and the button that opens the iOS install instructions shows it too, instead of always saying 開始使用
- On Android, and other phones, the call-to-action button now links straight into the app until the browser offers an install prompt, and again after the prompt is used or fails, instead of showing no button at all

#### Game

- Editing an earlier entry no longer rotates the lineup after a rally where your team lost its serve
- The new Game form shows your team's name as the home team when you open it right after loading the page, instead of leaving it blank
- The new Game form keeps what you have typed when your team's name changes while you are filling it in, instead of clearing your input
- A starter substituted at the first entry of a set is now recognised as replaced: the replacement can only swap back with that starter, and editing that entry lists the starter as a swap-back option

#### Team

- Removing a player, or a member leaving the team, no longer shifts the rest of a saved starting lineup into different court positions, and no longer leaves the player behind where they were only a lineup's substitute pairing
- Show and check the libero replacement of the lineup being edited: with a second or later lineup selected, the setting showed the first lineup's values, and saving appeared to do nothing

#### API

- Return `400 VALIDATION` when a profile update sends an `activeTeamId` that is not an ObjectId, instead of failing only when the profile is written

#### Infrastructure

- The Blueprint Changes sidebar lists each Change as a plain page, with no empty expand chevron
- Single-page Changes now appear in the Changes index
- The Change page header says "1 commit" rather than "1 commits"
- `pnpm verify` and `pnpm verify:all` no longer time out component tests on a busy machine
- A Change with no commit yet keeps its first publish as its start on its second publish, instead of restarting it
- The test suites, `pnpm verify`, `pnpm blueprint`, the Blueprint dev server and build, and the workflow check now run on Windows

### Removed

#### Infrastructure

- The Blueprint compatibility layer for old-format Change pages, version 1 decision records, and the `FileTour`, `TaskProgress` and workflow-diagram components only those pages used
- `check:workflow` no longer checks two-page Change pages, which no longer exist
- The `/proposal` and `/review` URLs of the converted Changes
- Repository methods no production code called: game and team `delete`, and player `findByEmail`, `countByTeamId` and `existsInvitation`
- Frontend tests that could not fail: toast-never-called assertions on components with no toast path, SWR call-count assertions and CSS-class assertions on the game overlay and sync indicator
- Landing tests that only read Tailwind class strings, the call shapes of a mocked scroll handler or the test ids of stubs

## [0.15.0](https://github.com/andrewck24/volleybro/compare/v0.14.4...v0.15.0) 2026-09-24

### Added

#### Game

- Keep recording without waiting for the server between rallies, so a weak connection at the venue no longer holds up play
- Flag anything that has not been saved yet, with a count and a way to retry it, and stay out of the way while there is nothing to report
- Show how many sets each side has won as filled cells beside each score, replacing the numeric set score
- Mark a rally that could not be saved on its own row in the per-rally record, with a retry beside it
- Hold the next set until the last one's result has been recorded, rather than letting it start on a result that was never saved, and warn before leaving it unsaved by any route

#### Infrastructure

- `.env.example` lists every environment variable the app reads, with where each value comes from; the README setup step now copies it to `.env.local` instead of listing three of them

### Fixed

#### Game

- Stop the same rally being recorded twice after a failed submission: recording the ball that ended a set could save the rally, report failure anyway, and invite recording it again
- Keep a rally that arrived late in its right place in the set instead of after the ones recorded since
- Retry saving a set's result instead of giving up on the first failure
- Report why a rally could not be saved instead of always showing the same generic message, and stop a lost connection looking like an unexpected error
- Report a failed substitution instead of silently doing nothing
- Keep an edit on screen when it cannot be saved, rather than discarding it and showing a message that disappears
- Keep the new-game dialog open when creating the game fails. The match details and lineup you had entered used to vanish along with the dialog, leaving an error notification and an empty form to fill in again
- Keep the rest of a set when one rally cannot be saved: a single unstorable value used to reject everything already recorded in that set
- Stop two devices recording the same set from overwriting each other's rallies
- Show the right number of sets won on the match list, and statistics that match what was actually recorded, for every match including ones recorded before this release
- Tell a match still in progress apart from a lost one on the match list, instead of showing every new match as lost
- Stop the sync indicator spinning through an entire offline stretch. It now settles into a static state a few seconds after the writes actually start failing, and says the rallies are saved and what happens next, instead of implying the app is stuck
- Treat a connection that reports itself as online but cannot reach the server the same as being offline, which is the more common case in a gym
- Reserve the warning colour, in the indicator and on the rally rows, for entries a retry cannot save. Entries merely waiting out a backoff send themselves and no longer look like something went wrong
- Hide the manual retry while the device is off the network, where it could only fail, and show it as busy while its own request is in flight
- Say so when local storage is full, before the first rally is recorded, and point at the unsynced games whose rallies are taking up the space
- Keep rallies that have not reached the server on screen. Reopening the game, coming back onto the network, returning after a few minutes away, or recording while an earlier rally is still being sent no longer makes them disappear
- Show the failed-write marker and its retry on the rally it belongs to, in the cases where that row had gone missing along with the rally
- Show the set score a set has actually reached, instead of leaving it a set short when the server never recorded the result
- Record rallies again: every submission failed with a "not found" error, because a point won against the opponent has no player to name on their side
- Stop showing the recording court for a set that was never started, where every rally submitted from it was rejected
- Offer the correct next set when starting a new one from a set that is not the last
- Keep a match openable when one of its rallies does not say how the point was won. Such a match used to fail to open at all, on every device, with nothing the recorder could do about it
- Stop reloading the page when the connection comes back, which used to discard the set in progress and in practice needed the app killed and reopened before recording could continue
- Answer a malformed recording request with the field that is wrong, instead of a generic "unexpected error". Sending a set, a rally, a substitution, or a new game in the wrong shape used to reach the database before anything noticed
- Record "no player attributed" one way instead of two, so a rally that credits nobody reads the same everywhere it is stored and displayed
- Stop a game from being created with a temperature reading, a duplicated roster, or a nested copy of both teams — three fields the recording form sent that nothing ever read
- Keep rallies that were recorded but not yet saved when the app is closed or shut down by the phone: they are stored on the device as they are recorded, and sent the next time that match is opened
- Keep the saved serving side and start time in a set's settings after saving. The form used to jump back to a serve worked out from the previous set, and saving again would have stored that instead

#### UI

- Show the court's full frame on narrow screens, instead of it being cut off along the left and right edges
- Show the court's frame along the top and bottom edges on iOS, where it was previously cut off
- Add breathing room below the last row of recording buttons
- On a full-page form opened with a dialog's expand button, the back arrow and the browser's back button now return to where the dialog was opened, instead of reloading the form
- Say what went wrong, in Chinese, when an action is refused. Almost every failure used to show an English sentence written for developers — a member who is not the team owner was told to refresh the page, when what they needed was that only the owner can transfer ownership
- Stop the same failure from being described two different ways depending on whether it appeared in a dialog or a notification. A session that expired mid-action used to produce a notification, an English line inside the open dialog, and a redirect, all at once
- Say that the lineup has changed, rather than that the set cannot be found, when a substitution or a lineup edit references a player who is no longer there. This happens when another device has changed the roster or the lineup since this one last loaded it
- Report a failed substitution instead of silently undoing it. The optimistic update rolled back with nothing shown, so the substitution simply appeared not to have happened
- Stop iOS 26 and later from blurring the header of the installed app: the status bar is now opaque and takes the colour of the page beneath it, following light and dark mode. On iPhone, remove VolleyBro from the Home Screen and add it again to pick this up.

#### Team

- Close the edit-player dialog after a successful save. It used to stay open, which read as if the save had not happened
- Close the edit-player dialog after removing a member, and return to the team page. The dialog used to stay open over the team page, still showing the removed player
- Close the new-team dialog after the team is created. It used to stay open over the new team's page
- The browser's back button no longer reopens the add-player, edit-player, new-team or edit-team form after it has been saved
- Inviting someone who already has an account now reaches them: the invitation appears in their invitation list instead of waiting for an account that already exists
- Signing up with an email that differs only in letter case from the invited address now still picks up the invitation
- Transferring ownership to the current owner is refused instead of leaving the team without an owner
- Inviting a person who is already on the roster, or an address that already has a pending invitation, now explains that instead of creating a second entry for the same person
- A player on the roster without an account no longer shows a role, and a role is only offered when an invitation is actually being sent
- Being removed from a team no longer leaves that team selected: the app falls back to another team you have joined, and team pages that cannot be read now show an error instead of a blank or broken screen

#### Infrastructure

- Keep sentences written for developers out of API responses. They named internal statuses and fields, and were shown to whoever hit the error

#### Account

- Sign in again: every attempt failed with a linking error, because account records created before the current authentication library blocked a uniqueness rule the new one applies to all of them

### Changed

#### Infrastructure

- Commit messages are checked before a commit exists: a `commit-msg` hook runs commitlint on the conventional type, a required body, and the absence of AI attribution, and CI re-runs the same checks over every commit of a pull request into `dev`. Scope stays free-form, except for retired tool names
- A branch named `feat/<slug>`, `fix/<slug>` or `refactor/<slug>` is a Change branch, and every commit on it must carry a `Blueprint-Change: <slug>` trailer naming that same slug. Fix-path work moves to `hotfix/<slug>`, whatever its commit type, and needs no trailer
- A `pre-commit` hook formats and lints only the staged files; typechecking and tests stay in the verify gates
- The automated release commit is now `chore(release): update versions` with a body, so the release sync back into `dev` passes the same commit checks
- Commit rules that the tooling now enforces are removed from `CONTRIBUTING.md`, which points at the commitlint configuration instead of repeating the type table
- Code review now reads a new root `CODING_STANDARDS.md` holding only the judgement rules no tool checks — comments, naming, no issue IDs in source, where a test belongs. `CONTRIBUTING.md` keeps how to work in the repository, including the commit and pull-request writing rules, and drops two rules that were either enforced by commitlint already or not true
- `AGENTS.md` is the one agent guidance file and `CLAUDE.md` only imports it, so the two can no longer drift; `pnpm check:workflow` fails if `CLAUDE.md` holds anything else or `AGENTS.md` cites a section number
- G1 is now the developer confirming the discussion's final summary; the Proposal page records that summary verbatim instead of being re-read, and still carries a flowchart when a Change alters a process
- Blueprint page and decision-record writing rules — page language, title shape, component strings — live in `docs/agents/blueprint.md`. `pnpm check:workflow --gate` fails on a malformed page title, on uncommitted decision records, and on an unpushed Change branch, and warns when a new record's decision runs past 1000 characters
- Backtick-quoted spans in Blueprint component strings, such as `Scenario` and `RiskTable`, render as inline code
- The bundled two-gate decision record is split into one record per decision
- `WORKFLOW.md` states how a subagent brief is composed and how to clean up the local checkout after a merge
- Decision records now live in one flat `blueprint/content/decisions/` store that belongs to the repository rather than to a Change. A record is written the moment the decision is made and is adopted from that moment: there is no proposed stage, no per-capability copy, and no promotion or renumbering at Archive. The 65 files that held 45 records are now 45 files
- A Feature page renders the decision records whose `capabilities` name it, instead of importing and listing them by hand. One decision governing several capabilities stays one file and appears on every page it names
- The decision-record schema moves to version 2: `targets` is now `capabilities`, only `schemaVersion`, `id`, `title`, `capabilities` and `decision` are required, and `originDecision` is gone. A decision may be a title, a capability and a paragraph. Records already published inside Change pages on the store branch stay at version 1 and keep rendering through the compatibility layer
- The Fix path may write and correct a decision record — a typo, a stale reference, a wrong `capabilities` entry, or a decision that was made but never written down. Editing a record's `decision` body or setting `supersededBy` still escalates to a normal Change
- A Fix-path commit carries `Refs: <tracker issue>` only when the fix came from a tracker issue, and no reference trailer when it was found and agreed inside a session
- Research and working notes no longer earn a file of their own. Investigation results go back to their tracker issue, and the sources behind a decision go in the Proposal page's `## References` section, which a Change that consulted no outside source simply does not have
- The delivery workflow stops for a human at two points only: a Proposal page before implementation and a Review page before the pull request. Slice plans, per-round review pages, lifecycle states, and the Archive reconcile step are gone; a Change's slices, when it needs any, are Linear sub-issues under its issue, and a Change that fits one session skips slices and implements directly
- Blueprint change pages are generated locally under gitignored `blueprint/content/changes/` and published to the orphan `blueprint-changes` branch at each gate; the 22 archived change directories moved to that store branch instead of being deleted, and the deployed Blueprint site now carries every published Change alongside Features and the Design System
- `pnpm check:workflow` checks the two Blueprint pages instead of the four-page shell, and warns when a change touches more than 30 source files without naming a Migration Proposal
- Small corrections that restore documented behaviour can follow a fix path with no Blueprint pages; the pull request is their only human gate and their commits carry a `Refs` trailer
- Arming unattended execution adds the `agent:ready` label and moves the issue to Todo; Symphony dispatches only labelled issues in an active status, and each later status change has one named owner
- `.worktreeinclude` lists `.env.local`, so worktrees created by agent tooling that reads it start with the local environment file
- A gate fails when its Change page was never published or was edited since, so a reviewer never reads a page the store branch does not have
- `pnpm verify` and `pnpm verify:all` run their checks as concurrent lanes; `verify:all` skips lanes whose inputs the branch did not touch, and `--full` runs everything

#### Team

- Adding a player now takes you to the new player's page instead of the team page
- Saving the edit-player form now returns to the player's page, and on its full page the back arrow leads there too, instead of to the team page
- The team owner is called 擁有者 rather than 隊長, the plain member role is called 一般成員, and removing a player from the roster is called 刪除球員

#### UI

- Show that a save is in progress on the button that started it, when creating a game, creating or editing a team, and adding or editing a player
- Keep the save button of the team form and the new-player form at the bottom of the dialog instead of scrolling away with the fields
- Stop long dialog titles from running underneath the close and expand buttons, and let keyboard users reach those buttons before the form fields rather than after them

### Security

#### Team

- Only members of a team can read its information, its roster and the details of a player on it; people outside the team, and anyone not signed in, no longer can
- Someone who has been invited but has not accepted yet no longer counts as a member: they cannot record games, edit lineups or manage the roster until they accept
- The team owner can no longer be demoted or deleted by an administrator, and nobody can change their own role or delete their own player — leaving a team is what the leave action is for

## [0.14.4](https://github.com/andrewck24/volleybro/compare/v0.14.3...v0.14.4) 2026-07-25

### Fixed

#### Record

- Fix rally submission failing with a server error when the team roster includes a guest player
- Fix a crash when recording the first rally of a set
- Save lineup edits made in single-set settings and show a save confirmation

#### UI

- Add spacing between the fixed header and the court on the game recording screen

### Security

#### Record

- Reject submitted set lineups that reference players not on the team roster

## [0.14.3](https://github.com/andrewck24/volleybro/compare/v0.14.2...v0.14.3) 2026-07-23

### Fixed

#### Brand

- Fix the iOS PWA launch screen still showing the previous centered-symbol logo — the apple-splash image URLs are now version-busted, so the redesigned splash (new mark centered with the wordmark at the bottom) is fetched instead of the cached old one

## [0.14.2](https://github.com/andrewck24/volleybro/compare/v0.14.1...v0.14.2) 2026-07-23

### Fixed

#### Record

- Fix newly created games having no players, so the first set's lineup and the recording roster now show the selected members
- Carry the previous set's lineup forward when adding a new set, instead of opening the set options with an empty court

### Changed

#### Brand

- Rebuilt the V mark from the variable Saira Stencil family's lowercase `v` (wght 700), giving the logo a near-square footprint; the wordmark keeps its letterforms with the new mark aligned to cap height
- iOS launch screens now compose the mark from the shared brand geometry and add the wordmark near the bottom
- Android/Chrome PWA splash matches iOS: manifest `background_color` is the brand teal and new maskable icons render as a bare V on the splash
- All app icons (favicon, PWA, Apple touch) regenerated from the new mark via a committed script (`pnpm generate-icons`)

## [0.14.1](https://github.com/andrewck24/volleybro/compare/v0.14.0...v0.14.1) 2026-07-17

### Changed

#### PWA

- Serve the service worker from `/serwist/sw.js`; existing installs pick up the new worker automatically on their next online visit
- Cache navigation page shells on first visit instead of at install time, so a freshly installed app reaches a page offline only after visiting it online once

## [0.14.0](https://github.com/andrewck24/volleybro/compare/v0.13.0...v0.14.0) 2026-07-17

### Changed

#### PWA

- Generate Apple PWA splash screens on the fly so they always match the current brand color, and extend coverage from 9 to 15 devices through the iPhone 17 generation and common iPad sizes

#### UI

- Rework surface backgrounds into a three-layer elevation model (page, floating, card) for consistent depth across the app
- Unify Dialog, AlertDialog, and Drawer onto a shared three-section layout (header, scrollable body, footer) with the scrollbar flush to the surface edge
- Remove decorative rings from container surfaces; separation now comes from the elevation layers and overlay scrim

### Added

#### Team

- Open team and player edit routes as dialogs within tab context, with a maximize button to expand to the full workspace page
- Preserve in-progress form edits across the dialog-to-workspace transition and accidental navigation, and warn before leaving a form with unsaved changes

#### Game

- Add a three-step segmented progress bar to the recording input panel (player → our team → opponent), collapsing to a single step once an opponent error is selected; switch steps by tapping the bar or swiping, with forward navigation blocked until the current step is complete
- Submit rallies from a redesigned Preview that mirrors the entry layout, showing the running score in three states (idle, undecided, decided) with a completion highlight on submit
- Move the set Summary out of the Options dialog into a bottom drawer anchored to the Preview; each entry reveals swipe actions and taps to expand inline, showing who recorded it and when
- Reflect the "last entry" rule in Summary actions: the latest rally offers edit and delete, earlier rallies offer edit and rewind-to-here

#### Auth

- Redirect to the sign-in page with a session-expiry notice when a request fails with 401, instead of leaving the user on a broken page

#### Navigation

- Keep each tab's scroll position and content mounted when switching tabs, so navigating away and back no longer resets the page
- Render a collapsible sidebar navigation on desktop (≥768px) in place of the bottom bar
- Tap the active tab to return it to its root route and scroll to the top, matching native iOS behavior
- Animate tab switches with a directional slide in standalone PWA mode

### Fixed

#### API

- Return `400 VALIDATION` instead of a `500` server error when a route receives a malformed ObjectId path parameter

#### PWA

- Show the correct backdrop behind translucent system chrome in standalone PWA mode, and extend overlays above the iOS safe-area inset so no gap shows at the top
- Restore pull-to-refresh on the home and team tabs, which had stopped working after the tab-navigation change; the page now follows the pull gesture with a damped animation and only activates in standalone PWA mode

## [0.13.0](https://github.com/andrewck24/volleybro/compare/v0.12.1...v0.13.0) 2026-04-07

### Changed

#### Game

- Rename "Record" domain to "Game" across all routes, pages, and APIs; previous URLs under `/record/` now resolve at `/game/`

#### Infrastructure

- Replace `_id` with `id` in all domain entity types
- Rewrite repository interfaces with domain-language methods, removing generic MongoDB query filters

## [0.12.1](https://github.com/AndrewCK24/volleybro/compare/v0.12.0...v0.12.1) 2026-04-05

### Changed

#### Infrastructure

- Migrate package manager from npm to pnpm (`pnpm@10.33.0`); use `pnpm install` to set up dependencies
- Replace semantic-release with changesets for version management; run `pnpm changeset` before submitting PRs with user-visible changes

---

## [0.12.0](https://github.com/andrewck24/volleybro/compare/v0.11.2...v0.12.0) (2026-04-04)

### Bug Fixes

- address code review findings — validation errors, teamId guards, sumTeamStats types, mutate guard ([8efa31d](https://github.com/andrewck24/volleybro/commit/8efa31d217ff8e2c9acc89570a2862c6ca713d4c))
- **applications:** fix strict mode type errors in application layer ([44567c2](https://github.com/andrewck24/volleybro/commit/44567c2a37cb9dc07502f4ff66ba3a59d816abc3))
- **components:** address item review feedback ([f67bead](https://github.com/andrewck24/volleybro/commit/f67bead37f251d39563fe623f5df771f74d071d5))
- **deps:** add overrides to allow ts-jest with TypeScript 6 ([964b65b](https://github.com/andrewck24/volleybro/commit/964b65b2f72e208f3229b317dc6613d2402413d1))
- **entities:** fix strict mode type errors in domain layer ([eb45ee7](https://github.com/andrewck24/volleybro/commit/eb45ee7bb945e7b5c1e5d5b80f0b17f3756ae165))
- **infrastructure:** fix strict mode type errors in infrastructure layer ([d213d48](https://github.com/andrewck24/volleybro/commit/d213d48974dadc631a3bc325c5f9aa243911f1be))
- **interface:** fix strict mode type errors in interface layer ([7278d52](https://github.com/andrewck24/volleybro/commit/7278d52bf79ee9bf5a44cf18ef20cf805d737496))
- **record:** apply strict mode fixes to record components and lib ([3d6e4e5](https://github.com/andrewck24/volleybro/commit/3d6e4e5e6501f019cec2ba2e862888b4215a6c52))
- **record:** close libero dialog programmatically on submit success only ([e386c78](https://github.com/andrewck24/volleybro/commit/e386c7843e711d7a3bdd5dd69ba3636c24f84752))
- **storybook:** address code review findings ([39c04c6](https://github.com/andrewck24/volleybro/commit/39c04c6f3fcf9213f5b101a18a837e7aed4ceb98))
- **storybook:** address code review findings ([db6e712](https://github.com/andrewck24/volleybro/commit/db6e71249fab0d798c5648a7bf9e6f3b0bf6627b))
- **storybook:** fix court story layout to match production ([b72b87f](https://github.com/andrewck24/volleybro/commit/b72b87f99c1a44777a8abd91fdf47c00680315f2))
- **storybook:** replace controlled value with defaultValue in LongValue story ([6c3e375](https://github.com/andrewck24/volleybro/commit/6c3e375f6f529b16e1843cd895919ba667f26f0e))
- **storybook:** resolve TS and lint issues in new story files ([04bf8e2](https://github.com/andrewck24/volleybro/commit/04bf8e20b2b4f2ceee59656681bd0c98fc2edc48))
- **team,match:** apply strict mode fixes to team and match components (Section 7) ([864665d](https://github.com/andrewck24/volleybro/commit/864665d110e1e4d2eb3df4a1fd0562b75f33a226))
- **test:** add missing createdAt/updatedAt to basePlayer in membership-section-loading test ([dc8bcf1](https://github.com/andrewck24/volleybro/commit/dc8bcf1c256168b0197ccfcd0f372b08026aeb84))
- **ui:** address code review issues — flex-none, empty-media slot, loading prop consistency ([bd2dc85](https://github.com/andrewck24/volleybro/commit/bd2dc85c46b08179461fa1fca3bee5cdc1f15b6c))
- **ui:** fix EmptyDescription element type and remove implicit border-dashed from Empty base ([aeaa233](https://github.com/andrewck24/volleybro/commit/aeaa233f15cd8b11ece86c867be1243c822550ba))
- use SET_NOT_FOUND reason for lineup error and fix non-standard w-30 class ([66a0b61](https://github.com/andrewck24/volleybro/commit/66a0b61809ffa3b98aa4996f3e49df2470990442))

### Features

- **auth,user:** add submitting state to sign-in and invitations ([fe6bfd9](https://github.com/andrewck24/volleybro/commit/fe6bfd950e3dfa9eeb58c0ececd209ef5ddcf8c8))
- **home:** replace LoadingCard with co-located skeleton components; delete LoadingCard ([dd2e6d4](https://github.com/andrewck24/volleybro/commit/dd2e6d448bd81dcbf0fb77f7306d50fa1376afce))
- **record,match:** replace LoadingCard with co-located skeleton components ([facc92a](https://github.com/andrewck24/volleybro/commit/facc92aeb5ffa94ed34e49fe4a3000aec2c6014e))
- **record:** add isSubmitting state to set-options panel ([405df74](https://github.com/andrewck24/volleybro/commit/405df746b118fe851f9297fc8d1169d9840b3dde))
- **storybook:** add boundary-state story variants and clarify testing strategy ([9c5cc49](https://github.com/andrewck24/volleybro/commit/9c5cc4905ee44b052075395dd0abea9f344d8f99))
- **storybook:** add custom component stories and complete migration ([0d193f8](https://github.com/andrewck24/volleybro/commit/0d193f8458a7df36dd7f1bfa3cad5d14a035986a))
- **storybook:** add stories for 7 missing ui components ([f28112e](https://github.com/andrewck24/volleybro/commit/f28112e80429b5e0c1496af6e39e12b590f7aba8))
- **team:** add loading states to membership remove and transfer actions ([aa98120](https://github.com/andrewck24/volleybro/commit/aa98120bc618f2f5980308f762a51c44c0ce8fcf))
- **team:** replace LoadingCard with co-located skeleton components ([5b1100f](https://github.com/andrewck24/volleybro/commit/5b1100f6dcb93f977ee76648353b832eaec1661a))
- **ui:** add loading and loadingText props to Button ([19b4f43](https://github.com/andrewck24/volleybro/commit/19b4f439faceebe7a2a1157b16662dac0ed3ba43))

## [0.11.2](https://github.com/andrewck24/volleybro/compare/v0.11.1...v0.11.2) (2026-03-25)

### Bug Fixes

- **ci:** add track_progress to claude-code-review for PR comments ([73bf00c](https://github.com/andrewck24/volleybro/commit/73bf00cd7e6725c9254d348e6e54fa25e6c9bd81))
- **lineup:** fix misaligned header components in lineup panel ([8457d7b](https://github.com/andrewck24/volleybro/commit/8457d7b8a694a68598571fc3f2600e294cb5facb))
- **styles:** use pointer media query to detect touch devices for scrollbar hiding ([38e49d6](https://github.com/andrewck24/volleybro/commit/38e49d6c93a97d01973812ac242ae88eb8805242))

## [0.11.1](https://github.com/andrewck24/volleybro/compare/v0.11.0...v0.11.1) (2026-03-24)

### Bug Fixes

- **lint:** resolve all lint and TypeScript errors (Phase 2) ([21dc89f](https://github.com/andrewck24/volleybro/commit/21dc89f41faf9f65b3a0ab0da5e7d54bbd03b2bd))
- **record:** address PR review — fix substitution condition bug and improve migration script ([ca5074e](https://github.com/andrewck24/volleybro/commit/ca5074e4445124853d9efc8d518cbb0207b96604))
- **record:** remove BaseMongoRepository from barrel index and fix circular imports ([4229dc9](https://github.com/andrewck24/volleybro/commit/4229dc9ea9430479d5ba142f994981c217ea8fac))
- **test:** resolve type errors in create-player and search-user usecase tests ([219dff6](https://github.com/andrewck24/volleybro/commit/219dff6f52d04fc67908e363118b1816d484fb07))

## [0.11.0](https://github.com/andrewck24/volleybro/compare/v0.10.0...v0.11.0) (2026-03-21)

### Bug Fixes

- **auth:** enforce role check in verifyTeamRole for MEMBER level ([ea5a508](https://github.com/andrewck24/volleybro/commit/ea5a508835fd8e23d6895bdbd9596e8f46adc4bb))
- **invitation:** add authorization check to accept/reject use cases ([e8e8f15](https://github.com/andrewck24/volleybro/commit/e8e8f152de7c6b637024881d97800442c17198f6))
- **leave-team:** clear activeTeamId on leave and route through controller ([f83a19f](https://github.com/andrewck24/volleybro/commit/f83a19fea1d8aae91dcf44afafc8ed4ecdcb6eaf))
- **player-repo:** use PlayerStatus.INVITED in existsInvitation query ([40b4745](https://github.com/andrewck24/volleybro/commit/40b474570ea64aec23fc007a79f43948c934f501))
- **player:** allow null values in PlayerSchema and migrate to Zod v4 top-level APIs ([2c867cc](https://github.com/andrewck24/volleybro/commit/2c867cc20a7011a302d799384a81372ec7ef7d91))
- **player:** complete data migration and fix matches API errors ([3188f97](https://github.com/andrewck24/volleybro/commit/3188f970806d1d5dbd48d3991cde804991fa80d8))
- **player:** complete Phase 10 data migration and Member entity cleanup ([06cfa89](https://github.com/andrewck24/volleybro/commit/06cfa89d295d2d153f3a983342b1384f1ea05093))
- **player:** export use case implementations from index for DI container ([736510a](https://github.com/andrewck24/volleybro/commit/736510ae4640aa6cf315f10e9683f8dd09fc5f7c))
- **player:** normalize userId to ObjectId for consistent MongoDB queries ([059c3f8](https://github.com/andrewck24/volleybro/commit/059c3f8f03a17099eb77cfb3201e4e74647bfa95))
- **player:** resolve build errors and standardize import paths ([0eaf7de](https://github.com/andrewck24/volleybro/commit/0eaf7de7f7dd4dfe5c47f31459b0237556610e11))
- **player:** resolve TypeScript errors by improving Mongoose schema types ([9c92597](https://github.com/andrewck24/volleybro/commit/9c925976fd63f9c7eb3fb5cf4fe0df5d95cbce28))
- **repo:** handle $unset for undefined values in update() ([e48d784](https://github.com/andrewck24/volleybro/commit/e48d784c018ed507354d65796ea0b524a2a27a0d))
- resolve test failures and lint errors before dev-to-main merge ([98dbfed](https://github.com/andrewck24/volleybro/commit/98dbfed306c8b42695548d7e8f2877e2c5de7d9f))
- **team:** fix members migration bugs in TeamInfo component ([8d87797](https://github.com/andrewck24/volleybro/commit/8d87797ff656ee00c3db9e41618d71ac88504cbd))
- **team:** return flat array from GET /teams/{teamId}/players ([19d863e](https://github.com/andrewck24/volleybro/commit/19d863e8a60e6259a57382e110531faed6ab33c1))
- **ui:** add error handling to set-options form submission ([7288325](https://github.com/andrewck24/volleybro/commit/7288325499e7a558af2d4930affeb107ab680475))
- **ui:** replace window.confirm with AlertDialog for destructive actions ([cf475f2](https://github.com/andrewck24/volleybro/commit/cf475f23c7f284bb86268a44606af578c88123f7))
- **ui:** use inherited color for avatar icon in PersonItem and TeamItem ([ce698ec](https://github.com/andrewck24/volleybro/commit/ce698eca1ea850b8bae8686c63e38c276baac1a4))
- **user:** return full User from GetUserByIdUseCase for self-lookup ([86ead5c](https://github.com/andrewck24/volleybro/commit/86ead5cad245b7aef7d1a6e75e24415a2dbc45ae))

### Features

- **api:** implement withErrorHandler and withAuth route wrappers ([86c2fb4](https://github.com/andrewck24/volleybro/commit/86c2fb4920ab7ec4d08905d07ad680a3cedf6f46))
- **auth:** add account selection prompt for Google OAuth ([3b3065d](https://github.com/andrewck24/volleybro/commit/3b3065dd92f56f301071113fd97e8e32433b575a))
- **build:** fix breaking changes from Profile.teams removal (Group 3b) ([fa33935](https://github.com/andrewck24/volleybro/commit/fa33935033d9bb601a00dd7ec5e33656551f3dfb))
- **errors:** add AppError class hierarchy and Result type ([1abfb43](https://github.com/andrewck24/volleybro/commit/1abfb43f6d0908cc0a26f4ca5f3fdcec3bedd87b))
- **errors:** add AppError class hierarchy in entities layer ([bc05722](https://github.com/andrewck24/volleybro/commit/bc05722d67ab458c5526d6ab0f5a580781dd3fe7))
- **frontend:** implement apiClient and migrate components to structured error handling ([06286f8](https://github.com/andrewck24/volleybro/commit/06286f80bafb44f3c70f350a9e079fa4b5ea769b))
- **infrastructure:** translate Mongoose and auth errors to typed AppError ([94bf6a8](https://github.com/andrewck24/volleybro/commit/94bf6a847f2a855f4bcdebabdc829f3cbacc04b5))
- **infrastructure:** update schemas, repos, and interfaces for player status model ([c852a6c](https://github.com/andrewck24/volleybro/commit/c852a6cc9e2c121c2daf5a4bebb813f234b469a9))
- **player-invitations:** fix build-breaking UI profile.teams references (3b.7-9) ([9028480](https://github.com/andrewck24/volleybro/commit/9028480f1e10ee2785e564c1161daa2baf6b22ce))
- **player-invitations:** Group 4 - application layer use case updates ([ed00a12](https://github.com/andrewck24/volleybro/commit/ed00a12bf8bfd28b8bd463d3874ebfc41e5d3b7b))
- **player-invitations:** Group 5 - refactor auth hook with LinkPendingInvitations ([92c849a](https://github.com/andrewck24/volleybro/commit/92c849a16507ace7f045f322e3732d39b3d7ddd6))
- **player-invitations:** Groups 6-11 - API routes, legacy removal, UI & verification ([e3eb8b8](https://github.com/andrewck24/volleybro/commit/e3eb8b8dc58e9d7404064cb077ea61ebb636eaff))
- **player:** add invitations endpoint and fix AcceptInvitationUseCase bug (Phase 2C) ([ba44022](https://github.com/andrewck24/volleybro/commit/ba44022e0e84096caaf80ea159de2c97b123180f))
- **player:** add invitations/ownership endpoints, fix bugs (Phase 2C+2D) ([0f5f4f5](https://github.com/andrewck24/volleybro/commit/0f5f4f53a52e301b778530a3f80b83a4abb2344a))
- **player:** add lineup cascade cleanup on remove/leave ([753cefa](https://github.com/andrewck24/volleybro/commit/753cefa72979ddf865aeac10a1ebeac53fa0390b))
- **player:** add memberships endpoint and new CreateInvitationUseCase (Phase 2B) ([0911665](https://github.com/andrewck24/volleybro/commit/09116655df30f2f2b3920deb4cf5bb00111634c8))
- **player:** complete Phase 1 setup - Initialize Player feature infrastructure ([1bb9d76](https://github.com/andrewck24/volleybro/commit/1bb9d766c0c529d4f138ab132deab6aa983750c4))
- **player:** complete Phase 2.1 - Entity, Validation, Schema, and Repository foundational layer ([2ba15ee](https://github.com/andrewck24/volleybro/commit/2ba15ee578cf9ebb87852ac41457a42693a0df45))
- **player:** complete Phase 2.2 - Authorization service and DI container integration ([7d5e3d6](https://github.com/andrewck24/volleybro/commit/7d5e3d60743b293a1f5605dd78d31f62de742fea))
- **player:** extend PlayerCard component with US6 and US7 actions ([89904f9](https://github.com/andrewck24/volleybro/commit/89904f980b99cb826f78977c3996b7b5fbdb6494))
- **player:** implement API routes and integration tests for US1 (T019-T020, T025-T026) ([72c8e8b](https://github.com/andrewck24/volleybro/commit/72c8e8b6c0ea3a41216025797614138e85cd1cd9))
- **player:** implement API routes for US2 and US3 (T034, T039, T045-T046, T051-T052) ([69f5687](https://github.com/andrewck24/volleybro/commit/69f56870408af34a39cb843af3e0d92f96a26968))
- **player:** implement core use cases for US1, US2, US3 (T017-T024, T032-T038, T043-T050) ([ed488ce](https://github.com/andrewck24/volleybro/commit/ed488ce31336d48adacdafd4f3e707fa3653d17e))
- **player:** implement Phase 3 UI components for inviting members (T027-T031) ([356a377](https://github.com/andrewck24/volleybro/commit/356a37780df93464070343d7a6b99abdaae1fb81))
- **player:** implement Phase 4 UI components for accepting/rejecting invitations (T040-T042) ([6465211](https://github.com/andrewck24/volleybro/commit/646521128776b50947196b2e6788be9bf0a11c8f))
- **player:** implement Phase 5 UI components for viewing team members (T053-T057) ([ebf4ed6](https://github.com/andrewck24/volleybro/commit/ebf4ed6250a19f77d46671f202ba63f77cd9cb6f))
- **player:** implement Phase 5.5 MVP hotfixes and security enhancements ([77ab98d](https://github.com/andrewck24/volleybro/commit/77ab98d761e0142a71fcc2d26bd85eb6234bd11b))
- **player:** implement Phase 6 - Create Pure Player (US4) feature ([1d11739](https://github.com/andrewck24/volleybro/commit/1d1173929d2a1f42a9ab2f291880840c8b70b243))
- **player:** implement Phase 7 - Manage member roles and info (US5) ([609b2b3](https://github.com/andrewck24/volleybro/commit/609b2b35cc7b3996d37deb66f395d996a45b56f1))
- **player:** implement Phase 8 - Leave team and transfer ownership (US6) ([85fe153](https://github.com/andrewck24/volleybro/commit/85fe153a0630832c7783d06d71a6972beec213a8))
- **player:** implement Phase 8 & 9 API routes - Leave, Transfer, Remove, Cancel ([506029f](https://github.com/andrewck24/volleybro/commit/506029fee2b0837eb24d16930a5df70bfe4e6c0a))
- **player:** implement Phase 9 - Cancel invitation (US7) ([99ea8b4](https://github.com/andrewck24/volleybro/commit/99ea8b42859e638fba3bbe299a8a0a24ea6b6170))
- **player:** implement SWR cache revalidation for optimistic updates (T121) ([b5c18cf](https://github.com/andrewck24/volleybro/commit/b5c18cf66bcaa7badca88e2ee1bf7fc995c676ba))
- **player:** migrate player domain use cases to throw typed AppError ([a17d908](https://github.com/andrewck24/volleybro/commit/a17d908fa59b9979a31ad10970d8329369c760a4))
- **player:** restructure membership section and add remove member action ([4d58310](https://github.com/andrewck24/volleybro/commit/4d583104d96d0bdf2a5dc6ead91a850fa0b3bc39))
- **player:** restructure player components and add usePlayer hook (Phase 3+4) ([3883d44](https://github.com/andrewck24/volleybro/commit/3883d442a96251d783a59c2585da8f4671e488d9))
- **proxy:** add API authentication gate returning 401 JSON ([7eded86](https://github.com/andrewck24/volleybro/commit/7eded8674bbebd1acfe74d3620cba443592912e4))
- **record:** migrate record domain use cases to throw typed AppError ([5bad09d](https://github.com/andrewck24/volleybro/commit/5bad09d28e60922841561cd88555c1d771428f7d))
- **routes:** migrate all API routes to use withAuth/withErrorHandler wrappers ([042ce36](https://github.com/andrewck24/volleybro/commit/042ce36d2011e74ea72910cdd7114d23b481cac7))
- **T120:** Optimize MongoDB indexes verification ([e307a64](https://github.com/andrewck24/volleybro/commit/e307a643d2f2ce2912d41bf46624c6f6568f48e9))
- **T122:** Implement unified API error handling system ([103b75e](https://github.com/andrewck24/volleybro/commit/103b75e6861f5ea8f706fb58cbe2928929472acc))
- **T123:** Implement accessibility improvements for Player components ([e0faced](https://github.com/andrewck24/volleybro/commit/e0faced1a7db31bf2fa145154b3f36796852089f))
- **T124:** add toast notifications for player actions ([ad37995](https://github.com/andrewck24/volleybro/commit/ad379957fd3fecc8cad30bc300c9aacc04790471))
- **team:** migrate team domain use cases to throw typed AppError ([ef7f7a5](https://github.com/andrewck24/volleybro/commit/ef7f7a5ca12dd7553a305b07099ac7e3fb0cab24))
- **ui:** add PersonItem and TeamItem components with tests ([2dc3883](https://github.com/andrewck24/volleybro/commit/2dc3883a5129739ea6f816089313af11a0e9463a))
- **ui:** implement branded 500 error UX with in-place error handling ([ae591d9](https://github.com/andrewck24/volleybro/commit/ae591d9533585c666400156e85c6d065ccbc54db))
- **ui:** show persistent inline errors in AlertDialogs for high-stakes mutations ([538d4cd](https://github.com/andrewck24/volleybro/commit/538d4cd8f8d9997dd27fc765bfb581f47abecc4e)), closes [hi#stakes](https://github.com/hi/issues/stakes)
- **user-profile:** migrate user/profile domain to throw-only AppError pattern ([91ca922](https://github.com/andrewck24/volleybro/commit/91ca92233107bdd3bbc951172aebb328be7d5ab5))

### Performance Improvements

- **T126:** optimize SWR cache strategy and reduce API requests ([6174af1](https://github.com/andrewck24/volleybro/commit/6174af1c959c27c174100ee88e2d6b9ed779c205))

## [0.10.0](https://github.com/andrewck24/volleybro/compare/v0.9.0...v0.10.0) (2025-12-20)

### Features

- **auth:** add layered validation to Profile API ([c66ef5d](https://github.com/andrewck24/volleybro/commit/c66ef5d66f758a239c03caaf2fe36035f701dd23))
- **auth:** implement Clean Architecture profile auto-creation ([b23f02e](https://github.com/andrewck24/volleybro/commit/b23f02e8e2a828a96c0f3c6ff6943d52c02579c1))
- **auth:** migrate from NextAuth.js to Better Auth ([915c999](https://github.com/andrewck24/volleybro/commit/915c99912d7c94fe4866cb34f993ec5f5224492f))
- **auth:** update environment variable for Better Auth client URL ([206efab](https://github.com/andrewck24/volleybro/commit/206efabbcf2f4ba810848f8ca50897ec3d628e62))

### BREAKING CHANGES

#### **auth:** Authentication system migrated from NextAuth.js v5 to Better Auth

- Implement Better Auth with Google OAuth
  - Add Better Auth server config (src/lib/auth.ts)
  - Add Better Auth client (src/lib/auth-client.ts)
  - Configure MongoDB adapter for Better Auth
  - Add auth API route handler ([...all]/route.ts)

- Separate User and Profile entities
  - User: Authentication data (Better Auth managed)
  - Profile: Business data (teams, preferences)
  - Add Profile repository and schema
  - Auto-create profile on first access

- Update all API routes to use Better Auth session
  - Replace auth() with auth.api.getSession()
  - Standardize session checks (session?.user)
  - Implement email-based team inviting with User lookup

- Update components for Better Auth
  - Use authClient for sign-in flow
  - Add error handling to Home component
  - Remove SessionProvider wrapper

- Documentation and migration
  - Update CLAUDE.md with Better Auth flow
  - Archive migration script with documentation
  - Add migration guide in docs/archive/migrations/

Tests passing. Build has pre-existing TypeScript error in info-form.tsx
(unrelated to this migration, tracked for future fix).

## [0.9.0](https://github.com/andrewck24/volleybro/compare/v0.8.2...v0.9.0) (2025-08-25)

### Bug Fixes

- **landing:** add SSR placeholder for CTA Button to prevent hydration mismatch ([254e107](https://github.com/andrewck24/volleybro/commit/254e1073ca9da4bcd59b49022012be79c450db89))
- **landing:** remove legacy features.tsx and restore inline exports ([0c3a1a6](https://github.com/andrewck24/volleybro/commit/0c3a1a612f311eb617aca7bb9de4bcbddbbe3d04))
- **landing:** resolve animate-pulse visibility issue in FeatureDemoImage ([ff55497](https://github.com/andrewck24/volleybro/commit/ff55497e58bb987536b6725d9bb23e02ed534865))
- **landing:** resolve FeatureDemoImage hydration mismatch and optimize image loading ([2212ae6](https://github.com/andrewck24/volleybro/commit/2212ae624a25c3305b6057b2733bc9819136782e))
- **landing:** resolve TypeScript export issue in features components ([041ae91](https://github.com/andrewck24/volleybro/commit/041ae91cc1aae971c97100e5902f665aa73cacbd))
- **tests:** update CTA button text in hero component tests ([3f8cf57](https://github.com/andrewck24/volleybro/commit/3f8cf57e7e2e163cd873d68663acf76bc5ae2c47))
- **ui:** resolve FlipWords animation logic bug when currentWord becomes out of sync ([fd30edc](https://github.com/andrewck24/volleybro/commit/fd30edcde1ff4e7247e1ea0bfe223a98f3a5e75f)), closes [#256](https://github.com/andrewck24/volleybro/issues/256)
- **ui:** resolve React Hooks rules violations in FlipWords components ([c8fdf33](https://github.com/andrewck24/volleybro/commit/c8fdf333c3bf296d1ea2ad266e9dde3eb674479f))

### Features

- **landing:** decouple header/hero and unify CTA button ([38b5b76](https://github.com/andrewck24/volleybro/commit/38b5b76d06e82b686ffe5e30be7e07e5b596750a))
- **landing:** finalize Highlights component with responsive dual-layout architecture ([65dcb23](https://github.com/andrewck24/volleybro/commit/65dcb23053c2c3d39e5aaf671f52d7eeea1d2e48))
- **landing:** implement AnalyticsSection with data analysis features ([c984df6](https://github.com/andrewck24/volleybro/commit/c984df6c8a00d4c7a5e14daf97fbd7246c977fd6))
- **landing:** implement CTASection with TDD and comprehensive QA review ([3e40ce9](https://github.com/andrewck24/volleybro/commit/3e40ce99426d955a9651aa2e10614252e8da24f3))
- **landing:** implement Features component with RecordingSection functionality ([0d2281a](https://github.com/andrewck24/volleybro/commit/0d2281ab55cdfe2cbe22f84d438fd54659d79b57))
- **landing:** implement header glassmorphism effect with mobile optimization ([ed9d5f0](https://github.com/andrewck24/volleybro/commit/ed9d5f0cde86af7c5b979f8f51e063ca8f6566c2))
- **landing:** implement hero section optimization with CSS code splitting ([b7b8dba](https://github.com/andrewck24/volleybro/commit/b7b8dba57c95aa322d8a00c35984866bad99dbde))
- **landing:** implement Highlights component with TDD methodology ([1c65d33](https://github.com/andrewck24/volleybro/commit/1c65d33a282ce30f9f64cd792725da27ecada3b3))
- **landing:** implement TeamManagementSection with team feature cards ([a61850e](https://github.com/andrewck24/volleybro/commit/a61850ef6d5e25797266f3508e2edf4886bb1ace))
- **landing:** improve CTA Button type safety and Hero RWD layout ([46b317a](https://github.com/andrewck24/volleybro/commit/46b317a4c227527a523ff262c84e5f916ecb243a))
- **landing:** modularize Hero component with 7 sub-components ([10ae90e](https://github.com/andrewck24/volleybro/commit/10ae90e6ede4c35b47c16f3f9b1e6c47093778a0))
- **landing:** refactor header layout with preview badge integration ([2d756fa](https://github.com/andrewck24/volleybro/commit/2d756fad54866de11216de71309663ff15947b08))
- upgrade BMad framework to v4.39.0 ([c49d138](https://github.com/andrewck24/volleybro/commit/c49d138b2a0beb0e3cfd6fd8fbbd2b09a9c701d7))

### Performance Improvements

- **landing:** implement LazyMotion architecture for 42% motion bundle reduction ([4b1dd8b](https://github.com/andrewck24/volleybro/commit/4b1dd8b31172e69ee7e660db13a5665e07c9821b))
- **landing:** optimize FeatureDemoImage theme-dependent value calculations ([37a3ab0](https://github.com/andrewck24/volleybro/commit/37a3ab0af63c6056ed6a66a17e4cbdcedb7df1a6)), closes [#256](https://github.com/andrewck24/volleybro/issues/256)
- **ui:** optimize FlipWords components with LazyMotion and SSR compatibility ([56087d0](https://github.com/andrewck24/volleybro/commit/56087d0573f75621b0e4391c5fee0feed9e7bccb))

## [0.8.2](https://github.com/andrewck24/volleybro/compare/v0.8.1...v0.8.2) (2025-08-14)

### Bug Fixes

- **auth:** resolve ObjectId serialization causing team page failures ([91ade6c](https://github.com/andrewck24/volleybro/commit/91ade6c6d11a4cae3823e269df61cef447942047)), closes [#239](https://github.com/andrewck24/volleybro/issues/239)

## [0.8.1](https://github.com/andrewck24/volleybro/compare/v0.8.0...v0.8.1) (2025-08-07)

### Bug Fixes

- **header:** adjust header height to accommodate safe area insets ([6a52884](https://github.com/andrewck24/volleybro/commit/6a528842c1305b3c33086a358a0cc27df526fe94))
- **header:** increase z-index of header for improved visibility ([2ae6dbb](https://github.com/andrewck24/volleybro/commit/2ae6dbb38d54b318d63b1d7786a52ab6280795af))
- **ui:** remove fixed padding from Card in PanelContent ([7f40f45](https://github.com/andrewck24/volleybro/commit/7f40f45e41568fd273f320ca7f943f40327bbed8)), closes [#214](https://github.com/andrewck24/volleybro/issues/214)

## [0.8.0](https://github.com/andrewck24/volleybro/compare/v0.7.0...v0.8.0) (2025-08-01)

### Bug Fixes

- **comp:** adjust styles for `NewRecordForm` and `Calendar` components ([e53574e](https://github.com/andrewck24/volleybro/commit/e53574e47512e332fb1870f67e4616eab2d0f30e))
- **record:** adjust setIndex logic in initialize reducer ([378f9a1](https://github.com/andrewck24/volleybro/commit/378f9a1566d0fb5a29bfcb940b18327c30ccc433))
- **record:** correct params type for Next.js 15 page component ([6eef140](https://github.com/andrewck24/volleybro/commit/6eef140d1466f2364927d5a77320e66d553303b6))
- **record:** ensure proper handling of empty team stats in getTeamsStats function ([c475a80](https://github.com/andrewck24/volleybro/commit/c475a803ce289f9e7e216537256622fe30d48fe3))
- **record:** update setEditingEntryStatus to include setIndex in payload ([45da66a](https://github.com/andrewck24/volleybro/commit/45da66ac9a512fd11ebd96b7a758b8ba5d566866))
- **styles:** remove redundant overflow-y-scroll from body styles ([7450a60](https://github.com/andrewck24/volleybro/commit/7450a604369a693160b8e860e3d7ce26dee1d51d))
- update dependencies for date-fns and react-day-picker ([1ab6f95](https://github.com/andrewck24/volleybro/commit/1ab6f954ae14cff6a7420e476cf3d7b78ef65908))

### Features

- add shadcn/ui components and update global state management ([998ab99](https://github.com/andrewck24/volleybro/commit/998ab9918d0f7920dbd4a39c3e51a8a7e87bdd59))
- **match:** add match record overview page and related components ([5118e5a](https://github.com/andrewck24/volleybro/commit/5118e5a876f7c392f492f56497bf31a60c460319))
- **record:** add `Interval` component integrated with `StatsForOneSet`component ([d4b7d94](https://github.com/andrewck24/volleybro/commit/d4b7d94aede6f332c52888883bd2b554855f7b6b))
- **record:** Add `Summary` component to `Interval` ([df61486](https://github.com/andrewck24/volleybro/commit/df6148661335b002d7ac907e9b19caf92d33d8b0))
- **record:** add match sets overview and layout components ([9d72ccd](https://github.com/andrewck24/volleybro/commit/9d72ccd71efbbb51ead5d3f447f59e57acf4a37c))
- **record:** add set and match completion detection in rally helpers ([992fa10](https://github.com/andrewck24/volleybro/commit/992fa10456fc6d3dae8d590a8bc55edfadccaf7a))
- **record:** add SetEdit component and integrate with SetsList for editing functionality ([ee27759](https://github.com/andrewck24/volleybro/commit/ee277594f3892a205bc1f04f24d512c8124321e6))
- **record:** integrate accordion for sets list and enhance UI interactions ([3343c1a](https://github.com/andrewck24/volleybro/commit/3343c1ad6b173be331e6a11b846b1887680d4223))
- **record:** integrate SetOptions dialog in Interval component and improve panel styling ([e004c19](https://github.com/andrewck24/volleybro/commit/e004c19db0db240d20b9c9a206a2e2f666931070))

## [0.7.0](https://github.com/AndrewCK24/volleybro/compare/v0.6.1...v0.7.0) (2025-03-27)

### Bug Fixes

- **entities:** make Set.options.time property optional ([b5d7053](https://github.com/AndrewCK24/volleybro/commit/b5d7053396cb68707fe6841ed26e094c136bbbe1))
- **record:** handle undefined sets in serving status calculation ([f76257f](https://github.com/AndrewCK24/volleybro/commit/f76257ff43dc9a16b71f87c8fbe6bc17d757be1a))

### Features

- **record:** implement infinite scrolling for match listing ([db42a27](https://github.com/AndrewCK24/volleybro/commit/db42a274a539c9b5c18fb0d2c91795274f2933ba))

## [0.6.1](https://github.com/AndrewCK24/volleybro/compare/v0.6.0...v0.6.1) (2025-03-17)

### Bug Fixes

- **pwa:** add apple-mobile-web-app-capable meta tag to enable iOS splash screen ([61dc50d](https://github.com/AndrewCK24/volleybro/commit/61dc50d99159c3f878e012b9dd38dbf0284ddfbd))

## [0.6.0](https://github.com/AndrewCK24/volleybro/compare/v0.5.2...v0.6.0) (2025-03-16)

### Bug Fixes

- **auth:** resolve type conflicts by consolidating auth type declarations ([4e8e6c5](https://github.com/AndrewCK24/volleybro/commit/4e8e6c582aa151749888296c6f60d5ec58cd7fb2))

### Features

- **core:** implement dependency injection with InversifyJS ([3bc3849](https://github.com/AndrewCK24/volleybro/commit/3bc3849b2853aa4bf22939608c0c74fe7aa8d160))

## [0.5.2](https://github.com/AndrewCK24/volleybro/compare/v0.5.1...v0.5.2) (2025-03-04)

### CI

- **ci:** integrate `semantic-release` for automated versioning ([19dafca](https://github.com/AndrewCK24/volleybro/commit/19dafcae0c8382008cac648362196db8c5bc02b7))
