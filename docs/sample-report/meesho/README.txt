BIKRIBILL — SYNTHETIC MEESHO-STYLE TEST REPORTS

IMPORTANT:
- These files are synthetic test fixtures created for BikriBill development.
- They are NOT downloaded from Meesho and do NOT claim to match Meesho's current official export headers or calculations.
- All IDs, products, dates, amounts and references are dummy data.
- Use them to test the import workflow, preview, SKU mapping, duplicate handling,
  returns (good vs damaged), settlement reconciliation and error reporting.
- Before production use, verify the parser against actual seller-panel exports
  and add/adjust header mappings without changing the canonical import model.

Files:
1. sales_report_sample.csv
2. returns_report_sample.csv
3. payment_report_sample.csv

Suggested test cases:
- Sales contains delivered and cancelled rows.
- Sales repeats AJ-ER-001 on another order.
- Returns contains one good item and one damaged item.
- Payment report includes fees, TDS/TCS, refund adjustment and a negative net payout.
