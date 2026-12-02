/**
 * A time limit on ScriptDock's saves. When the site stops answering (a
 * dropped connection, a stuck server), a save would otherwise spin until the
 * browser gives up, which can take minutes. Past the limit the request is
 * stopped and fails with a message that says what happened, so the screen
 * shows an error with Retry and a switch goes back to where it was.
 *
 * Only ScriptDock's own requests that change something are limited; reads,
 * and every request WordPress itself makes, are left alone.
 */
import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';

export const SAVE_LIMIT = 30000;

// Requests that can take a while on a big site: imports, bulk actions,
// exports, emptying the trash and sending email.
export const LONG_LIMIT = 120000;
const LONG =
	/scriptdock\/v1\/(tools\/(preview|import|migrate)|settings\/test-email|onboarding\/email-link|snippets\/(bulk|export|trash))/;

/**
 * How long a request may take, in milliseconds, or 0 for no limit.
 *
 * @param {Object} options apiFetch options.
 * @return {number} The limit.
 */
export function timeLimit( options ) {
	const method = ( options.method || 'GET' ).toUpperCase();
	const where = options.path || options.url || '';
	if ( method === 'GET' || ! where.includes( 'scriptdock/v1' ) ) {
		return 0;
	}
	return LONG.test( where ) ? LONG_LIMIT : SAVE_LIMIT;
}

/**
 * The error a request that ran out of time fails with.
 *
 * @return {Object} Error, shaped like apiFetch's.
 */
export function timeoutError() {
	return {
		code: 'scriptdock_timeout',
		message: __(
			'The site took too long to answer, so ScriptDock stopped waiting. The change may not have been saved: reload the page to check, then try again.',
			'scriptdock'
		),
	};
}

/**
 * apiFetch middleware that stops a request once it runs out of time. A
 * request the caller cancels itself still fails with its own AbortError.
 *
 * @param {Object}   options apiFetch options.
 * @param {Function} next    The next middleware.
 * @return {Promise} The response.
 */
export function withTimeLimit( options, next ) {
	const limit = timeLimit( options );
	if ( ! limit || typeof window.AbortController === 'undefined' ) {
		return next( options );
	}
	const controller = new window.AbortController();
	const outer = options.signal;
	const cancel = () => controller.abort();
	if ( outer ) {
		if ( outer.aborted ) {
			controller.abort();
		} else {
			outer.addEventListener( 'abort', cancel );
		}
	}
	let timedOut = false;
	const timer = window.setTimeout( () => {
		timedOut = true;
		controller.abort();
	}, limit );
	const done = () => {
		window.clearTimeout( timer );
		if ( outer ) {
			outer.removeEventListener( 'abort', cancel );
		}
	};
	return next( { ...options, signal: controller.signal } ).then(
		( response ) => {
			done();
			return response;
		},
		( error ) => {
			done();
			throw timedOut ? timeoutError() : error;
		}
	);
}

// Every screen's bundle has its own copy of this file but they share
// WordPress's apiFetch, so the middleware is added once per page.
if ( typeof window !== 'undefined' && ! window.scriptdockTimeLimit ) {
	window.scriptdockTimeLimit = true;
	apiFetch.use( withTimeLimit );
}
