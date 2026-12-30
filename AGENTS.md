# BikriBill — Project Rules

Follow these permanent rules in every step of this project:

1. **Stack**: Next.js 16 (`App Router`, `proxy.ts`), React 19.3, TypeScript (strict mode), Tailwind CSS, shadcn/ui, and Supabase PostgreSQL.
2. **Money as whole paise**: Store money as whole paise (integers). Never use floating-point numbers for money storage or arithmetic.
3. **No hardcoded GST rates**: Never hardcode GST rates in application or calculation logic. They will come from the database with start and end dates. (In the initial sample phase, sample rates live only in `lib/sample-data.ts` with `effectiveFrom` and `effectiveTo` dates.)
4. **GST place of supply**: Same state sale = CGST + SGST. Different state sale = IGST.
5. **Multi-tenant isolation**: Every business record will belong to one `business_id`. One business must never see another's data.
6. **Indian formatting and time zone**: Show money in Indian format (`₹1,25,000.00`) and dates as `DD/MM/YYYY`. Time zone is `Asia/Kolkata`.
7. **Secrets hygiene**: Keep secret keys only in `.env.local`. Never commit them or use them in browser code.
8. **Centralised UI text**: Keep all interface text in one place (`lib/copy.ts`), so Hindi and Gujarati can be added later.
9. **Original design**: Use an original design. Do not copy another product's logo, text, images or layout.
10. **Scope discipline**: Build only what the current prompt asks for. Ask before adding a paid service.

## How the Business Works

- Users sell kitchenware, tumblers and home items mainly on Amazon, Flipkart and Meesho.
- The marketplace often creates the customer's invoice. Users will import marketplace sales, return and settlement reports.
- An imported marketplace invoice must keep its original number. BikriBill must never create a second invoice for the same sale.
- Users can also make their own invoice for direct sales.
- Marketplace payout = sales minus returns, commission, shipping, other fees, GST on fees, TCS and TDS.

## Conventions

- All reusable components live in `/components` (shadcn/ui primitives in `/components/ui`).
- Money, tax, round-off, amount-in-words and date helpers live in `/lib`.
- Sample data lives only in `lib/sample-data.ts` until Supabase is connected.
- Keep status indicators as **text plus colour**, never colour alone.
- Keep wording simple and easy for non-accountant small online sellers in India.
- Responsive website only — do not add a PWA, service worker or install prompt.

## Work Without Asking

- Continue through routine project work without asking: creating or editing files in this project, adding new SQL migrations to the development database, running tests/lint/typecheck/build, `git add`, and `git commit`.
- Choose the simplest safe option and note it in the final report.

## Always Stop and Ask Before

- Deleting or resetting a database, table, bucket, or any data that tests did not create.
- Running `git reset`, `git clean`, force push, or deleting files not created in the current task.
- Changing files outside this project.
- Adding a paid service or weakening a security rule.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
