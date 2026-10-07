/**
 * The Addon Modules screen's REST calls.
 */
import apiFetch from '@wordpress/api-fetch';

export { errorMessage } from '../snippets/api';

export const switchModule = ( module, on ) =>
	apiFetch( {
		path: '/scriptdock/v1/settings/modules',
		method: 'POST',
		data: { module, on },
	} );
