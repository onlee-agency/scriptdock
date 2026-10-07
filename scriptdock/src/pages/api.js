/**
 * The Pages screen's calls to the scriptdock/v1 REST API.
 */
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { __ } from '@wordpress/i18n';

const BASE = '/scriptdock/v1';

/**
 * The content list for a tab.
 *
 * @param {Object} query tab, search, only.
 * @return {Promise} { tab, tabs, items, total, withCode }.
 */
export const fetchList = ( query ) =>
	apiFetch( { path: addQueryArgs( `${ BASE }/pages`, query ) } );

/**
 * One page's plan.
 *
 * @param {Object} item kind and id.
 * @return {Promise} Plan.
 */
export const fetchPlan = ( item ) =>
	apiFetch( { path: `${ BASE }/pages/${ item.kind }/${ item.id }` } );

/**
 * Saves the page's code and snippets used only on it.
 *
 * @param {Object} item     kind and id.
 * @param {Object} page     The four slots and the position, or null.
 * @param {Object} snippets Snippet ID => code.
 * @return {Promise} { plan, notices }.
 */
export const savePlan = ( item, page, snippets ) =>
	apiFetch( {
		path: `${ BASE }/pages/${ item.kind }/${ item.id }`,
		method: 'POST',
		data: { page, snippets },
	} );

/**
 * Switches a site-wide snippet off on the page, or back on.
 *
 * @param {Object}  item    kind and id.
 * @param {number}  snippet Snippet ID.
 * @param {boolean} off     Off on this page.
 * @return {Promise} { plan }.
 */
export const turnSnippet = ( item, snippet, off ) =>
	apiFetch( {
		path: `${ BASE }/pages/${ item.kind }/${ item.id }/snippets/${ snippet }`,
		method: 'POST',
		data: { off },
	} );

/**
 * Keeps unsaved code for "Test as me".
 *
 * @param {Object} item kind and id.
 * @param {Object} page The four slots and the position.
 * @return {Promise} { url }.
 */
export const preview = ( item, page ) =>
	apiFetch( {
		path: `${ BASE }/pages/${ item.kind }/${ item.id }/preview`,
		method: 'POST',
		data: { page },
	} );

/**
 * Checks PHP on the server.
 *
 * @param {string} code Code.
 * @return {Promise<Object|null>} { line, message } or null.
 */
export const lintPhp = ( code ) =>
	apiFetch( {
		path: `${ BASE }/snippets/lint`,
		method: 'POST',
		data: { code, type: 'php' },
	} )
		.then( ( response ) => response.error || null )
		.catch( () => null );

/**
 * A readable message for a failed call.
 *
 * @param {Object} error Error from apiFetch.
 * @return {string} Message.
 */
export function errorMessage( error ) {
	if ( error && error.message ) {
		return error.message;
	}
	return __(
		'Something went wrong. Check your connection and try again.',
		'scriptdock'
	);
}
