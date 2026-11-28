import { describe, it, expect } from '@jest/globals';
import { drCr, formatAgo, formatAmount, formatDate, formatDuration, formatMoney, runDetail, runStatus, tieOutVerdict } from '../../src/web/format.js';

describe('formatMoney', () => {
  it('writes paise as Indian-format rupees, debits as Dr and credits as Cr', () => {
    expect(formatMoney(-123456700)).toBe('12,34,567.00 Dr');
    expect(formatMoney(280005)).toBe('2,800.05 Cr');
    expect(formatMoney(7)).toBe('0.07 Cr');
  });

  it('writes zero without Dr or Cr, and nothing for a missing value', () => {
    expect(formatMoney(0)).toBe('0.00');
    expect(formatMoney(null)).toBe('');
    expect(formatMoney(undefined)).toBe('');
  });
});

describe('formatAmount', () => {
  it('writes paise as rupees with no Dr or Cr, a negative with a minus', () => {
    expect(formatAmount(123456700)).toBe('12,34,567.00');
    expect(formatAmount(-280005)).toBe('-2,800.05');
    expect(formatAmount(0)).toBe('0.00');
    expect(formatAmount(null)).toBe('');
  });
});

describe('drCr', () => {
  it('puts the amount without its sign in the Dr or the Cr column, and leaves zero blank', () => {
    expect(drCr(-123456700)).toEqual({ dr: '12,34,567.00', cr: '' });
    expect(drCr(280005)).toEqual({ dr: '', cr: '2,800.05' });
    expect(drCr(0)).toEqual({ dr: '', cr: '' });
    expect(drCr(null)).toEqual({ dr: '', cr: '' });
  });
});

describe('dates and times', () => {
  it('writes a Tally date as day, month and year', () => {
    expect(formatDate('2025-04-01')).toBe('1 Apr 2025');
    // Written out, not left to Intl: Safari's en-IN writes "Sep", Node's "Sept", and a date a
    // client component formats must read the same on the server and the phone.
    expect(formatDate('2025-09-15')).toBe('15 Sept 2025');
    expect(formatDate('2026-12-31')).toBe('31 Dec 2026');
    expect(formatDate('not a date')).toBe('not a date');
    expect(formatDate(null)).toBe('');
  });

  it('says how long ago something happened', () => {
    const now = new Date('2026-11-27T10:00:00Z');
    expect(formatAgo('2026-11-27T09:59:40Z', now)).toBe('just now');
    expect(formatAgo('2026-11-27T09:55:00Z', now)).toBe('5 min ago');
    expect(formatAgo('2026-11-27T07:00:00Z', now)).toBe('3 h ago');
    expect(formatAgo('2026-11-20T07:00:00Z', now)).toMatch(/^20 Nov 2026, /);
  });

  it('says how long a run took', () => {
    expect(formatDuration('2026-11-27T10:00:00.000Z', '2026-11-27T10:00:00.300Z')).toBe('under 1 s');
    expect(formatDuration('2026-11-27T10:00:00Z', '2026-11-27T10:00:42Z')).toBe('42 s');
    expect(formatDuration('2026-11-27T10:00:00Z', '2026-11-27T10:03:05Z')).toBe('3 min 5 s');
    expect(formatDuration('2026-11-27T10:00:00Z', null)).toBe('');
  });
});

describe('sync runs', () => {
  it('names each run status and picks its badge', () => {
    expect(runStatus('succeeded')).toEqual({ label: 'Synced', variant: 'success' });
    expect(runStatus('failed')).toEqual({ label: 'Failed', variant: 'destructive' });
    expect(runStatus('running').label).toBe('Syncing');
    expect(runStatus('abandoned').label).toBe('Interrupted');
    expect(runStatus(undefined).label).toBe('Not synced yet');
  });

  it('parses a run and writes its problems in plain words', () => {
    const detail = runDetail({
      counts_json: '{"trn_voucher":5}',
      problems_json: '[{"check":"voucher_total","message":"pulled 5 vouchers, Tally counted 6"},{"check":"new_check","message":"something"}]',
      tie_out_json: null,
    });
    expect(detail).toEqual({
      counts: { trn_voucher: 5 },
      problems: ['Voucher count differs from Tally: pulled 5 vouchers, Tally counted 6', 'new_check: something'],
      tie_out: null,
    });
    expect(runDetail(null)).toEqual({ counts: null, problems: [], tie_out: null });
  });

  it('sums up the tie-out', () => {
    expect(tieOutVerdict({ matched: true, ledgers: 3, vouchers_left_out: 0, differences: [], profit_and_loss: null })).toEqual({ label: 'Matches Tally', variant: 'success' });
    const one = { ledger: 'Cash', ours_paise: 1, tally_paise: 2 };
    expect(tieOutVerdict({ matched: false, ledgers: 3, vouchers_left_out: 0, differences: [one], profit_and_loss: null }).label).toBe('1 ledger differs');
    expect(tieOutVerdict({ matched: false, ledgers: 3, vouchers_left_out: 0, differences: [one, one], profit_and_loss: null }).label).toBe('2 ledgers differ');
    expect(tieOutVerdict(null)).toBeNull();
  });
});

