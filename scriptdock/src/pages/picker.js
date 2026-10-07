/**
 * The content picker on the right of Pages: what the open page holds, the
 * content types, search, "Only with code", and the list.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, Switch, Tooltip, cx } from '../components';

/**
 * What an item holds, in a few words: "2 page · 3 snippets".
 *
 * @param {Object} item List item.
 * @return {string} Label, or '' when it holds nothing.
 */
function codeLabel( item ) {
	const parts = [];
	if ( item.page ) {
		parts.push(
			sprintf(
				/* translators: %d: number of page code slots in use. */
				__( '%d page', 'scriptdock' ),
				item.page
			)
		);
	}
	if ( item.snippets ) {
		parts.push(
			sprintf(
				/* translators: %d: number of snippets. */
				_n( '%d snippet', '%d snippets', item.snippets, 'scriptdock' ),
				item.snippets
			)
		);
	}
	return parts.join( ' · ' );
}

/**
 * A stat tile's number. Running counts the Conditional blocks too, and
 * says so in a tooltip (focusable, so it also shows from the keyboard).
 *
 * @param {Object}      props             Props.
 * @param {number|null} props.value       The number, or null while loading.
 * @param {number|null} props.conditional Conditional blocks in it, for
 *                                        Running; null for the others.
 * @return {Element} The number.
 */
function StatNumber( { value, conditional } ) {
	const number = (
		<span
			className="sd-pagepicker__stat-number"
			tabIndex={ conditional !== null ? 0 : undefined }
		>
			<span className="sd-pagepicker__stat-dot" aria-hidden="true" />
			{ value === null ? '–' : value }
		</span>
	);
	if ( conditional === null ) {
		return number;
	}
	return (
		<Tooltip
			placement="bottom"
			text={ sprintf(
				/* translators: %d: number of conditional blocks. */
				__( 'Includes %d conditional', 'scriptdock' ),
				conditional
			) }
		>
			{ number }
		</Tooltip>
	);
}

/**
 * @param {Object}   props          Props.
 * @param {Object}   props.list     List answer: tab, tabs, items, total,
 *                                  withCode.
 * @param {boolean}  props.loading  The list is loading.
 * @param {Object}   props.query    tab, search, only.
 * @param {Function} props.onQuery  Called with a query change.
 * @param {Object}   props.selected kind and id of the open page.
 * @param {Function} props.onSelect Called with an item.
 * @param {Object}   props.plan     The open page's plan (for the stats).
 * @return {Element} The picker.
 */
export default function Picker( {
	list,
	loading,
	query,
	onQuery,
	selected,
	onSelect,
	plan,
} ) {
	const stats = plan ? plan.stats : null;
	const tiles = [
		[ 'runs', __( 'Running', 'scriptdock' ) ],
		[ 'conditional', __( 'Conditional', 'scriptdock' ) ],
		[ 'skipped', __( 'Skipped', 'scriptdock' ) ],
		[ 'editable', __( 'Editable', 'scriptdock' ) ],
	];
	const tabs = list ? list.tabs : [];
	const tabLabel = (
		tabs.find( ( tab ) => tab.value === query.tab ) || { label: '' }
	).label.toLowerCase();

	const groups = [];
	( list ? list.items : [] ).forEach( ( item ) => {
		let group = groups.find( ( entry ) => entry.name === item.group );
		if ( ! group ) {
			group = { name: item.group, items: [] };
			groups.push( group );
		}
		group.items.push( item );
	} );

	return (
		<aside
			className="sd-pagepicker"
			aria-label={ __( 'Choose content', 'scriptdock' ) }
		>
			<div className="sd-pagepicker__summary">
				<span className="sd-pagepicker__on">
					{ plan
						? sprintf(
								/* translators: %s: page title. */
								__( 'On %s', 'scriptdock' ),
								plan.item.title
							)
						: '' }
				</span>
				<div className="sd-pagepicker__stats">
					{ tiles.map( ( [ key, label ] ) => (
						<div
							key={ key }
							className={ cx(
								'sd-pagepicker__stat',
								`is-${ key }`
							) }
						>
							<StatNumber
								value={ stats ? stats[ key ] : null }
								conditional={
									key === 'runs' && stats
										? stats.conditional
										: null
								}
							/>
							<span className="sd-pagepicker__stat-label">
								{ label }
							</span>
						</div>
					) ) }
				</div>
			</div>
			<div
				className="sd-pagepicker__tabs"
				role="group"
				aria-label={ __( 'Content type', 'scriptdock' ) }
			>
				{ tabs.map( ( tab ) => (
					<button
						key={ tab.value }
						type="button"
						className="sd-pagepicker__tab"
						aria-pressed={ query.tab === tab.value }
						onClick={ () =>
							onQuery( { tab: tab.value, search: '' } )
						}
					>
						{ tab.label }
						<span className="sd-pagepicker__tab-count">
							{ tab.count }
						</span>
					</button>
				) ) }
			</div>
			<div className="sd-pagepicker__filters">
				<span className="sd-search">
					<span className="sd-search__icon" aria-hidden="true">
						<Icon name="search" size={ 16 } />
					</span>
					<input
						type="search"
						className="sd-input"
						aria-label={ __( 'Search content', 'scriptdock' ) }
						placeholder={ sprintf(
							/* translators: %s: content type, for example "pages". */
							__( 'Search %s…', 'scriptdock' ),
							tabLabel
						) }
						value={ query.search }
						onChange={ ( event ) =>
							onQuery( { search: event.target.value } )
						}
					/>
				</span>
				<span className="sd-pagepicker__only">
					<Switch
						size="sm"
						checked={ query.only }
						onChange={ ( only ) => onQuery( { only } ) }
						aria-labelledby="sd-pages-only"
					/>
					<span id="sd-pages-only">
						{ __( 'Only with code', 'scriptdock' ) }
					</span>
					{ list && (
						<span className="sd-pagepicker__only-count">
							{ sprintf(
								/* translators: 1: items with code, 2: all items. */
								__( '%1$d of %2$d', 'scriptdock' ),
								list.withCode,
								list.total
							) }
						</span>
					) }
				</span>
				<span className="sd-pagepicker__note">
					{ __(
						'Counts page code and targeted snippets. Global and site-wide code runs everywhere, so it isn’t counted.',
						'scriptdock'
					) }
				</span>
			</div>
			<div
				className="sd-pagepicker__list"
				role="listbox"
				aria-label={ __( 'Content', 'scriptdock' ) }
				aria-busy={ loading || undefined }
			>
				{ groups.map( ( group ) => (
					<div
						key={ group.name }
						className="sd-pagepicker__group"
						role="group"
						aria-label={ group.name }
					>
						<span
							className="sd-pagepicker__group-name"
							aria-hidden="true"
						>
							{ group.name }
						</span>
						{ group.items.map( ( item ) => {
							const isSelected =
								selected &&
								selected.kind === item.kind &&
								selected.id === item.id;
							const label = codeLabel( item );
							return (
								<button
									key={ `${ item.kind }-${ item.id }` }
									type="button"
									role="option"
									aria-selected={ isSelected }
									className={ cx(
										'sd-pagepicker__item',
										item.child && 'is-child'
									) }
									onClick={ () => onSelect( item ) }
								>
									<span className="sd-pagepicker__item-text">
										<span
											className="sd-pagepicker__item-title"
											dir="auto"
										>
											{ item.title }
										</span>
										<span
											className="sd-pagepicker__item-path"
											dir="ltr"
										>
											{ item.path }
										</span>
									</span>
									{ item.draft && (
										<span className="sd-pagepicker__draft">
											{ __( 'Draft', 'scriptdock' ) }
										</span>
									) }
									{ label && (
										<span className="sd-pagepicker__code">
											<span
												className="sd-pagepicker__code-dot"
												aria-hidden="true"
											/>
											{ label }
										</span>
									) }
								</button>
							);
						} ) }
					</div>
				) ) }
				{ list && ! list.items.length && ! loading && (
					<div className="sd-pagepicker__empty">
						<span className="sd-pagepicker__empty-title">
							{ __( 'Nothing matches', 'scriptdock' ) }
						</span>
						<span>
							{ __(
								'Try another word, or turn off “Only with code”.',
								'scriptdock'
							) }
						</span>
					</div>
				) }
			</div>
		</aside>
	);
}
