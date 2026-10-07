/**
 * The snippet table: status, snippet, type, where it runs, badges,
 * priority, updated and the row menu.
 *
 * Rows with an error are tinted; rows with an error or a change to review
 * have a locked switch that opens the editor. In the Trash the switch
 * column goes and rows no longer open the editor.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	Badge,
	DropdownMenu,
	Switch,
	Table,
	Tooltip,
	TypeChip,
	cx,
} from '../components';
import {
	ago,
	listBadge,
	lockReason,
	subline,
	switchLabel,
	whereLines,
} from './messages';

/**
 * Column widths from the design's grid: 30 · 56 · 2.2fr · 112 · 1.5fr ·
 * 120 · 60 · 100 · 40, with 10px between columns and 16px at the edges.
 * A cell's width includes its padding, so each fixed width here adds 5px
 * a side (16px at an edge).
 */
const FIXED = {
	status: 66,
	type: 122,
	badges: 130,
	priority: 70,
	updated: 110,
	menu: 61,
};
const FLEX = { snippet: 2.2, where: 1.5 };
const SELECT = 51;

/**
 * Width for each visible column.
 *
 * @param {string[]} keys Visible column keys.
 * @return {Object} Key => CSS width.
 */
function widths( keys ) {
	const fixed = keys.reduce(
		( sum, key ) => sum + ( FIXED[ key ] || 0 ),
		SELECT
	);
	const share = keys.reduce( ( sum, key ) => sum + ( FLEX[ key ] || 0 ), 0 );
	const out = {};
	keys.forEach( ( key ) => {
		if ( FIXED[ key ] ) {
			out[ key ] = `${ FIXED[ key ] }px`;
		} else if ( FLEX[ key ] ) {
			out[ key ] = `calc((100% - ${ fixed }px) * ${ (
				FLEX[ key ] / share
			).toFixed( 4 ) })`;
		}
	} );
	return out;
}

/**
 * @param {Object}   props           Props.
 * @param {Array}    props.items     Snippet rows.
 * @param {boolean}  props.loading   Show skeleton rows.
 * @param {number}   props.skeletons How many skeleton rows.
 * @param {string[]} props.hidden    Columns hidden in Screen Options.
 * @param {string[]} props.folded    Columns left out on narrow screens.
 * @param {boolean}  props.trash     The Trash view.
 * @param {Object}   props.selection Table selection.
 * @param {Object}   props.busy      Snippet IDs whose switch is saving.
 * @param {Function} props.onToggle  Called with a row and the new state.
 * @param {Function} props.onLocked  Called with a row whose switch is locked.
 * @param {Function} props.onTag     Called with a tag ID to filter by.
 * @param {Function} props.menuItems Row => row menu items.
 * @param {Element}  props.empty     Shown when there are no rows.
 * @param {Element}  props.footer    Under the rows (pagination).
 * @return {Element} The table.
 */
export default function SnippetTable( {
	items,
	loading,
	skeletons,
	hidden,
	folded,
	trash,
	selection,
	busy,
	onToggle,
	onLocked,
	onTag,
	menuItems,
	empty,
	footer,
} ) {
	const hides = ( key ) =>
		hidden.includes( key ) ||
		folded.includes( key ) ||
		( trash && key === 'status' );
	const keys = [
		'status',
		'snippet',
		'type',
		'where',
		'badges',
		'priority',
		'updated',
		'menu',
	].filter( ( key ) => ! hides( key ) );
	const width = widths( keys );

	const columns = [
		{
			key: 'status',
			label: __( 'Status', 'scriptdock' ),
			render: ( item ) => (
				<Switch
					checked={ item.active }
					label={ switchLabel( item ) }
					busy={ !! busy[ item.id ] }
					locked={ !! lockReason( item ) }
					onChange={ ( on ) => onToggle( item, on ) }
					onBlockedClick={ () => onLocked( item ) }
				/>
			),
		},
		{
			key: 'snippet',
			label: __( 'Snippet', 'scriptdock' ),
			render: ( item ) => (
				<SnippetCell item={ item } trash={ trash } onTag={ onTag } />
			),
		},
		{
			key: 'type',
			label: __( 'Type', 'scriptdock' ),
			screenOption: true,
			render: ( item ) => <TypeChip type={ item.type } size="list" />,
		},
		{
			key: 'where',
			label: __( 'Where it runs', 'scriptdock' ),
			screenOption: true,
			render: ( item ) => <WhereCell item={ item } />,
		},
		{
			key: 'badges',
			label: __( 'Badges', 'scriptdock' ),
			screenOption: true,
			render: ( item ) => <BadgeCell item={ item } />,
		},
		{
			key: 'priority',
			label: __( 'Priority', 'scriptdock' ),
			screenOption: true,
			render: ( item ) => (
				<span className="sd-snippets__priority">{ item.priority }</span>
			),
		},
		{
			key: 'updated',
			label: __( 'Updated', 'scriptdock' ),
			screenOption: true,
			render: ( item ) => <UpdatedCell item={ item } />,
		},
		{
			key: 'menu',
			label: __( 'Actions', 'scriptdock' ),
			hideLabel: true,
			render: ( item ) => (
				<DropdownMenu
					label={ sprintf(
						/* translators: %s: snippet title. */
						__( 'Actions for %s', 'scriptdock' ),
						item.title
					) }
					align="end"
					items={ menuItems( item ) }
				/>
			),
		},
	].map( ( column ) => ( {
		...column,
		hidden: hides( column.key ),
		width: width[ column.key ],
	} ) );

	return (
		<Table
			caption={ __( 'Snippets', 'scriptdock' ) }
			columns={ columns }
			rows={ items }
			selection={ selection }
			loading={ loading }
			skeletonRows={ skeletons }
			onRowClick={
				trash
					? undefined
					: ( item ) => window.location.assign( item.edit_url )
			}
			rowClassName={ ( item ) =>
				cx(
					item.error && 'is-danger',
					lockReason( item ) === 'review' && 'is-review'
				)
			}
			empty={ empty }
			footer={ footer }
		/>
	);
}

/**
 * Title, then the most useful line about the snippet and its tags. Clicking
 * a tag filters the list by it.
 *
 * @param {Object}   props       Props.
 * @param {Object}   props.item  Snippet row.
 * @param {boolean}  props.trash The Trash view: the title is not a link.
 * @param {Function} props.onTag Called with a tag ID.
 * @return {Element} The cell.
 */
function SnippetCell( { item, trash, onTag } ) {
	const line = subline( item );
	return (
		<div className="sd-table__title">
			{ trash ? (
				<span className="sd-table__primary" dir="auto">
					{ item.title }
				</span>
			) : (
				<a
					className="sd-table__primary"
					href={ item.edit_url }
					dir="auto"
				>
					{ item.title }
				</a>
			) }
			{ ( line.text || item.tags.length > 0 ) && (
				<span className="sd-snippets__sub-row">
					{ line.text && (
						<span
							className={ cx(
								'sd-snippets__sub',
								`is-${ line.kind }`
							) }
							dir={ line.kind === 'shortcode' ? 'ltr' : 'auto' }
						>
							{ line.text }
						</span>
					) }
					{ item.tags.map( ( tag ) => (
						<button
							key={ tag.id }
							type="button"
							className="sd-snippets__tag"
							onClick={ () => onTag( tag.id ) }
							aria-label={ sprintf(
								/* translators: %s: tag name. */
								__( 'Show snippets tagged %s', 'scriptdock' ),
								tag.name
							) }
						>
							{ tag.name }
						</button>
					) ) }
				</span>
			) }
		</div>
	);
}

/**
 * Placement, then the pages.
 *
 * @param {Object} props      Props.
 * @param {Object} props.item Snippet row.
 * @return {Element} The cell.
 */
function WhereCell( { item } ) {
	const [ place, reach ] = whereLines( item );
	return (
		<div className="sd-snippets__where">
			<span className="sd-snippets__place">{ place }</span>
			<span className="sd-snippets__reach" dir="auto">
				{ reach }
			</span>
		</div>
	);
}

/**
 * The one badge the list shows.
 *
 * @param {Object} props      Props.
 * @param {Object} props.item Snippet row.
 * @return {Element|null} The badge.
 */
function BadgeCell( { item } ) {
	const badge = listBadge( item );
	if ( ! badge ) {
		return null;
	}
	return (
		<Badge size="sm" tone={ badge.tone } title={ badge.detail }>
			{ badge.label }
		</Badge>
	);
}

/**
 * When it changed; the date and who changed it on hover and for screen
 * readers.
 *
 * @param {Object} props      Props.
 * @param {Object} props.item Snippet row.
 * @return {Element} The cell.
 */
function UpdatedCell( { item } ) {
	const detail = item.modified.author
		? sprintf(
				/* translators: 1: date and time, 2: person's name. */
				__( '%1$s by %2$s', 'scriptdock' ),
				item.modified.label,
				item.modified.author
			)
		: item.modified.label;
	return (
		<Tooltip text={ detail }>
			<span className="sd-snippets__updated">
				<time dateTime={ item.modified.gmt }>
					{ ago( item.modified.gmt ) || item.modified.human }
				</time>
				<span className="sd-visually-hidden">{ `, ${ detail }` }</span>
			</span>
		</Tooltip>
	);
}
