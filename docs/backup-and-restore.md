# Backup & Restore Readiness

> **Safety Rule**: Never restore over the existing development or production database. Always test restores into a **separate empty scratch database**.

## Automatic vs Manual Responsibilities
| Item | Automatic (Supabase Pro) | Requires Manual Action |
| --- | --- | --- |
| PostgreSQL daily backups | Yes (Pro plan; paid approval required) | Verify retention window (7d / 14d / 30d) & PITR add-on if needed |
| Schema & migrations | Tracked in Git (`supabase/migrations/`) | Tag releases & verify migration checksums |
| Private Storage (`marketplace-reports`) | **NOT** included in SQL dumps | Periodic bucket sync/export to encrypted off-site backup storage |
| Business self-service export | On-demand JSON via `/app/settings/data` | Remind owners to save periodic archives |

## Database Backup Procedure (Non-Destructive)
```powershell
# Run locally using a read-capable DB URL from your secure vault (NEVER commit dump files!)
pg_dump --format=custom --no-owner --no-privileges --dbname="$PROD_DB_URL" --file="bikribill-backup-YYYYMMDD.dump"
```
Store encrypted backups outside Git and outside the app server.

## Safe Restore Test Procedure (Separate Test Database ONLY)
1. Create a **brand-new empty test database** (never target dev or prod!).
2. Restore:
   ```powershell
   pg_restore --no-owner --no-privileges --dbname="$TEST_RESTORE_DB_URL" "bikribill-backup-YYYYMMDD.dump"
   ```
3. Run verification checks against the restored DB:
   - Row counts match source (`businesses`, `invoices`, `stock_movements`, `payments`, `audit_logs`).
   - All `43` public tables still have RLS enabled (`pg_tables.rowsecurity = true`).
   - Sample invoice totals & derived `stock_balances` / `invoice_balances` views match.
   - Verify no `anon` grants exist.
4. Delete the temporary test database once verified.

## Recommended Frequency
- **Automated DB backups**: Daily (minimum); consider **PITR** once paying businesses depend on live billing.
- **Restore drill**: Quarterly (and after major schema migrations).
- **Storage bucket backup**: Weekly copy of `marketplace-reports` bucket objects to encrypted storage.
- **RPO / RTO target**: Document actual approved targets before launch (Pro daily backups = ~24h RPO; PITR = minutes).
