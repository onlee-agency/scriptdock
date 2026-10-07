/**
 * The screen's smaller parts: the header, the status pills, the needs-review
 * banner, and the empty states.
 */
import { __ } from '@wordpress/i18n';
import { Banner, Button, EmptyState, Illustration, Pills } from '../components';
import { queryUrl } from './query';

/**
 * Title with the snippet count, the line under it, Manage tags and Import.
 * New snippet lives in the top bar.
 *
 * @param {Object}   props              Props.
 * @param {number}   props.count        All snippets outside the trash.
 * @param {Object}   props.urls         Screen URLs.
 * @param {Function} props.onManageTags Opens Manage tags.
 * @return {Element} The header.
 */
export function Header( { count, urls, onManageTags } ) {
	return (
		<div className="sd-snippets__header">
			<div className="sd-snippets__heading">
				<div className="sd-snippets__title-row">
					<h1 className="sd-snippets__title">
						{ __( 'Snippets', 'scriptdock' ) }
					</h1>
					<span className="sd-snippets__count">
						{ count }
						<span className="sd-visually-hidden">
							{ ' ' + __( 'snippets', 'scriptdock' ) }
						</span>
					</span>
				</div>
				<p className="sd-snippets__subtitle">
					{ __(
						'Every piece of code on your site, in one place.',
						'scriptdock'
					) }
				</p>
			</div>
			<div className="sd-snippets__actions">
				<Button
					className="sd-snippets__manage-tags"
					onClick={ onManageTags }
				>
					{ __( 'Manage tags', 'scriptdock' ) }
				</Button>
				<Button href={ urls.import }>
					{ __( 'Import', 'scriptdock' ) }
				</Button>
			</div>
		</div>
	);
}

/**
 * The six status views with their counts. Needs review and Errors turn red
 * while there is something in them.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.counts   Counts per view.
 * @param {Object}   props.query    Query.
 * @param {string}   props.base     Screen URL.
 * @param {Function} props.onSelect Called with a view.
 * @return {Element} The pills.
 */
export function StatusPills( { counts, query, base, onSelect } ) {
	const views = [
		{ id: 'all', label: __( 'All', 'scriptdock' ) },
		{ id: 'active', label: __( 'Active', 'scriptdock' ) },
		{ id: 'inactive', label: __( 'Inactive', 'scriptdock' ) },
		{
			id: 'review',
			label: __( 'Needs review', 'scriptdock' ),
			alert: true,
		},
		{ id: 'error', label: __( 'Errors', 'scriptdock' ), alert: true },
		{ id: 'trash', label: __( 'Trash', 'scriptdock' ) },
	];
	const items = views.map( ( view ) => ( {
		id: view.id,
		label: view.label,
		count: counts[ view.id ] || 0,
		tone: view.alert && counts[ view.id ] > 0 ? 'danger' : undefined,
		href: queryUrl( base, { ...query, view: view.id, page: 1 } ),
	} ) );
	return (
		<Pills
			label={ __( 'Snippet status', 'scriptdock' ) }
			items={ items }
			current={ query.view }
			onSelect={ onSelect }
		/>
	);
}

/**
 * The banner over the needs-review view.
 *
 * @param {Object}   props            Props.
 * @param {number}   props.count      Snippets to review.
 * @param {boolean}  props.canApprove Whether the user may approve them all.
 * @param {Function} props.onApprove  Approves them all.
 * @return {Element} The banner.
 */
export function ReviewBanner( { count, canApprove, onApprove } ) {
	return (
		<Banner
			tone="danger"
			icon="shield-alert"
			className="sd-banner--side-actions"
			title={ __(
				'These snippets changed outside ScriptDock',
				'scriptdock'
			) }
			actions={
				count > 0 &&
				canApprove && (
					<Button variant="danger" size="sm" onClick={ onApprove }>
						{ __( 'Approve all', 'scriptdock' ) }
					</Button>
				)
			}
		>
			{ __(
				'Possibly by malware or a migration. They are paused until you review them. Compare the changes before approving.',
				'scriptdock'
			) }
		</Banner>
	);
}

/**
 * No snippets at all yet.
 *
 * @param {Object} props      Props.
 * @param {Object} props.urls Screen URLs.
 * @return {Element} The empty state.
 */
export function EmptyList( { urls } ) {
	return (
		<EmptyState
			level={ 2 }
			illustration={
				<Illustration name="empty-snippets" width={ 180 } />
			}
			title={ __( 'Add code to your site in seconds', 'scriptdock' ) }
			text={ __(
				'Tracking pixels, custom CSS, PHP hooks. ScriptDock tests every snippet before it goes live, and switches it off if it breaks anything.',
				'scriptdock'
			) }
			actions={
				<>
					<Button variant="primary" dot="plus" href={ urls.new }>
						{ __( 'New snippet', 'scriptdock' ) }
					</Button>
					<Button href={ urls.library }>
						{ __( 'Browse the library', 'scriptdock' ) }
					</Button>
					<Button variant="tertiary" href={ urls.import }>
						{ __( 'Import from another plugin', 'scriptdock' ) }
					</Button>
				</>
			}
		/>
	);
}

/**
 * Nothing in this view, inside the table card.
 *
 * @param {Object}  props          Props.
 * @param {boolean} props.trash    The Trash view.
 * @param {boolean} props.narrowed A search, type or tag is set.
 * @return {Element} The message.
 */
export function NoRows( { trash, narrowed } ) {
	let title = __( 'No snippets here yet.', 'scriptdock' );
	if ( narrowed ) {
		title = __( 'No snippets match these filters.', 'scriptdock' );
	} else if ( trash ) {
		title = __( 'Trash is empty.', 'scriptdock' );
	}
	return (
		<div className="sd-snippets__none" role="status">
			<p className="sd-snippets__none-title">{ title }</p>
			<p className="sd-snippets__none-text">
				{ __(
					'Try another filter, or start a new snippet.',
					'scriptdock'
				) }
			</p>
		</div>
	);
}

/**
 * The list could not load.
 *
 * @param {Object}   props         Props.
 * @param {string}   props.message Error message.
 * @param {Function} props.onRetry Tries again.
 * @return {Element} The banner.
 */
export function LoadError( { message, onRetry } ) {
	return (
		<Banner
			tone="danger"
			title={ __( 'The snippets could not load', 'scriptdock' ) }
			actions={
				<Button size="sm" onClick={ onRetry }>
					{ __( 'Try again', 'scriptdock' ) }
				</Button>
			}
		>
			{ message }
		</Banner>
	);
}
