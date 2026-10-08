/**
 * The Library's setup modal: everything needed to add a template in one
 * step. The code it adds on the left, with its placeholders filled in as
 * the IDs are typed, and Where it runs under it (the editor's own card,
 * collapsed to a summary until Customize). The fields, consent and
 * "Activate now" on the right.
 *
 * Templates with more than one part (Google Tag Manager) add linked
 * snippets: each part has its own placement, and the pages are shared.
 */
import { useEffect, useMemo, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import {
	Button,
	CodeView,
	Icon,
	Modal,
	Select,
	Switch,
	TypeChip,
	cx,
	useToast,
} from '../components';
import WhereRuns from '../editor/where-runs';
import { FLASH_KEY, LIBRARY_KEY } from '../editor/draft';
import { describe } from '../targeting/api';
import { deleteForGood, trash } from '../snippets/api';
import * as api from './api';

const CONSENT_OPTIONS = () => [
	{ value: '', label: __( 'Not required', 'scriptdock' ) },
	{ value: 'statistics', label: __( 'Statistics', 'scriptdock' ) },
	{ value: 'marketing', label: __( 'Marketing', 'scriptdock' ) },
];

/**
 * @param {Object}   props          Props.
 * @param {Object}   props.template Template, as the library lists it.
 * @param {Object}   props.boot     Placements, picker tabs and links.
 * @param {Function} props.onClose  Closes the modal.
 * @param {Function} props.onAdded  Called with whether the template is now
 *                                  on the site (false after Undo).
 * @return {Element} The modal.
 */
export default function SetupModal( { template, boot, onClose, onAdded } ) {
	const toast = useToast();
	const parts = template.snippets;
	const multi = parts.length > 1;
	const recommended = useMemo(
		() =>
			parts.map( ( part ) => ( {
				location: part.location,
				location_args: asObject( part.location_args ),
			} ) ),
		[ parts ]
	);
	const startRules = asObject( template.conditions );

	const [ values, setValues ] = useState( () => {
		const start = {};
		template.fields.forEach( ( field ) => {
			start[ field.key ] = field.default || '';
		} );
		return start;
	} );
	const [ touched, setTouched ] = useState( false );
	const [ consent, setConsent ] = useState( template.consent || '' );
	const [ activate, setActivate ] = useState( true );
	const [ placements, setPlacements ] = useState( recommended );
	const [ conditions, setConditions ] = useState( startRules );
	const [ customizing, setCustomizing ] = useState( false );
	const [ part, setPart ] = useState( 0 );
	const [ issue, setIssue ] = useState( '' );
	const [ scope, setScope ] = useState( null );
	const [ busy, setBusy ] = useState( false );

	const fields = template.fields.map( ( field ) => {
		const value = values[ field.key ] || '';
		const ok = matches( field, value.trim() );
		return {
			...field,
			value,
			ok,
			showError: ( !! value || touched ) && ! ok,
		};
	} );
	const valid = fields.every( ( field ) => field.ok );

	const fill = ( code ) =>
		fields.reduce(
			( out, field ) =>
				field.ok
					? out.split( field.token ).join( ready( field ) )
					: out,
			code
		);
	// Placeholders still to fill, and the values typed for the others.
	const marks = fields.map( ( field ) =>
		field.ok ? ready( field ) : field.token
	);

	const placeOf = ( key ) =>
		boot.locations.find( ( item ) => item.value === key ) || {};
	const customized =
		JSON.stringify( placements ) !== JSON.stringify( recommended ) ||
		JSON.stringify( conditions ) !== JSON.stringify( startRules );

	// The pages in a few words, from the server, which knows the titles.
	const rules = JSON.stringify( conditions );
	useEffect( () => {
		if ( template.php ) {
			return;
		}
		let live = true;
		const timer = window.setTimeout( () => {
			describe( {
				type: parts[ 0 ].type,
				location: placements[ 0 ].location,
				conditions,
			} )
				.then( ( result ) => live && setScope( result.scope ) )
				.catch( () => live && setScope( null ) );
		}, 250 );
		return () => {
			live = false;
			window.clearTimeout( timer );
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ rules ] );

	const placeText = placements
		.map( ( item ) => placeOf( item.location ).short || item.location )
		.join( ' + ' );
	const summary = template.php
		? placeText
		: sprintf(
				/* translators: 1: placements, for example "Site header + After opening body", 2: pages, for example "entire site". */
				__( '%1$s, %2$s', 'scriptdock' ),
				placeText,
				pagesText( scope, issue )
			);
	let summarySub = __( 'The recommended setup', 'scriptdock' );
	if ( customized ) {
		summarySub = __( 'Customized', 'scriptdock' );
	} else if ( template.php ) {
		summarySub = placeOf( placements[ 0 ].location ).hook || '';
	}

	const payload = ( extra ) => ( {
		values,
		consent,
		placements,
		conditions,
		...extra,
	} );

	const add = () => {
		if ( busy ) {
			return;
		}
		if ( ! valid ) {
			setTouched( true );
			return;
		}
		if ( issue ) {
			setCustomizing( true );
			toast.show( { tone: 'error', message: issue } );
			return;
		}
		setBusy( true );
		api.addTemplate( template.id, payload( { activate } ) )
			.then( ( result ) => {
				const ids = result.created.map( ( item ) => item.id );
				onAdded( true );
				onClose();
				toast.show( {
					message: result.notice.message,
					undo: () =>
						Promise.all(
							// Gone for good: they were only just added.
							ids.map( ( id ) =>
								trash( id ).then( () => deleteForGood( id ) )
							)
						)
							.then( () => onAdded( template.added ) )
							.catch( ( problem ) =>
								toast.show( {
									tone: 'error',
									message: api.errorMessage( problem ),
								} )
							),
				} );
			} )
			.catch( ( problem ) => {
				setBusy( false );
				if ( problem && problem.data && problem.data.field ) {
					setTouched( true );
				}
				toast.show( {
					tone: 'error',
					message: api.errorMessage( problem ),
				} );
			} );
	};

	// One part: a new, unsaved snippet in the editor with all of this in
	// it. Several: the linked snippets are added switched off, and the
	// editor opens the first.
	const toEditor = () => {
		if ( busy ) {
			return;
		}
		if ( ! multi ) {
			try {
				window.sessionStorage.setItem(
					LIBRARY_KEY,
					JSON.stringify( {
						title: template.title,
						notes: template.description,
						type: parts[ 0 ].type,
						code: fill( parts[ 0 ].code ),
						location: placements[ 0 ].location,
						location_args: placements[ 0 ].location_args,
						priority: parts[ 0 ].priority,
						conditions,
						options: parts[ 0 ].type === 'php' ? {} : { consent },
						tags: template.tags,
						library: template.id,
					} )
				);
			} catch {}
			window.location.assign(
				addQueryArgs( boot.urls.new, {
					type: parts[ 0 ].type,
					from: 'library',
				} )
			);
			return;
		}
		setBusy( true );
		api.addTemplate(
			template.id,
			payload( { activate: false, unfinished: true } )
		)
			.then( ( result ) => {
				try {
					window.sessionStorage.setItem(
						FLASH_KEY,
						result.notice.message
					);
				} catch {}
				window.location.assign( result.created[ 0 ].edit_url );
			} )
			.catch( ( problem ) => {
				setBusy( false );
				toast.show( {
					tone: 'error',
					message: api.errorMessage( problem ),
				} );
			} );
	};

	const current = Math.min( part, parts.length - 1 );
	const wherePlace = placements[ current ];

	return (
		<Modal
			open
			size="lg"
			className="sd-setup"
			title={ template.title }
			subtitle={
				<>
					{ template.types.map( ( type ) => (
						<TypeChip key={ type } type={ type } size="sm" />
					) ) }
					{ sprintf(
						/* translators: %s: library category, for example "Analytics & pixels". */
						__( 'From the library · %s', 'scriptdock' ),
						template.category_label
					) }
				</>
			}
			onClose={ onClose }
			footer={
				<>
					<span className="sd-setup__count">
						{ sprintf(
							/* translators: %d: number of snippets. */
							_n(
								'This adds %d snippet.',
								'This adds %d snippets.',
								parts.length,
								'scriptdock'
							),
							parts.length
						) }
					</span>
					<Button variant="tertiary" onClick={ toEditor }>
						{ multi
							? __(
									'Open both in the editor instead',
									'scriptdock'
								)
							: __( 'Open in the editor instead', 'scriptdock' ) }
					</Button>
					<Button onClick={ onClose }>
						{ __( 'Cancel', 'scriptdock' ) }
					</Button>
					<Button
						variant="primary"
						dot="plus"
						aria-disabled={ ! valid || undefined }
						loading={ busy }
						loadingLabel={ __( 'Adding…', 'scriptdock' ) }
						onClick={ add }
					>
						{ multi
							? sprintf(
									/* translators: %d: number of snippets. */
									__( 'Add %d snippets', 'scriptdock' ),
									parts.length
								)
							: __( 'Add snippet', 'scriptdock' ) }
					</Button>
				</>
			}
		>
			<div className="sd-setup__body">
				<div className="sd-setup__main">
					<div className="sd-setup__code-head">
						<span className="sd-setup__overline">
							{ __( 'The code it adds', 'scriptdock' ) }
						</span>
						<span className="sd-setup__lock">
							<Icon name="lock" size={ 12 } stroke={ 2 } />
							{ __( 'Read-only preview', 'scriptdock' ) }
						</span>
					</div>
					{ parts.map( ( item, index ) => (
						<div key={ index } className="sd-setup__part">
							{ multi && (
								<span className="sd-setup__part-name">
									{ item.title }
									<span className="sd-setup__part-where">
										{
											placeOf(
												placements[ index ].location
											).short
										}
									</span>
								</span>
							) }
							<CodeView
								code={ fill( item.code ) }
								marks={ marks }
								label={ item.title }
							/>
						</div>
					) ) }
					<p className="sd-setup__hint">
						{ fields.length
							? __(
									'Highlighted parts are filled in from the fields on the right. You can edit the whole snippet after adding it.',
									'scriptdock'
								)
							: __(
									'Nothing to fill in. You can still change the code after adding it.',
									'scriptdock'
								) }
					</p>

					<section
						className={ cx(
							'sd-setup__where',
							customizing && 'is-open'
						) }
						aria-labelledby="sd-setup-where"
					>
						<div className="sd-setup__where-head">
							<h3
								id="sd-setup-where"
								className="sd-setup__where-title"
							>
								{ __( 'Where it runs', 'scriptdock' ) }
							</h3>
							{ customized && (
								<button
									type="button"
									className="sd-setup__link"
									onClick={ () => {
										setPlacements( recommended );
										setConditions( startRules );
										setIssue( '' );
									} }
								>
									{ __( 'Use recommended', 'scriptdock' ) }
								</button>
							) }
							{ customizing && (
								<Button
									size="sm"
									onClick={ () => setCustomizing( false ) }
								>
									{ __( 'Done', 'scriptdock' ) }
								</Button>
							) }
						</div>
						{ customizing ? (
							<>
								{ multi && (
									<div
										role="tablist"
										aria-label={ __(
											'Snippet part',
											'scriptdock'
										) }
										className="sd-setup__part-tabs"
									>
										{ parts.map( ( item, index ) => (
											<button
												key={ index }
												type="button"
												role="tab"
												aria-selected={
													current === index
												}
												className="sd-setup__part-tab"
												onClick={ () =>
													setPart( index )
												}
											>
												{ item.title }
												<span className="sd-setup__part-where">
													{
														placeOf(
															placements[ index ]
																.location
														).short
													}
												</span>
											</button>
										) ) }
									</div>
								) }
								<WhereRuns
									setup
									noPages={ template.php }
									draft={ {
										type: parts[ current ].type,
										location: wherePlace.location,
										location_args: wherePlace.location_args,
										priority: parts[ current ].priority,
										schedule: { start: '', end: '' },
										conditions,
									} }
									onChange={ ( change ) => {
										if ( change.conditions ) {
											setConditions( change.conditions );
										}
										if (
											change.location ||
											change.location_args
										) {
											setPlacements( ( old ) =>
												old.map( ( item, index ) =>
													index === current
														? {
																location:
																	change.location ||
																	item.location,
																location_args:
																	change.location
																		? {}
																		: change.location_args,
															}
														: item
												)
											);
										}
									} }
									onIssue={ setIssue }
									locations={ boot.locations }
									pageTypes={ boot.pageTypes }
									modules={ {} }
									readOnly={ false }
								/>
							</>
						) : (
							<div className="sd-setup__summary">
								<span className="sd-setup__summary-text">
									<span className="sd-setup__summary-main">
										{ summary }
									</span>
									<span className="sd-setup__summary-sub">
										{ summarySub }
									</span>
								</span>
								<Button
									size="sm"
									onClick={ () => setCustomizing( true ) }
								>
									{ __( 'Customize', 'scriptdock' ) }
								</Button>
							</div>
						) }
					</section>
				</div>

				<div className="sd-setup__side">
					{ multi && (
						<div className="sd-setup__parts">
							<span className="sd-setup__parts-label">
								{ sprintf(
									/* translators: %d: number of snippets. */
									__(
										'This adds %d snippets:',
										'scriptdock'
									),
									parts.length
								) }
							</span>
							{ parts.map( ( item, index ) => (
								<span
									key={ index }
									className="sd-setup__parts-row"
								>
									<TypeChip type={ item.type } size="sm" />
									{ item.title }
									<span className="sd-setup__part-where">
										{
											placeOf(
												placements[ index ].location
											).short
										}
									</span>
								</span>
							) ) }
							{ template.parts_note && (
								<span className="sd-setup__parts-note">
									{ template.parts_note }
								</span>
							) }
						</div>
					) }

					{ fields.map( ( field ) => (
						<Field
							key={ field.key }
							field={ field }
							onChange={ ( value ) =>
								setValues( ( old ) => ( {
									...old,
									[ field.key ]: value,
								} ) )
							}
						/>
					) ) }
					{ ! fields.length && (
						<p className="sd-setup__ready">
							{ __(
								'Ready to go. No IDs needed.',
								'scriptdock'
							) }
						</p>
					) }

					<hr className="sd-setup__rule" />

					{ !! template.consent && (
						<Select
							label={ __(
								'Wait for cookie consent',
								'scriptdock'
							) }
							value={ consent }
							onChange={ setConsent }
							options={ CONSENT_OPTIONS() }
							help={ consentHint( consent, boot.consent ) }
						/>
					) }

					<div className="sd-setup__activate">
						<span className="sd-setup__activate-text">
							<span
								className="sd-setup__activate-label"
								id="sd-setup-activate"
							>
								{ __( 'Activate now', 'scriptdock' ) }
							</span>
							<span className="sd-setup__activate-sub">
								{ activate
									? __(
											'Starts running as soon as you add it',
											'scriptdock'
										)
									: __(
											'Added switched off. Turn it on later.',
											'scriptdock'
										) }
							</span>
						</span>
						<Switch
							checked={ activate }
							label={ __( 'Activate now', 'scriptdock' ) }
							onChange={ setActivate }
						/>
					</div>
				</div>
			</div>
		</Modal>
	);
}

/**
 * A required field: label with a red star, a mono input whose edge turns
 * green once the value is good and red when it is not, the error and a
 * hint.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.field    Field, with value, ok and showError.
 * @param {Function} props.onChange Called with the new value.
 * @return {Element} The field.
 */
function Field( { field, onChange } ) {
	const id = `sd-setup-field-${ field.key }`;
	return (
		<div className="sd-setup__field">
			<label className="sd-setup__label" htmlFor={ id }>
				{ field.label }{ ' ' }
				<span className="sd-setup__required" aria-hidden="true">
					*
				</span>
			</label>
			<input
				id={ id }
				type="text"
				className={ cx(
					'sd-input',
					'sd-input--mono',
					'sd-setup__input',
					field.ok && 'is-valid',
					field.showError && 'is-error'
				) }
				dir="ltr"
				value={ field.value }
				placeholder={ field.placeholder }
				spellCheck="false"
				autoComplete="off"
				required
				aria-invalid={ field.showError || undefined }
				aria-describedby={ `${ id }-hint` }
				onChange={ ( event ) => onChange( event.target.value ) }
			/>
			{ field.showError && (
				<span className="sd-setup__error" role="alert">
					{ field.error ||
						sprintf(
							/* translators: %s: an example of the format, for example "G-XXXXXXXXXX". */
							__( 'Use the format %s', 'scriptdock' ),
							field.placeholder
						) }
				</span>
			) }
			{ field.help && (
				<span className="sd-setup__field-hint" id={ `${ id }-hint` }>
					{ field.help }
				</span>
			) }
		</div>
	);
}

/**
 * Whether a value fits its field, as the server checks it.
 *
 * @param {Object} field Field.
 * @param {string} value Trimmed value.
 * @return {boolean} Whether it does.
 */
function matches( field, value ) {
	if ( ! value ) {
		return false;
	}
	try {
		return new RegExp( field.pattern ).test( value );
	} catch {
		return false;
	}
}

/**
 * A good value as it goes into the code, the way the server writes it.
 *
 * @param {Object} field Field, with value.
 * @return {string} Value.
 */
function ready( field ) {
	let value = field.value.trim();
	if ( field.untrailing ) {
		value = value.replace( /\/+$/, '' );
	}
	if ( field.escape === 'json' ) {
		value = JSON.stringify( value )
			.slice( 1, -1 )
			.replace( /</g, '\\u003C' )
			.replace( />/g, '\\u003E' )
			.replace( /&/g, '\\u0026' );
	}
	return value;
}

/**
 * The pages part of the summary: "entire site", "only Pricing".
 *
 * @param {Object|null} scope The server's scope: mode, text, items.
 * @param {string}      issue A problem with the pages ("Only these" with
 *                            nothing ticked).
 * @return {string} Text.
 */
function pagesText( scope, issue ) {
	if ( issue ) {
		return __( 'no pages picked yet', 'scriptdock' );
	}
	if ( ! scope || scope.mode === 'all' ) {
		return __( 'entire site', 'scriptdock' );
	}
	const items = scope.items || [];
	if ( scope.mode === 'except' && items.length ) {
		return items.length === 1
			? sprintf(
					/* translators: %s: page title. */
					__( 'every page except %s', 'scriptdock' ),
					items[ 0 ].title
				)
			: sprintf(
					/* translators: %d: number of pages. */
					__( 'every page except %d pages', 'scriptdock' ),
					items.length
				);
	}
	if ( scope.mode === 'pick' && items.length ) {
		return items.length === 1
			? sprintf(
					/* translators: %s: page title. */
					__( 'only %s', 'scriptdock' ),
					items[ 0 ].title
				)
			: sprintf(
					/* translators: %d: number of pages. */
					__( 'only %d pages', 'scriptdock' ),
					items.length
				);
	}
	return scope.text;
}

/**
 * What the consent choice means here.
 *
 * @param {string} consent  Category, or '' for none.
 * @param {Object} detected Whether a consent plugin is present: api.
 * @return {string} Hint.
 */
function consentHint( consent, detected ) {
	if ( ! consent ) {
		return __(
			'Runs for every visitor, without waiting for consent.',
			'scriptdock'
		);
	}
	if ( ! detected || ! detected.api ) {
		return __(
			'No consent plugin with the WP Consent API was found, so code runs straight away.',
			'scriptdock'
		);
	}
	return consent === 'marketing'
		? __(
				'Waits until the visitor accepts marketing cookies in your consent plugin.',
				'scriptdock'
			)
		: __(
				'Waits until the visitor accepts statistics cookies in your consent plugin.',
				'scriptdock'
			);
}

/**
 * PHP sends empty objects as [], so read them as objects.
 *
 * @param {*} value Value.
 * @return {Object} Object.
 */
function asObject( value ) {
	return value && ! Array.isArray( value ) && typeof value === 'object'
		? value
		: {};
}
