import { describe, it, expect } from '@jest/globals';
import { financialYearPresets, isDate, localToday, reportPeriod } from '../../src/web/period.js';

describe('isDate', () => {
  it('takes only real dates written YYYY-MM-DD', () => {
    expect(isDate('2026-04-01')).toBe(true);
    expect(isDate('2026-02-30')).toBe(false);
    expect(isDate('1-4-2026')).toBe(false);
    expect(isDate(undefined)).toBe(false);
    expect(isDate(['2026-04-01'])).toBe(false);
  });
});

describe('localToday', () => {
  it("writes the PC's own date", () => {
    expect(localToday(new Date(2026, 10, 27, 0, 30))).toBe('2026-11-27');
  });
});

describe('reportPeriod', () => {
  it('defaults to the financial year to date, and today', () => {
    expect(reportPeriod({}, '2026-11-27')).toEqual({ as_of: '2026-11-27', date_from: '2026-04-01', date_to: '2026-11-27' });
    expect(reportPeriod({}, '2027-02-10')).toEqual({ as_of: '2027-02-10', date_from: '2026-04-01', date_to: '2027-02-10' });
  });

  it('keeps the dates in the URL and drops anything that is not a date', () => {
    expect(reportPeriod({ as_of: '2025-03-31', date_from: '2025-07-01', date_to: 'soon' }, '2026-11-27')).toEqual({
      as_of: '2025-03-31',
      date_from: '2025-07-01',
      date_to: '2026-11-27',
    });
  });
});

describe('financialYearPresets', () => {
  it("gives the quarters of the date's financial year, then the whole year", () => {
    expect(financialYearPresets('2027-01-15')).toEqual([
      { label: 'Q1', from: '2026-04-01', to: '2026-06-30' },
      { label: 'Q2', from: '2026-07-01', to: '2026-09-30' },
      { label: 'Q3', from: '2026-10-01', to: '2026-12-31' },
      { label: 'Q4', from: '2027-01-01', to: '2027-03-31' },
      { label: 'FY 26-27', from: '2026-04-01', to: '2027-03-31' },
    ]);
  });
});
