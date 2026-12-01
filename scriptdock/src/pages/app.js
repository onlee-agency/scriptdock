/**
 * Pages (S22): everything that runs on one page, post, product or
 * category, in the order it prints, with the page's own code edited in
 * place. The picker on the right chooses the page.
 *
 * Unsaved edits are kept per block; the save bar counts them, and saving
 * is blocked while any has a problem. Switching page or leaving the screen
 * with unsaved edits asks first.
 */
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { addQueryArgs, getQueryArg } from '@wordpress/url';
import {
	Button,
	ConfirmDialog,
	Icon,
	StatusSaveBar,
	Switch,
	useToast,
} from '../components';
import useLeaveGuard from '../editor/use-leave-guard';
import * as api from './api';
import { lint } from './lint';
import CodeMap, { sectionList } from './code-map';
import Picker from './picker';

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot What the server printed for the first view.
 * @return {Element} The screen.
 */
export default function App( { boot } ) {
	const toast = useToast();
	const [ list, setList ] = useState( boot.list );
	const [ listLoading, setListLoading ] = useState( false );
	const [ query, setQuery ] = useState( {
		tab: boot.list ? boot.list.tab : 'page',
		search: '',
		only: false,
	} );
	const [ plan, setPlan ] = useState( boot.plan );
	const [ planLoading, setPlanLoading ] = useState( false );
	const [ edits, setEdits ] = useState( {} );
	const [ position, setPosition ] = useState(
		boot.plan ? boot.plan.page.position : 'after'
	);
	const [ added, setAdded ] = useState( [] );
	const [ open, setOpen ] = useState( null );
	const [ focus, setFocus ] = useState( null );
	const [ shared, setShared ] = useState( [] );
	const [ showCode, setShowCode ] = useState( false );
	// Off by default; a link can ask for skipped code (&show=skipped), as
	// the block editor's "Change in Pages" does for code turned off there.
	// Not "skipped=1": WordPress strips that from admin addresses.
	const [ showSkipped, setShowSkipped ] = useState(
		() => 'skipped' === getQueryArg( window.location.href, 'show' )
	);
	// Rows turned off here stay in view while skipped code is hidden, so
	// "Turn back on" is still at hand.
	const [ kept, setKept ] = useState( [] );
	const [ phpErrors, setPhpErrors ] = useState( {} );
	const [ saving, setSaving ] = useState( false );
	const [ confirm, setConfirm ] = useState( null );
	const [ active, setActive ] = useState( 'head' );
	const sections = useRef( {} );
	const pillBar = useRef();

	const item = plan ? plan.item : null;
	const blocks = useMemo( () => ( plan ? plan.blocks : [] ), [ plan ] );
	const savedPosition = plan ? plan.page.position : 'after';

	// Unsaved changes: edited code, and a moved Content block.
	const dirtyKeys = useMemo( () => {
		const keys = blocks
			.filter(
				( block ) =>
					edits[ block.key ] !== undefined &&
					edits[ block.key ] !== block.code
			)
			.map( ( block ) => block.key );
		if ( position !== savedPosition && ! keys.includes( 'page-content' ) ) {
			const content = blocks.find(
				( block ) => block.key === 'page-content'
			);
			if (
				content &&
				( content.code.trim() || edits[ 'page-content' ] )
			) {
				keys.push( 'page-content' );
			}
		}
		return keys;
	}, [ blocks, edits, position, savedPosition ] );
	const dirty = dirtyKeys.length > 0;

	// Problems: HTML, CSS and JavaScript are checked here, PHP on the server.
	const errors = useMemo( () => {
		const out = {};
		blocks.forEach( ( block ) => {
			if ( edits[ block.key ] === undefined || ! block.editable ) {
				return;
			}
			if ( block.type === 'php' ) {
				if ( phpErrors[ block.key ] ) {
					out[ block.key ] = phpErrors[ block.key ];
				}
				return;
			}
			const found = lint( edits[ block.key ], block.type, boot.lint );
			if ( found ) {
				out[ block.key ] = found;
			}
		} );
		return out;
	}, [ blocks, edits, phpErrors, boot.lint ] );
	const problems = Object.keys( errors ).length;

	// PHP snippets used only on this page: checked a moment after typing.
	useEffect( () => {
		const php = blocks.filter(
			( block ) =>
				block.type === 'php' && edits[ block.key ] !== undefined
		);
		if ( ! php.length ) {
			return;
		}
		const timer = window.setTimeout( () => {
			php.forEach( ( block ) =>
				api.lintPhp( edits[ block.key ] ).then( ( error ) =>
					setPhpErrors( ( current ) => ( {
						...current,
						[ block.key ]: error,
					} ) )
				)
			);
		}, 700 );
		return () => window.clearTimeout( timer );
	}, [ blocks, edits ] );

	const guard = useLeaveGuard( dirty, ( url ) =>
		setConfirm( { kind: 'leave', url } )
	);

	// The list follows the tab, the search and "Only with code".
	const firstList = useRef( true );
	useEffect( () => {
		if ( firstList.current ) {
			firstList.current = false;
			return;
		}
		let live = true;
		setListLoading( true );
		const timer = window.setTimeout(
			() =>
				api
					.fetchList( query )
					.then( ( response ) => live && setList( response ) )
					.catch( () => {} )
					.finally( () => live && setListLoading( false ) ),
			query.search ? 250 : 0
		);
		return () => {
			live = false;
			window.clearTimeout( timer );
		};
	}, [ query ] );

	const reset = ( next ) => {
		setEdits( {} );
		setAdded( [] );
		setOpen( null );
		setShared( [] );
		setKept( [] );
		setPhpErrors( {} );
		setPosition( next ? next.page.position : 'after' );
	};

	/**
	 * Opens another page. The address follows, so it can be bookmarked.
	 *
	 * @param {Object} next kind and id.
	 */
	const load = useCallback(
		( next ) => {
			setPlanLoading( true );
			api.fetchPlan( next )
				.then( ( response ) => {
					setPlan( response );
					reset( response );
					window.history.replaceState(
						window.history.state,
						'',
						addQueryArgs( boot.urls.pages, {
							item: `${ next.kind }-${ next.id }`,
						} )
					);
					window.scrollTo( { top: 0 } );
				} )
				.catch( ( error ) =>
					toast.show( {
						tone: 'error',
						message: api.errorMessage( error ),
					} )
				)
				.finally( () => setPlanLoading( false ) );
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ boot.urls.pages ]
	);

	const select = ( next ) => {
		if ( item && next.kind === item.kind && next.id === item.id ) {
			return;
		}
		if ( dirty ) {
			setConfirm( { kind: 'switch', item: next } );
			return;
		}
		load( next );
	};

	// Opens a URL, asking first when there are unsaved changes.
	const go = ( url ) => {
		if ( dirty ) {
			setConfirm( { kind: 'leave', url } );
		} else {
			window.location.assign( url );
		}
	};

	const pagePayload = () => {
		const page = { position };
		[ 'head', 'body', 'content', 'footer' ].forEach( ( slot ) => {
			const block = blocks.find(
				( entry ) => entry.key === `page-${ slot }`
			);
			if ( block ) {
				page[ slot ] =
					edits[ block.key ] !== undefined
						? edits[ block.key ]
						: block.code;
			}
		} );
		return page;
	};

	const save = () => {
		if ( ! item || saving ) {
			return;
		}
		if ( problems ) {
			toast.show( {
				tone: 'error',
				message: sprintf(
					/* translators: %d: number of problems. */
					_n(
						'Fix %d problem before saving',
						'Fix %d problems before saving',
						problems,
						'scriptdock'
					),
					problems
				),
			} );
			return;
		}
		if ( ! dirty ) {
			return;
		}
		const pageChanged = dirtyKeys.some( ( key ) =>
			key.startsWith( 'page-' )
		);
		const snippets = {};
		dirtyKeys
			.filter( ( key ) => key.startsWith( 'snippet-' ) )
			.forEach( ( key ) => {
				const block = blocks.find( ( entry ) => entry.key === key );
				snippets[ block.snippet.id ] = edits[ key ];
			} );
		setSaving( true );
		api.savePlan( item, pageChanged ? pagePayload() : null, snippets )
			.then( ( response ) => {
				setPlan( response.plan );
				reset( response.plan );
				if ( response.notices.length ) {
					response.notices.forEach( ( notice ) =>
						toast.show( {
							tone: 'error',
							message: notice.message,
							duration: 8000,
						} )
					);
				} else {
					toast.show( {
						message: sprintf(
							/* translators: %s: page title. */
							__( 'Page code saved on %s', 'scriptdock' ),
							response.plan.item.title
						),
					} );
				}
				refreshList();
			} )
			.catch( ( error ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
					action: {
						label: __( 'Retry', 'scriptdock' ),
						onClick: () => saveRef.current(),
					},
				} )
			)
			.finally( () => setSaving( false ) );
	};
	const saveRef = useRef();
	saveRef.current = save;

	const refreshList = () =>
		api
			.fetchList( query )
			.then( setList )
			.catch( () => {} );

	// ⌘S / Ctrl+S saves.
	useEffect( () => {
		const onKeyDown = ( event ) => {
			if (
				( event.metaKey || event.ctrlKey ) &&
				! event.altKey &&
				event.key.toLowerCase() === 's' &&
				! event.defaultPrevented
			) {
				event.preventDefault();
				saveRef.current();
			}
		};
		document.addEventListener( 'keydown', onKeyDown );
		return () => document.removeEventListener( 'keydown', onKeyDown );
	}, [] );

	/**
	 * Switches a site-wide snippet off or on for this page.
	 *
	 * @param {Object}  block  The snippet's block.
	 * @param {boolean} off    Off on this page.
	 * @param {boolean} isUndo Undoing: no second Undo.
	 */
	const turn = ( block, off, isUndo = false ) => {
		setConfirm( null );
		api.turnSnippet( item, block.snippet.id, off )
			.then( ( response ) => {
				// Edits stay: only the snippet's status changed.
				setPlan( response.plan );
				if ( off ) {
					setKept( ( current ) => [ ...current, block.key ] );
				}
				toast.show( {
					message: off
						? sprintf(
								/* translators: 1: snippet title, 2: page title. */
								__( '“%1$s” turned off on %2$s', 'scriptdock' ),
								block.name,
								item.title
							)
						: sprintf(
								/* translators: 1: snippet title, 2: page title. */
								__(
									'“%1$s” turned back on on %2$s',
									'scriptdock'
								),
								block.name,
								item.title
							),
					undo: isUndo ? undefined : () => turn( block, ! off, true ),
				} );
			} )
			.catch( ( error ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
				} )
			);
	};

	const testAsMe = () => {
		const win = window.open( '', '_blank' );
		api.preview( item, pagePayload() )
			.then( ( response ) => {
				if ( win ) {
					win.location = response.url;
				} else {
					window.location.assign( response.url );
				}
			} )
			.catch( ( error ) => {
				if ( win ) {
					win.close();
				}
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
				} );
			} );
	};

	// Where the sticky top bar and pill bar end, which is how far down a
	// section heading must land to be seen. The bar wraps on narrow screens.
	const stuckBottom = () =>
		pillBar.current ? pillBar.current.getBoundingClientRect().bottom : 180;

	// Jump pills: scroll the section's heading to just under the pill bar;
	// the one in view is marked. Scrolled by hand rather than with
	// scrollIntoView, which would add the page's scroll padding (kept for
	// focus) to the section's own margin and stop short.
	const jump = ( key ) => {
		const node = sections.current[ key ];
		if ( node ) {
			// While the bar is not stuck yet it moves up with the page, so
			// measure where it will sit: its sticky offset plus its height.
			const box = pillBar.current
				? pillBar.current.getBoundingClientRect()
				: null;
			const offset = box
				? ( parseFloat(
						window.getComputedStyle( pillBar.current )
							.insetBlockStart
					) || 0 ) + box.height
				: stuckBottom();
			// The heading, not the section: sections after the first start
			// with a divider and some space above their heading.
			const heading = node.querySelector( '.sd-codemap__head' ) || node;
			window.scrollTo( {
				top:
					heading.getBoundingClientRect().top +
					window.scrollY -
					offset -
					8,
				behavior: 'smooth',
			} );
			setActive( key );
		}
	};
	useEffect( () => {
		const onScroll = () => {
			const top = stuckBottom();
			let current = 'head';
			sectionList().forEach( ( section ) => {
				const node = sections.current[ section.key ];
				if ( node && node.getBoundingClientRect().top <= top + 24 ) {
					current = section.key;
				}
			} );
			setActive( current );
		};
		window.addEventListener( 'scroll', onScroll, { passive: true } );
		return () => window.removeEventListener( 'scroll', onScroll );
	}, [] );

	const state = {
		edits,
		position,
		savedPosition,
		added,
		open,
		focus,
		showCode,
		showSkipped,
		kept,
		errors,
		shared,
	};
	const actions = {
		setEdit: ( block, value ) =>
			setEdits( ( current ) => {
				const next = { ...current };
				if ( value === block.code ) {
					delete next[ block.key ];
				} else {
					next[ block.key ] = value;
				}
				return next;
			} ),
		setPosition,
		add: ( key ) => {
			setAdded( ( current ) => [ ...current, key ] );
			setFocus( key );
		},
		toggle: ( key ) =>
			setOpen( ( current ) => ( current === key ? null : key ) ),
		toggleShared: ( key ) =>
			setShared( ( current ) =>
				current.includes( key )
					? current.filter( ( entry ) => entry !== key )
					: [ ...current, key ]
			),
		turnOff: ( block ) => setConfirm( { kind: 'turnoff', block } ),
		turnOn: ( block ) => turn( block, false ),
		go,
	};

	const counts = {};
	sectionList().forEach( ( section ) => {
		counts[ section.key ] = blocks.filter(
			( block ) =>
				block.section === section.key &&
				! block.empty &&
				( showSkipped ||
					block.status !== 'skipped' ||
					kept.includes( block.key ) )
		).length;
	} );

	let bar = {
		tone: 'saved',
		text: __( 'All page code saved', 'scriptdock' ),
	};
	if ( problems ) {
		bar = {
			tone: 'error',
			text: sprintf(
				/* translators: %d: number of problems. */
				_n(
					'Fix %d problem before saving',
					'Fix %d problems before saving',
					problems,
					'scriptdock'
				),
				problems
			),
		};
	} else if ( dirty ) {
		bar = {
			tone: 'dirty',
			text: sprintf(
				/* translators: %d: number of unsaved changes. */
				_n(
					'%d unsaved change',
					'%d unsaved changes',
					dirtyKeys.length,
					'scriptdock'
				),
				dirtyKeys.length
			),
		};
	}

	if ( ! plan ) {
		return (
			<div className="sd-pages">
				<p className="sd-pages__none">
					{ __(
						'There is nothing to show yet. Pages, posts and products appear here once page code is switched on for them in Settings.',
						'scriptdock'
					) }
				</p>
			</div>
		);
	}

	return (
		<div className="sd-pages">
			<section
				className="sd-pages__map"
				aria-label={ __(
					'Everything that runs on this page',
					'scriptdock'
				) }
				aria-busy={ planLoading || undefined }
			>
				<div className="sd-pages__header">
					<div className="sd-pages__heading">
						<span className="sd-pages__crumb">
							{ item.crumb.join( ' › ' ) }
						</span>
						<div className="sd-pages__title-row">
							<h1 className="sd-pages__title" dir="auto">
								{ item.title }
							</h1>
							<span className="sd-pages__kind">
								{ item.draft
									? sprintf(
											/* translators: %s: content type, for example "Page". */
											__( '%s · Draft', 'scriptdock' ),
											item.typeLabel
										)
									: item.typeLabel }
							</span>
							<span className="sd-pages__path" dir="ltr">
								{ item.path }
							</span>
						</div>
					</div>
					<div className="sd-pages__links">
						{ item.editUrl && (
							<Button onClick={ () => go( item.editUrl ) }>
								{ __( 'Edit in WordPress', 'scriptdock' ) }
							</Button>
						) }
						{ item.viewUrl && (
							<Button
								href={ item.viewUrl }
								target="_blank"
								rel="noreferrer"
							>
								{ __( 'View page', 'scriptdock' ) }
								<Icon
									name="external"
									size={ 13 }
									stroke={ 2.2 }
								/>
								<span className="sd-visually-hidden">
									{ __(
										'(opens in a new tab)',
										'scriptdock'
									) }
								</span>
							</Button>
						) }
					</div>
				</div>

				<div className="sd-pages__bar" ref={ pillBar }>
					<div
						className="sd-pages__jumps"
						role="group"
						aria-label={ __( 'Jump to position', 'scriptdock' ) }
					>
						{ sectionList()
							.filter( ( section ) =>
								blocks.some(
									( block ) => block.section === section.key
								)
							)
							.map( ( section ) => (
								<button
									key={ section.key }
									type="button"
									className="sd-pages__jump"
									aria-pressed={ active === section.key }
									onClick={ () => jump( section.key ) }
								>
									{ section.label }
									<span className="sd-pages__jump-count">
										{ counts[ section.key ] }
									</span>
									{ dirtyKeys.some( ( key ) => {
										const block = blocks.find(
											( entry ) => entry.key === key
										);
										return (
											block &&
											block.section === section.key
										);
									} ) && (
										<span
											className="sd-pages__jump-dot"
											role="img"
											aria-label={ __(
												'unsaved changes',
												'scriptdock'
											) }
										/>
									) }
								</button>
							) ) }
					</div>
					<span className="sd-pages__switch">
						<Switch
							size="sm"
							checked={ showSkipped }
							onChange={ setShowSkipped }
							aria-labelledby="sd-pages-skipped"
						/>
						<span id="sd-pages-skipped">
							{ __( 'Show skipped', 'scriptdock' ) }
						</span>
					</span>
					<span className="sd-pages__switch">
						<Switch
							size="sm"
							checked={ showCode }
							onChange={ ( on ) => {
								setShowCode( on );
								setOpen( null );
							} }
							aria-labelledby="sd-pages-code"
						/>
						<span id="sd-pages-code">
							{ __( 'Show code', 'scriptdock' ) }
						</span>
					</span>
				</div>

				{ plan.safeMode && (
					<p className="sd-pages__safe">
						{ __(
							'Safe mode is on, so nothing below runs for you right now.',
							'scriptdock'
						) }
					</p>
				) }

				<CodeMap
					blocks={ blocks }
					state={ state }
					actions={ actions }
					urls={ boot.urls }
					canEdit={ boot.canEditCode }
					sectionRef={ ( key ) => ( node ) => {
						sections.current[ key ] = node;
					} }
				/>

				<StatusSaveBar
					tone={ bar.tone }
					text={ bar.text }
					onDiscard={ () => reset( plan ) }
					onSave={ boot.canEditCode ? save : undefined }
					saveLabel={ __( 'Save page code', 'scriptdock' ) }
					saveDisabled={ ! dirty || problems > 0 }
					saving={ saving }
				>
					{ item.viewUrl && boot.canEditCode && (
						<Button onClick={ testAsMe }>
							{ __( 'Test as me', 'scriptdock' ) }
						</Button>
					) }
				</StatusSaveBar>
			</section>

			<Picker
				list={ list }
				loading={ listLoading }
				query={ query }
				onQuery={ ( change ) =>
					setQuery( ( current ) => ( { ...current, ...change } ) )
				}
				selected={ item }
				onSelect={ select }
				plan={ plan }
			/>

			<ConfirmDialog
				open={
					!! confirm && [ 'leave', 'switch' ].includes( confirm.kind )
				}
				title={ __( 'Discard unsaved changes?', 'scriptdock' ) }
				onCancel={ () => setConfirm( null ) }
				actions={
					<>
						<Button
							variant="secondary"
							onClick={ () => setConfirm( null ) }
						>
							{ __( 'Keep editing', 'scriptdock' ) }
						</Button>
						<Button
							variant="danger-solid"
							onClick={ () => {
								if ( confirm.kind === 'switch' ) {
									const next = confirm.item;
									setConfirm( null );
									load( next );
								} else {
									guard.leave( confirm.url );
								}
							} }
						>
							{ __( 'Discard changes', 'scriptdock' ) }
						</Button>
					</>
				}
			>
				{ __(
					'You have changes that are not saved yet. If you leave now, they are lost.',
					'scriptdock'
				) }
			</ConfirmDialog>

			<ConfirmDialog
				open={ !! confirm && confirm.kind === 'turnoff' }
				title={
					confirm && confirm.block
						? sprintf(
								/* translators: %s: snippet title. */
								__(
									'Turn off “%s” on this page?',
									'scriptdock'
								),
								confirm.block.name
							)
						: ''
				}
				onCancel={ () => setConfirm( null ) }
				actions={
					<>
						<Button
							variant="secondary"
							onClick={ () => setConfirm( null ) }
						>
							{ __( 'Cancel', 'scriptdock' ) }
						</Button>
						<Button
							variant="primary"
							onClick={ () => turn( confirm.block, true ) }
						>
							{ __( 'Turn off', 'scriptdock' ) }
						</Button>
					</>
				}
			>
				{ item &&
					sprintf(
						/* translators: %s: page title. */
						__(
							'It stops running on %s and keeps running everywhere else. You can turn it back on here at any time.',
							'scriptdock'
						),
						item.title
					) }
			</ConfirmDialog>
		</div>
	);
}
