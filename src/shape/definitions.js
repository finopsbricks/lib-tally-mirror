// @ts-check
// The table definitions (definitions.yaml): which Tally collections tally-sync's pull exports, and
// how each column is read and typed. The YAML is the one source of the mirror's tables. The pull
// reads it whole with loadDefinitions; everything else takes MIRROR_TABLES (tables.js), the
// columns and types generated from it, because Next's bundler rewrites the
// `new URL(..., import.meta.url)` that finds the YAML.

import fs from 'node:fs';
import yaml from 'js-yaml';

const DEFINITIONS_FILE = new URL('./definitions.yaml', import.meta.url);

/**
 * @typedef {'text'|'logical'|'date'|'number'|'integer'|'amount'|'quantity'|'rate'} FieldType
 */

/**
 * @typedef {Object} FieldDefinition
 * @property {string} name - column name; an amount's column is <name>_paise (columnName)
 * @property {string} [field] - Tally field name, or a full TDL expression
 * @property {'line'} [from] - not asked of Tally: 'line' is the row's ledger line within its
 *   voucher (1, 2, …), read from the answer's shape by the pull
 * @property {FieldType} type
 */

/**
 * @typedef {Object} TableDefinition
 * @property {string} name - table name, e.g. mst_ledger
 * @property {string} collection - Tally collection, dotted for sub-collections (Voucher.AllLedgerEntries)
 * @property {string} [nature] - Primary or Derived
 * @property {string[]} [fetch]
 * @property {string[]} [filters] - TDL filter expressions
 * @property {FieldDefinition[]} fields
 */

/**
 * @typedef {Object} Definitions
 * @property {TableDefinition[]} master
 * @property {TableDefinition[]} transaction
 */

/**
 * Loads the table definitions shipped with the package.
 * @returns {Definitions}
 */
export function loadDefinitions() {
  const parsed = /** @type {Definitions} */ (yaml.load(fs.readFileSync(DEFINITIONS_FILE, 'utf8')));
  return { master: parsed.master, transaction: parsed.transaction };
}
