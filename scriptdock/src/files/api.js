/**
 * The Site files screen's REST calls.
 */
import apiFetch from '@wordpress/api-fetch';

export { errorMessage } from '../snippets/api';

const BASE = '/scriptdock/v1/files';

export const fetchFiles = () => apiFetch( { path: BASE } );

/**
 * Saves one file: its contents and mode (Save file), or its switch.
 *
 * @param {string} key  File key, for example "ads_txt".
 * @param {Object} data { content, mode, on }, each optional.
 * @return {Promise} { item, notice }.
 */
export const saveFile = ( key, data ) =>
	apiFetch( { path: `${ BASE }/${ key }`, method: 'POST', data } );
