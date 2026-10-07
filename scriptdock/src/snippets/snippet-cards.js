/**
 * Snippets as cards, for phones: title, the useful line and the switch on
 * top; type, where it runs and the badge below.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	Badge,
	DropdownMenu,
	Skeleton,
	Switch,
	TypeChip,
	cx,
} from '../components';
import {
	listBadge,
	lockReason,
	subline,
	switchLabel,
	whereLines,
} from './messages';

/**
 * @param {Object}   props           Props.
 * @param {Array}    props.items     Snippet rows.
 * @param {boolean}  props.loading   Loading.
 * @param {boolean}  props.trash     The Trash view: no switch.
 * @param {Object}   props.busy      Snippet IDs whose switch is saving.
 * @param {Function} props.onToggle  Called with a row and the new state.
 * @param {Function} props.onLocked  Called with a row whose switch is locked.
 * @param {Function} props.menuItems Row => row menu items.
 * @return {Element} The cards.
 */
export default function SnippetCards( {
	items,
	loading,
	trash,
	busy,
	onToggle,
	onLocked,
	menuItems,
} ) {
	if ( loading ) {
		return (
			<ul className="sd-cards" aria-hidden="true">
				{ [ 0, 1, 2, 3 ].map( ( index ) => (
					<li key={ index } className="sd-cards__card">
						<Skeleton variant="title" width="60%" shimmer />
						<Skeleton width="80%" />
						<Skeleton variant="pill" />
					</li>
				) ) }
			</ul>
		);
	}
	return (
		<ul className="sd-cards" aria-label={ __( 'Snippets', 'scriptdock' ) }>
			{ items.map( ( item ) => {
				const line = subline( item );
				const [ place, reach ] = whereLines( item );
				const badge = listBadge( item );
				return (
					<li
						key={ item.id }
						className={ cx(
							'sd-cards__card',
							item.error && 'is-danger'
						) }
					>
						<div className="sd-cards__top">
							<div className="sd-cards__text">
								{ trash ? (
									<span
										className="sd-cards__title"
										dir="auto"
									>
										{ item.title }
									</span>
								) : (
									<a
										className="sd-cards__title"
										href={ item.edit_url }
										dir="auto"
									>
										{ item.title }
									</a>
								) }
								{ line.text && (
									<span
										className={ cx(
											'sd-cards__sub',
											`is-${ line.kind }`
										) }
										dir={
											line.kind === 'shortcode'
												? 'ltr'
												: 'auto'
										}
									>
										{ line.text }
									</span>
								) }
							</div>
							{ ! trash && (
								<Switch
									checked={ item.active }
									label={ switchLabel( item ) }
									busy={ !! busy[ item.id ] }
									locked={ !! lockReason( item ) }
									onChange={ ( on ) => onToggle( item, on ) }
									onBlockedClick={ () => onLocked( item ) }
								/>
							) }
						</div>
						<div className="sd-cards__meta">
							<TypeChip type={ item.type } size="xs" />
							<span className="sd-cards__where" dir="auto">
								{ `${ place } · ${ reach }` }
							</span>
							{ badge && (
								<Badge
									size="sm"
									tone={ badge.tone }
									title={ badge.detail }
								>
									{ badge.label }
								</Badge>
							) }
							<DropdownMenu
								className="sd-cards__menu"
								label={ sprintf(
									/* translators: %s: snippet title. */
									__( 'Actions for %s', 'scriptdock' ),
									item.title
								) }
								align="end"
								items={ menuItems( item ) }
							/>
						</div>
					</li>
				);
			} ) }
		</ul>
	);
}
