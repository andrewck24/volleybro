---
"volleybro": minor
---

### Changed

#### Record

- **Breaking:** Store each rally as the action of each side. Matches recorded by an earlier version must be converted once with `scripts/migrations/rally-actions` before this version runs, and the version before it cannot read converted matches.
- **Breaking:** Rename `PUT /api/games/[gameId]/scoring` to `PUT /api/games/[gameId]/format`.
- Discard rallies that an earlier version left unsent on the device. Send them before updating.
- Show 輪轉 in the rows of 我方輪轉失誤 and 對方輪轉失誤, where they showed 接發.
- Refuse a rally whose two actions cannot belong together, and an action of ours without its player.
- Correct the court places of earlier rallies in a set when its first serve or starting lineup is corrected.
