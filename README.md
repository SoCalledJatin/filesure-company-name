# A Company’s Story — FileSure Take-Home Project

A clean, mobile-friendly web page that turns raw Indian corporate filings (`filings.json`) into a **1-minute story** a CA, lawyer, or business owner can trust — surfacing every hidden data issue transparently instead of silently rewriting figures.

- **Live demo:** https://filesure-company-name.vercel.app/
- **Repository:** `https://github.com/SoCalledJatin/filesure-company-name`
- **AI chats:** See the [`ai-chats/`](./ai-chats/) folder for unedited Markdown (`.md`) conversation exports.

---

## Features

- **The 1-minute story & KPIs:** Plain-English executive summary with headline revenue, net profit & margin, equity raised, and data-quality flags.
- **Interactive financials chart (`Recharts`):**
  - Switch between **Rev & Profit** (bars) and **Margin %** (line with `connectNulls={false}` so missing FYs break the line honestly).
  - Switch between **Chart** and accessible **Table** views.
  - Toggle display currency globally between **₹ Lakhs** and **₹ Crores**.
  - Transparent **As filed ↔ Est. crores** preview toggle whenever a unit-typo outlier is detected.
- **People, capital & loans:** Director tenure timeline, share allotment details (`implied price/share`), shareholder snapshots, and paired loan records with date-conflict alerts.
- **Year-by-year story timeline:** Chronologically sorted by actual filing date (never array order or filing ID), with **Oldest/Newest** sorting, optional **duplicate & superseded record** drawer, and pagination for large datasets.
- **Inline issue popups + full transparency audit log:** Clicking any flag opens a concise detail card right where you are, with an optional jump into the filterable **High / Medium / Info** Data checks log.
- **Works with any JSON (client-side):** Click **Load JSON** in the sticky navbar to upload/paste a file or try one-click presets (**Tarangini sample**, **Empty dataset**, **Broken JSON**, and **250-filing stress test**).
- **Light & Dark theme** persisted in `localStorage`, built mobile-first (`375px`, `768px`, `1440px`).

---

## Data Issues Detected (No Hardcoded IDs)

Every detection rule in `src/pipeline/analyze.ts` works on **any** company JSON shaped like `{ "company": "...", "filings": [...] }`:

| Issue found in sample data | Severity | How this app handles it |
| --- | --- | --- |
| **Missing FY 2020-21 Accounts** | High | Inserts an explicit gap (`isMissing: true`) on both the chart and timeline instead of bridging 2019-20 to 2021-22. |
| **Loan repaid before registered (`S1190` vs `S1102`)** | High | Flags a **204-day** chronology conflict and notes the higher filing ID clue without rewriting either date. |
| **Suspected unit typo in FY 2023-24 (`S1239`)** | High | Detects >10× drop relative to adjacent years (geometric mean) where `×100` matches both revenue trendline and ~8.6% profit margin. Keeps raw filed value intact and offers an **Est. crores** toggle. |
| **Duplicate filing (`S1081` ×2)** | Medium | Fingerprints normalized meaning so identical copies are counted once; retained in the optional raw drawer. |
| **Revised accounts (`S1171` replacing `S1166`)** | Medium | Uses `S1171` as authoritative for FY 2021-22 and displays exact delta (`+₹10.00 L` rev, `−₹1.70 L` profit) vs original. |
| **Missing Annual Returns (6 of 9 FYs)** | Medium | Lists missing FYs (`2018-19` to `2021-22`, `2023-24`, `2024-25`) and flags the `2 → 5` shareholder jump without guessing the year. |
| **Mixed date format (`29/10/2019` on `S1081`)** | Info | Strictly parses ISO `YYYY-MM-DD` and Indian `DD/MM/YYYY` (never guesses US `MM/DD/YYYY`). |
| **Mixed monetary units (`rupees`, `lakhs`, `crores`)** | Info | Normalizes every figure to canonical INR internally (rounded to paise to avoid JS float drift). |
| **Timing, loss-year & share-price context** | Info | Neutrally notes late filing (`S1129`, 287 days after FY end), loss years (`2016-17`, `2019-20`), and implied `₹300/share` (`S1077`). |

---

## Architecture

Pure TypeScript data pipeline completely decoupled from React UI:

```text
src/
├── data/sampleData.ts           # Bundled filings.json + test presets (original file untouched at root)
├── pipeline/                    # ZERO React / DOM imports
│   ├── types.ts                 # Raw, normalized, DataIssue, and CompanyStory contracts
│   ├── parse.ts                 # Safe JSON parsing, strict date & FY parsers, INR normalization
│   ├── analyze.ts               # Dedup, revisions, gaps, unit-typo heuristic, loans, governance
│   ├── summarize.ts             # Executive summary + timeline builder (single UI entry point)
│   └── __tests__/
│       └── pipeline.test.ts     # 19 Vitest checks (all traps + empty, bad, conflicting, 500-filing)
├── utils/format.ts              # UI-edge formatting (₹ Lakhs / ₹ Crores, Indian digit grouping)
└── components/
    ├── Header.tsx               # Sticky navbar (links + unit/upload/theme controls) + company banner
    ├── StorySummary.tsx         # 1-minute story + 4 KPI cards
    ├── FinancialChart.tsx       # Recharts bar/line chart + table toggle + est. crores toggle
    ├── GovernanceStrip.tsx      # Directors, capital/ownership, and loans cards
    ├── YearByYearTimeline.tsx   # Chronological timeline with pagination & raw drawer
    ├── DataHealthPanel.tsx      # Filterable High / Medium / Info audit log
    ├── IssueDetailModal.tsx     # Compact inline issue popup with jump-to-audit link
    └── CustomInputModal.tsx     # Drag-drop / paste JSON + 1-click edge-case presets
```

---

## Run Locally

```bash
npm install
npm run dev        # Start Vite dev server
npm run test       # Run all 19 Vitest unit tests
npm run typecheck  # Strict TypeScript check
npm run build      # Typecheck + production build to dist/
```

---

## Tech Stack

- **React 19** + **TypeScript 7** (`strict`, `noUncheckedIndexedAccess`)
- **Vite 8**
- **Tailwind CSS 4** (class-based light/dark mode)
- **Recharts 3** & **Lucide React**
- **Vitest 5**
- Deployed on **Vercel** (zero-config static Vite build)
