/**
 * Where it runs: placement on the left (the three usual places as radio
 * cards, every other placement under "More placements…", priority and the
 * hook), pages and content on the right (Everywhere, Only these, All
 * except, with a picker), and one tab per addon module that is on.
 *
 * Everything here edits the snippet's stored rules through the targeting
 * wizard's model, so this card, the module tabs and Advanced rules always
 * agree. Rules this card cannot draw are kept as they are: the card says
 * so and Advanced rules edits them.
 */
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { CopyChip, Icon, SegmentedControl, cx } from '../components';
import { counts, toConditions, toDraft } from '../targeting/model';
import { getContent, getTerms } from '../targeting/api';
import { moduleList } from '../targeting/modules';

// The three placements shown as radio cards, per kind of code.
const PHP_PLACES = [ 'php_everywhere', 'php_frontend', 'php_admin' ];
const OUTPUT_PLACES = [ 'site_header', 'site_body_open', 'site_footer' ];

const SCOPE_TO_MODEL = { all: 'all', pick: 'only', except: 'except' };
const SCOPE_FROM_MODEL = { all: 'all', only: 'pick', except: 'except' };

const SEARCH_DELAY = 250;

/**
 * The targeting model's draft for the editor's draft.
 *
 * @param {Object} draft Editor draft.
 * @return {Object} Targeting draft.
 */
function toTargeting( draft ) {
	return toDraft( {
		location: draft.location,
		location_args: draft.location_args,
		priority: draft.priority,
		schedule: draft.schedule,
		conditions: draft.conditions,
	} );
}

/**
 * The URL rule the URL rules tab edits: "starts with".
 *
 * @param {Object} content Content part of a targeting draft.
 * @return {Object|undefined} The row.
 */
function startsWithRow( content ) {
	return content.urls.find( ( row ) => row.operator === 'starts_with' );
}

/**
 * Which module tabs have a rule set.
 *
 * @param {Object} target Targeting draft.
 * @return {Object} Module key => bool.
 */
export function moduleRules( target ) {
	if ( ! target || target.custom ) {
		return {};
	}
	return {
		audience: !! target.audience.loggedIn,
		devices: target.audience.devices.length > 0,
		schedule: target.time.days.length > 0 && target.time.days.length < 7,
		url: !! (
			startsWithRow( target.content ) &&
			startsWithRow( target.content ).value
		),
	};
}

/**
 * Picked content this card shows: pages, posts, products and terms.
 *
 * @param {Object} content Content part of a targeting draft.
 * @return {number} Count.
 */
function pickedCount( content ) {
	return content.posts.length + content.terms.length;
}

/**
 * @param {Object}   props            Props.
 * @param {Object}   props.draft      Editor draft.
 * @param {Function} props.onChange   Called with changed editor fields.
 * @param {Function} props.onIssue    Called with a problem that blocks
 *                                    saving ("Only these" with nothing
 *                                    ticked), or ''.
 * @param {Array}    props.locations  Placements from the bootstrap.
 * @param {Array}    props.pageTypes  Picker tabs: value, label.
 * @param {Object}   props.modules    Module key => on.
 * @param {string}   props.timezone   Site timezone.
 * @param {string}   props.modulesUrl The Addon Modules screen.
 * @param {boolean}  props.readOnly   Nothing can change.
 * @param {Function} props.onAdvanced Opens Advanced rules (the wizard).
 * @param {string}   props.shortcode  This snippet's shortcode, once saved.
 * @param {boolean}  props.setup      The Library's setup modal: just
 *                                    placement and pages, without the card,
 *                                    module tabs or a priority box.
 * @param {boolean}  props.noPages    Leave out Pages & content (PHP that
 *                                    runs before WordPress picks a page).
 * @return {Element} The card.
 */
export default function WhereRuns( {
	draft,
	onChange,
	onIssue,
	locations,
	pageTypes,
	modules,
	timezone,
	modulesUrl,
	readOnly,
	onAdvanced,
	shortcode = '',
	setup = false,
	noPages = false,
} ) {
	const [ target, setTarget ] = useState( () => toTargeting( draft ) );
	const [ tab, setTab ] = useState( 'where' );
	const sent = useRef( JSON.stringify( draft.conditions ) );

	// Rules can also change from outside: Advanced rules, a restored
	// version, a save. Follow them unless they are the ones sent from here.
	useEffect( () => {
		const now = JSON.stringify( draft.conditions );
		if ( now !== sent.current ) {
			sent.current = now;
			setTarget( toTargeting( draft ) );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ draft.conditions ] );

	/**
	 * Changes the targeting draft and stores its rules.
	 *
	 * @param {Function} change Old targeting draft => new one.
	 */
	const patch = ( change ) => {
		const next = change( target );
		setTarget( next );
		const conditions = toConditions( next );
		sent.current = JSON.stringify( conditions );
		onChange( { conditions } );
	};

	const custom = !! target.custom;
	const scope = SCOPE_FROM_MODEL[ target.scope ] || 'all';
	const emptyPick = ! custom && scope !== 'all' && ! counts( target ).content;

	useEffect( () => {
		onIssue(
			emptyPick && scope === 'pick'
				? __(
						'Pick at least one page, or choose Everywhere',
						'scriptdock'
					)
				: ''
		);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ emptyPick, scope ] );

	const enabled = setup
		? []
		: moduleList().filter( ( item ) => modules[ item.key ] );
	const hasRule = moduleRules( target );
	// Rules from modules that are switched off keep running; say so.
	const hidden = setup
		? []
		: moduleList().filter(
				( item ) => ! modules[ item.key ] && hasRule[ item.key ]
			);
	const tabs = custom
		? []
		: [
				{ key: 'where', label: __( 'Where it runs', 'scriptdock' ) },
				...enabled,
			];
	const current = tabs.some( ( item ) => item.key === tab ) ? tab : 'where';

	const header =
		tabs.length > 1 ? (
			<div className="sd-where__tabs">
				<div
					role="tablist"
					aria-label={ __( 'Targeting', 'scriptdock' ) }
					className="sd-where__tablist"
				>
					{ tabs.map( ( item ) => (
						<button
							key={ item.key }
							type="button"
							role="tab"
							id={ `sd-where-tab-${ item.key }` }
							aria-controls={ `sd-where-panel-${ item.key }` }
							aria-selected={ current === item.key }
							tabIndex={ current === item.key ? 0 : -1 }
							className="sd-where__tab"
							onClick={ () => setTab( item.key ) }
							onKeyDown={ ( event ) => {
								const index = tabs.indexOf( item );
								const step = { ArrowRight: 1, ArrowLeft: -1 }[
									event.key
								];
								if ( step ) {
									event.preventDefault();
									const next =
										tabs[
											( index + step + tabs.length ) %
												tabs.length
										];
									setTab( next.key );
									document
										.getElementById(
											`sd-where-tab-${ next.key }`
										)
										?.focus();
								}
							} }
						>
							{ item.label }
							{ hasRule[ item.key ] && (
								<span
									className="sd-where__tab-dot"
									role="img"
									aria-label={ __(
										'has a rule',
										'scriptdock'
									) }
								/>
							) }
						</button>
					) ) }
				</div>
				<HeaderLinks
					modulesUrl={ modulesUrl }
					modulesLabel={ __( 'Manage modules', 'scriptdock' ) }
					onAdvanced={ readOnly ? null : onAdvanced }
				/>
			</div>
		) : (
			<div className="sd-where__header">
				<h2 className="sd-editor-card__title">
					{ __( 'Where it runs', 'scriptdock' ) }
				</h2>
				<HeaderLinks
					modulesUrl={ modulesUrl }
					modulesLabel={ __(
						'More targeting in Addon Modules',
						'scriptdock'
					) }
					onAdvanced={ readOnly ? null : onAdvanced }
				/>
			</div>
		);

	const grid = (
		<div
			id="sd-where-panel-where"
			role={ tabs.length > 1 ? 'tabpanel' : undefined }
			aria-labelledby={
				tabs.length > 1 ? 'sd-where-tab-where' : undefined
			}
			hidden={ current !== 'where' }
			className={ cx( 'sd-where__grid', noPages && 'is-placement-only' ) }
		>
			<Placement
				draft={ draft }
				onChange={ onChange }
				locations={ locations }
				readOnly={ readOnly }
				showPriority={ ! setup }
				shortcode={ shortcode }
			/>
			{ ! noPages && (
				<div className="sd-where__pages">
					{ custom ? (
						<CustomRules
							onAdvanced={ onAdvanced }
							readOnly={ readOnly }
						/>
					) : (
						<Pages
							target={ target }
							patch={ patch }
							scope={ scope }
							pageTypes={ pageTypes }
							readOnly={ readOnly }
						/>
					) }
					{ hidden.length > 0 && (
						<p className="sd-where__note">
							{ sprintf(
								/* translators: %s: module names, for example "Audience, Devices". */
								__(
									'Rules from modules that are off still apply: %s. Turn the module back on in Addon Modules to change them, or use Advanced rules.',
									'scriptdock'
								),
								hidden
									.map( ( item ) => item.label )
									.join( ', ' )
							) }
						</p>
					) }
					{ ! custom && <ExtraRules target={ target } /> }
				</div>
			) }
		</div>
	);

	if ( setup ) {
		return <div className="sd-where sd-where--setup">{ grid }</div>;
	}

	return (
		<section
			className="sd-card sd-editor-card sd-where"
			aria-label={ __( 'Where it runs', 'scriptdock' ) }
		>
			{ header }
			{ grid }
			{ enabled.map( ( item ) => (
				<div
					key={ item.key }
					id={ `sd-where-panel-${ item.key }` }
					role="tabpanel"
					aria-labelledby={ `sd-where-tab-${ item.key }` }
					hidden={ current !== item.key }
					className="sd-where__module"
				>
					{ item.key === 'audience' && (
						<AudienceTab
							target={ target }
							patch={ patch }
							readOnly={ readOnly }
						/>
					) }
					{ item.key === 'devices' && (
						<DevicesTab
							target={ target }
							patch={ patch }
							readOnly={ readOnly }
						/>
					) }
					{ item.key === 'schedule' && (
						<ScheduleTab
							target={ target }
							patch={ patch }
							timezone={ timezone }
							readOnly={ readOnly }
						/>
					) }
					{ item.key === 'url' && (
						<UrlTab
							target={ target }
							patch={ patch }
							readOnly={ readOnly }
						/>
					) }
				</div>
			) ) }
		</section>
	);
}

/**
 * Advanced rules and the Addon Modules link, at the end of the header.
 *
 * @param {Object}   props              Props.
 * @param {string}   props.modulesUrl   The Addon Modules screen.
 * @param {string}   props.modulesLabel The link's words.
 * @param {Function} props.onAdvanced   Opens Advanced rules, or null.
 * @return {Element} The links.
 */
function HeaderLinks( { modulesUrl, modulesLabel, onAdvanced } ) {
	return (
		<span className="sd-where__links">
			{ onAdvanced && (
				<button
					type="button"
					className="sd-where__link"
					onClick={ onAdvanced }
				>
					{ __( 'Advanced rules', 'scriptdock' ) }
				</button>
			) }
			<a className="sd-where__link" href={ modulesUrl }>
				{ modulesLabel }
			</a>
		</span>
	);
}

/**
 * The placement column.
 *
 * @param {Object}   props              Props.
 * @param {Object}   props.draft        Editor draft.
 * @param {Function} props.onChange     Called with changed fields.
 * @param {Array}    props.locations    Placements.
 * @param {boolean}  props.readOnly     Nothing can change.
 * @param {boolean}  props.showPriority Offer the priority box.
 * @param {string}   props.shortcode    This snippet's shortcode, once saved.
 * @return {Element} The column.
 */
function Placement( {
	draft,
	onChange,
	locations,
	readOnly,
	showPriority = true,
	shortcode = '',
} ) {
	const isPhp = draft.type === 'php';
	const radios = ( isPhp ? PHP_PLACES : OUTPUT_PLACES )
		.map( ( key ) => locations.find( ( item ) => item.value === key ) )
		.filter( Boolean );
	const allowed = ( item ) => item.types.includes( draft.type );
	const others = locations.filter(
		( item ) =>
			allowed( item ) &&
			! radios.some( ( radio ) => radio.value === item.value )
	);
	const groups = [];
	others.forEach( ( item ) => {
		let group = groups.find( ( entry ) => entry.label === item.group );
		if ( ! group ) {
			group = { label: item.group, options: [] };
			groups.push( group );
		}
		group.options.push( item );
	} );
	const inMore = ! radios.some( ( item ) => item.value === draft.location );
	const place =
		locations.find( ( item ) => item.value === draft.location ) || {};
	const args = draft.location_args || {};
	const setArgs = ( change ) =>
		onChange( { location_args: { ...args, ...change } } );

	let hook = place.hook || '';
	if ( draft.location === 'custom_hook' ) {
		hook = args.hook || __( '(no hook chosen)', 'scriptdock' );
	}

	return (
		<div className="sd-where__placement">
			<span className="sd-where__heading">
				<span
					className="sd-where__heading-title"
					id="sd-placement-label"
				>
					{ __( 'Placement', 'scriptdock' ) }
				</span>
				<span className="sd-where__heading-sub">
					{ __( 'Where in the page the code goes', 'scriptdock' ) }
				</span>
			</span>
			<div
				role="radiogroup"
				aria-labelledby="sd-placement-label"
				className="sd-where__radios"
			>
				{ radios.map( ( item ) => {
					const selected = item.value === draft.location;
					const disabled = readOnly || ! allowed( item );
					return (
						<button
							key={ item.value }
							type="button"
							role="radio"
							aria-checked={ selected }
							aria-disabled={ disabled || undefined }
							title={
								! allowed( item )
									? __(
											'This code type cannot go here.',
											'scriptdock'
										)
									: undefined
							}
							className="sd-where__radio"
							onClick={ () =>
								! disabled &&
								onChange( { location: item.value } )
							}
						>
							<span
								className="sd-where__ring"
								aria-hidden="true"
							/>
							{ item.short }
						</button>
					);
				} ) }
				{ groups.length > 0 && (
					<span
						className={ cx(
							'sd-select',
							'sd-where__more',
							inMore && 'is-selected'
						) }
					>
						<select
							className="sd-select__control"
							aria-label={ __( 'More placements', 'scriptdock' ) }
							value={ inMore ? draft.location : '' }
							disabled={ readOnly }
							onChange={ ( event ) =>
								event.target.value &&
								onChange( { location: event.target.value } )
							}
						>
							<option value="">
								{ __( 'More placements…', 'scriptdock' ) }
							</option>
							{ groups.map( ( group ) => (
								<optgroup
									key={ group.label }
									label={ group.label }
								>
									{ group.options.map( ( item ) => (
										<option
											key={ item.value }
											value={ item.value }
										>
											{ item.label }
										</option>
									) ) }
								</optgroup>
							) ) }
						</select>
						<span className="sd-select__chevron" aria-hidden="true">
							<Icon
								name="chevron-down"
								size={ 16 }
								stroke={ 2 }
							/>
						</span>
					</span>
				) }
			</div>

			{ [ 'before_paragraph', 'after_paragraph' ].includes(
				draft.location
			) && (
				<label
					className="sd-where__inline-field"
					htmlFor="sd-where-paragraph"
				>
					{ __( 'Paragraph', 'scriptdock' ) }
					<input
						id="sd-where-paragraph"
						type="number"
						className="sd-input sd-where__small-input"
						min={ 1 }
						max={ 100 }
						value={ args.paragraph || 1 }
						readOnly={ readOnly }
						onChange={ ( event ) =>
							setArgs( {
								paragraph: Math.max(
									1,
									Number( event.target.value ) || 1
								),
							} )
						}
					/>
				</label>
			) }
			{ draft.location === 'between_posts' && (
				<label
					className="sd-where__inline-field"
					htmlFor="sd-where-every"
				>
					{ __( 'Every', 'scriptdock' ) }
					<input
						id="sd-where-every"
						type="number"
						className="sd-input sd-where__small-input"
						min={ 1 }
						max={ 50 }
						value={ args.every || 3 }
						readOnly={ readOnly }
						onChange={ ( event ) =>
							setArgs( {
								every: Math.max(
									1,
									Number( event.target.value ) || 1
								),
							} )
						}
					/>
					{ __( 'posts', 'scriptdock' ) }
				</label>
			) }
			{ draft.location === 'custom_hook' && (
				<label
					className="sd-where__stack-field"
					htmlFor="sd-where-hook"
				>
					{ __( 'Hook name', 'scriptdock' ) }
					<input
						id="sd-where-hook"
						type="text"
						className="sd-input sd-input--mono"
						dir="ltr"
						value={ args.hook || '' }
						placeholder="woocommerce_thankyou"
						readOnly={ readOnly }
						onChange={ ( event ) =>
							setArgs( { hook: event.target.value.trim() } )
						}
					/>
				</label>
			) }

			{ showPriority && (
				<label
					className="sd-where__inline-field sd-where__priority"
					htmlFor="sd-where-priority"
				>
					{ __( 'Priority', 'scriptdock' ) }
					<input
						id="sd-where-priority"
						type="number"
						className="sd-input sd-where__small-input"
						value={ draft.priority }
						min={ -9999 }
						max={ 9999 }
						readOnly={ readOnly }
						onChange={ ( event ) =>
							onChange( {
								priority: Math.max(
									-9999,
									Math.min(
										9999,
										Number( event.target.value ) || 0
									)
								),
							} )
						}
					/>
					<span className="sd-where__muted">
						{ __( 'Lower runs first', 'scriptdock' ) }
					</span>
				</label>
			) }
			{ draft.location === 'shortcode' && shortcode && (
				<CopyChip value={ shortcode } action />
			) }
			{ draft.location === 'shortcode' && ! shortcode && (
				<span className="sd-where__muted">
					{ __(
						'You place this one by hand. The shortcode appears once the snippet is saved.',
						'scriptdock'
					) }
				</span>
			) }
			{ hook && draft.location !== 'shortcode' && (
				<span className="sd-where__hook" dir="ltr">
					{ sprintf(
						/* translators: 1: hook name, 2: priority number. */
						__( '%1$s · priority %2$d', 'scriptdock' ),
						hook,
						draft.priority
					) }
				</span>
			) }
		</div>
	);
}

/**
 * Rules set in Advanced rules that this card cannot draw.
 *
 * @param {Object}   props            Props.
 * @param {Function} props.onAdvanced Opens Advanced rules.
 * @param {boolean}  props.readOnly   Nothing can change.
 * @return {Element} The note.
 */
function CustomRules( { onAdvanced, readOnly } ) {
	return (
		<div className="sd-where__custom">
			<span className="sd-where__heading-title">
				{ __( 'Custom rules', 'scriptdock' ) }
			</span>
			<p className="sd-where__muted">
				{ __(
					'These rules were set up in Advanced rules, so they are changed there. Placement and priority still work here.',
					'scriptdock'
				) }
			</p>
			{ ! readOnly && (
				<button
					type="button"
					className="sd-where__link"
					onClick={ onAdvanced }
				>
					{ __( 'Edit advanced rules', 'scriptdock' ) }
				</button>
			) }
		</div>
	);
}

/**
 * A line about rules from Advanced rules that sit alongside the pages
 * picked here (content types, special pages, visitor details).
 *
 * @param {Object} props        Props.
 * @param {Object} props.target Targeting draft.
 * @return {Element|null} The note.
 */
function ExtraRules( { target } ) {
	const { content, audience, time } = target;
	const extra =
		content.types.length +
		content.special.length +
		content.children.length +
		content.urls.filter( ( row ) => row.operator !== 'starts_with' )
			.length +
		audience.roles.length +
		audience.users.length +
		audience.browsers.length +
		audience.os.length +
		audience.languages.length +
		audience.referrer.values.length +
		audience.params.length +
		audience.cookies.length +
		audience.postMeta.length +
		audience.userMeta.length +
		( audience.php ? 1 : 0 ) +
		( time.from && time.to ? 1 : 0 ) +
		( target.schedule.start || target.schedule.end ? 1 : 0 );
	if ( ! extra ) {
		return null;
	}
	return (
		<p className="sd-where__note">
			{ sprintf(
				/* translators: %d: number of other rules. */
				_n(
					'%d more rule is set in Advanced rules. It is kept as it is.',
					'%d more rules are set in Advanced rules. They are kept as they are.',
					extra,
					'scriptdock'
				),
				extra
			) }
		</p>
	);
}

/**
 * Pages and content: the scope, then the picker.
 *
 * @param {Object}   props           Props.
 * @param {Object}   props.target    Targeting draft.
 * @param {Function} props.patch     Changes it.
 * @param {string}   props.scope     all, pick or except.
 * @param {Array}    props.pageTypes Picker tabs.
 * @param {boolean}  props.readOnly  Nothing can change.
 * @return {Element} The column.
 */
function Pages( { target, patch, scope, pageTypes, readOnly } ) {
	return (
		<>
			<div className="sd-where__pages-head">
				<span className="sd-where__heading-title" id="sd-pages-label">
					{ __( 'Pages & content', 'scriptdock' ) }
				</span>
				<SegmentedControl
					label={ __( 'Scope', 'scriptdock' ) }
					className="sd-where__scope"
					value={ scope }
					onChange={ ( next ) =>
						! readOnly &&
						patch( ( old ) => ( {
							...old,
							scope: SCOPE_TO_MODEL[ next ],
						} ) )
					}
					options={ [
						{
							value: 'all',
							label: __( 'Everywhere', 'scriptdock' ),
						},
						{
							value: 'pick',
							label: __( 'Only these', 'scriptdock' ),
						},
						{
							value: 'except',
							label: __( 'All except', 'scriptdock' ),
						},
					] }
				/>
			</div>
			{ scope === 'all' ? (
				<p className="sd-where__everywhere">
					{ __(
						'Runs on every page of the site, including pages you add later.',
						'scriptdock'
					) }
				</p>
			) : (
				<>
					<span className="sd-where__hint">
						{ scope === 'pick'
							? __( 'Tick where it should run', 'scriptdock' )
							: __(
									'Tick where it should not run',
									'scriptdock'
								) }
					</span>
					<Picker
						target={ target }
						patch={ patch }
						pageTypes={ pageTypes }
						readOnly={ readOnly }
					/>
				</>
			) }
		</>
	);
}

/**
 * The picker: a tab per content type, search, tick rows, and the picked
 * items as chips.
 *
 * @param {Object}   props           Props.
 * @param {Object}   props.target    Targeting draft.
 * @param {Function} props.patch     Changes it.
 * @param {Array}    props.pageTypes Tabs: value (post type or "terms"),
 *                                   label.
 * @param {boolean}  props.readOnly  Nothing can change.
 * @return {Element} The picker.
 */
function Picker( { target, patch, pageTypes, readOnly } ) {
	const [ tab, setTab ] = useState( pageTypes[ 0 ]?.value || 'page' );
	const [ search, setSearch ] = useState( '' );
	const [ rows, setRows ] = useState( null );
	const [ known, setKnown ] = useState( {} ); // "post-12" / "term-5" => item.
	const { posts, terms } = target.content;

	const remember = ( items, kind ) =>
		setKnown( ( current ) => {
			const next = { ...current };
			items.forEach( ( item ) => {
				next[ `${ kind }-${ item.id }` ] = { ...item, kind };
			} );
			return next;
		} );

	// What is already picked: titles and types for the chips and counts.
	const missingPosts = posts.filter( ( id ) => ! known[ `post-${ id }` ] );
	const missingTerms = terms.filter( ( id ) => ! known[ `term-${ id }` ] );
	const missingKey = `${ missingPosts.join() }|${ missingTerms.join() }`;
	useEffect( () => {
		if ( missingPosts.length ) {
			getContent( { type: 'page', include: missingPosts } )
				.then( ( response ) => remember( response.items, 'post' ) )
				.catch( () => {} );
		}
		if ( missingTerms.length ) {
			getTerms( { include: missingTerms } )
				.then( ( response ) => remember( response.items, 'term' ) )
				.catch( () => {} );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ missingKey ] );

	// The list for the open tab, following the search.
	useEffect( () => {
		let live = true;
		setRows( null );
		const timer = window.setTimeout(
			() => {
				const request =
					tab === 'terms'
						? getTerms( { search, per_page: 50 } )
						: getContent( {
								type: tab,
								search,
								per_page: 50,
								orderby:
									tab === 'page' ? 'menu_order' : 'title',
							} );
				request
					.then( ( response ) => {
						if ( live ) {
							setRows( response.items );
							remember(
								response.items,
								tab === 'terms' ? 'term' : 'post'
							);
						}
					} )
					.catch( () => live && setRows( [] ) );
			},
			search ? SEARCH_DELAY : 0
		);
		return () => {
			live = false;
			window.clearTimeout( timer );
		};
	}, [ tab, search ] );

	const toggle = ( kind, id ) =>
		! readOnly &&
		patch( ( old ) => {
			const key = kind === 'term' ? 'terms' : 'posts';
			const list = old.content[ key ];
			const next = list.includes( id )
				? list.filter( ( value ) => value !== id )
				: [ ...list, id ];
			return { ...old, content: { ...old.content, [ key ]: next } };
		} );

	const clearAll = () =>
		patch( ( old ) => ( {
			...old,
			content: { ...old.content, posts: [], terms: [] },
		} ) );

	const typeOf = ( id ) => known[ `post-${ id }` ]?.type;
	const tabCount = ( value ) =>
		value === 'terms'
			? terms.length
			: posts.filter( ( id ) => typeOf( id ) === value ).length;

	const singular = {
		page: __( 'Page', 'scriptdock' ),
		post: __( 'Post', 'scriptdock' ),
		product: __( 'Product', 'scriptdock' ),
	};
	const placeholders = {
		page: __( 'Search pages…', 'scriptdock' ),
		post: __( 'Search posts…', 'scriptdock' ),
		product: __( 'Search products…', 'scriptdock' ),
		terms: __( 'Search categories…', 'scriptdock' ),
	};

	// Terms gather under their taxonomy; pages, posts and products are one
	// list, children indented under their parent.
	const groups = [];
	( rows || [] ).forEach( ( row ) => {
		const name = tab === 'terms' ? row.taxonomy_label : '';
		let group = groups.find( ( entry ) => entry.name === name );
		if ( ! group ) {
			group = { name, items: [] };
			groups.push( group );
		}
		group.items.push( row );
	} );

	const chips = [
		...posts.map( ( id ) => {
			const item = known[ `post-${ id }` ];
			return {
				key: `post-${ id }`,
				kind: 'post',
				id,
				label: item ? singular[ item.type ] || item.type : '',
				title: item ? item.title : `#${ id }`,
			};
		} ),
		...terms.map( ( id ) => {
			const item = known[ `term-${ id }` ];
			return {
				key: `term-${ id }`,
				kind: 'term',
				id,
				label: item ? item.taxonomy_label : '',
				title: item ? item.name : `#${ id }`,
			};
		} ),
	];
	const total = pickedCount( target.content );

	return (
		<div className="sd-picker">
			<div className="sd-picker__bar">
				<div
					role="tablist"
					aria-label={ __( 'Content type', 'scriptdock' ) }
					className="sd-picker__tabs"
				>
					{ pageTypes.map( ( item ) => {
						const count = tabCount( item.value );
						return (
							<button
								key={ item.value }
								type="button"
								role="tab"
								aria-selected={ tab === item.value }
								className="sd-picker__tab"
								onClick={ () => {
									setTab( item.value );
									setSearch( '' );
								} }
							>
								{ item.label }
								<span
									className={ cx(
										'sd-picker__count',
										count > 0 && 'is-on'
									) }
								>
									{ count }
								</span>
							</button>
						);
					} ) }
				</div>
				<span className="sd-search sd-picker__search">
					<span className="sd-search__icon" aria-hidden="true">
						<Icon name="search" size={ 14 } stroke={ 2 } />
					</span>
					<input
						type="search"
						className="sd-input"
						aria-label={ __( 'Search content', 'scriptdock' ) }
						placeholder={ placeholders[ tab ] || placeholders.page }
						value={ search }
						onChange={ ( event ) =>
							setSearch( event.target.value )
						}
					/>
				</span>
			</div>
			<div
				className="sd-picker__list"
				role="group"
				aria-label={ __( 'Content', 'scriptdock' ) }
				aria-busy={ rows === null || undefined }
			>
				{ rows === null && (
					<span className="sd-picker__empty">
						{ __( 'Loading…', 'scriptdock' ) }
					</span>
				) }
				{ rows && ! rows.length && (
					<span className="sd-picker__empty">
						{ __( 'Nothing matches that search.', 'scriptdock' ) }
					</span>
				) }
				{ groups.map( ( group ) => (
					<div
						key={ group.name || 'all' }
						className="sd-picker__group"
					>
						{ group.name && (
							<span className="sd-picker__overline">
								{ group.name }
							</span>
						) }
						{ group.items.map( ( row ) => {
							const kind = tab === 'terms' ? 'term' : 'post';
							const checked =
								kind === 'term'
									? terms.includes( row.id )
									: posts.includes( row.id );
							return (
								<button
									key={ row.id }
									type="button"
									role="checkbox"
									aria-checked={ checked }
									aria-disabled={ readOnly || undefined }
									className={ cx(
										'sd-picker__row',
										( row.parent && row.parent.id ) ||
											( kind === 'term' && row.parent )
											? 'is-child'
											: ''
									) }
									onClick={ () => toggle( kind, row.id ) }
								>
									<span
										className="sd-picker__box"
										aria-hidden="true"
									>
										<Icon
											name="check"
											size={ 11 }
											stroke={ 3.4 }
										/>
									</span>
									<span
										className="sd-picker__title"
										dir="auto"
									>
										{ row.title || row.name }
									</span>
									{ row.status === 'draft' && (
										<span className="sd-picker__draft">
											{ __( 'Draft', 'scriptdock' ) }
										</span>
									) }
									<span className="sd-picker__path" dir="ltr">
										{ row.path ||
											( row.slug
												? `/${ row.slug }/`
												: '' ) }
									</span>
								</button>
							);
						} ) }
					</div>
				) ) }
			</div>
			<div className="sd-picker__footer">
				<span className="sd-picker__selected">
					{ total
						? sprintf(
								/* translators: %d: number of pages picked. */
								_n(
									'%d selected',
									'%d selected',
									total,
									'scriptdock'
								),
								total
							)
						: __( 'Nothing selected yet', 'scriptdock' ) }
				</span>
				{ chips.map( ( chip ) => (
					<span key={ chip.key } className="sd-picker__chip">
						{ chip.label && (
							<span className="sd-picker__chip-kind">
								{ chip.label }
							</span>
						) }
						<span dir="auto">{ chip.title }</span>
						{ ! readOnly && (
							<button
								type="button"
								className="sd-picker__chip-remove"
								aria-label={ sprintf(
									/* translators: %s: page title. */
									__( 'Remove %s', 'scriptdock' ),
									chip.title
								) }
								onClick={ () => toggle( chip.kind, chip.id ) }
							>
								<Icon name="close" size={ 8 } stroke={ 3.4 } />
							</button>
						) }
					</span>
				) ) }
				{ total > 0 && ! readOnly && (
					<button
						type="button"
						className="sd-where__link sd-picker__clear"
						onClick={ clearAll }
					>
						{ __( 'Clear all', 'scriptdock' ) }
					</button>
				) }
			</div>
		</div>
	);
}

/**
 * Audience: everyone, logged-in or logged-out visitors.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.target   Targeting draft.
 * @param {Function} props.patch    Changes it.
 * @param {boolean}  props.readOnly Nothing can change.
 * @return {Element} The tab.
 */
function AudienceTab( { target, patch, readOnly } ) {
	return (
		<>
			<span className="sd-where__heading-title" id="sd-audience-label">
				{ __( 'Who sees it', 'scriptdock' ) }
			</span>
			<SegmentedControl
				label={ __( 'Visitors', 'scriptdock' ) }
				value={ target.audience.loggedIn || '' }
				onChange={ ( loggedIn ) =>
					! readOnly &&
					patch( ( old ) => ( {
						...old,
						audience: { ...old.audience, loggedIn },
					} ) )
				}
				options={ [
					{ value: '', label: __( 'Everyone', 'scriptdock' ) },
					{
						value: 'logged_in',
						label: __( 'Logged in', 'scriptdock' ),
					},
					{
						value: 'logged_out',
						label: __( 'Logged out', 'scriptdock' ),
					},
				] }
			/>
		</>
	);
}

/**
 * Devices: desktop, and mobile with tablets. WordPress tells phones and
 * tablets apart from desktops but not from each other, so they go
 * together. At least one stays on.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.target   Targeting draft.
 * @param {Function} props.patch    Changes it.
 * @param {boolean}  props.readOnly Nothing can change.
 * @return {Element} The tab.
 */
function DevicesTab( { target, patch, readOnly } ) {
	const all = [ 'desktop', 'mobile' ];
	const on = target.audience.devices.length ? target.audience.devices : all;
	const labels = {
		desktop: __( 'Desktop', 'scriptdock' ),
		mobile: __( 'Mobile and tablet', 'scriptdock' ),
	};
	const flip = ( device ) => {
		const next = on.includes( device )
			? on.filter( ( value ) => value !== device )
			: [ ...on, device ];
		if ( ! next.length || readOnly ) {
			return;
		}
		patch( ( old ) => ( {
			...old,
			audience: {
				...old.audience,
				devices: next.length === all.length ? [] : next,
			},
		} ) );
	};
	return (
		<>
			<span className="sd-where__heading-title">
				{ __( 'Devices', 'scriptdock' ) }
			</span>
			<div className="sd-where__toggles">
				{ all.map( ( device ) => {
					const pressed = on.includes( device );
					return (
						<button
							key={ device }
							type="button"
							aria-pressed={ pressed }
							aria-disabled={
								( pressed && on.length === 1 ) ||
								readOnly ||
								undefined
							}
							className="sd-where__toggle"
							onClick={ () => flip( device ) }
						>
							{ pressed && (
								<Icon name="check" size={ 13 } stroke={ 2.6 } />
							) }
							{ labels[ device ] }
						</button>
					);
				} ) }
			</div>
			<p className="sd-where__warning">
				<strong>{ __( 'Caching:', 'scriptdock' ) }</strong>{ ' ' }
				{ __(
					'device rules may not work if your site uses full-page caching.',
					'scriptdock'
				) }
			</p>
		</>
	);
}

/**
 * Schedule: always, or certain days of the week.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.target   Targeting draft.
 * @param {Function} props.patch    Changes it.
 * @param {string}   props.timezone Site timezone.
 * @param {boolean}  props.readOnly Nothing can change.
 * @return {Element} The tab.
 */
function ScheduleTab( { target, patch, timezone, readOnly } ) {
	const days = target.time.days;
	const [ certain, setCertain ] = useState( days.length > 0 );
	const names = useMemo(
		() => [
			[ '1', __( 'Mon', 'scriptdock' ) ],
			[ '2', __( 'Tue', 'scriptdock' ) ],
			[ '3', __( 'Wed', 'scriptdock' ) ],
			[ '4', __( 'Thu', 'scriptdock' ) ],
			[ '5', __( 'Fri', 'scriptdock' ) ],
			[ '6', __( 'Sat', 'scriptdock' ) ],
			[ '7', __( 'Sun', 'scriptdock' ) ],
		],
		[]
	);
	const setDays = ( next ) =>
		patch( ( old ) => ( { ...old, time: { ...old.time, days: next } } ) );
	return (
		<>
			<SegmentedControl
				label={ __( 'Schedule', 'scriptdock' ) }
				value={ certain ? 'days' : 'always' }
				onChange={ ( value ) => {
					if ( readOnly ) {
						return;
					}
					setCertain( value === 'days' );
					if ( value === 'always' ) {
						setDays( [] );
					}
				} }
				options={ [
					{ value: 'always', label: __( 'Always', 'scriptdock' ) },
					{
						value: 'days',
						label: __( 'Certain days', 'scriptdock' ),
					},
				] }
			/>
			{ certain && (
				<>
					<div
						className="sd-where__days"
						role="group"
						aria-label={ __( 'Days', 'scriptdock' ) }
					>
						{ names.map( ( [ value, label ] ) => {
							const pressed = days.includes( value );
							return (
								<button
									key={ value }
									type="button"
									aria-pressed={ pressed }
									className="sd-where__day"
									onClick={ () =>
										! readOnly &&
										setDays(
											pressed
												? days.filter(
														( day ) => day !== value
													)
												: [ ...days, value ].sort()
										)
									}
								>
									{ label }
								</button>
							);
						} ) }
					</div>
					<span className="sd-where__muted">
						{ sprintf(
							/* translators: %s: timezone name, for example "Europe/London". */
							__( 'Site timezone: %s', 'scriptdock' ),
							timezone
						) }
					</span>
				</>
			) }
		</>
	);
}

/**
 * URL rules: also match URLs starting with a path.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.target   Targeting draft.
 * @param {Function} props.patch    Changes it.
 * @param {boolean}  props.readOnly Nothing can change.
 * @return {Element} The tab.
 */
function UrlTab( { target, patch, readOnly } ) {
	const row = startsWithRow( target.content );
	const set = ( value ) =>
		patch( ( old ) => {
			const others = old.content.urls.filter(
				( entry ) => entry.operator !== 'starts_with'
			);
			return {
				...old,
				content: {
					...old.content,
					urls: value
						? [ ...others, { operator: 'starts_with', value } ]
						: others,
				},
			};
		} );
	return (
		<label className="sd-where__stack-field" htmlFor="sd-where-url">
			<span className="sd-where__heading-title">
				{ __( 'Also match URLs starting with', 'scriptdock' ) }
			</span>
			<input
				id="sd-where-url"
				type="text"
				className="sd-input sd-input--mono sd-where__url"
				dir="ltr"
				placeholder="/brewing-guides/"
				aria-label={ __( 'URL starts with', 'scriptdock' ) }
				value={ row ? row.value : '' }
				readOnly={ readOnly }
				onChange={ ( event ) => set( event.target.value ) }
			/>
			{ target.scope === 'all' && (
				<span className="sd-where__muted">
					{ __(
						'It already runs everywhere. Choose Only these or All except under Where it runs for this to count.',
						'scriptdock'
					) }
				</span>
			) }
		</label>
	);
}
