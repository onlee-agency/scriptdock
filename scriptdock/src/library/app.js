/**
 * S10: the Library. Ready-made snippets that ship with the plugin. A card
 * per template; the card or its Use button opens the setup modal, where the
 * IDs, placement and pages are chosen and the snippet is added in one step.
 */
import { useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { Button, Pills, SearchField, TypeChip, cx } from '../components';
import SetupModal from './setup-modal';

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot The library, placements and links.
 * @return {Element} The screen.
 */
export default function App( { boot } ) {
	const [ data, setData ] = useState( boot.item );
	const [ category, setCategory ] = useState( 'all' );
	const [ search, setSearch ] = useState( '' );
	const [ open, setOpen ] = useState( null );

	const shown = useMemo( () => {
		const words = search.trim().toLowerCase();
		return data.templates.filter( ( template ) => {
			if ( category !== 'all' && template.category !== category ) {
				return false;
			}
			return (
				! words ||
				`${ template.title } ${ template.description } ${ template.category_label }`
					.toLowerCase()
					.includes( words )
			);
		} );
	}, [ data.templates, category, search ] );

	// Whether each template is on the site, for the "Added" mark.
	const markAdded = ( id, added ) =>
		setData( ( old ) => ( {
			...old,
			templates: old.templates.map( ( item ) =>
				item.id === id ? { ...item, added } : item
			),
		} ) );

	return (
		<div className="sd-library">
			<div className="sd-library__head">
				<h1 className="sd-library__title">
					{ __( 'Library', 'scriptdock' ) }
				</h1>
				<p className="sd-library__intro">
					{ __(
						'Ready-made snippets. Fill in your IDs, pick where it runs, and add it in one step.',
						'scriptdock'
					) }
				</p>
			</div>

			<div className="sd-library__tools">
				<Pills
					label={ __( 'Categories', 'scriptdock' ) }
					items={ data.categories.map( ( entry ) => ( {
						id: entry.key,
						label: entry.label,
						count: entry.count,
					} ) ) }
					current={ category }
					onSelect={ setCategory }
				/>
				<SearchField
					className="sd-library__search"
					label={ __( 'Search the library', 'scriptdock' ) }
					value={ search }
					onChange={ setSearch }
					placeholder={ __( 'Search the library…', 'scriptdock' ) }
				/>
			</div>

			{ shown.length === 0 ? (
				<div className="sd-library__empty">
					<h2 className="sd-library__empty-title">
						{ sprintf(
							/* translators: %s: what was searched for. */
							__( 'Nothing matches “%s”', 'scriptdock' ),
							search.trim()
						) }
					</h2>
					<p className="sd-library__empty-text">
						{ __(
							'The library covers the most common needs. For anything else, write it yourself. A blank HTML snippet takes a minute.',
							'scriptdock'
						) }
					</p>
					<div className="sd-library__empty-actions">
						<Button
							variant="primary"
							href={ addQueryArgs( boot.urls.new, {
								type: 'html',
							} ) }
						>
							{ __( 'New snippet', 'scriptdock' ) }
						</Button>
						<Button
							onClick={ () => {
								setSearch( '' );
								setCategory( 'all' );
							} }
						>
							{ __( 'Clear search', 'scriptdock' ) }
						</Button>
					</div>
				</div>
			) : (
				<section
					className="sd-library__grid"
					aria-labelledby="sd-library-grid"
				>
					<h2 id="sd-library-grid" className="sd-visually-hidden">
						{ __( 'Templates', 'scriptdock' ) }
					</h2>
					{ shown.map( ( template ) => (
						<Card
							key={ template.id }
							template={ template }
							onOpen={ () => setOpen( template ) }
						/>
					) ) }
				</section>
			) }

			{ open && (
				<SetupModal
					key={ open.id }
					template={ open }
					boot={ boot }
					onClose={ () => setOpen( null ) }
					onAdded={ ( added ) => markAdded( open.id, added ) }
				/>
			) }
		</div>
	);
}

/**
 * One template. The name is the button that opens the setup modal and
 * stretches over the whole card; Use opens the same modal.
 *
 * @param {Object}   props          Props.
 * @param {Object}   props.template Template.
 * @param {Function} props.onOpen   Opens the setup modal.
 * @return {Element} The card.
 */
function Card( { template, onOpen } ) {
	const blocked = !! template.blocked;
	return (
		<article
			className={ cx( 'sd-libcard', blocked && 'is-blocked' ) }
			aria-labelledby={ `sd-libcard-${ template.id }` }
		>
			<div className="sd-libcard__top">
				{ template.types.map( ( type ) => (
					<TypeChip key={ type } type={ type } size="sm" />
				) ) }
				<span className="sd-libcard__category">
					{ template.category_label }
				</span>
				{ template.added && (
					<span className="sd-libcard__added">
						{ __( 'Added', 'scriptdock' ) }
					</span>
				) }
			</div>
			<h3
				className="sd-libcard__name"
				id={ `sd-libcard-${ template.id }` }
			>
				{ blocked ? (
					template.title
				) : (
					<button
						type="button"
						className="sd-libcard__open"
						onClick={ onOpen }
					>
						{ template.title }
					</button>
				) }
			</h3>
			<p className="sd-libcard__text">{ template.description }</p>
			<div className="sd-libcard__footer">
				{ blocked ? (
					<span className="sd-libcard__blocked">
						{ template.blocked }
					</span>
				) : (
					<>
						<span className="sd-libcard__where">
							{ template.placement }
						</span>
						<Button
							variant="primary"
							size="sm"
							className="sd-libcard__use"
							onClick={ onOpen }
							aria-label={ sprintf(
								/* translators: %s: template name. */
								__( 'Use %s', 'scriptdock' ),
								template.title
							) }
						>
							{ __( 'Use', 'scriptdock' ) }
						</Button>
					</>
				) }
			</div>
		</article>
	);
}
