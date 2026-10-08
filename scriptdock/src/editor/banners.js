/**
 * Banners under the editor bar: paused for review, the last error, linked
 * library parts, unfilled values, test mode, read-only, safe mode and the
 * trash. Each says what happened and offers the next step.
 */
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Banner, Button } from '../components';

/**
 * Paused for review: the code changed outside ScriptDock. Approve and turn
 * on saves what is in the editor and switches it on; Remove the added line
 * takes a single added line out of the draft; Keep paused goes back to the
 * list.
 *
 * @param {Object}   props           Props.
 * @param {Object}   props.item      Saved snippet.
 * @param {boolean}  props.approving Approving now.
 * @param {Function} props.onApprove Approves and switches it on.
 * @param {Function} props.onRemove  Removes the added line (or null).
 * @param {Function} props.onKeep    Keeps it paused and leaves.
 * @return {Element} The banner.
 */
export function ReviewBanner( {
	item,
	approving,
	onApprove,
	onRemove,
	onKeep,
} ) {
	const review = item.review || {};
	const imported = review.reason === 'import';
	let first = __( 'This code changed outside ScriptDock.', 'scriptdock' );
	if ( imported ) {
		first = `${ review.text }.`;
	} else if ( item.modified && item.modified.human ) {
		first = sprintf(
			/* translators: %s: time since, for example "2 hours ago". */
			__( 'This code changed outside ScriptDock %s.', 'scriptdock' ),
			item.modified.human
		);
	}
	const parts = [ first ];
	if (
		! imported &&
		review.line &&
		review.domains &&
		review.domains.length
	) {
		parts.push(
			sprintf(
				/* translators: 1: line number, 2: web address. */
				__(
					'Line %1$d was added and loads a script from %2$s, a domain this snippet did not use before.',
					'scriptdock'
				),
				review.line,
				review.domains[ 0 ]
			)
		);
	} else if ( review.text && ! imported ) {
		parts.push( `${ review.text }.` );
	}
	parts.push(
		item.paused
			? __( 'The snippet is paused until you approve it.', 'scriptdock' )
			: __( 'It stays switched off until you approve it.', 'scriptdock' )
	);
	return (
		<Banner
			tone="warning"
			icon="shield"
			className="sd-banner--review"
			title={ __( 'Paused for review', 'scriptdock' ) }
			actions={
				<>
					{ item.can_edit && (
						<Button
							variant="primary"
							size="compact"
							onClick={ onApprove }
							loading={ approving }
							loadingLabel={ __( 'Approving…', 'scriptdock' ) }
						>
							{ __( 'Approve and turn on', 'scriptdock' ) }
						</Button>
					) }
					{ item.can_edit && onRemove && (
						<Button
							variant="outline"
							size="compact"
							onClick={ onRemove }
						>
							{ __( 'Remove the added line', 'scriptdock' ) }
						</Button>
					) }
					<Button
						variant="tertiary"
						size="compact"
						onClick={ onKeep }
					>
						{ __( 'Keep paused', 'scriptdock' ) }
					</Button>
				</>
			}
		>
			{ parts.join( ' ' ) }
		</Banner>
	);
}

/**
 * The headline for an error: what it meant for the site.
 *
 * @param {Object}  error The recorded error.
 * @param {boolean} off   The snippet is switched off.
 * @return {string} Title.
 */
function errorTitle( error, off ) {
	if ( error.fatal && off ) {
		return __( 'Switched off after a fatal error', 'scriptdock' );
	}
	if ( off ) {
		return __(
			'This snippet is switched off after an error',
			'scriptdock'
		);
	}
	return __( 'This snippet ran into an error', 'scriptdock' );
}

/**
 * The last error, with a jump to its line.
 *
 * @param {Object}   props        Props.
 * @param {Object}   props.item   Saved snippet.
 * @param {Function} props.onJump Jumps to the line.
 * @return {Element} The banner.
 */
export function ErrorBanner( { item, onJump } ) {
	const error = item.error;
	const off = ! item.active;
	// The message and URL go in as elements, never into the translated
	// string, so a message with "<" in it cannot break the sentence.
	let template;
	if ( error.line && error.url ) {
		template = sprintf(
			/* translators: %d: line number. <message /> is the error message and <url /> the page that was loading. */
			__(
				'<message /> on line %d, while loading <url />.',
				'scriptdock'
			),
			error.line
		);
	} else if ( error.line ) {
		template = sprintf(
			/* translators: %d: line number. <message /> is the error message. */
			__( '<message /> on line %d.', 'scriptdock' ),
			error.line
		);
	} else if ( error.url ) {
		/* translators: <message /> is the error message and <url /> the page that was loading. */
		template = __( '<message />, while loading <url />.', 'scriptdock' );
	} else {
		/* translators: <message /> is the error message. */
		template = __( '<message />.', 'scriptdock' );
	}
	const detail = createInterpolateElement( template, {
		message: <code>{ error.message }</code>,
		url: <code>{ error.url }</code>,
	} );
	return (
		<Banner
			tone="danger"
			className="sd-banner--side-actions"
			title={ errorTitle( error, off ) }
			actions={
				error.line > 0 && (
					<Button
						variant="outline"
						size="compact"
						onClick={ () => onJump( error.line ) }
					>
						{ sprintf(
							/* translators: %d: line number. */
							__( 'Jump to line %d', 'scriptdock' ),
							error.line
						) }
					</Button>
				)
			}
		>
			{ detail }
			{ off &&
				' ' +
					__(
						'Fix the code and save, then turn it back on.',
						'scriptdock'
					) }
		</Banner>
	);
}

/**
 * Part of a set added together from the library, with a button for each
 * part. The open one is filled.
 *
 * @param {Object}   props         Props.
 * @param {Object}   props.group   id, name, parts (id, title, placement,
 *                                 edit_url).
 * @param {number}   props.current The open snippet's ID.
 * @param {Function} props.onOpen  Opens another part (through the leave
 *                                 guard).
 * @return {Element} The bar.
 */
export function GroupBar( { group, current, onOpen } ) {
	return (
		<div className="sd-editor-group">
			<span className="sd-editor-group__text">
				<span className="sd-editor-group__title">
					{ sprintf(
						/* translators: %s: library template name, for example "Google Tag Manager". */
						__( 'Part of %s', 'scriptdock' ),
						group.name
					) }
				</span>
				<span className="sd-editor-group__note">
					{ __(
						'These were added together from the library and share the same ID. Changes to one do not change the other.',
						'scriptdock'
					) }
				</span>
			</span>
			<span className="sd-editor-group__parts">
				{ group.parts.map( ( part ) => (
					<button
						key={ part.id }
						type="button"
						className="sd-editor-group__part"
						aria-current={
							part.id === current ? 'page' : undefined
						}
						onClick={ () =>
							part.id !== current && onOpen( part.edit_url )
						}
					>
						<span className="sd-editor-group__part-name" dir="auto">
							{ part.title }
						</span>
						<span className="sd-editor-group__part-where">
							{ part.placement }
						</span>
					</button>
				) ) }
			</span>
		</div>
	);
}

/**
 * Placeholder values left in the code, such as %%CONTAINER_ID%%.
 *
 * @param {Object}   props        Props.
 * @param {string[]} props.tokens The placeholders.
 * @return {Element} The note.
 */
export function TokensBanner( { tokens } ) {
	return (
		<div className="sd-editor-note sd-editor-note--warning" role="status">
			<strong>
				{ __( 'Fill in the highlighted values.', 'scriptdock' ) }
			</strong>
			<span>
				{ createInterpolateElement(
					__(
						'Replace <tokens /> with your own ID before turning this on.',
						'scriptdock'
					),
					{
						tokens: (
							<span className="sd-editor-note__tokens" dir="ltr">
								{ tokens.join( ', ' ) }
							</span>
						),
					}
				) }
			</span>
		</div>
	);
}

/**
 * Test mode is on.
 *
 * @param {Object}   props         Props.
 * @param {Function} props.onOff   Turns test mode off (in the draft).
 * @param {boolean}  props.canEdit May change it.
 * @return {Element} The note.
 */
export function TestBanner( { onOff, canEdit } ) {
	return (
		<div className="sd-editor-note">
			<strong>{ __( 'Test mode is on.', 'scriptdock' ) }</strong>
			<span>
				{ __(
					'Only admins see this snippet, so you can check it on the live site first.',
					'scriptdock'
				) }
			</span>
			{ canEdit && (
				<button
					type="button"
					className="sd-editor-note__action"
					onClick={ onOff }
				>
					{ __( 'Turn off test mode', 'scriptdock' ) }
				</button>
			) }
		</div>
	);
}

/**
 * The viewer may read the code but not change it.
 *
 * @param {Object}  props              Props.
 * @param {string}  props.reason       Why, as Capabilities explains it.
 * @param {boolean} props.canSwitchOff They may still switch it off.
 * @return {Element} The banner.
 */
export function ReadOnlyBanner( { reason, canSwitchOff } ) {
	return (
		<Banner
			tone="warning"
			icon="lock"
			title={ __(
				'You can read this code but not change it.',
				'scriptdock'
			) }
		>
			{ canSwitchOff
				? sprintf(
						/* translators: %s: why PHP cannot be edited. */
						__( '%s You can still switch it off.', 'scriptdock' ),
						reason
					)
				: reason }
		</Banner>
	);
}

/**
 * Safe mode is on in this browser.
 *
 * @param {Object}  props         Props.
 * @param {boolean} props.forced  Forced for everyone in wp-config.php.
 * @param {string}  props.exitUrl Exit link.
 * @return {Element} The banner.
 */
export function SafeModeBanner( { forced, exitUrl } ) {
	return (
		<Banner
			tone="warning"
			actions={
				! forced && (
					<Button variant="outline" size="compact" href={ exitUrl }>
						{ __( 'Exit safe mode', 'scriptdock' ) }
					</Button>
				)
			}
		>
			{ forced
				? createInterpolateElement(
						__(
							'<strong>Safe mode is on for everyone.</strong> SCRIPTDOCK_SAFE_MODE is set in wp-config.php, so no snippets run anywhere while you work.',
							'scriptdock'
						),
						{ strong: <strong /> }
					)
				: createInterpolateElement(
						__(
							'<strong>Safe mode is on.</strong> Snippets are paused in your browser, so you will not see this one on the front end while you work.',
							'scriptdock'
						),
						{ strong: <strong /> }
					) }
		</Banner>
	);
}

/**
 * The snippet is in the trash.
 *
 * @param {Object}   props           Props.
 * @param {boolean}  props.busy      Taking it out now.
 * @param {Function} props.onUntrash Takes it out of the trash.
 * @return {Element} The banner.
 */
export function TrashBanner( { busy, onUntrash } ) {
	return (
		<Banner
			tone="warning"
			icon="trash"
			actions={
				<Button
					variant="outline"
					size="compact"
					onClick={ onUntrash }
					loading={ busy }
					loadingLabel={ __( 'Restoring…', 'scriptdock' ) }
				>
					{ __( 'Restore', 'scriptdock' ) }
				</Button>
			}
		>
			{ __(
				'This snippet is in the trash. Restore it to edit it; it comes back switched off.',
				'scriptdock'
			) }
		</Banner>
	);
}
