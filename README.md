# BikriBill

GST billing, inventory, and payout tracking built for small online sellers in India.

> **Current status:** Step 3 (login, business setup, and settings). Other business modules still show sample data previews (`lib/sample-data.ts`).

## Requirements

- Node.js 20.9+ (Next.js 16.5.3, React 19.3.1)
- npm 10+

## Install

```bash
npm install
```

## Environment setup

Copy `.env.example` to `.env.local` and fill in your values when connecting Supabase (never commit `.env.local`):

```bash
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

To run the full authenticated Playwright E2E suite without sending emails, also add confirmed test accounts for `TEST_USER_A_EMAIL`, `TEST_USER_A_PASSWORD`, `TEST_USER_B_EMAIL`, and `TEST_USER_B_PASSWORD` in `.env.local`.

## Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the home page, `/login` or `/signup` to sign in, `/onboarding` for the 3-step business setup, or `/app` for the dashboard.

## Test

```bash
npm test
npx playwright test
```

*(Playwright uses its own bundled Chromium browser installed via `npx playwright install chromium`.)*

## Code quality & production build

```bash
npm run lint
npm run typecheck
npm run format:check
npm run build
```

To run the production server locally after building:

```bash
npm start
```

## Project structure

- `app/` — Next.js App Router pages, loading, error, and 404 views
- `components/` — Reusable UI components (`components/ui/` contains shadcn/ui primitives)
- `lib/` — Money (integer paise), GST tax, round-off, amount-in-words, date helpers, centralized UI copy (`lib/copy.ts`), and sample data (`lib/sample-data.ts`)
- `tests/` — Vitest unit tests
