/**
 * S24 on WordPress's lists of pages, posts and products: "Page code" under a
 * title, or the Code column, opens the Page code modal for that page. Saving
 * writes the code straight away and updates the row's Code column.
 */
import apiFetch from '@wordpress/api-fetch';
import { createRoot, useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { ErrorBoundary, ToastProvider, useToast } from '../components';
import PageCodeModal, { SLOT_FIELDS } from '../page-code/modal';

const boot = window.sdWpList || {};

/**
 * Listens for clicks on the row actions and opens the modal.
 *
 * @return {Element|null} The modal, when one is open.
 */
function App() {
	const toast = useToast();
	const [ open, setOpen ] = useState( null );
	const [ saving, setSaving ] = useState( false );

	useEffect( () => {
		const onClick = ( event ) => {
			const link = event.target.closest( '.sd-page-code-open' );
			if ( ! link ) {
				return;
			}
			event.preventDefault();
			const id = Number( link.dataset.post );
			apiFetch( { path: `/scriptdock/v1/pages/post/${ id }` } )
				.then( ( plan ) =>
					setOpen( {
						id,
						title: plan.item.title,
						path: plan.item.path,
						page: plan.page,
					} )
				)
				.catch( ( problem ) =>
					toast.show( {
						tone: 'error',
						message:
							( problem && problem.message ) ||
							__(
								'The page code could not be opened.',
								'scriptdock'
							),
					} )
				);
		};
		document.addEventListener( 'click', onClick );
		return () => document.removeEventListener( 'click', onClick );
	}, [ toast ] );

	if ( ! open ) {
		return null;
	}

	const save = ( draft ) => {
		setSaving( true );
		const page = { position: draft.position };
		SLOT_FIELDS.forEach( ( field ) => {
			page[ field ] = draft[ field ] || '';
		} );
		apiFetch( {
			path: `/scriptdock/v1/pages/post/${ open.id }`,
			method: 'POST',
			data: { page, snippets: {} },
		} )
			.then( () => {
				updateCell( open.id, page );
				setOpen( null );
				toast.show( {
					message: sprintf(
						/* translators: %s: page title. */
						__( 'Page code saved on %s', 'scriptdock' ),
						open.title
					),
				} );
			} )
			.catch( ( problem ) =>
				toast.show( {
					tone: 'error',
					message:
						( problem && problem.message ) ||
						__( 'The page code could not be saved.', 'scriptdock' ),
				} )
			)
			.finally( () => setSaving( false ) );
	};

	return (
		<PageCodeModal
			title={ open.title }
			path={ open.path }
			slots={ boot.slots }
			initial={ open.page }
			codeEditors={ boot.codeEditors }
			theme={ boot.theme }
			mapUrl={ `${ boot.pagesUrl }&item=post-${ open.id }` }
			saving={ saving }
			onDone={ save }
			onClose={ () => setOpen( null ) }
		/>
	);
}

/**
 * Rewrites a row's Code column after its page code is saved.
 *
 * @param {number} id   Post ID.
 * @param {Object} page Saved page code.
 */
function updateCell( id, page ) {
	const cell = document.querySelector( `.sd-code-col[data-post="${ id }"]` );
	if ( ! cell ) {
		return;
	}
	const slots = SLOT_FIELDS.filter( ( field ) =>
		( page[ field ] || '' ).trim()
	).length;
	const snippets = Number( cell.dataset.snippets ) || 0;
	const parts = [];
	if ( slots ) {
		/* translators: %d: number of page code slots with code. */
		parts.push( sprintf( __( '%d page code', 'scriptdock' ), slots ) );
	}
	if ( snippets ) {
		parts.push(
			sprintf(
				/* translators: %d: number of snippets. */
				_n( '%d snippet', '%d snippets', snippets, 'scriptdock' ),
				snippets
			)
		);
	}
	cell.textContent = '';
	if ( ! parts.length ) {
		const none = document.createElement( 'span' );
		none.className = 'sd-code-col__none';
		none.setAttribute( 'aria-label', __( 'None', 'scriptdock' ) );
		none.textContent = '—';
		cell.appendChild( none );
		return;
	}
	const button = document.createElement( 'button' );
	button.type = 'button';
	button.className = 'sd-code-col__open sd-page-code-open';
	button.dataset.post = String( id );
	const dot = document.createElement( 'span' );
	dot.className = 'sd-code-col__dot';
	dot.setAttribute( 'aria-hidden', 'true' );
	button.append( dot, parts.join( ' · ' ) );
	cell.appendChild( button );
}

const root = document.createElement( 'div' );
root.className = 'sd-app sd-wp-list';
document.body.appendChild( root );
createRoot( root ).render(
	<ErrorBoundary label="Page code">
		<ToastProvider>
			<App />
		</ToastProvider>
	</ErrorBoundary>
);
