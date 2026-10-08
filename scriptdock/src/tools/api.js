/**
 * The Import & Export screen's REST calls.
 */
import apiFetch from '@wordpress/api-fetch';

export { errorMessage, exportSnippets, download } from '../snippets/api';

const BASE = '/scriptdock/v1/tools';

export const fetchTools = () => apiFetch( { path: BASE } );

/**
 * What an import would do, nothing saved.
 *
 * @param {Object} what { json, name } for a file, { source } for another
 *                      plugin, or { sample: true }.
 * @return {Promise} { from, rows, counts, warnings }.
 */
export const preview = ( what ) =>
	apiFetch( { path: `${ BASE }/preview`, method: 'POST', data: what } );

/**
 * Imports, always switched off.
 *
 * @param {Object} what As for preview().
 * @return {Promise} { imported, review, list, notice, warnings }.
 */
export const importSnippets = ( what ) =>
	apiFetch( { path: `${ BASE }/import`, method: 'POST', data: what } );
