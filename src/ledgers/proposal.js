// @ts-check
// The typed ledger a line proposes for Tally (tally.finopsbricks.com decision 0002): a new ledger
// (`create`) or a correction to one Tally has (`alter`), in the mirror's own conventions
// (mst_ledger's column names, booleans, null for empty), never Tally XML. The cloud validates it
// when a line writes it; the agent again before it sends it. Validating it is about its shape
// only; whether it fits the company is checks.js's job.
//
// Unknown fields are refused, not ignored: a field we don't send to Tally would otherwise be
// dropped without anyone knowing. No opening balance and no bank details: a line doesn't propose those.

/**
 * The fields of a ledger a line may set. For `create`, the whole ledger (name and parent at
 * least); for `alter`, only the fields that change. null clears a field.
 * @typedef {Object} LedgerFields
 * @property {string} [name]
 * @property {string} [parent] - the group it sits under, by name
 * @property {string|null} [mailing_name]
 * @property {string|null} [mailing_address] - lines separated by newlines
 * @property {string|null} [mailing_state] - a state's name, e.g. Himachal Pradesh
 * @property {string|null} [mailing_country]
 * @property {string|null} [mailing_pincode]
 * @property {string|null} [pan]
 * @property {string|null} [gstin]
 * @property {string|null} [gst_registration_type] - as Tally names it: Regular, Composition, Unregistered, …
 * @property {boolean} [is_bill_wise]
 * @property {boolean} [is_cost_centres_on]
 * @property {string|null} [email]
 * @property {string|null} [mobile]
 */

/**
 * @typedef {Object} LedgerProposal
 * @property {'create'|'alter'} action
 * @property {string|null} [ledger_guid] - for alter: the ledger it changes, by its GUID in the mirror
 * @property {LedgerFields} ledger
 */

export const ACTIONS = Object.freeze(['create', 'alter']);

/** The ledger's fields a proposal may carry, in mst_ledger's names. */
export const LEDGER_FIELDS = Object.freeze([
  'name',
  'parent',
  'mailing_name',
  'mailing_address',
  'mailing_state',
  'mailing_country',
  'mailing_pincode',
  'pan',
  'gstin',
  'gst_registration_type',
  'is_bill_wise',
  'is_cost_centres_on',
  'email',
  'mobile',
]);

const BOOLEAN_FIELDS = ['is_bill_wise', 'is_cost_centres_on'];
const NAME_FIELDS = ['name', 'parent'];
const PROPOSAL_KEYS = ['action', 'ledger_guid', 'ledger'];

/** The longest text Tally takes in a name field; longer is a mistake, not a name. */
const MAX_NAME = 200;
/** Longer than any address Tally prints; longer is a mistake. */
const MAX_TEXT = 2000;

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_PATTERN = /^[A-Z]{5}\d{4}[A-Z]$/;

/** @param {string} code */
const isStateCode = (code) => (Number(code) >= 1 && Number(code) <= 38) || code === '97' || code === '99';

/**
 * A GSTIN's check character (its 15th), by the GSTN's mod-36 rule.
 * @param {string} gstin - its first 14 characters at least
 */
function gstinCheckCharacter(gstin) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = GSTIN_CHARS.indexOf(gstin[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36];
}

/**
 * What is wrong with a GSTIN's form, or null: 15 characters, a state code, a PAN, an entity
 * number, Z, and the check character.
 * @param {string} gstin
 * @returns {string|null}
 */
export function gstinProblem(gstin) {
  if (!GSTIN_PATTERN.test(gstin)) return 'must be 15 characters: a state code, the PAN, an entity number, Z and a check character';
  if (!isStateCode(gstin.slice(0, 2))) return `has no such state code (${gstin.slice(0, 2)})`;
  if (gstinCheckCharacter(gstin) !== gstin[14]) return `has the wrong check character (${gstin[14]}): mistyped?`;
  return null;
}

/** The PAN inside a GSTIN: its characters 3 to 12. @param {string} gstin */
export const panOfGstin = (gstin) => gstin.slice(2, 12);

/** @param {unknown} value */
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** @param {unknown} value */
const isName = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= MAX_NAME && value === value.trim();

/**
 * Checks one field's value.
 * @param {string} field
 * @param {unknown} value
 * @returns {string|null}
 */
function fieldProblem(field, value) {
  if (NAME_FIELDS.includes(field)) return isName(value) ? null : field === 'name' ? 'must be the name, not empty' : 'must name the group it sits under';
  if (BOOLEAN_FIELDS.includes(field)) return typeof value === 'boolean' ? null : 'must be true or false';
  if (value === null) return null;
  if (typeof value !== 'string' || value.trim() === '' || value.length > MAX_TEXT) return 'must be text or null';
  if (field === 'pan' && !PAN_PATTERN.test(value)) return 'must be 10 characters: five letters, four digits, a letter';
  if (field === 'gstin') return gstinProblem(value);
  return null;
}

/**
 * Checks a proposed ledger's shape. Returns the problems, one line each; none means it can be
 * stored and checked against the company.
 * @param {unknown} proposal - {action, ledger_guid?, ledger}
 * @returns {string[]}
 */
export function validateLedgerProposal(proposal) {
  if (!isObject(proposal)) return ['The proposal must be an object'];
  const p = /** @type {Record<string, unknown>} */ (proposal);
  /** @type {string[]} */
  const errors = [];
  for (const key of Object.keys(p)) if (!PROPOSAL_KEYS.includes(key)) errors.push(`${key} is not a field of a ledger proposal`);
  if (!ACTIONS.includes(/** @type {string} */ (p.action))) errors.push(`action must be one of ${ACTIONS.join(', ')}`);
  if (p.action === 'alter' && !isName(p.ledger_guid)) errors.push("ledger_guid must be the GUID of the ledger it changes");
  if (p.action === 'create' && p.ledger_guid !== undefined && p.ledger_guid !== null) errors.push('ledger_guid is for alter only: a new ledger has none yet');
  if (!isObject(p.ledger)) return [...errors, 'ledger must be an object'];

  const ledger = /** @type {Record<string, unknown>} */ (p.ledger);
  for (const key of Object.keys(ledger)) if (!LEDGER_FIELDS.includes(key)) errors.push(`ledger.${key} is not a field we can send to Tally`);
  for (const field of LEDGER_FIELDS) {
    if (!(field in ledger)) continue;
    const problem = fieldProblem(field, ledger[field]);
    if (problem) errors.push(`ledger.${field} ${problem}`);
  }
  if (p.action === 'create') {
    for (const field of NAME_FIELDS) if (!(field in ledger)) errors.push(`ledger.${field} is needed for a new ledger`);
  }
  if (p.action === 'alter' && !Object.keys(ledger).some((key) => LEDGER_FIELDS.includes(key))) errors.push('ledger must name at least one field to change');
  if (typeof ledger.gstin === 'string' && typeof ledger.pan === 'string' && !gstinProblem(ledger.gstin) && panOfGstin(ledger.gstin) !== ledger.pan) {
    errors.push(`ledger.gstin carries the PAN ${panOfGstin(ledger.gstin)}, not ledger.pan ${ledger.pan}`);
  }
  return errors;
}
