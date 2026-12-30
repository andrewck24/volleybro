<a id="readme-top"></a>
<div align="center">

# VolleyBro

**為場邊而生的排球逐球記錄與球隊管理工具。**

<img src="docs/images/readme-banner.webp" alt="VolleyBro 標誌與三支手機，分別顯示逐球列表、記錄球場與球隊名單" width="100%">

[![Next.js][nextjs-badge]][nextjs-url] [![React][react-badge]][react-url] [![TypeScript][typescript-badge]][typescript-url] [![MongoDB][mongodb-badge]][mongodb-url] [![Tailwind CSS][tailwind-badge]][tailwind-url]

[![CI][ci-badge]][ci-url] [![Version][version-badge]][changelog-url]

[**線上版本**](https://volleybro.vercel.app/) · [**產品藍圖**][blueprint-url] · [**元件庫**](https://volleybro-storybook.andrewck24.workers.dev) · [**回報問題**][issues-url] · [**討論區**][discussions-url]

📖 **[English version](./README.md)**

</div>

<details>
<summary><b>目錄</b></summary>

- [VolleyBro](#volleybro)
  - [關於專案](#關於專案)
  - [主要功能](#主要功能)
    - [🏐 比賽記錄](#-比賽記錄)
    - [📊 賽事分析](#-賽事分析)
    - [👥 隊伍管理](#-隊伍管理)
    - [📱 接近原生的 PWA 體驗](#-接近原生的-pwa-體驗)
  - [運作方式](#運作方式)
    - [記錄一球](#記錄一球)
    - [同步協作與 Live View（規劃中）](#同步協作與-live-view規劃中)
  - [專案架構](#專案架構)
  - [開始使用](#開始使用)
    - [前置需求](#前置需求)
    - [安裝步驟](#安裝步驟)
  - [開發指令](#開發指令)
  - [貢獻指南](#貢獻指南)
  - [授權條款](#授權條款)
  - [聯絡方式](#聯絡方式)

</details>

## 關於專案

VolleyBro 讓排球隊伍在不影響比賽節奏的情況下，記錄、理解並改善球隊表現。逐球記錄介面的設計目標是跟得上實際比賽節奏，數據隨記錄即時累積。產品目的與原則詳見 [PRODUCT.md](./PRODUCT.md)。

它是一個漸進式網頁應用程式（PWA）——可安裝、支援離線，在場邊用手機或賽後用筆電回顧同樣順手。

**技術組成：**

| 層級     | 技術                                                                  |
| -------- | --------------------------------------------------------------------- |
| 框架     | Next.js 16（App Router）· React 19 · TypeScript 6                     |
| UI       | Tailwind CSS 4 · Shadcn/UI（Base UI）· Motion · Recharts              |
| 狀態管理 | Redux Toolkit（記錄介面）· SWR（伺服器狀態）· React Hook Form（表單） |
| 後端     | MongoDB Atlas · Mongoose                                              |
| 認證     | Better Auth + Google OAuth                                            |
| PWA      | Serwist（`@serwist/turbopack`）                                       |
| 品質     | Vitest · React Testing Library · Storybook · Oxlint · Oxfmt           |

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

## 主要功能

### 🏐 比賽記錄

選擇球員、記錄動作與結果，再送出該筆 Rally。比分、輪轉與各項技術數據隨記錄即時更新；換人可在記錄流程中直接完成，不需離開畫面。

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/game-demo-1-dark.webp">
    <img src="docs/images/readme/game-demo-1-light.webp" alt="逐球記錄介面" width="240">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/game-demo-2-dark.webp">
    <img src="docs/images/readme/game-demo-2-light.webp" alt="賽事記錄瀏覽" width="240">
  </picture>
</div>

### 📊 賽事分析

依技術項目拆解的球隊數據——發球、攔網、攻擊、接發、防守、舉球與非受迫失誤——搭配逐局比分，以及任一場過往比賽的完整逐球時間軸。

### 👥 隊伍管理

建立隊伍、透過使用者搜尋邀請成員，並管理權限角色（`OWNER` / `ADMIN` / `MEMBER`）。成員狀態遵循明確的邀請流程（`NONE` → `INVITED` → `JOINED`），陣容則於每場比賽個別設定。

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/team-demo-1-dark.webp">
    <img src="docs/images/readme/team-demo-1-light.webp" alt="隊伍管理" width="240">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/team-demo-2-dark.webp">
    <img src="docs/images/readme/team-demo-2-light.webp" alt="陣容設定" width="240">
  </picture>
</div>

### 📱 接近原生的 PWA 體驗

可安裝並具備各平台專屬啟動畫面，分頁式導覽保有獨立捲動狀態，支援下拉更新，並透過平行路由實作覆蓋式 Modal。內建黑暗模式。

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

## 運作方式

### 記錄一球

記錄一球時依序點選球員、我方動作與原因，過程中以 Redux 保存草稿；不指定球員時，改點選失分方與原因。原因一確定即可由預覽送出草稿；我方得分時，對方失誤可以略過。

<p align="center">
  <img src="docs/diagrams/rally-draft.svg" alt="記錄草稿：選擇球員、我方動作，再選原因；不指定球員時，選失分方再選原因；由預覽送出草稿" width="800">
</p>

送出時不需等待網路：這筆 Rally 會立刻顯示在畫面上，同時存進裝置的待送佇列。有網路且登入有效時，佇列會自動分批送往伺服器，再以伺服器的回應更新畫面。完整規則見[資料持久化][blueprint-persistence-url]。

<p align="center">
  <img src="docs/diagrams/rally-write.svg" alt="寫入路徑：送出後先樂觀更新 SWR 快取並加入佇列；待送佇列批次經由 route handler、controller、RecordEntries use case 與 game repository 寫入 MongoDB，回應再套用回快取" width="800">
</p>

局與比賽的結果通常由已記錄的 Rally 與可自訂的賽制推導。自 v0.20.0 起，記錄者也可以手動結束本局或整場比賽、選擇結果（整場比賽包含和局），並恢復記錄而不遺失 Rally。變更結果需連線。詳細行為見[逐球記錄][blueprint-rally-url]。

### 同步協作與 Live View（規劃中）

多人同時記錄與隊員的唯讀即時觀賽是尚未實作的功能方向，目前沒有承諾交付日期。各功能狀態詳見[產品藍圖][blueprint-url]。

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

## 專案架構

VolleyBro 採用 Clean Architecture：同心分層，**原始碼依賴一律只向內**，內層對外層一無所知。

<p align="center">
  <img src="docs/diagrams/architecture.svg" alt="Clean Architecture 分層：核心為 entities，外層依序為 use cases、interface adapters、frameworks & drivers；infrastructure 實作 use cases 宣告的介面" width="800">
</p>

跨越邊界向內時採用**依賴反轉**：Use Cases 層宣告 repository / service 的_介面_，由 infrastructure 層實作，再由 infrastructure 層的 factory 函式把具體實作傳入各 use case 的 constructor —— 因此領域層與 use cases 完全不沾 MongoDB、Next.js 或認證細節。

```txt
src/
├── entities/         # 領域層 — User、Team、Player、Game
├── applications/     # 應用層
│   ├── usecases/     #   商業使用案例（CreateGame、RecordEntries…）
│   ├── repositories/ #   資料存取抽象介面
│   └── services/     #   外部服務抽象介面
├── interface/        # 介面層 — 協調 use case 的 controller
├── infrastructure/   # 基礎設施層
│   ├── db/           #   Mongoose schema 與 repository 實作
│   ├── services/     #   認證與授權
│   └── di/           #   Use case factory functions
├── app/              # 表現層 — Next.js App Router（頁面、layout、API routes）
├── components/       # 表現層 — 依領域劃分的 React 元件
├── lib/              # 客戶端狀態、actions、helpers、hooks
└── hooks/            # 共用 React hooks
```

延伸閱讀：[`DESIGN.md`](./DESIGN.md) · [`docs/testing-strategy.md`](./docs/testing-strategy.md)

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

## 開始使用

### 前置需求

- **Node.js** `24.x`
- **pnpm**（版本由 `packageManager` 欄位鎖定，執行 `corepack enable` 即可自動套用）
- **MongoDB** 連線字串與 **Google OAuth** 憑證

### 安裝步驟

1. Clone 專案

   ```bash
   git clone https://github.com/AndrewCK24/volleybro.git
   cd volleybro
   ```

2. 安裝相依套件

   ```bash
   pnpm install
   ```

3. 複製 `.env.example` 為 `.env.local`，再依檔案內的註解填入各變數

   ```bash
   cp .env.example .env.local
   ```

4. 啟動開發伺服器

   ```bash
   pnpm dev
   ```

   開啟 [http://localhost:3000](http://localhost:3000)。

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

## 開發指令

```bash
pnpm dev          # 開發伺服器
pnpm build        # 生產版本建置
pnpm test         # 測試套件
pnpm test:watch   # 監看模式執行測試
pnpm storybook    # 元件工作台，:6006
pnpm verify       # 靜態檢查（格式、型別、lint、未使用的程式碼、設計文件、workflow）+ 單元測試
pnpm verify:all   # 靜態檢查 + 這次修改需要的單元測試、整合測試、workflow 測試、應用建置與 Blueprint 檢查
```

commit 前請先通過 `pnpm verify`；開 PR 前請先通過 `pnpm verify:all`。

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

## 貢獻指南

請參閱 [CONTRIBUTING.md](./CONTRIBUTING.md) 了解分支規範、commit 規範、程式碼風格與測試要求。

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

## 授權條款

All rights reserved. 完整條款請見 [LICENSE](./LICENSE)。

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

## 聯絡方式

- 💬 **[討論區][discussions-url]** — 一般討論、想法分享或尋求協助
- 🐛 **[Issues][issues-url]** — 問題回報與功能建議
- 🛡️ **[安全性通報](https://github.com/AndrewCK24/volleybro/security/advisories/new)** — 請私下回報安全漏洞，勿建立公開 issue

<p align="right">(<a href="#readme-top">回到頂端</a>)</p>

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
