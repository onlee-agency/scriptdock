/**
 * The words the list shows about a snippet: the line under its title, the
 * switch's name, where it runs, its badge and when it changed.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * Whether a snippet's switch is locked in the list. A snippet with an
 * error or one that changed outside ScriptDock is fixed or approved in the
 * editor; one that needs PHP rights the viewer lacks cannot be switched on.
 *
 * @param {Object} item Snippet row.
 * @return {string} Why: error, review, rights, or '' when it is free.
 */
export function lockReason( item ) {
	if ( item.error ) {
		return 'error';
	}
	if ( ! item.trusted ) {
		return 'review';
	}
	if ( ! item.can_activate && ! item.active ) {
		return 'rights';
	}
	return '';
}

/**
 * The line under a snippet's title. The most useful fact wins: an error, a
 * change to review, a lock, then the description.
 *
 * @param {Object} item Snippet row.
 * @return {Object} kind (error, review, locked, notes, shortcode) and text.
 */
export function subline( item ) {
	if ( item.error ) {
		const line = item.error.line;
		let text;
		if ( item.error.fatal ) {
			text = line
				? sprintf(
						/* translators: %d: line number. */
						__(
							'Switched off after a fatal error on line %d',
							'scriptdock'
						),
						line
					)
				: __( 'Switched off after a fatal error', 'scriptdock' );
		} else {
			text = line
				? sprintf(
						/* translators: %d: line number. */
						__( 'Threw an error on line %d', 'scriptdock' ),
						line
					)
				: __( 'Threw an error', 'scriptdock' );
		}
		return { kind: 'error', text };
	}
	if ( ! item.trusted ) {
		return {
			kind: 'review',
			text:
				item.review && item.review.reason === 'import'
					? __(
							'Imported · loads code from an unknown domain · paused',
							'scriptdock'
						)
					: __( 'Changed outside ScriptDock · paused', 'scriptdock' ),
		};
	}
	if ( ! item.can_activate && ! item.active ) {
		return {
			kind: 'locked',
			text: __(
				'Only an administrator who can edit PHP can switch it on',
				'scriptdock'
			),
		};
	}
	if ( ! item.notes && item.shortcode ) {
		return { kind: 'shortcode', text: item.shortcode };
	}
	return { kind: 'notes', text: item.notes };
}

/**
 * The switch's accessible name: the snippet, and why it is locked when it
 * is.
 *
 * @param {Object} item Snippet row.
 * @return {string} Name.
 */
export function switchLabel( item ) {
	switch ( lockReason( item ) ) {
		case 'error':
			return sprintf(
				/* translators: %s: snippet title. */
				__(
					'%s, locked after an error. Opens the editor.',
					'scriptdock'
				),
				item.title
			);
		case 'review':
			return sprintf(
				/* translators: %s: snippet title. */
				__( '%s, paused for review. Opens the editor.', 'scriptdock' ),
				item.title
			);
		case 'rights':
			return sprintf(
				/* translators: %s: snippet title. */
				__(
					'%s, locked: only an administrator who can edit PHP can switch it on',
					'scriptdock'
				),
				item.title
			);
	}
	return sprintf(
		/* translators: %s: snippet title. */
		__( '%s on or off', 'scriptdock' ),
		item.title
	);
}

/**
 * Where it runs, as the list's two lines: the placement, then the pages.
 *
 * @param {Object} item Snippet row.
 * @return {string[]} The two lines.
 */
export function whereLines( item ) {
	return [
		item.placement.short,
		( item.scope && item.scope.text ) || __( 'Entire site', 'scriptdock' ),
	];
}

/**
 * The first page a snippet was picked for, when it runs on chosen pages:
 * what "See it on …" opens.
 *
 * @param {Object} item Snippet row.
 * @return {Object|null} id, kind and title, or null.
 */
export function firstPage( item ) {
	const scope = item.scope;
	if ( ! scope || scope.mode !== 'pick' || ! scope.items.length ) {
		return null;
	}
	return scope.items[ 0 ];
}

/**
 * The one badge the list shows: an error, then needs review, then test
 * mode, then a schedule that has not started or has ended. Targeting and
 * loading details are left to the Where column and the editor.
 *
 * @param {Object} item Snippet row.
 * @return {Object|null} key, label, detail and tone, or null.
 */
export function listBadge( item ) {
	const tones = {
		error: 'outline-danger',
		review: 'danger',
		test_mode: 'info',
		scheduled: 'muted',
		expired: 'warning',
	};
	const badge = item.badges.find( ( entry ) => tones[ entry.key ] );
	return badge ? { ...badge, tone: tones[ badge.key ] } : null;
}

/**
 * When it changed, the way the list says it: "Just now", "5 min ago",
 * "2 hours ago", "Yesterday", "3 days ago", "2 weeks ago".
 *
 * @param {string} gmt ISO date (UTC).
 * @param {number} now Current time in milliseconds.
 * @return {string} Text.
 */
export function ago( gmt, now = Date.now() ) {
	const then = Date.parse( gmt );
	if ( ! then ) {
		return '';
	}
	const minutes = Math.max( 0, Math.floor( ( now - then ) / 60000 ) );
	if ( minutes < 1 ) {
		return __( 'Just now', 'scriptdock' );
	}
	if ( minutes < 60 ) {
		/* translators: %d: number of minutes. */
		return sprintf( __( '%d min ago', 'scriptdock' ), minutes );
	}
	if ( minutes < 1440 ) {
		const hours = Math.round( minutes / 60 );
		return sprintf(
			/* translators: %d: number of hours. */
			_n( '%d hour ago', '%d hours ago', hours, 'scriptdock' ),
			hours
		);
	}
	const days = Math.round( minutes / 1440 );
	if ( days === 1 ) {
		return __( 'Yesterday', 'scriptdock' );
	}
	if ( days < 14 ) {
		/* translators: %d: number of days. */
		return sprintf( __( '%d days ago', 'scriptdock' ), days );
	}
	const weeks = Math.round( days / 7 );
	/* translators: %d: number of weeks. */
	return sprintf( __( '%d weeks ago', 'scriptdock' ), weeks );
}
