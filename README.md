# BikriBill

GST billing, inventory, and payout tracking built for small online sellers in India.

> **Current status:** Step 1 (setup and design preview) using sample data in `lib/sample-data.ts`. Login and live database features are not enabled yet.

## Requirements

- Node.js 20+ (LTS recommended)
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

## Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the home page, or [http://localhost:3000/app](http://localhost:3000/app) for the dashboard preview.

## Test

```bash
npm test
```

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
