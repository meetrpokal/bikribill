import fs from 'node:fs';
import path from 'node:path';
import writeXlsxFile from 'write-excel-file/node';
import { describe, expect, it } from 'vitest';
import {
  autoMapHeaders,
  buildErrorCsv,
  detectReportType,
  normalizeHeader,
  normalizeReturnRows,
  normalizeSalesRows,
  normalizeSettlementRows,
  parseReportDateToIso,
  parseReportFile,
  parseSignedRupeesToPaise,
} from '@/lib/marketplace-import';

const SAMPLE_DIR = path.resolve(process.cwd(), 'docs/sample-report/meesho');

describe('Step 6: CSV/XLSX parser, header mapping & sample Meesho fixtures', () => {
  it('normalizes headers and parses signed paise & dates accurately', () => {
    expect(normalizeHeader('  Sub-Order ID  ')).toBe('sub_order_id');
    expect(normalizeHeader('\uFEFFGST Rate (%)')).toBe('gst_rate_%');
    expect(parseSignedRupeesToPaise('-79.0')).toBe(-7900);
    expect(parseSignedRupeesToPaise('₹1,249.50')).toBe(124950);
    expect(parseSignedRupeesToPaise('21.1')).toBe(2110);
    expect(parseSignedRupeesToPaise('422.03')).toBe(42203);
    expect(parseReportDateToIso('2026-12-01')).toBe('2026-12-01');
    expect(parseReportDateToIso('01/12/2026')).toBe('2026-12-01');
    expect(parseReportDateToIso('invalid')).toBeNull();
  });

  it('auto-detects and maps synthetic Meesho sales_report_sample.csv', async () => {
    const buf = fs.readFileSync(path.join(SAMPLE_DIR, 'sales_report_sample.csv'));
    const parsed = await parseReportFile('sales_report_sample.csv', buf);
    expect(parsed.rows).toHaveLength(3);
    expect(detectReportType(parsed.headers)).toBe('sales');
    const mapped = autoMapHeaders('sales', parsed.headers);
    expect(mapped.missingRequired).toHaveLength(0);

    const norm = normalizeSalesRows(parsed.headers, parsed.rows, mapped.mapping);
    expect(norm[0]!.order_id).toBe('MSH-TEST-1001');
    expect(norm[0]!.sku).toBe('AJ-ER-001');
    expect(norm[0]!.taxable_value_paise).toBe(42203);
    expect(norm[0]!.gst_amount_paise).toBe(2110);
    expect(norm[1]!.discount_paise).toBe(5000);
    expect(norm[2]!.order_status).toBe('Cancelled');
    expect(norm[2]!.sku).toBe('AJ-ER-001');
  });

  it('auto-detects and maps synthetic Meesho returns_report_sample.csv', async () => {
    const buf = fs.readFileSync(path.join(SAMPLE_DIR, 'returns_report_sample.csv'));
    const parsed = await parseReportFile('returns_report_sample.csv', buf);
    expect(parsed.rows).toHaveLength(2);
    expect(detectReportType(parsed.headers)).toBe('returns');
    const mapped = autoMapHeaders('returns', parsed.headers);
    expect(mapped.missingRequired).toHaveLength(0);

    const norm = normalizeReturnRows(parsed.headers, parsed.rows, mapped.mapping);
    expect(norm[0]!.return_id).toBe('RET-TEST-2001');
    expect(norm[0]!.item_condition).toBe('Good');
    expect(norm[1]!.return_id).toBe('RET-TEST-2002');
    expect(norm[1]!.item_condition).toBe('Damaged');
  });

  it('auto-detects and maps synthetic Meesho payment_report_sample.csv including negative net payout', async () => {
    const buf = fs.readFileSync(path.join(SAMPLE_DIR, 'payment_report_sample.csv'));
    const parsed = await parseReportFile('payment_report_sample.csv', buf);
    expect(parsed.rows).toHaveLength(2);
    expect(detectReportType(parsed.headers)).toBe('settlements');
    const mapped = autoMapHeaders('settlements', parsed.headers);
    expect(mapped.missingRequired).toHaveLength(0);

    const norm = normalizeSettlementRows(parsed.headers, parsed.rows, mapped.mapping);
    expect(norm[0]!.net_payout_paise).toBe(18600);
    expect(norm[1]!.net_payout_paise).toBe(-7900);
    expect(norm[1]!.payout_reference).toBe('UTR-TEST-3002');
  });

  it('supports saved column mappings, flags missing required fields, and parses real XLSX workbooks', async () => {
    const headers = ['Custom Order', 'Sub ID', 'Weird Col'];
    const mapRes = autoMapHeaders('sales', headers, { order_id: 'Custom Order' });
    expect(mapRes.mapping.order_id).toBe('Custom Order');
    expect(mapRes.missingRequired.length).toBeGreaterThan(0);
    expect(mapRes.unmappedHeaders).toContain('Weird Col');

    // Generate a real .xlsx workbook in memory via write-excel-file/node and parse back.
    const data = [
      [{ value: 'settlement_id' }, { value: 'settlement_date' }, { value: 'gross_amount' }, { value: 'net_payout' }],
      [{ value: 'SET-XLSX-1' }, { value: '2026-12-15' }, { value: 500 }, { value: -25.5 }],
    ];
    const xlsxBuf = await writeXlsxFile(data).toBuffer();

    const parsed = await parseReportFile('settlements.xlsx', xlsxBuf);
    expect(parsed.rows).toHaveLength(1);
    expect(detectReportType(parsed.headers)).toBe('settlements');
    const mapped = autoMapHeaders('settlements', parsed.headers);
    const norm = normalizeSettlementRows(parsed.headers, parsed.rows, mapped.mapping);
    expect(norm[0]!.settlement_id).toBe('SET-XLSX-1');
    expect(norm[0]!.net_payout_paise).toBe(-2550);
  });

  it('neutralizes spreadsheet formulas in Error CSV download', () => {
    const csv = buildErrorCsv(
      [{ rowNumber: 2, raw: { sku: '=SUM(A1:A2)', order_id: 'MSH-1' }, reason: 'Bad', suggestion: 'Fix' }],
      ['sku', 'order_id']
    );
    expect(csv).toContain("'=SUM(A1:A2)");
  });
});
