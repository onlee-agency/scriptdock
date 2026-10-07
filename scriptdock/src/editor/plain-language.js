/**
 * In plain language: where and when the snippet runs, as one sentence that
 * follows every change in the editor, with how many pages match today and a
 * way to see them in Pages.
 */
import { useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { estimate } from '../targeting/api';

// Placements that do not print into front-end pages: no page count.
const NOT_PAGES = [ 'php_admin', 'on_demand', 'shortcode' ];

/**
 * @param {Object}  props           Props.
 * @param {Object}  props.targeting The sentence from the server: parts.
 * @param {boolean} props.pending   A newer sentence is on its way.
 * @param {Object}  props.draft     Editor draft.
 * @param {Object}  props.place     The placement from the bootstrap.
 * @param {string}  props.pagesUrl  The Pages screen, with the first picked
 *                                  page selected when there is one.
 * @return {Element} The card.
 */
export default function PlainLanguage( {
	targeting,
	pending,
	draft,
	place,
	pagesUrl,
} ) {
	const [ match, setMatch ] = useState( null );
	const onPages =
		place &&
		place.context === 'frontend' &&
		! NOT_PAGES.includes( draft.location );
	const rules = JSON.stringify( draft.conditions );

	useEffect( () => {
		if ( ! onPages ) {
			setMatch( null );
			return;
		}
		let live = true;
		const timer = window.setTimeout( () => {
			estimate( draft.conditions )
				.then( ( result ) => live && setMatch( result ) )
				.catch( () => live && setMatch( null ) );
		}, 400 );
		return () => {
			live = false;
			window.clearTimeout( timer );
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ rules, onPages ] );

	const parts = ( targeting && targeting.parts ) || [];
	const after = [];
	if ( draft.options.test_mode ) {
		after.push(
			__( 'Only admins see it while test mode is on.', 'scriptdock' )
		);
	}
	if ( ! draft.active ) {
		after.push( __( 'It is switched off.', 'scriptdock' ) );
	}

	let count = null;
	if ( match ) {
		count = match.exact
			? String( match.count )
			: sprintf(
					/* translators: %d: estimated number of pages. */
					__( '≈ %d', 'scriptdock' ),
					match.count
				);
	}

	return (
		<section
			className="sd-card sd-rail-card sd-plain"
			aria-labelledby="sd-plain-label"
		>
			<h2 id="sd-plain-label" className="sd-rail-card__overline">
				{ __( 'In plain language', 'scriptdock' ) }
			</h2>
			<p
				className="sd-plain__sentence"
				aria-live="polite"
				aria-busy={ pending || undefined }
			>
				{ parts.map( ( part, index ) =>
					part.chip !== undefined ? (
						<strong
							key={ index }
							dir={ part.code ? 'ltr' : undefined }
							className={ part.code ? 'is-code' : undefined }
						>
							{ part.chip }
						</strong>
					) : (
						<span key={ index }>{ part.text }</span>
					)
				) }
				{ after.length > 0 && ' ' + after.join( ' ' ) }
			</p>
			<div className="sd-plain__match">
				{ onPages ? (
					<>
						<span className="sd-plain__count">
							{ count ?? '–' }
						</span>
						<span className="sd-plain__count-label">
							{ match
								? _n(
										'page matches today',
										'pages match today',
										match.count,
										'scriptdock'
									)
								: __( 'pages match today', 'scriptdock' ) }
						</span>
					</>
				) : (
					<span className="sd-plain__count-label">
						{ __( 'Not shown on front-end pages', 'scriptdock' ) }
					</span>
				) }
				<a
					className="sd-rail-card__link sd-plain__see"
					href={ pagesUrl }
				>
					{ __( 'See in Pages', 'scriptdock' ) }
				</a>
			</div>
		</section>
	);
}
