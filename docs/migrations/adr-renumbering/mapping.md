# App decision record renumbering

| Old      | New      | Title                                                                                                                                                  |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ADR-0004 | APP-0001 | Entries are the only source of truth; statistics are a projection                                                                                      |
| ADR-0005 | APP-0002 | Express game writes as domain operations, not whole-document overwrite                                                                                 |
| ADR-0006 | APP-0003 | Share derivation rules from entities using minimal structural signatures                                                                               |
| ADR-0007 | APP-0004 | Completing a set becomes an explicit domain operation                                                                                                  |
| ADR-0010 | APP-0005 | Entries carry a client-generated identity and sequence, and the two entry writes merge into one idempotent upsert                                      |
| ADR-0011 | APP-0006 | Retry responsibility splits by failure kind: the server retries its own write, the client resolves its own uncertainty                                 |
| ADR-0012 | APP-0007 | The rally write reports its two outcomes separately instead of failing as one                                                                          |
| ADR-0013 | APP-0008 | A pending-write queue is the single source of truth for what the server has not confirmed                                                              |
| ADR-0014 | APP-0009 | Persistence sits behind a small client-side port whose signature is asynchronous from the first day                                                    |
| ADR-0015 | APP-0010 | The snapshot stores the entry and its last error; retry state is recomputed on restore, and hopeless items expire                                      |
| ADR-0016 | APP-0011 | Restoring the queue does not send it — flush stays mounted under the game screen                                                                       |
| ADR-0017 | APP-0012 | The adapter reports storage failures honestly; the decision to swallow them stays in the listener                                                      |
| ADR-0018 | APP-0013 | 狀態由實測失敗判定，navigator.onLine 只選文案                                                                                                          |
| ADR-0019 | APP-0014 | 警告語氣改掛「不可重試」，per-rally 標記一併收窄                                                                                                       |
| ADR-0020 | APP-0015 | 本機儲存可用性升為指示器的第一級狀態，並在開機時就探測                                                                                                 |
| ADR-0021 | APP-0016 | 不新增慢速輪詢；手動重試作為有期限的機制補丁                                                                                                           |
| ADR-0022 | APP-0017 | Turn reloadOnOnline off app-wide instead of scoping it away from recording                                                                             |
| ADR-0023 | APP-0018 | 未送出的球在 useGame 的回傳值疊回去，寫入路徑改吃未合併的快取                                                                                          |
| ADR-0024 | APP-0019 | 合併沿用伺服器的 upsert 規則，且完全不碰 win                                                                                                           |
| ADR-0025 | APP-0020 | 讀取端跳過的是那一筆的統計累加，不是那一筆 entry，而守衛放在讀取該欄位的地方                                                                           |
| ADR-0026 | APP-0021 | 寫入守衛是 entities 層的獨立 validator，Mongoose 的 required 只是欄位必要性的紀錄                                                                      |
| ADR-0027 | APP-0022 | request 驗證發生在 route 邊界，schema 住 src/interface/validations/                                                                                    |
| ADR-0028 | APP-0023 | use case 擁有自己的 input 型別，schema 以 satisfies 反向證明相容                                                                                       |
| ADR-0029 | APP-0024 | 型別重建屬邊界，領域規則屬 entity——validateRallyEntry 全部是前者                                                                                       |
| ADR-0030 | APP-0025 | 所有 request schema 拒絕未宣告欄位，且一律不做型別轉換                                                                                                 |
| ADR-0031 | APP-0026 | 對手沿用同一個 Team 型別並把欄位改為選填，不拆成獨立的窄型別                                                                                           |
| ADR-0032 | APP-0027 | Developer-facing error text never crosses the wire; the error body is code, reason and status                                                          |
| ADR-0033 | APP-0028 | One catalogue of user-facing strings, one total resolver                                                                                               |
| ADR-0034 | APP-0029 | A validation failure sends field paths and nothing else                                                                                                |
| ADR-0035 | APP-0030 | A constraint prompts where it is knowable, not where it is enforced                                                                                    |
| ADR-0036 | APP-0031 | The layer that renders a dialog owns its open state                                                                                                    |
| ADR-0037 | APP-0032 | A dialog's submit button sits in DialogFooter, inside the form it submits                                                                              |
| ADR-0038 | APP-0033 | No generic AsyncDialogAction component                                                                                                                 |
| ADR-0039 | APP-0034 | A submit button shows its progress through the existing loadingText                                                                                    |
| ADR-0040 | APP-0035 | DialogHeader owns its controls, in normal flow                                                                                                         |
| ADR-0041 | APP-0036 | A member is a joined player, and Player's type splits by status                                                                                        |
| ADR-0042 | APP-0037 | Until privacy settings exist, team reads are members-only                                                                                              |
| ADR-0043 | APP-0038 | Admins manage their peers; the owner is protected                                                                                                      |
| ADR-0044 | APP-0039 | Normalize existing data before deploy, link accounts only after deploy, and guarantee at most one player per user per team with partial unique indexes |
| ADR-0068 | APP-0040 | The PWA status bar is opaque and theme-color owns its colour                                                                                           |
| ADR-0083 | APP-0041 | A delivery check's behaviour is described only by its own failure message                                                                              |
| ADR-0085 | APP-0042 | A test's tier is set by whether it reaches a real out-of-process dependency                                                                            |
| ADR-0086 | APP-0043 | A unit test replaces only out-of-process dependencies and runtime its environment lacks                                                                |
| ADR-0087 | APP-0044 | Integration tests run against a disposable local instance of the production database engine and topology                                               |
| ADR-0088 | APP-0045 | Integration tests split by what they prove: api/ through the request path, persistence/ at the database                                                |
| ADR-0089 | APP-0046 | Each API route whose handler the repository writes has one unit test file, route.test.ts                                                               |
| ADR-0090 | APP-0047 | Repository behaviour is proven against a real database, not a stubbed driver                                                                           |
| ADR-0091 | APP-0048 | A test file's name states its tier, and a check enforces it                                                                                            |
| ADR-0098 | APP-0049 | The active team is a device-local preference, and no server data is cached to speed up a cold start                                                    |
| ADR-0099 | APP-0050 | The preference is bound to a user id and validated by the team request's own authorization                                                             |
| ADR-0104 | APP-0051 | Landing scroll-linked animation runs on the compositor, with no JS animation library                                                                   |
| ADR-0105 | APP-0052 | The landing demo drives the real app components from a landing-only store                                                                              |
| ADR-0106 | APP-0053 | The landing's visual world is a flat volleyball court plan in three layers                                                                             |
| ADR-0107 | APP-0054 | Production data compatibility follows database activation                                                                                              |
| ADR-0108 | APP-0055 | DESIGN.md is the sole design authority; Blueprint presents it                                                                                          |
| ADR-0109 | APP-0056 | Apple HIG is a guideline source, applied as pages are redesigned                                                                                       |
| ADR-0110 | APP-0057 | Motion animates only transform and opacity, and honours reduced motion                                                                                 |
| ADR-0111 | APP-0058 | Teal is the interface brand colour; coral is the mark colour, sourced from --court                                                                     |
| ADR-0112 | APP-0059 | Text and icons take role tokens that pass contrast in both themes                                                                                      |
| ADR-0113 | APP-0060 | Button size, shape and placement follow Apple HIG                                                                                                      |
| ADR-0114 | APP-0061 | The No-Ring rule governs container elevation only                                                                                                      |
| ADR-0115 | APP-0062 | Danger actions keep the vivid destructive red; away data and error states take a muted red                                                             |
| ADR-0117 | APP-0063 | DESIGN.md is the design entry point, with supplements only when needed                                                                                 |
| ADR-0121 | APP-0064 | Button rules follow Apple HIG by role, with glass limited to floating controls                                                                         |
| ADR-0122 | APP-0065 | Recording-panel scoring-move buttons reach 44px with two-column opponent errors                                                                        |
| ADR-0123 | APP-0066 | List rows use Item and Button is for actions                                                                                                           |
| ADR-0128 | APP-0067 | Segmented choices use one SegmentedPicker track, and long ones use a pager                                                                             |
| ADR-0130 | APP-0068 | ObjectId path parameters are checked by a shared guard at the route boundary                                                                           |
| ADR-0131 | APP-0069 | Edit pages open as intercepting routes in an @modal parallel slot                                                                                      |
| ADR-0132 | APP-0070 | Edit overlays use the existing Dialog, not Sheet                                                                                                       |
| ADR-0133 | APP-0071 | Team and player forms use React Hook Form with zodResolver                                                                                             |
| ADR-0134 | APP-0072 | Lineup player references persist as a nullable playerId that only repositories map                                                                     |
| ADR-0135 | APP-0073 | Entry input uses a three-step stretching progress bar, and the Preview submits                                                                         |
| ADR-0136 | APP-0074 | Entry edit and delete live in a Preview-topped drawer with swipe actions and tap-to-expand rows                                                        |
| ADR-0137 | APP-0075 | Team lineup writes replace the lineups in one findByIdAndUpdate                                                                                        |
| ADR-0138 | APP-0076 | Team routes delegate through thin controllers to use cases                                                                                             |
| ADR-0139 | APP-0077 | Lineup references migrate audit-first and idempotently                                                                                                 |
| ADR-0140 | APP-0078 | Tests have three tiers, and the production smoke test is a subset of end-to-end                                                                        |
| ADR-0141 | APP-0079 | Production data is isolated before v1.0 with all existing records retained                                                                             |
| ADR-0143 | APP-0080 | Entry edit and delete live in a Preview-topped drawer with tap-to-expand rows only                                                                     |
| ADR-0144 | APP-0081 | Entry recorder is stored as a player id and resolved to a name at display                                                                              |
| ADR-0145 | APP-0082 | The current lineup is recomputed from the starting lineup and the substitutions                                                                        |
| ADR-0146 | APP-0083 | Writes that must be born together run in one transaction rather than a compensating delete                                                             |
| ADR-0147 | APP-0084 | Entry write rules live in one entities module that client and server both call                                                                         |
| ADR-0148 | APP-0085 | Admins manage their peers; the team names one owner, and only an admin can take ownership                                                              |
| ADR-0149 | APP-0086 | An entry's sequence is fixed at creation, and the entry write rules reject a write that changes it                                                     |
| ADR-0150 | APP-0087 | Dialogs come in two kinds: confirmations without header controls, forms with the page header                                                           |
| ADR-0151 | APP-0088 | No hosted pixel diff; Storybook stays the component preview                                                                                            |
| ADR-0152 | APP-0089 | Stories render real components; domain stories guard layout risks only                                                                                 |
| ADR-0153 | APP-0090 | Content is flat and only layers above content cast a shadow                                                                                            |
