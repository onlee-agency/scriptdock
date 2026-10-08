/**
 * The Header & Footer screen's REST calls.
 */
import apiFetch from '@wordpress/api-fetch';

export { errorMessage } from '../snippets/api';

const BASE = '/scriptdock/v1/global';

export const fetchGlobal = () => apiFetch( { path: BASE } );

export const saveGlobal = ( data ) =>
	apiFetch( { path: BASE, method: 'POST', data } );

/**
 * Restores the code an import replaced, or hides the notice about it.
 *
 * @param {number} index  Version, 0 for the newest.
 * @param {string} action restore or dismiss.
 * @return {Promise} { item, notice }.
 */
export const revision = ( index, action ) =>
	apiFetch( {
		path: `${ BASE }/revisions/${ index }`,
		method: 'POST',
		data: { action },
	} );
