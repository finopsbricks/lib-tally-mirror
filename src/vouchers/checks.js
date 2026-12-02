// @ts-check
// The checks on a pending voucher against a company's mirror: it balances, its allocations add
// up to their lines, every ledger, voucher type, cost centre and cost category it names exists,
// and its date is inside the company's books. The cloud runs them when a line writes a voucher
// and when a person approves it; the agent runs them again before it posts it.

/** @typedef {import('./proposal.js').VoucherProposal} VoucherProposal */
/** @typedef {import('../web/query.js').MirrorDb} MirrorDb */

/**
 * @typedef {Object} Problem
 * @property {string} code - SCREAMING_SNAKE, e.g. LEDGER_MISSING
 * @property {string} message
 */

/**
 * @typedef {Object} LedgerDetails
 * @property {boolean|null} cost_centres_on
 * @property {string|null} gstin
 * @property {string|null} gst_registration_type
 * @property {string|null} state
 * @property {string|null} country
 */

/**
 * What the checks need from a company's mirror.
 * @typedef {Object} MirrorMasters
 * @property {string|null} books_from - ISO
 * @property {string|null} synced_at
 * @property {Set<string>} ledgers
 * @property {Set<string>} voucher_types
 * @property {Map<string, string|null>} cost_centres - name → the cost category it sits in
 * @property {Set<string>} cost_categories
 * @property {Map<string, LedgerDetails>} [ledger_details]
 */

/** Tally's own cost category: built in, so a mirror may not list it. */
export const PRIMARY_COST_CATEGORY = 'Primary Cost Category';

/** @param {unknown} value */
const textOrNull = (value) => (value === null || value === undefined || value === '' ? null : String(value));

/** @param {unknown} value */
const isoOrNull = (value) => (value === null || value === undefined || value === '' ? null : value instanceof Date ? value.toISOString() : String(value));

/**
 * Reads the masters the checks need from a company's mirror, either database.
 * @param {MirrorDb} db
 * @returns {Promise<MirrorMasters>}
 */
export async function readMasters(db) {
  const [company, ledgers, types, centres, categories] = await Promise.all([
    db.get('SELECT books_from, synced_at FROM company'),
    db.query('SELECT name, is_cost_centres_on, gstin, gst_registration_type, mailing_state, mailing_country FROM mst_ledger'),
    db.query('SELECT name FROM mst_vouchertype'),
    db.query('SELECT name, category FROM mst_cost_centre'),
    db.query('SELECT name FROM mst_cost_category'),
  ]);
  const books_from = isoOrNull(company?.books_from);
  return {
    books_from: books_from ? books_from.slice(0, 10) : null,
    synced_at: isoOrNull(company?.synced_at),
    ledgers: new Set(ledgers.map((r) => String(r.name))),
    ledger_details: new Map(
      ledgers.map((r) => [
        String(r.name),
        {
          cost_centres_on: r.is_cost_centres_on === null || r.is_cost_centres_on === undefined ? null : Boolean(Number(r.is_cost_centres_on)),
          gstin: textOrNull(r.gstin),
          gst_registration_type: textOrNull(r.gst_registration_type),
          state: textOrNull(r.mailing_state),
          country: textOrNull(r.mailing_country),
        },
      ]),
    ),
    voucher_types: new Set(types.map((r) => String(r.name))),
    cost_centres: new Map(centres.map((r) => [String(r.name), textOrNull(r.category)])),
    cost_categories: new Set(categories.map((r) => String(r.name))),
  };
}

/**
 * The cost category an allocation goes under: the one it names, else the one its cost centre
 * sits in, else Tally's primary category.
 * @param {{cost_centre: string, category?: string|null}} allocation
 * @param {MirrorMasters} masters
 * @returns {string}
 */
export const categoryOf = (allocation, masters) => allocation.category ?? masters.cost_centres.get(allocation.cost_centre) ?? PRIMARY_COST_CATEGORY;

/** @param {number} paise */
const rupees = (paise) => (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** @param {{amount_paise: number}[]} rows */
const total = (rows) => rows.reduce((sum, row) => sum + row.amount_paise, 0);

/**
 * The checks on a voucher that need nothing but the voucher itself.
 * @param {VoucherProposal} voucher
 * @returns {Problem[]}
 */
export function checkVoucherItself(voucher) {
  /** @type {Problem[]} */
  const problems = [];
  const difference = total(voucher.ledger_entries);
  if (difference !== 0) {
    const debits = -total(voucher.ledger_entries.filter((e) => e.amount_paise < 0));
    const credits = total(voucher.ledger_entries.filter((e) => e.amount_paise > 0));
    problems.push({ code: 'UNBALANCED', message: `Debits (${rupees(debits)}) and credits (${rupees(credits)}) differ by ${rupees(Math.abs(difference))}` });
  }
  if (voucher.party_ledger && !voucher.ledger_entries.some((e) => e.ledger === voucher.party_ledger)) {
    problems.push({ code: 'PARTY_NOT_ON_A_LINE', message: `The party ledger "${voucher.party_ledger}" is not on any line` });
  }
  voucher.ledger_entries.forEach((entry, i) => {
    const line = `Line ${i + 1} (${entry.ledger})`;
    for (const [list, what] of /** @type {const} */ ([
      [entry.bill_allocations, 'bill'],
      [entry.cost_centre_allocations, 'cost centre'],
    ])) {
      if (!list?.length) continue;
      if (total(list) !== entry.amount_paise) {
        problems.push({ code: 'ALLOCATIONS_DONT_ADD_UP', message: `${line}: its ${what} allocations total ${rupees(total(list))}, the line is ${rupees(entry.amount_paise)}` });
      }
      if (list.some((a) => Math.sign(a.amount_paise) !== Math.sign(entry.amount_paise))) {
        problems.push({ code: 'ALLOCATIONS_DONT_ADD_UP', message: `${line}: a ${what} allocation is on the other side from its line` });
      }
    }
  });
  return problems;
}

/**
 * Every check. No problems means it can go ahead.
 * @param {VoucherProposal} voucher
 * @param {MirrorMasters|null} masters - null when the company's mirror has no sync yet
 * @returns {Problem[]}
 */
export function checkVoucher(voucher, masters) {
  const problems = checkVoucherItself(voucher);
  if (!masters) return [...problems, { code: 'MIRROR_NOT_READY', message: "This company's mirror has no sync yet, so nothing can be checked against it" }];

  if (!masters.voucher_types.has(voucher.voucher_type)) problems.push({ code: 'VOUCHER_TYPE_MISSING', message: `Voucher type "${voucher.voucher_type}" is not in Tally` });
  const ledgers = new Set([...(voucher.party_ledger ? [voucher.party_ledger] : []), ...voucher.ledger_entries.map((e) => e.ledger)]);
  for (const ledger of ledgers) if (!masters.ledgers.has(ledger)) problems.push({ code: 'LEDGER_MISSING', message: `Ledger "${ledger}" is not in Tally` });

  const allocations = voucher.ledger_entries.flatMap((e) => e.cost_centre_allocations ?? []);
  for (const centre of new Set([...(voucher.cost_centre ? [voucher.cost_centre] : []), ...allocations.map((a) => a.cost_centre)])) {
    if (!masters.cost_centres.has(centre)) problems.push({ code: 'COST_CENTRE_MISSING', message: `Cost centre "${centre}" is not in Tally` });
  }
  for (const category of new Set(allocations.map((a) => a.category).filter((c) => c && c !== PRIMARY_COST_CATEGORY))) {
    if (!masters.cost_categories.has(/** @type {string} */ (category))) problems.push({ code: 'COST_CATEGORY_MISSING', message: `Cost category "${category}" is not in Tally` });
  }
  for (const allocation of allocations) {
    const sits_in = masters.cost_centres.get(allocation.cost_centre);
    if (allocation.category && sits_in && allocation.category !== sits_in) {
      problems.push({ code: 'COST_CENTRE_NOT_IN_CATEGORY', message: `Cost centre "${allocation.cost_centre}" is in the category "${sits_in}", not "${allocation.category}"` });
    }
  }

  if (masters.books_from && voucher.date < masters.books_from) {
    problems.push({ code: 'DATE_BEFORE_BOOKS', message: `${voucher.date} is before the company's books begin (${masters.books_from})` });
  }
  return problems;
}
