/**
 * The Snippets screen (S03): header, status pills, toolbar, bulk actions,
 * the table (or cards on phones), the trash, the needs-review view and
 * Manage tags.
 *
 * Every switch, trash and bulk action happens at once and offers Undo.
 * Snippets with an error or a change to review have a locked switch that
 * opens the editor instead.
 */
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { useMediaQuery } from '@wordpress/compose';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	BulkBar,
	Button,
	ConfirmDialog,
	Pagination,
	Select,
	useToast,
} from '../components';
import * as api from './api';
import { initialQuery, isNarrowed, queryUrl } from './query';
import { firstPage, lockReason } from './messages';
import SnippetTable from './snippet-table';
import SnippetCards from './snippet-cards';
import Toolbar, { EmptyTrashButton } from './toolbar';
import TagsModal from './tags-modal';
import { FLASH_KEY } from '../editor/draft';
import {
	EmptyList,
	Header,
	LoadError,
	NoRows,
	ReviewBanner,
	StatusPills,
} from './parts';

const PER_PAGE_CHOICES = [ 20, 50, 100 ];

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot What the server printed for the first view.
 * @return {Element} The screen.
 */
export default function App( { boot } ) {
	const toast = useToast();
	const [ query, setQuery ] = useState( () => initialQuery( boot.query ) );
	const [ perPage, setPerPage ] = useState( boot.perPage );
	const [ hidden, setHidden ] = useState( boot.hiddenColumns || [] );
	const [ data, setData ] = useState( boot.initial );
	const [ loading, setLoading ] = useState( ! boot.initial );
	const [ loadError, setLoadError ] = useState( '' );
	const [ tags, setTags ] = useState( boot.tags || [] );
	const [ selected, setSelected ] = useState( [] );
	const [ busy, setBusy ] = useState( {} );
	const [ tagsOpen, setTagsOpen ] = useState( !! boot.openTags );
	const [ confirm, setConfirm ] = useState( null );

	// A message left by the page before, such as after an import.
	useEffect( () => {
		try {
			const message = window.sessionStorage.getItem( FLASH_KEY );
			if ( message ) {
				window.sessionStorage.removeItem( FLASH_KEY );
				toast.show( { message } );
			}
		} catch {}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// Closing Manage tags leaves focus on the button that opens it, also
	// when the page opened it straight away and nothing had focus.
	const tagsWasOpen = useRef( tagsOpen );
	useEffect( () => {
		if ( tagsWasOpen.current && ! tagsOpen ) {
			document.querySelector( '.sd-snippets__manage-tags' )?.focus();
		}
		tagsWasOpen.current = tagsOpen;
	}, [ tagsOpen ] );

	const phone = useMediaQuery( '(max-width: 782px)' );
	const tablet = useMediaQuery( '(max-width: 1024px)' );

	const counts = data ? data.counts : { all: 0, trash: 0 };
	const items = data ? data.items : [];
	const skipFirst = useRef( !! boot.initial );
	const request = useRef( null );

	// Load the list whenever the query or page size changes.
	const load = useCallback(
		( { quiet = false } = {} ) => {
			if ( request.current ) {
				request.current.abort();
			}
			const controller = new window.AbortController();
			request.current = controller;
			if ( ! quiet ) {
				setLoading( true );
			}
			setLoadError( '' );
			return api
				.fetchList( query, perPage, controller.signal )
				.then( ( response ) => {
					setData( response );
					setLoading( false );
					return response;
				} )
				.catch( ( error ) => {
					if ( api.wasAborted( error ) ) {
						return null;
					}
					setLoading( false );
					setLoadError( api.errorMessage( error ) );
					return null;
				} );
		},
		[ query, perPage ]
	);

	useEffect( () => {
		if ( skipFirst.current ) {
			skipFirst.current = false;
			return;
		}
		load();
	}, [ load ] );

	// The URL follows the query, so a filtered view can be bookmarked.
	useEffect( () => {
		window.history.replaceState(
			null,
			'',
			queryUrl( boot.urls.list, query )
		);
	}, [ query, boot.urls.list ] );

	// Screen Options column toggles: WordPress saves them; the table follows.
	useEffect( () => {
		const onToggle = ( event ) => {
			const box = event.target;
			if (
				! box.classList ||
				! box.classList.contains( 'hide-column-tog' )
			) {
				return;
			}
			const column = box.value;
			setHidden( ( list ) =>
				box.checked
					? list.filter( ( key ) => key !== column )
					: [ ...new Set( [ ...list, column ] ) ]
			);
		};
		document.addEventListener( 'change', onToggle );
		return () => document.removeEventListener( 'change', onToggle );
	}, [] );

	/**
	 * Changes the query; any change but the page goes back to page one and
	 * clears the selection.
	 *
	 * @param {Object} change Query change.
	 */
	const changeQuery = useCallback( ( change ) => {
		setQuery( ( current ) => ( {
			...current,
			...change,
			page: change.page || 1,
		} ) );
		if ( ! change.page ) {
			setSelected( [] );
		}
	}, [] );

	const setRowBusy = ( id, value ) =>
		setBusy( ( current ) => {
			const next = { ...current };
			if ( value ) {
				next[ id ] = value;
			} else {
				delete next[ id ];
			}
			return next;
		} );

	const showError = ( error, extra = {} ) =>
		toast.show( {
			tone: 'error',
			message: api.errorMessage( error ),
			duration: 8000,
			...extra,
		} );

	const openEditor = ( item ) => window.location.assign( item.edit_url );

	/**
	 * What a failed switch-on can offer: Fix it for code errors and changed
	 * code, Retry for everything else.
	 *
	 * @param {Object}   item  Snippet.
	 * @param {Object}   error Error.
	 * @param {Function} retry Tries again.
	 * @return {Object|undefined} Toast action.
	 */
	const failureAction = ( item, error, retry ) => {
		const code = error && error.code;
		if (
			[
				'scriptdock_test_fatal',
				'scriptdock_test_error',
				'scriptdock_syntax',
				'scriptdock_untrusted',
			].includes( code )
		) {
			return {
				label: __( 'Fix it', 'scriptdock' ),
				onClick: () => openEditor( item ),
			};
		}
		if ( code === 'scriptdock_forbidden' ) {
			return undefined;
		}
		return { label: __( 'Retry', 'scriptdock' ), onClick: retry };
	};

	/**
	 * Switches a snippet on or off. The switch moves at once and goes back
	 * on failure; success offers Undo, which switches it back.
	 *
	 * @param {Object}  item   Snippet.
	 * @param {boolean} on     New state.
	 * @param {boolean} isUndo Undoing an earlier toggle: no second Undo.
	 */
	const toggle = ( item, on, isUndo = false ) => {
		setRowBusy( item.id, 'toggle' );
		setData( ( current ) => ( {
			...current,
			items: current.items.map( ( row ) =>
				row.id === item.id ? { ...row, active: on } : row
			),
		} ) );
		api.act( item.id, on ? 'activate' : 'deactivate' )
			.then( () => {
				load( { quiet: true } );
				toast.show( {
					message: on
						? sprintf(
								/* translators: %s: snippet title. */
								__( '“%s” turned on', 'scriptdock' ),
								item.title
							)
						: sprintf(
								/* translators: %s: snippet title. */
								__( '“%s” turned off', 'scriptdock' ),
								item.title
							),
					undo: isUndo
						? undefined
						: () => toggle( { ...item, active: on }, ! on, true ),
				} );
			} )
			.catch( ( error ) => {
				setData( ( current ) => ( {
					...current,
					items: current.items.map( ( row ) =>
						row.id === item.id
							? { ...row, active: item.active }
							: row
					),
				} ) );
				const message = on
					? sprintf(
							/* translators: 1: snippet title, 2: why. */
							__( 'Couldn’t turn on “%1$s”: %2$s', 'scriptdock' ),
							item.title,
							api.errorMessage( error )
						)
					: sprintf(
							/* translators: 1: snippet title, 2: why. */
							__(
								'Couldn’t turn off “%1$s”: %2$s',
								'scriptdock'
							),
							item.title,
							api.errorMessage( error )
						);
				toast.show( {
					tone: 'error',
					message,
					action: failureAction( item, error, () =>
						toggle( item, on, isUndo )
					),
					duration: 8000,
				} );
				// A failed trial records an error on the snippet; show it.
				load( { quiet: true } );
			} )
			.finally( () => setRowBusy( item.id, null ) );
	};

	// A locked switch: errors and changed code are dealt with in the
	// editor; a missing right is explained.
	const onLocked = ( item ) => {
		if ( lockReason( item ) === 'rights' ) {
			toast.show( {
				message:
					item.locked_reason ||
					__(
						'Only an administrator who can edit PHP can switch it on.',
						'scriptdock'
					),
			} );
			return;
		}
		openEditor( item );
	};

	const duplicate = ( item ) =>
		api
			.act( item.id, 'duplicate' )
			.then( ( response ) => {
				load( { quiet: true } );
				toast.show( {
					message: sprintf(
						/* translators: %s: snippet title. */
						__(
							'Duplicated as “%s (copy)”, switched off',
							'scriptdock'
						),
						item.title
					),
					action: response.item && {
						label: __( 'Open copy', 'scriptdock' ),
						onClick: () => openEditor( response.item ),
					},
				} );
			} )
			.catch( showError );

	/**
	 * Takes snippets out of the trash. They come back switched off; with
	 * `reactivate`, the ones that were on before go back on.
	 *
	 * @param {number[]} ids        Snippet IDs.
	 * @param {number[]} reactivate IDs to switch on again.
	 * @return {Promise} Done.
	 */
	const untrashSome = ( ids, reactivate = [] ) =>
		api
			.bulk( 'untrash', ids )
			.then( () =>
				reactivate.length ? api.bulk( 'activate', reactivate ) : null
			)
			.then( () => load( { quiet: true } ) )
			.catch( showError );

	// Trash is reversible, so it happens at once with an Undo that puts the
	// snippet back as it was, on or off.
	const trash = ( item ) =>
		api
			.trash( item.id )
			.then( () => {
				load( { quiet: true } );
				toast.show( {
					message: sprintf(
						/* translators: %s: snippet title. */
						__( '“%s” moved to trash', 'scriptdock' ),
						item.title
					),
					undo: () =>
						untrashSome(
							[ item.id ],
							item.active ? [ item.id ] : []
						),
				} );
			} )
			.catch( showError );

	const restore = ( item ) => {
		setRowBusy( item.id, 'untrash' );
		return api
			.act( item.id, 'untrash' )
			.then( () => {
				load( { quiet: true } );
				toast.show( {
					message: sprintf(
						/* translators: %s: snippet title. */
						__( '“%s” restored, switched off', 'scriptdock' ),
						item.title
					),
					undo: () =>
						api
							.trash( item.id )
							.then( () => load( { quiet: true } ) )
							.catch( showError ),
				} );
			} )
			.catch( showError )
			.finally( () => setRowBusy( item.id, null ) );
	};

	const deleteForGood = ( item ) => {
		setConfirm( null );
		api.deleteForGood( item.id )
			.then( () => {
				load( { quiet: true } );
				toast.show( {
					message: __( 'Snippet deleted', 'scriptdock' ),
				} );
			} )
			.catch( showError );
	};

	const emptyTrash = () => {
		setConfirm( null );
		api.emptyTrash()
			.then( ( response ) => {
				load( { quiet: true } );
				toast.show( {
					message: sprintf(
						/* translators: %d: number of snippets deleted. */
						_n(
							'%d snippet deleted for good.',
							'%d snippets deleted for good.',
							response.deleted.length,
							'scriptdock'
						),
						response.deleted.length
					),
				} );
			} )
			.catch( showError );
	};

	const menuItems = ( item ) => {
		if ( item.status === 'trash' ) {
			return [
				{
					label: __( 'Restore', 'scriptdock' ),
					icon: 'restore',
					onClick: () => restore( item ),
				},
				{
					label: __( 'Delete permanently', 'scriptdock' ),
					icon: 'trash',
					danger: true,
					onClick: () => setConfirm( { kind: 'delete', item } ),
				},
			];
		}
		const page = firstPage( item );
		return [
			{
				label: __( 'Edit', 'scriptdock' ),
				icon: 'edit',
				href: item.edit_url,
			},
			{
				label: __( 'Duplicate', 'scriptdock' ),
				icon: 'copy',
				disabled: ! item.can_edit,
				reason: boot.phpReason,
				onClick: () => duplicate( item ),
			},
			page && {
				label: sprintf(
					/* translators: %s: page title. */
					__( 'See it on %s', 'scriptdock' ),
					page.title
				),
				icon: 'page',
				href: pageUrl( boot.urls.pages, page ),
			},
			{ separator: true },
			{
				label: __( 'Move to trash', 'scriptdock' ),
				icon: 'trash',
				danger: true,
				onClick: () => trash( item ),
			},
		].filter( Boolean );
	};

	/**
	 * Runs a bulk action on the selection. Each snippet succeeds or fails on
	 * its own; the toast offers Undo for the ones that changed.
	 *
	 * @param {string} action activate, deactivate, trash or untrash.
	 */
	const runBulk = ( action ) => {
		const chosen = items.filter( ( item ) => selected.includes( item.id ) );
		// Switching on skips snippets with an error or a change to review:
		// those are fixed or approved in the editor.
		const ids = chosen
			.filter( ( item ) => action !== 'activate' || ! lockReason( item ) )
			.map( ( item ) => item.id );
		if ( ! ids.length ) {
			toast.show( {
				message: __(
					'Snippets with an error or a change to review are turned on from the editor.',
					'scriptdock'
				),
			} );
			return;
		}
		const wasOn = chosen
			.filter( ( item ) => item.active )
			.map( ( item ) => item.id );
		api.bulk( action, ids )
			.then( ( response ) => {
				setSelected( [] );
				load( { quiet: true } );
				const done = response.done;
				let changed = done;
				if ( action === 'activate' ) {
					changed = done.filter( ( id ) => ! wasOn.includes( id ) );
				} else if ( action === 'deactivate' ) {
					changed = done.filter( ( id ) => wasOn.includes( id ) );
				}
				const undo = {
					activate: () =>
						api
							.bulk( 'deactivate', changed )
							.then( () => load( { quiet: true } ) ),
					deactivate: () =>
						api
							.bulk( 'activate', changed )
							.then( () => load( { quiet: true } ) ),
					trash: () =>
						untrashSome(
							done,
							done.filter( ( id ) => wasOn.includes( id ) )
						),
					untrash: () =>
						api
							.bulk( 'trash', done )
							.then( () => load( { quiet: true } ) ),
				}[ action ];
				toast.show( {
					message: bulkMessage( action, done.length ),
					undo: changed.length
						? () => undo().catch( showError )
						: undefined,
				} );
				response.failed.forEach( ( failure ) =>
					toast.show( {
						tone: 'error',
						message: sprintf(
							/* translators: 1: snippet title, 2: why. */
							__( '“%1$s”: %2$s', 'scriptdock' ),
							failure.title,
							failure.message
						),
						duration: 8000,
					} )
				);
			} )
			.catch( ( error ) => {
				load( { quiet: true } );
				showError( error );
			} );
	};

	// Export: the same file as Import & Export, for the selected rows.
	const exportSelected = () =>
		api
			.exportSnippets( selected )
			.then( ( response ) => {
				api.download( response.filename, response.data );
				toast.show( {
					message: sprintf(
						/* translators: %d: number of snippets. */
						_n(
							'%d snippet exported',
							'%d snippets exported',
							selected.length,
							'scriptdock'
						),
						selected.length
					),
				} );
			} )
			.catch( showError );

	const savePerPage = ( value ) => {
		setPerPage( value );
		changeQuery( {} );
		api.savePreferences( { per_page: value } ).catch( () => {} );
	};

	const filterByTag = ( id ) => {
		setTagsOpen( false );
		changeQuery( { tag: id } );
	};

	const trashing = query.view === 'trash';
	const reviewing = query.view === 'review';
	const nothingAtAll = counts.all === 0 && counts.trash === 0 && ! loading;
	const total = data ? data.total : 0;

	const pagination = total > perPage && (
		<Pagination
			page={ data ? data.page : 1 }
			perPage={ perPage }
			total={ total }
			onChange={ ( page ) => changeQuery( { page } ) }
		>
			<span className="sd-snippets__per-page">
				<Select
					label={ __( 'Per page', 'scriptdock' ) }
					value={ String( perPage ) }
					// Screen Options allows any number; show it too.
					options={ [ ...new Set( [ ...PER_PAGE_CHOICES, perPage ] ) ]
						.sort( ( a, b ) => a - b )
						.map( ( value ) => ( {
							value: String( value ),
							label: String( value ),
						} ) ) }
					onChange={ ( value ) => savePerPage( Number( value ) ) }
				/>
			</span>
		</Pagination>
	);
	const empty = (
		<NoRows trash={ trashing } narrowed={ isNarrowed( query ) } />
	);

	let body;
	if ( loadError && ! data ) {
		body = <LoadError message={ loadError } onRetry={ () => load() } />;
	} else if ( nothingAtAll ) {
		body = <EmptyList urls={ boot.urls } />;
	} else if ( phone ) {
		body = (
			<>
				<SnippetCards
					items={ items }
					loading={ loading }
					trash={ trashing }
					busy={ busy }
					onToggle={ toggle }
					onLocked={ onLocked }
					menuItems={ menuItems }
				/>
				{ ! loading && ! items.length && empty }
				{ pagination }
			</>
		);
	} else {
		body = (
			<SnippetTable
				items={ items }
				loading={ loading }
				skeletons={ Math.min( perPage, 6 ) }
				hidden={ hidden }
				folded={ tablet ? [ 'badges', 'priority' ] : [] }
				trash={ trashing }
				busy={ busy }
				onToggle={ toggle }
				onLocked={ onLocked }
				onTag={ ( id ) => changeQuery( { tag: id } ) }
				menuItems={ menuItems }
				selection={ {
					selected,
					width: '51px',
					onChange: setSelected,
					label: ( item ) =>
						sprintf(
							/* translators: %s: snippet title. */
							__( 'Select %s', 'scriptdock' ),
							item.title
						),
				} }
				empty={ empty }
				footer={ pagination }
			/>
		);
	}

	return (
		<div className="sd-snippets__screen">
			<Header
				count={ counts.all }
				urls={ boot.urls }
				onManageTags={ () => setTagsOpen( true ) }
			/>
			{ ! nothingAtAll && (
				<>
					<StatusPills
						counts={ counts }
						query={ query }
						base={ boot.urls.list }
						onSelect={ ( view ) => changeQuery( { view } ) }
					/>
					<Toolbar
						query={ query }
						onQuery={ changeQuery }
						tags={ tags }
					>
						{ trashing && (
							<EmptyTrashButton
								count={ counts.trash }
								onEmpty={ () =>
									setConfirm( { kind: 'empty' } )
								}
							/>
						) }
					</Toolbar>
					{ reviewing && counts.review > 0 && (
						<ReviewBanner
							count={ counts.review }
							canApprove={ items.every(
								( item ) => item.trusted || item.can_edit
							) }
							onApprove={ () =>
								setConfirm( { kind: 'approve' } )
							}
						/>
					) }
					{ selected.length > 0 && (
						<BulkBar
							count={ selected.length }
							onClear={ () => setSelected( [] ) }
						>
							{ trashing ? (
								<Button
									variant="on-ink"
									onClick={ () => runBulk( 'untrash' ) }
								>
									{ __( 'Restore', 'scriptdock' ) }
								</Button>
							) : (
								<>
									<Button
										variant="on-ink"
										onClick={ () => runBulk( 'activate' ) }
									>
										{ __( 'Turn on', 'scriptdock' ) }
									</Button>
									<Button
										variant="on-ink"
										onClick={ () =>
											runBulk( 'deactivate' )
										}
									>
										{ __( 'Turn off', 'scriptdock' ) }
									</Button>
									<Button
										variant="on-ink"
										onClick={ exportSelected }
									>
										{ __( 'Export', 'scriptdock' ) }
									</Button>
									<Button
										variant="on-ink"
										onClick={ () => runBulk( 'trash' ) }
									>
										{ __( 'Move to trash', 'scriptdock' ) }
									</Button>
								</>
							) }
						</BulkBar>
					) }
					{ loadError && data && (
						<LoadError
							message={ loadError }
							onRetry={ () => load() }
						/>
					) }
				</>
			) }
			<div
				className="sd-snippets__body"
				aria-busy={ loading || undefined }
			>
				{ body }
			</div>

			<TagsModal
				open={ tagsOpen }
				tags={ tags }
				onTags={ ( list ) => {
					setTags( list );
					load( { quiet: true } );
				} }
				onFilter={ filterByTag }
				onClose={ () => setTagsOpen( false ) }
			/>

			<Confirmations
				confirm={ confirm }
				counts={ counts }
				onCancel={ () => setConfirm( null ) }
				onEmpty={ emptyTrash }
				onDelete={ deleteForGood }
				onApproveAll={ () => {
					setConfirm( null );
					api.bulk(
						'approve',
						items
							.filter( ( item ) => ! item.trusted )
							.map( ( item ) => item.id )
					)
						.then( ( response ) => {
							setSelected( [] );
							load( { quiet: true } );
							toast.show( {
								message: sprintf(
									/* translators: %d: number of snippets. */
									_n(
										'%d snippet approved.',
										'%d snippets approved.',
										response.done.length,
										'scriptdock'
									),
									response.done.length
								),
							} );
						} )
						.catch( showError );
				} }
			/>
		</div>
	);
}

/**
 * The Pages screen with one page selected.
 *
 * @param {string} base Pages screen URL.
 * @param {Object} page id and kind (post or term).
 * @return {string} URL.
 */
function pageUrl( base, page ) {
	const separator = base.includes( '?' ) ? '&' : '?';
	return `${ base }${ separator }item=${ page.kind }-${ page.id }`;
}

/**
 * What a bulk action did, in words.
 *
 * @param {string} action Action.
 * @param {number} done   Snippets it changed.
 * @return {string} Message.
 */
function bulkMessage( action, done ) {
	switch ( action ) {
		case 'activate':
			return sprintf(
				/* translators: %d: number of snippets. */
				_n(
					'%d snippet turned on',
					'%d snippets turned on',
					done,
					'scriptdock'
				),
				done
			);
		case 'deactivate':
			return sprintf(
				/* translators: %d: number of snippets. */
				_n(
					'%d snippet turned off',
					'%d snippets turned off',
					done,
					'scriptdock'
				),
				done
			);
		case 'trash':
			return sprintf(
				/* translators: %d: number of snippets. */
				_n(
					'%d snippet moved to trash',
					'%d snippets moved to trash',
					done,
					'scriptdock'
				),
				done
			);
		default:
			return sprintf(
				/* translators: %d: number of snippets. */
				_n(
					'%d snippet restored',
					'%d snippets restored',
					done,
					'scriptdock'
				),
				done
			);
	}
}

/**
 * The questions asked before something can't be undone.
 *
 * @param {Object}   props              Props.
 * @param {Object}   props.confirm      What to confirm: kind and item.
 * @param {Object}   props.counts       Counts.
 * @param {Function} props.onCancel     Cancels.
 * @param {Function} props.onEmpty      Empties the trash.
 * @param {Function} props.onDelete     Deletes one snippet for good.
 * @param {Function} props.onApproveAll Approves every changed snippet.
 * @return {Element} The dialog.
 */
function Confirmations( {
	confirm,
	counts,
	onCancel,
	onEmpty,
	onDelete,
	onApproveAll,
} ) {
	const kind = confirm && confirm.kind;
	const copy = {
		empty: {
			title: __( 'Empty the trash?', 'scriptdock' ),
			text: sprintf(
				/* translators: %d: number of snippets. */
				_n(
					'%d snippet will be deleted for good. This can’t be undone.',
					'%d snippets will be deleted for good. This can’t be undone.',
					counts.trash || 0,
					'scriptdock'
				),
				counts.trash || 0
			),
			button: __( 'Empty trash', 'scriptdock' ),
			onConfirm: onEmpty,
		},
		delete: confirm &&
			confirm.item && {
				title: sprintf(
					/* translators: %s: snippet title. */
					__( 'Delete “%s” for good?', 'scriptdock' ),
					confirm.item.title
				),
				text: __(
					'This removes the snippet and all of its history. You can’t undo it.',
					'scriptdock'
				),
				button: __( 'Delete permanently', 'scriptdock' ),
				onConfirm: () => onDelete( confirm.item ),
			},
		approve: {
			title: __( 'Approve every changed snippet?', 'scriptdock' ),
			text: __(
				'Their current code becomes trusted and paused snippets start running again. Only approve code you have compared and recognise.',
				'scriptdock'
			),
			button: __( 'Approve all', 'scriptdock' ),
			onConfirm: onApproveAll,
		},
	}[ kind ];

	return (
		<ConfirmDialog
			open={ !! copy }
			title={ copy ? copy.title : '' }
			onCancel={ onCancel }
			actions={
				copy && (
					<>
						<Button variant="secondary" onClick={ onCancel }>
							{ __( 'Cancel', 'scriptdock' ) }
						</Button>
						<Button
							variant="danger-solid"
							onClick={ copy.onConfirm }
						>
							{ copy.button }
						</Button>
					</>
				)
			}
		>
			{ copy ? copy.text : '' }
		</ConfirmDialog>
	);
}
