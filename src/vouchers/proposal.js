// @ts-check
// The typed voucher a line writes to the mirror as pending (tally-sync decision 0013), in the
// mirror's own conventions (snake_case, integer paise with a debit negative, ISO dates), never
// Tally XML. The cloud validates it when a line writes it; the agent again before it posts it.
// Validating it is about its shape only; whether it fits the company is checks.js's job.
//
// Unknown fields are refused, not ignored: a field we don't send to Tally would otherwise be
// dropped without anyone knowing (a GST rate, a second narration).

/**
 * @typedef {Object} BillAllocation
 * @property {string|null} name - the bill: the supplier's invoice number on a purchase; null only for On Account
 * @property {'New Ref'|'Agst Ref'|'Advance'|'On Account'} bill_type
 * @property {number} amount_paise - the same sign as its line
 * @property {number} [credit_period_days] - for a New Ref: days until it falls due
 */

/**
 * @typedef {Object} CostCentreAllocation
 * @property {string} cost_centre
 * @property {string|null} [category] - the cost category; Tally's "Primary Cost Category" when not given
 * @property {number} amount_paise - the same sign as its line
 */

/**
 * @typedef {Object} LedgerEntry
 * @property {string} ledger
 * @property {number} amount_paise - a debit is negative
 * @property {BillAllocation[]} [bill_allocations]
 * @property {CostCentreAllocation[]} [cost_centre_allocations]
 */

/**
 * An accounting voucher to create, e.g. a purchase invoice: the party's line with its bill,
 * the expense lines, the GST input lines, the TDS line and any round-off.
 * @typedef {Object} VoucherProposal
 * @property {string} date - ISO
 * @property {string} voucher_type - as named in Tally: Purchase, Journal, or the company's own
 * @property {'accounting_invoice'|'as_voucher'} [entry_mode] - default: accounting_invoice when there is a party, as Citara books purchases
 * @property {string|null} [voucher_number] - Citara numbers a purchase by hand with the supplier's invoice number
 * @property {string|null} [reference_number] - the supplier's invoice number
 * @property {string|null} [reference_date] - ISO
 * @property {string|null} [cost_centre] - the voucher's one cost centre: put on every line whose ledger has cost centres on, unless the line has its own allocations
 * @property {string|null} [place_of_supply] - a state's name; on a purchase, the company's own state
 * @property {string|null} [narration]
 * @property {string|null} [party_ledger] - must also be one of the lines
 * @property {LedgerEntry[]} ledger_entries - in the order Tally should show them
 */

export const BILL_TYPES = Object.freeze(['New Ref', 'Agst Ref', 'Advance', 'On Account']);

const VOUCHER_KEYS = ['date', 'voucher_type', 'entry_mode', 'voucher_number', 'reference_number', 'reference_date', 'cost_centre', 'place_of_supply', 'narration', 'party_ledger', 'ledger_entries'];
export const ENTRY_MODES = Object.freeze(['accounting_invoice', 'as_voucher']);
const ENTRY_KEYS = ['ledger', 'amount_paise', 'bill_allocations', 'cost_centre_allocations'];
const BILL_KEYS = ['name', 'bill_type', 'amount_paise', 'credit_period_days'];
const CENTRE_KEYS = ['cost_centre', 'category', 'amount_paise'];

/** The longest text Tally takes in a name field; longer is a mistake, not a name. */
const MAX_NAME = 200;

/** @param {string} value */
function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** @param {unknown} value */
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** @param {unknown} value */
const isName = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= MAX_NAME && value === value.trim();

/** @param {unknown} value */
const isPaise = (value) => Number.isSafeInteger(value) && value !== 0;

/**
 * @param {Record<string, unknown>} object
 * @param {string[]} allowed
 * @param {string} where
 * @param {string[]} errors
 */
function refuseUnknownKeys(object, allowed, where, errors) {
  for (const key of Object.keys(object)) if (!allowed.includes(key)) errors.push(`${where}.${key} is not a field we can send to Tally`);
}

/**
 * @param {unknown} value
 * @param {string} where
 * @param {string[]} errors
 */
function optionalText(value, where, errors) {
  if (value !== undefined && value !== null && typeof value !== 'string') errors.push(`${where} must be text or null`);
}

/**
 * Checks a proposed voucher's shape. Returns the problems, one line each; none means it can
 * be stored and checked against the company.
 * @param {unknown} content
 * @returns {string[]}
 */
export function validateVoucherProposal(content) {
  /** @type {string[]} */
  const errors = [];
  if (!isObject(content)) return ['content must be an object'];
  const voucher = /** @type {Record<string, unknown>} */ (content);
  refuseUnknownKeys(voucher, VOUCHER_KEYS, 'content', errors);

  if (typeof voucher.date !== 'string' || !isIsoDate(voucher.date)) errors.push('content.date must be an ISO date (yyyy-mm-dd)');
  if (!isName(voucher.voucher_type)) errors.push('content.voucher_type must be the name of a voucher type');
  optionalText(voucher.reference_number, 'content.reference_number', errors);
  if (voucher.reference_date !== undefined && voucher.reference_date !== null && (typeof voucher.reference_date !== 'string' || !isIsoDate(voucher.reference_date))) {
    errors.push('content.reference_date must be an ISO date or null');
  }
  optionalText(voucher.narration, 'content.narration', errors);
  optionalText(voucher.voucher_number, 'content.voucher_number', errors);
  optionalText(voucher.place_of_supply, 'content.place_of_supply', errors);
  if (voucher.cost_centre !== undefined && voucher.cost_centre !== null && !isName(voucher.cost_centre)) errors.push('content.cost_centre must be the name of a cost centre or null');
  if (voucher.entry_mode !== undefined && !ENTRY_MODES.includes(/** @type {string} */ (voucher.entry_mode))) errors.push(`content.entry_mode must be one of ${ENTRY_MODES.join(', ')}`);
  if (voucher.entry_mode === 'accounting_invoice' && !voucher.party_ledger) errors.push('content.entry_mode accounting_invoice needs a party_ledger');
  if (voucher.party_ledger !== undefined && voucher.party_ledger !== null && !isName(voucher.party_ledger)) errors.push('content.party_ledger must be the name of a ledger or null');

  if (!Array.isArray(voucher.ledger_entries) || voucher.ledger_entries.length < 2) {
    errors.push('content.ledger_entries must list at least two lines');
    return errors;
  }
  voucher.ledger_entries.forEach((entry, i) => {
    const where = `content.ledger_entries[${i}]`;
    if (!isObject(entry)) {
      errors.push(`${where} must be an object`);
      return;
    }
    refuseUnknownKeys(entry, ENTRY_KEYS, where, errors);
    if (!isName(entry.ledger)) errors.push(`${where}.ledger must be the name of a ledger`);
    if (!isPaise(entry.amount_paise)) errors.push(`${where}.amount_paise must be a whole number of paise, not zero`);

    if (entry.bill_allocations !== undefined) {
      if (!Array.isArray(entry.bill_allocations)) errors.push(`${where}.bill_allocations must be a list`);
      else
        entry.bill_allocations.forEach((/** @type {any} */ bill, /** @type {number} */ j) => {
          const at = `${where}.bill_allocations[${j}]`;
          if (!isObject(bill)) return errors.push(`${at} must be an object`);
          refuseUnknownKeys(bill, BILL_KEYS, at, errors);
          if (!BILL_TYPES.includes(bill.bill_type)) errors.push(`${at}.bill_type must be one of ${BILL_TYPES.join(', ')}`);
          if (bill.bill_type === 'On Account' ? bill.name !== null && bill.name !== undefined : !isName(bill.name)) {
            errors.push(`${at}.name must name the bill (null only for On Account)`);
          }
          if (!isPaise(bill.amount_paise)) errors.push(`${at}.amount_paise must be a whole number of paise, not zero`);
          if (bill.credit_period_days !== undefined && !(Number.isSafeInteger(bill.credit_period_days) && bill.credit_period_days >= 0)) {
            errors.push(`${at}.credit_period_days must be a whole number of days`);
          }
        });
    }

    if (entry.cost_centre_allocations !== undefined) {
      if (!Array.isArray(entry.cost_centre_allocations)) errors.push(`${where}.cost_centre_allocations must be a list`);
      else
        entry.cost_centre_allocations.forEach((/** @type {any} */ centre, /** @type {number} */ j) => {
          const at = `${where}.cost_centre_allocations[${j}]`;
          if (!isObject(centre)) return errors.push(`${at} must be an object`);
          refuseUnknownKeys(centre, CENTRE_KEYS, at, errors);
          if (!isName(centre.cost_centre)) errors.push(`${at}.cost_centre must be the name of a cost centre`);
          if (centre.category !== undefined && centre.category !== null && !isName(centre.category)) errors.push(`${at}.category must be the name of a cost category or null`);
          if (!isPaise(centre.amount_paise)) errors.push(`${at}.amount_paise must be a whole number of paise, not zero`);
        });
    }
  });
  return errors;
}
