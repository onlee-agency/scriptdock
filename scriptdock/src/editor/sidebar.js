/**
 * The editor's smaller cards: Details and Options in the main column; Run
 * now (on-demand PHP), Modules on and History in the rail. On phones they
 * sit in tabs.
 */
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Button, Icon, SettingsRow, Switch, TextArea, cx } from '../components';

/**
 * Details: description, tags and test mode.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.draft    Draft.
 * @param {Function} props.onChange Called with changed fields.
 * @param {Function} props.onOption Called with changed options.
 * @param {Array}    props.tags     Existing tag names, for suggestions.
 * @param {boolean}  props.readOnly Nothing can change.
 * @return {Element} The card.
 */
export function DetailsCard( { draft, onChange, onOption, tags, readOnly } ) {
	const [ typed, setTyped ] = useState( '' );
	const addTag = () => {
		const name = typed.trim().toLowerCase();
		if ( name && ! draft.tags.includes( name ) ) {
			onChange( { tags: [ ...draft.tags, name ] } );
		}
		setTyped( '' );
	};
	return (
		<section
			className="sd-card sd-editor-card sd-details"
			aria-labelledby="sd-details-label"
		>
			<h2 id="sd-details-label" className="sd-editor-card__title">
				{ __( 'Details', 'scriptdock' ) }
			</h2>
			<TextArea
				label={ __( 'Description', 'scriptdock' ) }
				value={ draft.notes }
				onChange={ ( notes ) => onChange( { notes } ) }
				placeholder={ __(
					'What this snippet does, for your future self',
					'scriptdock'
				) }
				rows={ 1 }
				autoGrow
				readOnly={ readOnly }
				className="sd-details__description"
			/>
			<div className="sd-details__tags">
				<span className="sd-details__label" id="sd-details-tags">
					{ __( 'Tags', 'scriptdock' ) }
				</span>
				<div
					className="sd-details__tag-row"
					role="group"
					aria-labelledby="sd-details-tags"
				>
					{ draft.tags.map( ( name ) => (
						<span
							key={ name }
							className="sd-details__tag"
							dir="auto"
						>
							{ name }
							{ ! readOnly && (
								<button
									type="button"
									className="sd-details__tag-remove"
									aria-label={ sprintf(
										/* translators: %s: tag name. */
										__( 'Remove tag %s', 'scriptdock' ),
										name
									) }
									onClick={ () =>
										onChange( {
											tags: draft.tags.filter(
												( tag ) => tag !== name
											),
										} )
									}
								>
									<Icon
										name="close"
										size={ 8 }
										stroke={ 3.4 }
									/>
								</button>
							) }
						</span>
					) ) }
					{ ! readOnly && (
						<>
							<input
								type="text"
								className="sd-details__tag-input"
								aria-label={ __( 'Add tag', 'scriptdock' ) }
								placeholder={ __(
									'Add a tag, press Enter',
									'scriptdock'
								) }
								list="sd-details-tag-list"
								value={ typed }
								onChange={ ( event ) =>
									setTyped( event.target.value )
								}
								onKeyDown={ ( event ) => {
									if ( event.key === 'Enter' ) {
										event.preventDefault();
										addTag();
									} else if (
										event.key === 'Backspace' &&
										! typed &&
										draft.tags.length
									) {
										onChange( {
											tags: draft.tags.slice( 0, -1 ),
										} );
									}
								} }
								onBlur={ addTag }
								maxLength={ 60 }
							/>
							<datalist id="sd-details-tag-list">
								{ tags
									.filter(
										( name ) =>
											! draft.tags.includes( name )
									)
									.map( ( name ) => (
										<option key={ name } value={ name } />
									) ) }
							</datalist>
						</>
					) }
				</div>
			</div>
			<div className="sd-details__test">
				<span className="sd-details__test-text">
					<span className="sd-details__label" id="sd-test-mode">
						{ __( 'Test mode', 'scriptdock' ) }
					</span>
					<span className="sd-details__help">
						{ __(
							'Only admins see the snippet on the live site.',
							'scriptdock'
						) }
					</span>
				</span>
				<Switch
					checked={ !! draft.options.test_mode }
					onChange={ ( on ) => onOption( { test_mode: on } ) }
					aria-labelledby="sd-test-mode"
					locked={ readOnly }
				/>
			</div>
		</section>
	);
}

/**
 * The signature line: signed and unchanged, changed, or not signed yet.
 *
 * @param {Object} props      Props.
 * @param {Object} props.item Saved snippet.
 * @return {Element} The line.
 */
function Signature( { item } ) {
	const states = {
		valid: {
			tone: 'success',
			icon: 'shield-check',
			text: __( 'Signed · unchanged', 'scriptdock' ),
		},
		changed: {
			tone: 'danger',
			icon: 'shield-alert',
			text: __(
				'Needs review · changed outside ScriptDock',
				'scriptdock'
			),
		},
		new: {
			tone: 'neutral',
			icon: 'shield',
			text: __( 'Signed when you save', 'scriptdock' ),
		},
		off: {
			tone: 'neutral',
			icon: 'shield',
			text: __( 'Tamper protection is off', 'scriptdock' ),
		},
	};
	let state = states[ item.signature ] || states.off;
	if (
		item.signature === 'changed' &&
		item.review &&
		item.review.reason === 'import'
	) {
		state = {
			...state,
			text: __( 'Needs review · imported', 'scriptdock' ),
		};
	}
	return (
		<p className={ cx( 'sd-signature', `is-${ state.tone }` ) }>
			<Icon name={ state.icon } size={ 18 } stroke={ 1.8 } />
			{ state.text }
		</p>
	);
}

/**
 * Run now, for on-demand PHP.
 *
 * @param {Object}   props         Props.
 * @param {boolean}  props.dirty   Unsaved changes (Run now uses the saved
 *                                 code).
 * @param {boolean}  props.running Running now.
 * @param {boolean}  props.blocked Why it cannot run, if it cannot.
 * @param {Function} props.onRun   Runs it.
 * @return {Element} The card.
 */
export function RunCard( { dirty, running, blocked, onRun } ) {
	let note = __(
		'Runs the saved code once and shows what it prints.',
		'scriptdock'
	);
	if ( blocked ) {
		note = blocked;
	} else if ( dirty ) {
		note = __(
			'Save your changes first: Run now uses the saved code.',
			'scriptdock'
		);
	}
	return (
		<section
			className="sd-card sd-rail-card"
			aria-labelledby="sd-run-label"
		>
			<h2 id="sd-run-label" className="sd-rail-card__overline">
				{ __( 'Run now', 'scriptdock' ) }
			</h2>
			<p className="sd-rail-card__text">{ note }</p>
			<Button
				variant="primary"
				dot="run"
				onClick={ onRun }
				disabled={ dirty || !! blocked }
				loading={ running }
				loadingLabel={ __( 'Running…', 'scriptdock' ) }
			>
				{ __( 'Run now', 'scriptdock' ) }
			</Button>
		</section>
	);
}

/**
 * History: how many versions, the signature, and Open history.
 *
 * @param {Object}   props        Props.
 * @param {Object}   props.item   Saved snippet.
 * @param {Function} props.onOpen Opens the history drawer (null while the
 *                                snippet is new).
 * @return {Element} The card.
 */
export function HistoryCard( { item, onOpen } ) {
	const count = item.revisions ? item.revisions.count : 0;
	return (
		<section
			className="sd-card sd-rail-card"
			aria-labelledby="sd-history-label"
		>
			<h2 id="sd-history-label" className="sd-rail-card__overline">
				{ __( 'History', 'scriptdock' ) }
			</h2>
			<span className="sd-rail-card__text">
				{ count
					? sprintf(
							/* translators: %d: number of saved versions. */
							_n(
								'%d version',
								'%d versions',
								count,
								'scriptdock'
							),
							count
						)
					: __( 'No versions yet', 'scriptdock' ) }
			</span>
			<Signature item={ item } />
			{ onOpen && (
				<button
					type="button"
					className="sd-rail-card__link"
					onClick={ onOpen }
				>
					{ __( 'Open history', 'scriptdock' ) }
				</button>
			) }
		</section>
	);
}

/**
 * The addon modules switched on.
 *
 * @param {Object} props         Props.
 * @param {Array}  props.modules Names of the modules that are on.
 * @param {string} props.url     The Addon Modules screen.
 * @return {Element} The card.
 */
export function ModulesCard( { modules, url } ) {
	return (
		<section
			className="sd-card sd-rail-card"
			aria-labelledby="sd-modules-label"
		>
			<h2 id="sd-modules-label" className="sd-rail-card__overline">
				{ __( 'Modules on', 'scriptdock' ) }
			</h2>
			<span className="sd-rail-card__text">
				{ modules.length
					? modules.join( ', ' )
					: __(
							'None yet. Placement and pages are always available.',
							'scriptdock'
						) }
			</span>
			<a className="sd-rail-card__link" href={ url }>
				{ __( 'Addon Modules', 'scriptdock' ) }
			</a>
		</section>
	);
}

/**
 * Smart tags and shortcodes, for HTML and JavaScript.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.draft    Draft.
 * @param {Function} props.onOption Called with changed options.
 * @param {boolean}  props.readOnly Nothing can change.
 * @return {Element|null} The card.
 */
export function OptionsCard( { draft, onOption, readOnly } ) {
	if ( draft.type !== 'html' && draft.type !== 'js' ) {
		return null;
	}
	return (
		<section
			className="sd-card sd-editor-card"
			aria-labelledby="sd-options-label"
		>
			<h2 id="sd-options-label" className="sd-editor-card__title">
				{ __( 'Options', 'scriptdock' ) }
			</h2>
			<SettingsRow
				id="sd-smart-tags"
				title={ __( 'Replace smart tags', 'scriptdock' ) }
				description={ __(
					'Swap {{page_title}} and other tags for their real values',
					'scriptdock'
				) }
				control={
					<Switch
						checked={ !! draft.options.smart_tags }
						onChange={ ( on ) => onOption( { smart_tags: on } ) }
						aria-labelledby="sd-smart-tags"
						locked={ readOnly }
					/>
				}
			/>
			{ draft.type === 'html' && (
				<SettingsRow
					id="sd-shortcodes"
					title={ __( 'Run shortcodes in this HTML', 'scriptdock' ) }
					description={ __(
						'Other plugins’ shortcodes will work',
						'scriptdock'
					) }
					control={
						<Switch
							checked={ !! draft.options.shortcodes }
							onChange={ ( on ) =>
								onOption( { shortcodes: on } )
							}
							aria-labelledby="sd-shortcodes"
							locked={ readOnly }
						/>
					}
				/>
			) }
		</section>
	);
}
