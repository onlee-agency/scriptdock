/**
 * S20: the command palette (⌘K). Grouped Go to · Actions · Snippets ·
 * Pages: every screen, a few actions, snippets by name and pages by title.
 * Screens and actions are matched here; snippets and pages are searched on
 * the server as you type. Pages only show once something is typed.
 */
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _x } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { Icon, Status, TypeChip, cx, isApple } from '../components';

/**
 * How long to wait after a keystroke before asking the server.
 */
const TYPING = 200;

/**
 * How many snippets to offer.
 */
const LIMIT = 6;

/**
 * How many rows the palette shows at most.
 */
const MAX_ROWS = 14;

/**
 * @param {Object}   props          Props.
 * @param {Object}   props.boot     What the palette can do and where it goes.
 * @param {Function} props.onClose  Closes the palette.
 * @param {Function} props.onAction Runs an action that is not a link
 *                                  (switching safe mode).
 * @return {Element} The palette.
 */
export default function App( { boot, onClose, onAction } ) {
	const [ words, setWords ] = useState( '' );
	const [ snippets, setSnippets ] = useState( [] );
	const [ pages, setPages ] = useState( [] );
	const [ active, setActive ] = useState( 0 );
	const [ searching, setSearching ] = useState( false );
	const input = useRef();
	const list = useRef();

	const commands = useMemo( () => buildCommands( boot ), [ boot ] );
	const matched = useMemo(
		() => commands.filter( ( item ) => hits( item, words ) ),
		[ commands, words ]
	);

	// Go to, Actions, Snippets, then Pages; at most MAX_ROWS in all.
	const results = useMemo(
		() =>
			[
				...matched,
				...snippets.map( ( snippet ) => ( {
					id: `snippet-${ snippet.id }`,
					group: __( 'Snippets', 'scriptdock' ),
					snippet,
					href: snippet.edit_url,
				} ) ),
				...( words.trim() ? pages : [] ).map( ( item ) => ( {
					id: `page-${ item.kind }-${ item.id }`,
					group: __( 'Pages', 'scriptdock' ),
					icon: 'page',
					label: item.title,
					note: item.path || item.tabLabel,
					href: `${ boot.urls.pages }&item=${ item.kind }-${ item.id }`,
				} ) ),
			].slice( 0, MAX_ROWS ),
		[ matched, snippets, pages, words, boot.urls.pages ]
	);

	useEffect( () => {
		if ( input.current ) {
			input.current.focus();
		}
	}, [] );

	useEffect( () => {
		setActive( 0 );
	}, [ words ] );

	useEffect( () => {
		const controller = new window.AbortController();
		const timer = setTimeout(
			() => {
				setSearching( true );
				apiFetch( {
					path: addQueryArgs( '/scriptdock/v1/snippets', {
						view: 'all',
						per_page: LIMIT,
						search: words,
					} ),
					signal: controller.signal,
				} )
					.then( ( found ) =>
						setSnippets(
							found && Array.isArray( found.items )
								? found.items
								: []
						)
					)
					.catch( () => {} )
					.finally( () => setSearching( false ) );
				if ( words.trim() ) {
					apiFetch( {
						path: addQueryArgs( '/scriptdock/v1/pages', {
							tab: 'all',
							search: words.trim(),
						} ),
						signal: controller.signal,
					} )
						.then( ( found ) =>
							setPages(
								found && Array.isArray( found.items )
									? found.items
									: []
							)
						)
						.catch( () => {} );
				} else {
					setPages( [] );
				}
			},
			words ? TYPING : 0
		);

		return () => {
			clearTimeout( timer );
			controller.abort();
		};
	}, [ words ] );

	const run = useCallback(
		( item ) => {
			if ( ! item ) {
				return;
			}
			onClose();
			// Safe mode switches here, with the same confirm as Settings.
			if ( item.action ) {
				onAction( item.action );
				return;
			}
			// A screen with unsaved changes can stop this and ask first (the
			// editor's leave guard listens for it).
			const proceed = window.dispatchEvent(
				new window.CustomEvent( 'sd:navigate', {
					cancelable: true,
					detail: { url: item.href },
				} )
			);
			if ( proceed ) {
				window.location.href = item.href;
			}
		},
		[ onClose, onAction ]
	);

	const onKeyDown = ( event ) => {
		if ( event.key === 'ArrowDown' || event.key === 'ArrowUp' ) {
			event.preventDefault();
			if ( ! results.length ) {
				return;
			}
			const step = event.key === 'ArrowDown' ? 1 : -1;
			setActive(
				( index ) => ( index + step + results.length ) % results.length
			);
		} else if ( event.key === 'Enter' ) {
			event.preventDefault();
			run( results[ active ] );
		} else if ( event.key === 'Home' || event.key === 'End' ) {
			event.preventDefault();
			setActive( event.key === 'Home' ? 0 : results.length - 1 );
		}
	};

	// Keep the highlighted row in view: when arrowing past the fold, and
	// when snippets arrive and push the list down under it.
	useEffect( () => {
		const node =
			list.current &&
			list.current.querySelector( '[aria-selected="true"]' );
		if ( node && node.scrollIntoView ) {
			node.scrollIntoView( { block: 'nearest' } );
		}
	}, [ active, results.length ] );

	let group = '';

	return (
		<div className="sd-palette">
			<div className="sd-palette__head">
				<Icon name="search" size={ 19 } />
				<input
					ref={ input }
					type="text"
					className="sd-palette__input"
					role="combobox"
					aria-expanded="true"
					aria-controls="sd-palette-results"
					aria-activedescendant={
						results[ active ]
							? `sd-palette-${ results[ active ].id }`
							: undefined
					}
					aria-autocomplete="list"
					aria-label={ __(
						'Search snippets and commands',
						'scriptdock'
					) }
					placeholder={ __(
						'Search screens, snippets and pages…',
						'scriptdock'
					) }
					value={ words }
					onChange={ ( event ) => setWords( event.target.value ) }
					onKeyDown={ onKeyDown }
				/>
				<button
					type="button"
					className="sd-palette__close"
					aria-label={ __( 'Close', 'scriptdock' ) }
					onClick={ onClose }
				>
					<Icon name="close" size={ 13 } stroke={ 2.2 } />
				</button>
			</div>

			<div
				className="sd-palette__results"
				id="sd-palette-results"
				role="listbox"
				aria-label={ __( 'Results', 'scriptdock' ) }
				ref={ list }
			>
				{ results.length === 0 && (
					<p className="sd-palette__none" role="status">
						{ searching
							? __( 'Searching…', 'scriptdock' )
							: __(
									'Nothing matches that. Try a snippet or page name, or “library”, “export”, “safe mode”.',
									'scriptdock'
								) }
					</p>
				) }

				{ results.map( ( item, index ) => {
					const heading = item.group !== group ? item.group : '';
					group = item.group;
					return (
						<div key={ item.id }>
							{ heading && (
								<div
									className="sd-palette__group"
									aria-hidden="true"
								>
									{ heading }
								</div>
							) }
							{ /* An option in a combobox listbox is never focused
							     itself: the input keeps focus and drives the
							     list with aria-activedescendant, so the key
							     handling lives there. */ }
							{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events */ }
							<div
								id={ `sd-palette-${ item.id }` }
								role="option"
								aria-selected={ index === active }
								tabIndex={ -1 }
								className={ cx(
									'sd-palette__row',
									index === active && 'is-active'
								) }
								onClick={ () => run( item ) }
								onMouseMove={ () => setActive( index ) }
							>
								{ item.snippet ? (
									<Snippet snippet={ item.snippet } />
								) : (
									<>
										<Icon
											name={ item.icon }
											size={ 17 }
											stroke={ 1.7 }
										/>
										<span className="sd-palette__label">
											{ item.label }
										</span>
										{ item.note && (
											<span className="sd-palette__note">
												{ item.note }
											</span>
										) }
									</>
								) }
							</div>
						</div>
					);
				} ) }
			</div>

			<div className="sd-palette__foot">
				<span>
					<kbd className="sd-kbd">
						{ _x( '↑↓', 'keyboard keys', 'scriptdock' ) }
					</kbd>{ ' ' }
					{ __( 'navigate', 'scriptdock' ) }
				</span>
				<span>
					<kbd className="sd-kbd">
						{ _x( '↵', 'the enter key', 'scriptdock' ) }
					</kbd>{ ' ' }
					{ __( 'open', 'scriptdock' ) }
				</span>
				<span className="sd-palette__foot-end">
					<kbd className="sd-kbd">
						{ _x( 'esc', 'the escape key', 'scriptdock' ) }
					</kbd>{ ' ' }
					{ __( 'close', 'scriptdock' ) }
				</span>
			</div>
		</div>
	);
}

/**
 * A snippet result: what it is, what it is called, and whether it runs.
 *
 * @param {Object} props         Props.
 * @param {Object} props.snippet Snippet.
 * @return {Element} The row.
 */
function Snippet( { snippet } ) {
	return (
		<>
			<TypeChip type={ snippet.type } size="sm" />
			<span className="sd-palette__label" dir="auto">
				{ snippet.title }
			</span>
			<span className="sd-palette__state">
				<Status state={ state( snippet ) }>
					{ stateLabel( snippet ) }
				</Status>
			</span>
		</>
	);
}

/**
 * Whether a snippet is running, off, or off because it broke.
 *
 * @param {Object} snippet Snippet.
 * @return {string} running, error or inactive.
 */
function state( snippet ) {
	if ( snippet.error ) {
		return 'error';
	}
	return snippet.active ? 'running' : 'inactive';
}

/**
 * The word beside the status dot, so colour is never the only signal.
 *
 * @param {Object} snippet Snippet.
 * @return {string} Label.
 */
function stateLabel( snippet ) {
	if ( snippet.error ) {
		return __( 'Error', 'scriptdock' );
	}
	return snippet.active
		? __( 'Active', 'scriptdock' )
		: __( 'Inactive', 'scriptdock' );
}

/**
 * Every screen, then the actions, in the order the palette offers them.
 *
 * @param {Object} boot Bootstrap data.
 * @return {Array} Commands.
 */
function buildCommands( boot ) {
	const goTo = __( 'Go to', 'scriptdock' );
	const actions = __( 'Actions', 'scriptdock' );
	const icons = {
		overview: 'overview',
		snippets: 'code',
		pages: 'page-code',
		global: 'head',
		library: 'library',
		files: 'file',
		tools: 'download',
		modules: 'plugin',
		settings: 'settings',
	};
	const keywords = {
		pages: 'page code per page posts products',
		global: 'head body footer site wide',
		files: 'ads.txt robots.txt llms.txt security.txt',
		tools: 'import export backup json',
		modules: 'audience devices schedule url rules targeting',
		settings: 'safe mode alerts access editor',
	};

	const items = boot.screens.map( ( screen ) => ( {
		id: `screen-${ screen.key }`,
		group: goTo,
		icon: icons[ screen.key ] || 'overview',
		label: screen.label,
		note: __( 'Screen', 'scriptdock' ),
		href: screen.url,
		keywords: keywords[ screen.key ] || '',
	} ) );

	items.push( {
		id: 'new',
		group: actions,
		icon: 'plus',
		label: __( 'New snippet', 'scriptdock' ),
		href: boot.urls.new,
		keywords: 'add create',
	} );

	const safe = boot.safeMode;
	if ( safe.canSwitch && ! safe.forced ) {
		items.push(
			safe.siteWide
				? {
						id: 'safe-off',
						group: actions,
						icon: 'shield-check',
						label: __( 'Turn off safe mode', 'scriptdock' ),
						action: 'safe-off',
						keywords: 'resume snippets',
					}
				: {
						id: 'safe-on',
						group: actions,
						icon: 'shield',
						label: __( 'Turn on safe mode', 'scriptdock' ),
						action: 'safe-on',
						keywords: 'pause stop everything recovery',
					}
		);
	}
	if ( safe.browser ) {
		items.push( {
			id: 'safe-browser-off',
			group: actions,
			icon: 'shield-check',
			label: __( 'Exit safe mode', 'scriptdock' ),
			note: __( 'this browser', 'scriptdock' ),
			href: safe.exitUrl,
			keywords: 'turn off resume snippets',
		} );
	}

	items.push( {
		id: 'export',
		group: actions,
		icon: 'download',
		label: __( 'Export snippets', 'scriptdock' ),
		href: boot.urls.tools,
		keywords: 'backup json download',
	} );

	return items;
}

/**
 * Whether a command matches what has been typed. Every word has to appear
 * somewhere, so "exp all" finds "Export all snippets".
 *
 * @param {Object} item  Command.
 * @param {string} words What was typed.
 * @return {boolean} True when it matches.
 */
function hits( item, words ) {
	const query = words.trim().toLowerCase();
	if ( ! query ) {
		return true;
	}
	const haystack = `${ item.label } ${ item.note || '' } ${
		item.keywords || ''
	}`.toLowerCase();
	return query.split( /\s+/ ).every( ( word ) => haystack.includes( word ) );
}

/**
 * The shortcut label for this platform.
 *
 * @return {string} ⌘K or Ctrl K.
 */
export function shortcutLabel() {
	return isApple()
		? _x( '⌘K', 'keyboard shortcut on macOS', 'scriptdock' )
		: _x(
				'Ctrl K',
				'keyboard shortcut on Windows and Linux',
				'scriptdock'
			);
}
