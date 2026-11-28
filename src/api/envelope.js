// @ts-check
// The API's answers, as engineering-standards architecture/api has them (response-envelope,
// error-response-format, pagination-pattern), with the FOB house addition the cloud mirror
// already makes: `as_of` beside `data`, saying what the data is as of.
//
//   one:   {data, as_of}
//   list:  {data: [...], as_of, page_context: {count, page, per_page, total, has_more}}
//   error: {error: {code, message}}
//
// Plain objects, not framework responses, so the handlers can move to the shared package and
// each app turns an answer into its own response.

import { isDate } from '../web/period.js';

/**
 * @typedef {Object} ApiAnswer
 * @property {number} status - HTTP status
 * @property {Record<string, unknown>} body - the JSON body
 */

/**
 * What a handler gives back: its data (and a page of a list), or an error.
 * @typedef {{data: unknown, page_context?: PageContext}|{error: {code: string, message: string}, status: number}} HandlerResult
 */

/**
 * @typedef {Object} PageContext
 * @property {number} count - items on this page
 * @property {number} page
 * @property {number} per_page
 * @property {number} total - items on every page
 * @property {boolean} has_more
 */

/** Items per page when a request doesn't say, and the most it may ask for. */
export const DEFAULT_LIMIT = 100;
export const MAX_LIMIT = 500;

/**
 * An error answer.
 * @param {number} status
 * @param {string} code - SCREAMING_SNAKE: NOT_FOUND, VALIDATION_ERROR, MIRROR_NOT_READY, INTERNAL_ERROR
 * @param {string} message
 * @returns {{error: {code: string, message: string}, status: number}}
 */
export const fail = (status, code, message) => ({ error: { code, message }, status });

/**
 * @param {string} what - "Voucher", "Ledger"
 */
export const notFound = (what) => fail(404, 'NOT_FOUND', `${what} not found`);

/** The answer to a path under the API that isn't one of its resources: the same on both mirrors. */
export const unknownResource = () => fail(404, 'NOT_FOUND', 'No such resource');

/** 503 MIRROR_NOT_READY: the company's mirror has no sync yet, in both mirrors' words. */
export const notReady = () => fail(503, 'MIRROR_NOT_READY', "This company's mirror has no sync yet.");

/**
 * A page of a list, with its page_context.
 * @param {unknown[]} items - this page's
 * @param {{page: number, limit: number, total: number}} paging
 * @returns {{data: unknown[], page_context: PageContext}}
 */
export function listOf(items, { page, limit, total }) {
  return { data: items, page_context: { count: items.length, page, per_page: limit, total, has_more: page * limit < total } };
}

/**
 * `page` and `limit` from a request, as the house's parsePagination reads them: page from 1,
 * limit from 1 to MAX_LIMIT; a value that isn't a number takes the default.
 * @param {URLSearchParams} search
 * @returns {{page: number, limit: number}}
 */
export function pagingOf(search) {
  const page = Math.max(1, parseInt(search.get('page') ?? '', 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(search.get('limit') ?? '', 10) || DEFAULT_LIMIT));
  return { page, limit };
}

/**
 * Date parameters, each YYYY-MM-DD or absent, and `<column>_from` on or before `<column>_to`
 * (engineering-standards architecture/api/date-range-filtering).
 * @param {URLSearchParams} search
 * @param {string[]} keys
 * @returns {{dates: Record<string, string>}|{error: ReturnType<typeof fail>}} absent keys are ''
 */
export function datesOf(search, keys) {
  /** @type {Record<string, string>} */
  const dates = {};
  for (const key of keys) {
    const raw = (search.get(key) ?? '').trim();
    if (raw && !isDate(raw)) return { error: fail(400, 'VALIDATION_ERROR', `${key} expects a date in YYYY-MM-DD form`) };
    dates[key] = raw;
  }
  for (const key of keys.filter((k) => k.endsWith('_from'))) {
    const to = key.replace(/_from$/, '_to');
    if (dates[key] && dates[to] && dates[key] > dates[to]) return { error: fail(400, 'VALIDATION_ERROR', `${key} must be on or before ${to}`) };
  }
  return { dates };
}

/**
 * The answer to send: the handler's data with what it is as of, or its error.
 * @param {HandlerResult} result
 * @param {import('../web/model.js').AsOf|null} as_of
 * @returns {ApiAnswer}
 */
export function answerOf(result, as_of) {
  if ('error' in result) return { status: result.status, body: { error: result.error } };
  return { status: 200, body: { data: result.data, as_of, ...(result.page_context ? { page_context: result.page_context } : {}) } };
}
