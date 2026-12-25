# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

An installable Progressive Web App: use it in a phone browser, from the home screen or on a laptop after the match.

## Users

- **Sideline recorders** — a coach, team manager, or player of a school team (high school, college or department team) or an amateur club team, recording a live match rally by rally on the phone already in their pocket. This is the primary user.
- **The same team after the match** — reviewing what happened: team statistics by skill, set-by-set scores, and every rally of the match.
- **Team admins** — create a team, invite members, manage roles and per-match lineups. A supporting job, not the reason people arrive.

## Product Purpose

Help volleyball teams capture, understand, and improve their performance without interrupting the game. Success means recording a whole match without falling behind, retaining a reliable history, and having useful statistics ready without a separate data-entry step.

## Positioning

- Fast, one-handed rally recording with minimal unnecessary steps.
- Statistics follow from recorded play, not a separate scoring or analysis task.
- Rallies can be recorded offline; eligible entries sync when the recorder’s connection and session are restored.
- Results normally follow the scoring rules; the recorder can explicitly end a set or match and correct its result.

## Operating Context

- Live matches at the sideline: one hand, divided attention, unreliable gym connectivity.
- Indoor six-player volleyball, including casual matches with configurable targets and formats; lineups, rotation, substitutions and a libero.
- Teams are organised around a roster of players; a player may or may not be linked to a user account (terms defined in `GLOSSARY.md`).

## Capabilities and Constraints

- Rally recording, match statistics and team management are the current product capabilities. See [Blueprint Features](blueprint/content/features/index.mdx) for actual behavior and limits; consult the latest release before claiming a change is available.
- Public preview (Beta); Traditional Chinese (zh-TW) only; Google-only sign-in.
- [GLOSSARY.md](GLOSSARY.md) is authoritative for domain terms.

## Brand Commitments

- Name: VolleyBro.
- The V mark (`public/brand/`, `src/components/brand/`): built from the Saira Stencil One lowercase `v`, with a fixed coral `#FC7A56` right arm and theme-adaptive neutral parts.
- Voice: direct and concrete, from the recorder's side of the court; say what a tap does and what comes out of it, not generic claims such as 「數位化解決方案」.

## Evidence on Hand

- Real app screenshots, light and dark: `docs/images/readme/` (`game-demo-*`, `team-demo-*`), used by the READMEs.
- The real recording and statistics components can be rendered with fixture data as live demonstrations.
- Public issue feedback can inform product decisions, but is not a testimonial or proof of adoption. Use only verified evidence; never invent team endorsements, user counts, ratings or press.

## Product Principles

1. Never make the recorder fall behind the match: fewer taps beats more options.
2. Record once; derive statistics from entries and preserve explicit decisions and corrections without losing recorded play.
3. Be honest about state: planned features say so, and sync status never claims more than the queue knows.
4. The phone at the sideline is the reference device; the laptop after the match is second.

## Accessibility & Inclusion

Target WCAG 2.x AA, including text and non-text contrast. Motion must respect `prefers-reduced-motion`. Track specific accessibility gaps in Issues.
