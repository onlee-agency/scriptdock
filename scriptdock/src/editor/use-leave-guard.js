/**
 * Keeps unsaved changes from being lost, whichever way someone leaves:
 *
 * - links on the page (the top bar, WordPress's menu, the back button in
 *   the editor bar) ask first in the app's own dialog;
 * - the command palette asks the same way, through its `sd:navigate` event;
 * - the browser's Back button asks the same way too: while there are
 *   changes, an extra history entry sits on top, so Back lands on it and
 *   the dialog opens instead of the page changing;
 * - closing or reloading the tab falls to the browser's own prompt, the
 *   only one a browser allows there.
 */
import { useEffect, useRef } from '@wordpress/element';

// What the guard's own history entry carries.
const MARK = 'sdLeaveGuard';

// What onAttempt receives for the Back button.
export const BACK = 'back';

/**
 * Whether a click on a link would leave the page in this tab.
 *
 * @param {MouseEvent} event Click.
 * @return {HTMLAnchorElement|null} The link, when it leaves.
 */
function leavingLink( event ) {
	if (
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.ctrlKey ||
		event.shiftKey ||
		event.altKey
	) {
		return null;
	}
	const link = event.target.closest && event.target.closest( 'a[href]' );
	if ( ! link || link.hasAttribute( 'download' ) ) {
		return null;
	}
	if ( link.target && link.target !== '_self' ) {
		return null;
	}
	const href = link.getAttribute( 'href' ) || '';
	if (
		! href ||
		href.startsWith( '#' ) ||
		/^(javascript|mailto|tel):/i.test( href )
	) {
		return null;
	}
	return link;
}

/**
 * @param {boolean}  dirty     Whether there are unsaved changes.
 * @param {Function} onAttempt Called with a URL someone tried to open, or
 *                             BACK for the browser's Back button.
 * @return {Object} leave( url ) goes without asking (BACK goes back);
 *                  allow() stops asking (after a save that navigates).
 */
export default function useLeaveGuard( dirty, onAttempt ) {
	const state = useRef( {
		dirty,
		leaving: false,
		onAttempt,
		pushed: false,
	} );
	state.current.dirty = dirty;
	state.current.onAttempt = onAttempt;

	// While there are changes, keep a history entry of our own on top.
	useEffect( () => {
		if ( dirty && ! state.current.pushed ) {
			window.history.pushState(
				{ ...( window.history.state || {} ), [ MARK ]: true },
				''
			);
			state.current.pushed = true;
		}
	}, [ dirty ] );

	useEffect( () => {
		const beforeUnload = ( event ) => {
			if ( state.current.dirty && ! state.current.leaving ) {
				event.preventDefault();
				// Older browsers need a return value to ask.
				event.returnValue = '';
			}
		};
		const click = ( event ) => {
			if ( ! state.current.dirty || state.current.leaving ) {
				return;
			}
			const link = leavingLink( event );
			if ( link ) {
				event.preventDefault();
				state.current.onAttempt( link.href );
			}
		};
		const navigate = ( event ) => {
			if ( state.current.dirty && ! state.current.leaving ) {
				event.preventDefault();
				state.current.onAttempt( event.detail.url );
			}
		};
		const popState = () => {
			if ( ! state.current.pushed || state.current.leaving ) {
				return;
			}
			// Back left our entry.
			state.current.pushed = false;
			if ( state.current.dirty ) {
				// Put it back and ask.
				window.history.pushState(
					{ ...( window.history.state || {} ), [ MARK ]: true },
					''
				);
				state.current.pushed = true;
				state.current.onAttempt( BACK );
			} else {
				// Saved since: the entry is spare, so finish going back.
				window.history.back();
			}
		};
		window.addEventListener( 'beforeunload', beforeUnload );
		window.addEventListener( 'sd:navigate', navigate );
		window.addEventListener( 'popstate', popState );
		// Capture, so the question comes before anything the link does.
		document.addEventListener( 'click', click, true );
		return () => {
			window.removeEventListener( 'beforeunload', beforeUnload );
			window.removeEventListener( 'sd:navigate', navigate );
			window.removeEventListener( 'popstate', popState );
			document.removeEventListener( 'click', click, true );
		};
	}, [] );

	return {
		leave( url ) {
			state.current.leaving = true;
			if ( url === BACK ) {
				// Past our own entry, then one more.
				window.history.go( state.current.pushed ? -2 : -1 );
				return;
			}
			window.location.assign( url );
		},
		allow() {
			state.current.leaving = true;
		},
	};
}
