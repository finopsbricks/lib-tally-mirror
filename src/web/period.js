// @ts-check
// The date or period a report is for, from the URL: a date (trial balance, balance sheet) or a from-to range (profit and loss, cash flow), on the Indian financial year (April to
// March). Plain functions with no database, so the period picker's stories can use them too.

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Whether a value is a real date written YYYY-MM-DD.
 * @param {unknown} value
 * @returns {value is string}
 */
export function isDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Today on the PC's own calendar, YYYY-MM-DD: the UI runs on that PC, so in India just after
 * midnight it is already the new day, which UTC isn't yet.
 * @param {Date} [now]
 * @returns {string}
 */
export function localToday(now = new Date()) {
  const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * The year the financial year a date falls in starts: April starts it, so January to March
 * belong to the year before.
 * @param {string} date - YYYY-MM-DD
 */
const startYear = (date) => (Number(date.slice(5, 7)) >= 4 ? Number(date.slice(0, 4)) : Number(date.slice(0, 4)) - 1);

/**
 * A report's date and period from its search params, each defaulting as the Ledger app's
 * reports do: the current financial year to date, and today. A value that isn't a date is
 * taken as missing. A report's own date is `date`: `as_of` is the API envelope's, when the
 * data was synced.
 * @param {{date?: string|string[], date_from?: string|string[], date_to?: string|string[]}} search
 * @param {string} [today] - YYYY-MM-DD
 * @returns {{date: string, date_from: string, date_to: string}}
 */
export function reportPeriod(search, today = localToday()) {
  return {
    date: isDate(search.date) ? search.date : today,
    date_from: isDate(search.date_from) ? search.date_from : `${startYear(today)}-04-01`,
    date_to: isDate(search.date_to) ? search.date_to : today,
  };
}

/**
 * @typedef {Object} PeriodPreset
 * @property {string} label - "Q1" … "Q4", "FY 26-27"
 * @property {string} from
 * @property {string} to
 */

/**
 * The quarters of the financial year a date falls in, then the whole year, as the Ledger
 * app's period picker offers them.
 * @param {string} reference - YYYY-MM-DD
 * @returns {PeriodPreset[]}
 */
export function financialYearPresets(reference) {
  const year = startYear(reference);
  const last_day = (/** @type {number} */ y, /** @type {number} */ month) => new Date(Date.UTC(y, month, 0)).getUTCDate();
  const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
  // Quarters start in April, July, October and January (the next calendar year).
  const quarters = [4, 7, 10, 1].map((month, i) => {
    const y = month >= 4 ? year : year + 1;
    return { label: `Q${i + 1}`, from: `${y}-${pad(month)}-01`, to: `${y}-${pad(month + 2)}-${last_day(y, month + 2)}` };
  });
  const short = (/** @type {number} */ y) => String(y).slice(2);
  return [...quarters, { label: `FY ${short(year)}-${short(year + 1)}`, from: `${year}-04-01`, to: `${year + 1}-03-31` }];
}
