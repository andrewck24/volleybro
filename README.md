<a id="readme-top"></a>
<div align="center">

# VolleyBro

**Rally-by-rally volleyball match recording and team management, built for the sideline.**

<img src="docs/images/readme-banner.webp" alt="VolleyBro logo beside three phones showing the rally list, the recording court, and the team roster" width="100%">

[![Next.js][nextjs-badge]][nextjs-url] [![React][react-badge]][react-url] [![TypeScript][typescript-badge]][typescript-url] [![MongoDB][mongodb-badge]][mongodb-url] [![Tailwind CSS][tailwind-badge]][tailwind-url]

[![CI][ci-badge]][ci-url] [![Version][version-badge]][changelog-url]

[**Live App**](https://volleybro.vercel.app/) · [**Blueprint**][blueprint-url] · [**Component Library**](https://volleybro-storybook.andrewck24.workers.dev) · [**Report a Bug**][issues-url] · [**Discussions**][discussions-url]

📖 **[繁體中文](./README.zh-TW.md)**

</div>

<details>
<summary><b>Table of Contents</b></summary>

- [VolleyBro](#volleybro)
  - [About The Project](#about-the-project)
  - [Key Features](#key-features)
    - [🏐 Match Recording](#-match-recording)
    - [📊 Match Analysis](#-match-analysis)
    - [👥 Team Management](#-team-management)
    - [📱 Native-Feeling PWA](#-native-feeling-pwa)
  - [How It Works](#how-it-works)
    - [Recording a Rally](#recording-a-rally)
    - [Sync \& Live View (Planned)](#sync--live-view-planned)
  - [Architecture](#architecture)
  - [Getting Started](#getting-started)
    - [Prerequisites](#prerequisites)
    - [Installation](#installation)
  - [Development](#development)
  - [Contributing](#contributing)
  - [License](#license)
  - [Contact](#contact)

</details>

## About The Project

VolleyBro helps volleyball teams capture, understand, and improve their performance without interrupting the game. Its rally-by-rally recording interface is designed to keep up with live play, with statistics that accumulate as you go. See [PRODUCT.md](./PRODUCT.md) for the product purpose and principles.

It is a Progressive Web App — installable, offline-capable, and equally usable on a phone at the net or a laptop reviewing footage afterwards.

**Built with:**

| Layer     | Technology                                                                  |
| --------- | --------------------------------------------------------------------------- |
| Framework | Next.js 16 (App Router) · React 19 · TypeScript 6                           |
| UI        | Tailwind CSS 4 · Shadcn/UI (Base UI) · Motion · Recharts                    |
| State     | Redux Toolkit (recording UI) · SWR (server state) · React Hook Form (forms) |
| Backend   | MongoDB Atlas · Mongoose                                                    |
| Auth      | Better Auth with Google OAuth                                               |
| PWA       | Serwist (`@serwist/turbopack`)                                              |
| Quality   | Vitest · React Testing Library · Storybook · Oxlint · Oxfmt                 |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Key Features

### 🏐 Match Recording

Choose the player, record the action and outcome, and submit the rally. Scores, rotation, and per-skill statistics update as you record. Substitutions are recorded inline without leaving the flow.

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/game-demo-1-dark.webp">
    <img src="docs/images/readme/game-demo-1-light.webp" alt="Rally recording interface" width="240">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/game-demo-2-dark.webp">
    <img src="docs/images/readme/game-demo-2-light.webp" alt="Match record browsing" width="240">
  </picture>
</div>

### 📊 Match Analysis

Team statistics broken down by skill — serving, blocking, attack, reception, defense, setting, and unforced errors — plus set-by-set scoring and a full rally timeline for any past match.

### 👥 Team Management

Create a team, invite members by user search, and manage roles (`OWNER` / `ADMIN` / `MEMBER`). Members move through an explicit invitation lifecycle (`NONE` → `INVITED` → `JOINED`), and lineups are configured per match.

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/team-demo-1-dark.webp">
    <img src="docs/images/readme/team-demo-1-light.webp" alt="Team management" width="240">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/team-demo-2-dark.webp">
    <img src="docs/images/readme/team-demo-2-light.webp" alt="Lineup configuration" width="240">
  </picture>
</div>

### 📱 Native-Feeling PWA

Installable with platform-specific splash screens, tab-based navigation with independent scroll state, pull-to-refresh, and overlay modals via parallel routes. Dark mode included.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## How It Works

### Recording a Rally

A rally is tapped in and held in Redux as a draft: a player, our move, then the cause. A point lost or won without naming a player takes the losing side and the cause. The preview's send action submits the draft as soon as the cause is known; after our point the opponent's fault is optional.

<p align="center">
  <img src="docs/diagrams/rally-draft.svg" alt="Entry draft: pick a player, our move, then the cause; without a player, pick the losing side and then the cause; the preview sends the draft" width="800">
</p>

Sending never waits for the network: the rally appears on screen at once and is saved in a pending-writes queue on the device. While there is a connection and a valid session, the queue automatically sends its entries to the server in batches and the screen is updated from the server's response. See [Persistence][blueprint-persistence-url] for the full rules.

<p align="center">
  <img src="docs/diagrams/rally-write.svg" alt="Write path: send updates the SWR cache optimistically and enqueues the rally; the pending-writes queue flushes batches through the route handler, controller, RecordEntries use case, and game repository to MongoDB, and the response is applied back to the cache" width="800">
</p>

Set and match results normally follow the recorded rallies and the match's configurable scoring rules. Since v0.20.0, the recorder can also end a set or match by hand, choose the result (including a match draw), and undo it without losing rallies. Changing results requires a connection. See [Rally recording][blueprint-rally-url] for the detailed behavior.

### Sync & Live View (Planned)

Concurrent recording and a read-only live view for team members are planned capabilities, not implemented or committed to a delivery date. See [Blueprint][blueprint-url] for current feature status.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Architecture

VolleyBro follows Clean Architecture: concentric layers where **source-code dependencies point only inward**. An inner layer knows nothing about the layers around it.

<p align="center">
  <img src="docs/diagrams/architecture.svg" alt="Clean Architecture layers: entities at the core, wrapped by use cases, interface adapters, and frameworks & drivers; infrastructure implements the interfaces declared by the use cases" width="800">
</p>

Crossing a boundary inward uses **dependency inversion**: the Use Cases layer declares repository and service _interfaces_, the infrastructure layer implements them, and typed factory functions in the infrastructure layer pass the concrete implementation to each use case's constructor — so the domain and use cases stay free of MongoDB, Next.js, or auth details.

```txt
src/
├── entities/         # Domain layer — User, Team, Player, Game
├── applications/     # Application layer
│   ├── usecases/     #   Business use cases (CreateGame, RecordEntries, …)
│   ├── repositories/ #   Abstract data-access interfaces
│   └── services/     #   Abstract external-service interfaces
├── interface/        # Interface layer — controllers orchestrating use cases
├── infrastructure/   # Infrastructure layer
│   ├── db/           #   Mongoose schemas & repository implementations
│   ├── services/     #   Authentication & authorization
│   └── di/           #   Use case factory functions
├── app/              # Presentation — Next.js App Router (pages, layouts, API routes)
├── components/       # Presentation — React components by domain
├── lib/              # Client-side state, actions, helpers, hooks
└── hooks/            # Shared React hooks
```

Further reading: [`DESIGN.md`](./DESIGN.md) · [`docs/testing-strategy.md`](./docs/testing-strategy.md)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Getting Started

### Prerequisites

- **Node.js** `24.x`
- **pnpm** (the repo pins a version via `packageManager`; `corepack enable` will pick it up)
- A **MongoDB** connection string and **Google OAuth** credentials

### Installation

1. Clone the repository

   ```bash
   git clone https://github.com/AndrewCK24/volleybro.git
   cd volleybro
   ```

2. Install dependencies

   ```bash
   pnpm install
   ```

3. Copy `.env.example` to `.env.local`, then fill in each variable as its comment describes

   ```bash
   cp .env.example .env.local
   ```

4. Start the development server

   ```bash
   pnpm dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Development

```bash
pnpm dev          # Development server
pnpm build        # Production build
pnpm test         # Test suite
pnpm test:watch   # Tests in watch mode
pnpm storybook    # Component workshop on :6006
pnpm verify       # Static checks (format, types, lint, unused code, design document, workflows) + unit tests
pnpm verify:all   # Static checks + the unit, integration and workflow tests, app build and Blueprint checks the change needs
```

`pnpm verify` is the gate to run before committing; `pnpm verify:all` before opening a pull request.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for branch naming, commit conventions, code style, and testing requirements.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## License

All rights reserved. See [LICENSE](./LICENSE) for the full terms.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contact

- 💬 **[Discussions][discussions-url]** — general questions, ideas, and help
- 🐛 **[Issues][issues-url]** — bug reports and feature requests
- 🛡️ **[Security advisories](https://github.com/AndrewCK24/volleybro/security/advisories/new)** — please report vulnerabilities privately rather than opening a public issue

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- Badge definitions -->

[nextjs-badge]: https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white
[nextjs-url]: https://nextjs.org/
[react-badge]: https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black
[react-url]: https://react.dev/
[typescript-badge]: https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white
[typescript-url]: https://www.typescriptlang.org/
[mongodb-badge]: https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white
[mongodb-url]: https://www.mongodb.com/
[tailwind-badge]: https://img.shields.io/badge/Tailwind-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white
[tailwind-url]: https://tailwindcss.com/
[ci-badge]: https://img.shields.io/github/actions/workflow/status/AndrewCK24/volleybro/ci.yml?branch=main&style=flat-square&label=CI
[ci-url]: https://github.com/AndrewCK24/volleybro/actions/workflows/ci.yml
[version-badge]: https://img.shields.io/github/package-json/v/AndrewCK24/volleybro/main?style=flat-square
[changelog-url]: ./CHANGELOG.md
[issues-url]: https://github.com/AndrewCK24/volleybro/issues
[discussions-url]: https://github.com/AndrewCK24/volleybro/discussions
[blueprint-persistence-url]: https://volleybro-blueprint.andrewck24.workers.dev/features/game-recording/persistence
[blueprint-rally-url]: https://volleybro-blueprint.andrewck24.workers.dev/features/game-recording/rally-recording
[blueprint-url]: https://volleybro-blueprint.andrewck24.workers.dev
