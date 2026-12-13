// @ts-check
// The checks on a pending ledger against a company's mirror: its group exists; a new ledger's
// name (or an alter's new name) isn't another ledger's; an alter's ledger exists and still has
// the values it had when the change was proposed (`before`); its GSTIN carries its PAN. The
// cloud runs them when a line writes a ledger and when a person approves it; the agent runs them
// again before it sends it.

import { LEDGER_FIELDS, gstinProblem, panOfGstin } from './proposal.js';

/** @typedef {import('./proposal.js').LedgerProposal} LedgerProposal */
/** @typedef {import('./proposal.js').LedgerFields} LedgerFields */
/** @typedef {import('../web/query.js').MirrorDb} MirrorDb */
/** @typedef {import('../vouchers/checks.js').Problem} Problem */

/**
 * A ledger as the mirror has it, in a proposal's fields.
 * @typedef {Object} MirrorLedger
 * @property {string} guid
 * @property {LedgerFields} fields
 */

/**
 * What the checks need from a company's mirror.
 * @typedef {Object} LedgerMasters
 * @property {Set<string>} groups - by name
 * @property {Map<string, MirrorLedger>} ledgers - by GUID
 */

const BOOLEAN_FIELDS = new Set(['is_bill_wise', 'is_cost_centres_on']);

/**
 * A mirror row's value in a proposal's terms: booleans as booleans, empty text as null.
 * @param {string} field
 * @param {unknown} value
 */
function fromMirror(field, value) {
  if (value === null || value === undefined || value === '') return null;
  if (BOOLEAN_FIELDS.has(field)) return Boolean(Number(value));
  return String(value);
}

/** Tally's names don't tell case apart: "ACME" is "Acme". @param {string} name */
const nameKey = (name) => name.trim().toLowerCase();

/**
 * Reads the groups and ledgers the checks need from a company's mirror, either database.
 * @param {MirrorDb} db
 * @returns {Promise<LedgerMasters>}
 */
export async function readLedgerMasters(db) {
  const [groups, ledgers] = await Promise.all([
    db.query('SELECT name FROM mst_group'),
    db.query(`SELECT guid, ${LEDGER_FIELDS.join(', ')} FROM mst_ledger`),
  ]);
  return {
    groups: new Set(groups.map((r) => String(r.name))),
    ledgers: new Map(
      ledgers.map((r) => [
        String(r.guid),
        { guid: String(r.guid), fields: /** @type {LedgerFields} */ (Object.fromEntries(LEDGER_FIELDS.map((f) => [f, fromMirror(f, r[f])]))) },
      ]),
    ),
  };
}

/**
 * For an alter: the fields it changes as the mirror has them now; null when the mirror hasn't the ledger.
 * @param {LedgerProposal} proposal
 * @param {LedgerMasters} masters
 * @returns {LedgerFields|null}
 */
export function ledgerBefore(proposal, masters) {
  const current = proposal.ledger_guid ? masters.ledgers.get(proposal.ledger_guid) : undefined;
  if (!current) return null;
  return /** @type {LedgerFields} */ (Object.fromEntries(Object.keys(proposal.ledger).map((f) => [f, /** @type {any} */ (current.fields)[f] ?? null])));
}

/**
 * Every check. No problems means it can go ahead.
 * @param {LedgerProposal} proposal
 * @param {LedgerMasters|null} masters - null when the company's mirror has no sync yet
 * @param {LedgerFields|null} [before] - for an alter: the values the change was proposed against
 * @returns {Problem[]}
 */
export function checkLedger(proposal, masters, before = null) {
  if (!masters) return [{ code: 'MIRROR_NOT_READY', message: "This company's mirror has no sync yet, so nothing can be checked against it" }];
  /** @type {Problem[]} */
  const problems = [];
  const { ledger } = proposal;
  const current = proposal.action === 'alter' && proposal.ledger_guid ? masters.ledgers.get(proposal.ledger_guid) : undefined;
  if (proposal.action === 'alter' && !current) {
    return [{ code: 'LEDGER_MISSING', message: `No ledger in Tally has the GUID ${proposal.ledger_guid}` }];
  }

  if (ledger.parent !== undefined && !masters.groups.has(ledger.parent)) problems.push({ code: 'GROUP_MISSING', message: `Group "${ledger.parent}" is not in Tally` });

  if (ledger.name !== undefined) {
    const taken = [...masters.ledgers.values()].find((l) => l.guid !== current?.guid && l.fields.name && nameKey(l.fields.name) === nameKey(/** @type {string} */ (ledger.name)));
    if (taken) problems.push({ code: 'LEDGER_NAME_TAKEN', message: `Tally has a ledger named "${taken.fields.name}" already` });
  }

  if (current && before) {
    const moved = Object.keys(before).filter((f) => /** @type {any} */ (before)[f] !== (/** @type {any} */ (current.fields)[f] ?? null));
    if (moved.length) {
      problems.push({
        code: 'CHANGED_IN_TALLY',
        message: `Tally's ledger "${current.fields.name}" changed since this was proposed: ${moved.map((f) => `${f} was ${JSON.stringify(/** @type {any} */ (before)[f])}, is ${JSON.stringify(/** @type {any} */ (current.fields)[f] ?? null)}`).join('; ')}`,
      });
    }
  }

  // The GSTIN against the PAN the ledger will have: the proposal's, else the mirror's.
  const gstin = ledger.gstin !== undefined ? ledger.gstin : current?.fields.gstin;
  const pan = ledger.pan !== undefined ? ledger.pan : current?.fields.pan;
  if (gstin && pan && !gstinProblem(gstin) && panOfGstin(gstin) !== pan) {
    problems.push({ code: 'GSTIN_PAN_MISMATCH', message: `The GSTIN ${gstin} carries the PAN ${panOfGstin(gstin)}, but the ledger's PAN is ${pan}` });
  }
  return problems;
}
