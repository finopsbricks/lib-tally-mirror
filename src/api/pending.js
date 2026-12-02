// @ts-check
// Pending vouchers in the mirror's voucher reads (tally-sync decision 0013). A line writes a
// voucher; once a person approves it, it is the record for every line, though Tally hasn't got it
// yet. Each mirror keeps its pending vouchers its own way (the cloud in Postgres, the agent in
// its outbox) and hands them to the handlers in the request; here they become vouchers like
// Tally's, with `sync_state`, merged into the list in date order.
//
// Tally's copy wins: a pending voucher the agent has posted names its Tally GUID, and once the
// mirror holds that GUID only Tally's copy is shown.

import { placeholders } from '../web/query.js';

/** @typedef {import('../vouchers/proposal.js').VoucherProposal} VoucherProposal */
/** @typedef {import('../web/model.js').Voucher} Voucher */
/** @typedef {import('../web/query.js').MirrorDb} MirrorDb */

/**
 * A pending voucher as a mirror gives it to the handlers.
 * @typedef {Object} PendingVoucher
 * @property {string} id - the mirror's own id for it
 * @property {string} remote_id - our key on it in Tally
 * @property {'pending'|'synced'} sync_state - only these two are the record; failed, rejected and withdrawn ones are left out
 * @property {string|null} tally_guid - set once the agent has posted it
 * @property {VoucherProposal} voucher
 */

/**
 * A voucher in the list: Tally's, or a pending one in the same shape.
 * @typedef {Voucher & {sync_state: 'pending'|'synced', remote_id?: string|null, pending_voucher?: string|null, cost_centre?: string|null}} RecordVoucher
 */

/**
 * A pending voucher in the shape of one of Tally's. It has no GUID, number or alter id until
 * Tally gives them.
 * @param {PendingVoucher} pending
 * @returns {RecordVoucher}
 */
export function pendingAsVoucher({ id, remote_id, sync_state, voucher }) {
  const invoice = (voucher.entry_mode ?? (voucher.party_ledger ? 'accounting_invoice' : 'as_voucher')) === 'accounting_invoice';
  return {
    guid: /** @type {any} */ (null),
    alter_id: null,
    date: voucher.date,
    voucher_type: voucher.voucher_type,
    voucher_number: voucher.voucher_number ?? null,
    reference_number: voucher.reference_number ?? null,
    reference_date: voucher.reference_date ?? null,
    narration: voucher.narration ?? null,
    party_ledger: voucher.party_ledger ?? null,
    party_gstin: null,
    place_of_supply: voucher.place_of_supply ?? null,
    is_invoice: invoice,
    is_accounting_voucher: true,
    is_inventory_voucher: false,
    is_order_voucher: false,
    ledger_entries: voucher.ledger_entries.map((entry) => ({
      ledger: entry.ledger,
      amount_paise: entry.amount_paise,
      amount_forex_paise: null,
      currency: null,
      is_deemed_positive: invoice ? entry.ledger !== voucher.party_ledger : entry.amount_paise < 0,
      is_party_ledger: entry.ledger === voucher.party_ledger,
      bill_allocations: (entry.bill_allocations ?? []).map((b) => ({ name: b.name, bill_type: b.bill_type, amount_paise: b.amount_paise, due_date: null })),
      bank_allocations: [],
      cost_centre_allocations: (entry.cost_centre_allocations ?? []).map((c) => ({ category: c.category ?? null, cost_centre: c.cost_centre, amount_paise: c.amount_paise })),
    })),
    sync_state,
    remote_id,
    pending_voucher: id,
    cost_centre: voucher.cost_centre ?? null,
  };
}

/**
 * The pending vouchers that are the record and not yet in the mirror, filtered as the list is,
 * oldest date first.
 * @param {MirrorDb} db
 * @param {PendingVoucher[]} pending
 * @param {{date_from?: string, date_to?: string, voucher_type?: string, ledger?: string}} filters
 * @returns {Promise<PendingVoucher[]>}
 */
export async function pendingToShow(db, pending, { date_from, date_to, voucher_type, ledger }) {
  const posted = pending.map((p) => p.tally_guid).filter((g) => typeof g === 'string' && g !== '');
  const held = new Set(posted.length ? (await db.query(`SELECT guid FROM trn_voucher WHERE guid IN (${placeholders(posted)})`, posted)).map((r) => String(r.guid)) : []);
  return pending
    .filter((p) => (p.sync_state === 'pending' || p.sync_state === 'synced') && !(p.tally_guid && held.has(p.tally_guid)))
    .filter(({ voucher: v }) => (!date_from || v.date >= date_from) && (!date_to || v.date <= date_to) && (!voucher_type || v.voucher_type === voucher_type) && (!ledger || v.ledger_entries.some((e) => e.ledger === ledger)))
    .sort((a, b) => (a.voucher.date < b.voucher.date ? -1 : a.voucher.date > b.voucher.date ? 1 : 0));
}

/**
 * One page of Tally's vouchers and the pending ones merged in date order, a pending voucher after
 * Tally's of the same day.
 * @param {Object} options
 * @param {PendingVoucher[]} options.shown - from pendingToShow
 * @param {(date_to: string) => Promise<number>} options.countUpTo - how many of Tally's vouchers the filters keep, dated up to a day
 * @param {(offset: number, limit: number) => Promise<Voucher[]>} options.readTally - Tally's vouchers, filtered, from an offset
 * @param {number} options.tally_total
 * @param {number} options.page
 * @param {number} options.limit
 * @returns {Promise<{vouchers: RecordVoucher[], total: number}>}
 */
export async function mergedPage({ shown, countUpTo, readTally, tally_total, page, limit }) {
  /** @type {number[]} */
  const positions = [];
  for (const [i, p] of shown.entries()) positions.push((await countUpTo(p.voucher.date)) + i);
  const start = (page - 1) * limit;
  const end = start + limit;
  const before = positions.filter((pos) => pos < start).length;
  const here = shown.map((p, i) => ({ p, at: positions[i] - start })).filter(({ at }) => at >= 0 && at < limit);
  const tally = await readTally(start - before, Math.max(0, Math.min(limit, tally_total + shown.length - start) - here.length));
  /** @type {RecordVoucher[]} */
  const vouchers = tally.map((v) => ({ ...v, sync_state: 'synced' }));
  for (const { p, at } of here) vouchers.splice(at, 0, pendingAsVoucher(p));
  return { vouchers, total: tally_total + shown.length };
}
