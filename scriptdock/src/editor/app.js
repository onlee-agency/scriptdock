/**
 * The snippet editor (S04b). Changes collect in a draft and save together:
 * the switch, the code, where it runs, the details and the loading options
 * alike. ⌘S or Ctrl+S saves from anywhere. Saving is blocked while the code
 * has a problem or "Only these" has nothing ticked, and the bar says why.
 * Leaving with unsaved changes asks first, whichever way you leave.
 */
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { useMediaQuery } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	CodeEditor,
	ConfirmDialog,
	EmptyState,
	Icon,
	Illustration,
	copyText,
	cx,
	useToast,
} from '../components';
import * as api from './api';
import {
	FLASH_KEY,
	LIBRARY_KEY,
	changedFields,
	fileName,
	toDraft,
} from './draft';
import { TargetingWizard } from '../targeting';
import HistoryDrawer from './history-drawer';
import EditorBar, { PhoneBar, PhoneSaveBar } from './editor-bar';
import {
	ErrorBanner,
	GroupBar,
	ReadOnlyBanner,
	ReviewBanner,
	SafeModeBanner,
	TestBanner,
	TokensBanner,
	TrashBanner,
} from './banners';
import WhereRuns from './where-runs';
import { moduleList } from '../targeting/modules';
import PlainLanguage from './plain-language';
import LoadingCard from './loading-card';
import {
	DetailsCard,
	HistoryCard,
	ModulesCard,
	OptionsCard,
	RunCard,
} from './sidebar';
import RunConsole from './run-console';
import useLeaveGuard from './use-leave-guard';
import { ago } from '../snippets/messages';

const boot = window.sdEditor || {};

/**
 * An example for an empty editor, per type.
 *
 * @return {Object} Type => code.
 */
function placeholders() {
	// Only the words are translated; the code stays as it is.
	return {
		html: [
			`<!-- ${ __( 'Paste your HTML here. For example:', 'scriptdock' ) } -->`,
			'<meta name="google-site-verification" content="…">',
			`<!-- ${ __( 'Smart tags work here too:', 'scriptdock' ) } {{page_title}} -->`,
		].join( '\n' ),
		css: [
			`/* ${ __( 'Paste your CSS here. For example:', 'scriptdock' ) } */`,
			'.site-header {',
			'\tbackground: #111;',
			'}',
		].join( '\n' ),
		js: [
			`// ${ __( 'Runs in a <script> tag, so no wrapper is needed.', 'scriptdock' ) }`,
			"console.log( 'Hello from ScriptDock' );",
		].join( '\n' ),
		php: [
			`// ${ __( 'Example: shorter excerpts.', 'scriptdock' ) }`,
			"add_filter( 'excerpt_length', function () {",
			'\treturn 30;',
			'} );',
		].join( '\n' ),
		universal:
			'<p>Hello, <?php echo esc_html( wp_get_current_user()->display_name ); ?>.</p>',
	};
}

/**
 * A title for a copy.
 *
 * @param {string} title Original title.
 * @return {string} Title.
 */
function copyTitle( title ) {
	return sprintf(
		/* translators: %s: snippet title. */
		__( '%s (copy)', 'scriptdock' ),
		title || __( 'Untitled snippet', 'scriptdock' )
	);
}

/**
 * The editor, or a note when the snippet does not exist.
 *
 * @return {Element} The screen.
 */
export default function App() {
	if ( ! boot.snippet ) {
		return (
			<div className="sd-editor-screen__missing">
				<EmptyState
					level={ 1 }
					illustration={
						<Illustration name="empty-snippets" width={ 160 } />
					}
					title={ __( 'This snippet does not exist', 'scriptdock' ) }
					text={ __(
						'It may have been deleted permanently, or the link is wrong.',
						'scriptdock'
					) }
					actions={
						<Button variant="primary" href={ boot.urls.list }>
							{ __( 'Back to snippets', 'scriptdock' ) }
						</Button>
					}
				/>
			</div>
		);
	}
	return <Editor />;
}

/**
 * Placeholder values in the code, such as %%CONTAINER_ID%%. Snippets added
 * from the library before 2.0 may have them in lower case (%%words%%).
 *
 * @param {string} code Code.
 * @return {string[]} The placeholders, each once.
 */
function placeholderTokens( code ) {
	return [ ...new Set( ( code || '' ).match( /%%[A-Za-z0-9_]+%%/g ) || [] ) ];
}

/**
 * @return {Element} The editor.
 */
function Editor() {
	const toast = useToast();
	const phone = useMediaQuery( '(max-width: 782px)' );
	const code = useRef();

	const [ saved, setSaved ] = useState( boot.snippet );
	const base = useMemo( () => toDraft( saved ), [ saved ] );
	const [ draft, setDraft ] = useState( () =>
		saved.id ? base : fromLibrary( base )
	);
	const changed = useMemo(
		() => changedFields( draft, base ),
		[ draft, base ]
	);
	const dirty = changed.length > 0;
	const isNew = ! saved.id;
	const canEdit = saved.can_edit && saved.status !== 'trash';

	const [ saving, setSaving ] = useState( false );
	const [ targeting, setTargeting ] = useState( saved.targeting );
	const [ describing, setDescribing ] = useState( false );
	const [ theme, setTheme ] = useState( boot.theme );
	const [ running, setRunning ] = useState( false );
	const [ result, setResult ] = useState( null );
	const [ confirm, setConfirm ] = useState( null );
	const [ approving, setApproving ] = useState( false );
	const [ untrashing, setUntrashing ] = useState( false );
	const [ wizard, setWizard ] = useState( false );
	const [ lintErrors, setLintErrors ] = useState( [] );
	const [ issue, setIssue ] = useState( '' );
	const [ history, setHistory ] = useState(
		boot.history ? { revision: boot.history } : null
	);

	const guard = useLeaveGuard( dirty, ( url ) =>
		setConfirm( { kind: 'leave', url } )
	);

	const update = ( fields ) =>
		setDraft( ( current ) => ( { ...current, ...fields } ) );
	const updateOptions = ( fields ) =>
		setDraft( ( current ) => ( {
			...current,
			options: { ...current.options, ...fields },
		} ) );

	// A message left by the page before (Save as copy).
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

	// Changing to PHP moves the snippet to "Run everywhere"; changing away
	// keeps the placement when the new type can use it.
	const changeType = ( type ) =>
		setDraft( ( current ) => {
			const place = boot.locations.find(
				( item ) => item.value === current.location
			);
			const info = boot.types.find( ( item ) => item.value === type );
			let location = info.defaultLocation;
			if ( type !== 'php' || current.type === 'php' ) {
				location =
					place && place.types.includes( type )
						? current.location
						: info.defaultLocation;
			}
			return { ...current, type, location };
		} );

	// The sentence follows the draft once placement or rules differ from
	// what is saved.
	const where = JSON.stringify( [
		draft.type,
		draft.location,
		draft.location_args,
		draft.conditions,
		draft.schedule,
	] );
	const savedWhere = JSON.stringify( [
		base.type,
		base.location,
		base.location_args,
		base.conditions,
		base.schedule,
	] );
	useEffect( () => {
		if ( where === savedWhere ) {
			setTargeting( saved.targeting );
			return;
		}
		let current = true;
		setDescribing( true );
		const timer = window.setTimeout( () => {
			api.describe( draft )
				.then( ( found ) => current && setTargeting( found ) )
				.catch( () => {} )
				.finally( () => current && setDescribing( false ) );
		}, 250 );
		return () => {
			current = false;
			window.clearTimeout( timer );
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ where, savedWhere ] );

	// The recorded error's line, while the code is still what failed. It is
	// marked, but it does not block saving: saving the fix is the point.
	const sameCode = draft.code === base.code;
	const runtimeErrors = useMemo(
		() =>
			saved.error && saved.error.line && sameCode
				? [ { line: saved.error.line, message: saved.error.message } ]
				: [],
		[ saved.error, sameCode ]
	);
	const problem = lintErrors.find(
		( error ) =>
			! runtimeErrors.some(
				( known ) =>
					known.line === error.line && known.message === error.message
			)
	);
	const reviewMarks = useMemo(
		() =>
			! saved.trusted && saved.review && saved.review.line && sameCode
				? [ { line: saved.review.line } ]
				: [],
		[ saved.trusted, saved.review, sameCode ]
	);

	/**
	 * Why saving is blocked, or '' when it is not.
	 *
	 * @return {string} For the save bar.
	 */
	const blocked = () => {
		if ( problem ) {
			return sprintf(
				/* translators: 1: line number, 2: what is wrong. */
				__( 'line %1$d: %2$s', 'scriptdock' ),
				problem.line,
				problem.message
			);
		}
		return issue ? issue.charAt( 0 ).toLowerCase() + issue.slice( 1 ) : '';
	};

	/**
	 * Takes in a saved snippet. The draft follows it unless it changed
	 * while the save was on its way.
	 *
	 * @param {Object}  item        Saved snippet.
	 * @param {Object}  sent        The draft that was sent.
	 * @param {boolean} switchedOff The save left it switched off.
	 */
	const applySaved = ( item, sent, switchedOff = false ) => {
		setSaved( item );
		setDraft( ( current ) => {
			if ( ! changedFields( current, sent ).length ) {
				return toDraft( item );
			}
			return switchedOff ? { ...current, active: false } : current;
		} );
		if ( ! saved.id && item.id ) {
			window.history.replaceState(
				window.history.state,
				'',
				item.edit_url
			);
		}
	};

	const save = ( {
		active = draft.active,
		copy = false,
		force = false,
		message = null,
	} = {} ) => {
		if ( saving || ! canEdit ) {
			return;
		}
		if ( problem ) {
			toast.show( {
				tone: 'error',
				message: sprintf(
					/* translators: %d: line number. */
					__(
						'Fix the problem on line %d before saving',
						'scriptdock'
					),
					problem.line
				),
			} );
			code.current?.jumpToLine( problem.line );
			return;
		}
		if ( issue ) {
			toast.show( { tone: 'error', message: issue } );
			return;
		}
		if ( ! draft.title.trim() ) {
			toast.show( {
				tone: 'error',
				message: __( 'Give the snippet a name first', 'scriptdock' ),
			} );
			document.querySelector( '.sd-editbar__name' )?.focus();
			return;
		}
		const sent = { ...draft, active };
		if (
			! copy &&
			! force &&
			! isNew &&
			! changedFields( sent, base ).length
		) {
			return;
		}
		const payload = copy
			? { ...sent, title: copyTitle( draft.title ), active: false }
			: sent;
		setSaving( true );
		api.save( copy ? 0 : saved.id, payload )
			.then( ( response ) => {
				if ( copy ) {
					try {
						window.sessionStorage.setItem(
							FLASH_KEY,
							__(
								'Saved as a copy. The original is unchanged.',
								'scriptdock'
							)
						);
					} catch {}
					guard.allow();
					window.location.assign( response.item.edit_url );
					return;
				}
				applySaved( response.item, sent );
				if ( response.notice ) {
					toast.show( {
						tone: 'error',
						message: response.notice.message,
					} );
				} else {
					const done = isNew
						? sprintf(
								/* translators: %s: snippet title. */
								__( '“%s” created', 'scriptdock' ),
								response.item.title
							)
						: sprintf(
								/* translators: %s: snippet title. */
								__( '“%s” saved', 'scriptdock' ),
								response.item.title
							);
					toast.show( { message: message || done } );
				}
			} )
			.catch( ( error ) => {
				if ( error && error.code === 'scriptdock_test_fatal' ) {
					// Saved and switched off, with the error recorded.
					const id =
						saved.id || ( error.data && error.data.snippet_id );
					toast.show( {
						tone: 'error',
						message: __(
							'Saved, but left switched off: it crashed when ScriptDock tested it.',
							'scriptdock'
						),
					} );
					if ( id ) {
						api.fetchSnippet( id )
							.then( ( item ) => applySaved( item, sent, true ) )
							.catch( () => {} );
					}
					return;
				}
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
					action: {
						label: __( 'Retry', 'scriptdock' ),
						onClick: () =>
							saveRef.current( { active, copy, force, message } ),
					},
				} );
			} )
			.finally( () => setSaving( false ) );
	};
	const saveRef = useRef();
	saveRef.current = save;

	// ⌘S / Ctrl+S anywhere. CodeMirror handles its own and marks the event.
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
	 * Opens a URL, asking first when there are unsaved changes.
	 *
	 * @param {string} url URL.
	 */
	const go = ( url ) => {
		if ( dirty ) {
			setConfirm( { kind: 'leave', url } );
		} else {
			window.location.assign( url );
		}
	};

	const reload = () =>
		api.fetchSnippet( saved.id ).then( ( item ) => {
			setSaved( item );
			setDraft( ( current ) =>
				changedFields( current, base ).length
					? current
					: toDraft( item )
			);
			return item;
		} );

	// Approve and turn on: saves what is in the editor, which trusts it
	// again, and switches it on.
	const approve = () => {
		setApproving( true );
		save( {
			active: true,
			force: true,
			message: sprintf(
				/* translators: %s: snippet title. */
				__( 'Approved. “%s” is running again', 'scriptdock' ),
				draft.title
			),
		} );
		setApproving( false );
	};

	// The one line added outside ScriptDock, taken out of the draft.
	const reviewLine =
		! saved.trusted &&
		saved.review &&
		saved.review.line &&
		saved.review.added === 1
			? saved.review.line
			: 0;
	const removeAddedLine = () => {
		const lines = draft.code.split( '\n' );
		lines.splice( reviewLine - 1, 1 );
		update( { code: lines.join( '\n' ) } );
		toast.show( {
			message: __(
				'Line removed. Approve to save and turn it on.',
				'scriptdock'
			),
		} );
	};

	const untrash = () => {
		setUntrashing( true );
		api.act( saved.id, 'untrash' )
			.then( reload )
			.then( () =>
				toast.show( {
					message: __(
						'Restored. It is switched off.',
						'scriptdock'
					),
				} )
			)
			.catch( ( error ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
				} )
			)
			.finally( () => setUntrashing( false ) );
	};

	const run = () => {
		setRunning( true );
		setResult( null );
		api.act( saved.id, 'run' )
			.then( ( response ) =>
				setResult( {
					ok: true,
					output: response.output,
					ms: response.ms,
				} )
			)
			.catch( ( error ) => {
				setResult( { ok: false, message: api.errorMessage( error ) } );
				// The error is recorded on the snippet; show its banner.
				reload().catch( () => {} );
			} )
			.finally( () => setRunning( false ) );
	};

	const trashIt = () => {
		setConfirm( null );
		api.trash( saved.id )
			.then( () => {
				guard.allow();
				window.location.assign( boot.urls.list );
			} )
			.catch( ( error ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
				} )
			);
	};

	const duplicate = () =>
		api
			.act( saved.id, 'duplicate' )
			.then( ( response ) => go( response.item.edit_url ) )
			.catch( ( error ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
				} )
			);

	const exportIt = () =>
		api
			.exportSnippets( [ saved.id ] )
			.then( ( response ) =>
				api.download( response.filename, response.data )
			)
			.catch( ( error ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
				} )
			);

	const shortcode = saved.id ? `[scriptdock id="${ saved.id }"]` : '';
	const copyShortcode = () =>
		copyText( shortcode )
			.then( () =>
				toast.show( {
					message: __( 'Shortcode copied.', 'scriptdock' ),
				} )
			)
			.catch( () =>
				toast.show( {
					tone: 'error',
					message: __(
						'Couldn’t copy. Select the shortcode and copy it yourself.',
						'scriptdock'
					),
				} )
			);

	const openHistory = ( revision = 0 ) => setHistory( { revision } );

	const menuItems = isNew
		? []
		: [
				...( canEdit
					? [
							{
								label: __( 'Save & deactivate', 'scriptdock' ),
								icon: 'check',
								onClick: () => {
									update( { active: false } );
									save( { active: false, force: true } );
								},
								disabled: ! ( saved.active || draft.active ),
							},
							{
								label: __( 'Save as copy', 'scriptdock' ),
								icon: 'copy',
								onClick: () => save( { copy: true } ),
							},
							{ separator: true },
						]
					: [] ),
				{
					label: __( 'Duplicate', 'scriptdock' ),
					icon: 'copy',
					onClick: duplicate,
					disabled: ! saved.can_edit,
				},
				{
					label: __( 'Export', 'scriptdock' ),
					icon: 'download',
					onClick: exportIt,
				},
				...( base.location === 'shortcode'
					? [
							{
								label: __( 'Copy shortcode', 'scriptdock' ),
								icon: 'shortcode',
								onClick: copyShortcode,
							},
						]
					: [] ),
			];

	const lintPhp = useCallback(
		( value ) => api.lintPhp( value, draft.type ),
		[ draft.type ]
	);

	const jump = ( line ) => {
		document
			.querySelector( '.sd-editor-screen .sd-editor' )
			?.scrollIntoView( { block: 'center' } );
		code.current?.jumpToLine( line );
	};

	const place =
		boot.locations.find( ( item ) => item.value === draft.location ) || {};

	// Taking code away is open to every snippet manager, so an admin who
	// cannot edit PHP may still switch a running snippet off here. It
	// applies at once, since they cannot save.
	const switchOffOnly = ! canEdit && saved.active && saved.can_deactivate;
	const deactivate = () => {
		api.act( saved.id, 'deactivate' )
			.then( reload )
			.then( () =>
				toast.show( {
					message: __( 'Switched off.', 'scriptdock' ),
				} )
			)
			.catch( ( error ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( error ),
				} )
			);
	};

	const switchProps = {
		active: draft.active,
		onChange: ( on ) =>
			switchOffOnly ? deactivate() : update( { active: on } ),
		locked: ! canEdit && ! switchOffOnly,
		paused: saved.paused,
		onBlockedClick: () =>
			document
				.querySelector(
					'.sd-editor-screen__banners .sd-button--primary'
				)
				?.focus(),
	};

	// What the bar says: can't save and why, unsaved, not saved yet, or
	// when it was saved.
	const why = blocked();
	let status;
	if ( why ) {
		status = {
			tone: 'error',
			text: sprintf(
				/* translators: %s: why it cannot be saved, such as which line has a problem. */
				__( 'Can’t save: %s', 'scriptdock' ),
				why
			),
		};
	} else if ( dirty ) {
		status = { tone: 'dirty', text: __( 'Unsaved changes', 'scriptdock' ) };
	} else if ( isNew ) {
		status = { tone: 'saved', text: __( 'Not saved yet', 'scriptdock' ) };
	} else {
		status = {
			tone: 'saved',
			text: sprintf(
				/* translators: %s: when, for example "2 min ago". */
				__( 'Saved %s', 'scriptdock' ),
				( ago( saved.modified.gmt ) || '' ).toLowerCase()
			),
		};
	}

	const saveProps = {
		onSave: () => save(),
		disabled: ! ( dirty || isNew ) || !! why || saving,
		saving,
	};

	const onDemand = draft.type === 'php' && base.location === 'on_demand';

	let runBlocked = '';
	if ( isNew ) {
		runBlocked = __( 'Save the snippet first.', 'scriptdock' );
	} else if ( ! saved.trusted ) {
		runBlocked = __(
			'It changed outside ScriptDock. Approve the code before you run it.',
			'scriptdock'
		);
	}

	// See in Pages opens the first page picked, when there is one.
	const firstPicked =
		saved.scope &&
		saved.scope.mode === 'pick' &&
		saved.scope.items.length &&
		where === savedWhere
			? saved.scope.items[ 0 ]
			: null;
	const pagesUrl = firstPicked
		? `${ boot.urls.pages }&item=${ firstPicked.kind }-${ firstPicked.id }`
		: boot.urls.pages;

	const modulesOn = moduleList()
		.filter( ( item ) => boot.modules && boot.modules[ item.key ] )
		.map( ( item ) => item.label );
	const tokens = placeholderTokens( draft.code );

	const heading = isNew
		? __( 'New snippet', 'scriptdock' )
		: sprintf(
				/* translators: %s: snippet title. */
				__( 'Edit snippet: %s', 'scriptdock' ),
				saved.title
			);

	// WordPress names the tab when the page loads, so saving a new snippet
	// would leave it reading "Edit snippet" with no name for the rest of the
	// visit. The site's part of the title is kept.
	useEffect( () => {
		const tail = document.title.slice( document.title.indexOf( ' ‹ ' ) );
		document.title = tail ? heading + tail : heading;
	}, [ heading ] );

	const rail = (
		<>
			<PlainLanguage
				targeting={ targeting }
				pending={ describing }
				draft={ draft }
				place={ place }
				pagesUrl={ pagesUrl }
			/>
			{ onDemand && canEdit && (
				<RunCard
					dirty={ dirty }
					running={ running }
					blocked={ runBlocked }
					onRun={ run }
				/>
			) }
			<ModulesCard modules={ modulesOn } url={ boot.urls.modules } />
			<HistoryCard
				item={ saved }
				onOpen={ isNew ? null : () => openHistory() }
			/>
		</>
	);

	return (
		<div className={ cx( 'sd-editor-screen__inner', phone && 'is-phone' ) }>
			<h1 className="sd-visually-hidden">{ heading }</h1>

			{ phone ? (
				<PhoneBar
					draft={ draft }
					placement={ place.short || '' }
					listUrl={ boot.urls.list }
					switchProps={ switchProps }
				/>
			) : (
				<EditorBar
					draft={ draft }
					onTitle={ ( title ) => update( { title } ) }
					types={ boot.types }
					onType={ changeType }
					isNew={ isNew }
					canEdit={ canEdit }
					status={ status }
					switchProps={ switchProps }
					save={ saveProps }
					onTrash={ () => setConfirm( { kind: 'trash' } ) }
					menuItems={ menuItems }
					listUrl={ boot.urls.list }
				/>
			) }

			<div className="sd-editor-screen__banners">
				{ boot.safeMode.active && (
					<SafeModeBanner
						forced={ boot.safeMode.forced }
						exitUrl={ boot.safeMode.exitUrl }
					/>
				) }
				{ saved.status === 'trash' && (
					<TrashBanner busy={ untrashing } onUntrash={ untrash } />
				) }
				{ ! saved.can_edit && (
					<ReadOnlyBanner
						reason={ boot.phpReason }
						canSwitchOff={ switchOffOnly }
					/>
				) }
				{ saved.error && (
					<ErrorBanner item={ saved } onJump={ jump } />
				) }
				{ ! saved.trusted && (
					<ReviewBanner
						item={ saved }
						approving={ approving || saving }
						onApprove={ approve }
						onRemove={
							reviewLine && sameCode ? removeAddedLine : null
						}
						onKeep={ () => go( boot.urls.list ) }
					/>
				) }
				{ saved.group && (
					<GroupBar
						group={ saved.group }
						current={ saved.id }
						onOpen={ go }
					/>
				) }
				{ tokens.length > 0 && <TokensBanner tokens={ tokens } /> }
				{ draft.options.test_mode && (
					<TestBanner
						canEdit={ canEdit }
						onOff={ () => updateOptions( { test_mode: false } ) }
					/>
				) }
			</div>

			<div className="sd-editor-screen__layout">
				<div className="sd-editor-screen__main">
					{ phone && (
						<div className="sd-editor-screen__phone-title">
							<label
								className="sd-field__label"
								htmlFor="sd-title-phone"
							>
								{ __( 'Snippet name', 'scriptdock' ) }
							</label>
							<input
								id="sd-title-phone"
								className="sd-input"
								type="text"
								dir="auto"
								value={ draft.title }
								placeholder={ __(
									'Untitled snippet',
									'scriptdock'
								) }
								onChange={ ( event ) =>
									update( { title: event.target.value } )
								}
								readOnly={ ! canEdit }
								maxLength={ 200 }
							/>
						</div>
					) }
					<CodeEditor
						key={ draft.type }
						ref={ code }
						value={ draft.code }
						onChange={ ( value ) => update( { code: value } ) }
						type={ draft.type }
						settings={
							boot.codeEditors
								? boot.codeEditors[ draft.type ]
								: null
						}
						fileName={ fileName( draft.title, draft.type ) }
						title={ draft.title }
						theme={ theme }
						onThemeChange={ ( next ) => {
							setTheme( next );
							api.savePreferences( { editor_theme: next } ).catch(
								() => {}
							);
						} }
						readOnly={ ! canEdit }
						errors={ runtimeErrors }
						marks={ reviewMarks }
						onLint={ setLintErrors }
						lintPhp={ canEdit ? lintPhp : undefined }
						onSave={ canEdit ? () => saveRef.current() : undefined }
						smartTags={
							[ 'html', 'js' ].includes( draft.type )
								? boot.smartTags
								: null
						}
						tools={
							! isNew && (
								<button
									type="button"
									className="sd-editor__tool"
									onClick={ () => openHistory() }
								>
									<Icon
										name="history"
										size={ 13 }
										stroke={ 2 }
									/>
									{ __( 'History', 'scriptdock' ) }
								</button>
							)
						}
						placeholder={
							canEdit ? placeholders()[ draft.type ] : ''
						}
						fullscreenActions={
							canEdit && (
								<Button
									variant="inverse"
									size="compact"
									dot="check"
									onClick={ () => saveRef.current() }
									disabled={ saveProps.disabled }
									loading={ saving }
									loadingLabel={ __(
										'Saving…',
										'scriptdock'
									) }
								>
									{ __( 'Save snippet', 'scriptdock' ) }
								</Button>
							)
						}
					/>
					<WhereRuns
						draft={ draft }
						onChange={ update }
						onIssue={ setIssue }
						locations={ boot.locations }
						pageTypes={ boot.pageTypes || [] }
						modules={ boot.modules || {} }
						timezone={ boot.timezone }
						modulesUrl={ boot.urls.modules }
						readOnly={ ! canEdit }
						onAdvanced={ () => setWizard( true ) }
						shortcode={ shortcode }
					/>
					<DetailsCard
						draft={ draft }
						onChange={ update }
						onOption={ updateOptions }
						tags={ boot.tags }
						readOnly={ ! canEdit }
					/>
					<LoadingCard
						draft={ draft }
						onOptions={ updateOptions }
						locations={ boot.locations }
						assetFiles={ boot.assetFiles }
						consent={ boot.consent }
						readOnly={ ! canEdit }
					/>
					<OptionsCard
						draft={ draft }
						onOption={ updateOptions }
						readOnly={ ! canEdit }
					/>
					{ phone && rail }
				</div>

				{ ! phone && (
					<aside
						className="sd-editor-screen__side"
						aria-label={ __( 'Summary', 'scriptdock' ) }
					>
						{ rail }
					</aside>
				) }
			</div>

			{ phone && canEdit && (
				<PhoneSaveBar dirty={ dirty } save={ saveProps } />
			) }

			{ result && (
				<RunConsole
					result={ result }
					title={ saved.title }
					onClose={ () => setResult( null ) }
				/>
			) }

			<ConfirmDialog
				open={ !! confirm && confirm.kind === 'leave' }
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
							onClick={ () => guard.leave( confirm.url ) }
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
				open={ !! confirm && confirm.kind === 'trash' }
				title={ sprintf(
					/* translators: %s: snippet title. */
					__( 'Move “%s” to trash?', 'scriptdock' ),
					saved.title || __( 'Untitled snippet', 'scriptdock' )
				) }
				onCancel={ () => setConfirm( null ) }
				actions={
					<>
						<Button
							variant="secondary"
							onClick={ () => setConfirm( null ) }
						>
							{ __( 'Cancel', 'scriptdock' ) }
						</Button>
						<Button variant="danger-solid" onClick={ trashIt }>
							{ __( 'Move to trash', 'scriptdock' ) }
						</Button>
					</>
				}
			>
				{ __(
					'It stops running right away. You can restore it from Trash.',
					'scriptdock'
				) }
			</ConfirmDialog>

			{ history && (
				<HistoryDrawer
					id={ saved.id }
					title={ draft.title || saved.title }
					type={ draft.type }
					trusted={ saved.trusted }
					start={ history.revision }
					approving={ approving }
					onClose={ () => setHistory( null ) }
					onApprove={ () => {
						setHistory( null );
						approve();
					} }
					onRestore={ ( restored ) => {
						setHistory( null );
						setSaved( restored.item );
						setDraft( toDraft( restored.item ) );
						toast.show( {
							tone:
								restored.notice &&
								restored.notice.code !== 'restored'
									? 'error'
									: 'success',
							message: restored.notice
								? restored.notice.message
								: __( 'Restored.', 'scriptdock' ),
						} );
					} }
				/>
			) }

			{ wizard && (
				<TargetingWizard
					snippet={ {
						title: draft.title,
						location: draft.location,
						location_args: draft.location_args,
						priority: draft.priority,
						conditions: draft.conditions,
						schedule: draft.schedule,
						targeting,
						consent: saved.consent,
					} }
					locations={ boot.locations }
					type={ draft.type }
					canPhp={ boot.canPhp }
					phpReason={ boot.phpReason }
					shortcode={ shortcode }
					onSave={ ( next ) => {
						update( next );
						setWizard( false );
					} }
					onClose={ () => setWizard( false ) }
				/>
			) }
		</div>
	);
}

/**
 * A new snippet opened from the Library's setup modal ("Open in the editor
 * instead") starts from what was chosen there. The modal leaves it in
 * session storage; it is read once.
 *
 * @param {Object} base The blank draft.
 * @return {Object} Draft.
 */
function fromLibrary( base ) {
	try {
		if (
			! new URLSearchParams( window.location.search ).has( 'from' ) ||
			! window.sessionStorage.getItem( LIBRARY_KEY )
		) {
			return base;
		}
		const handed = JSON.parse(
			window.sessionStorage.getItem( LIBRARY_KEY )
		);
		window.sessionStorage.removeItem( LIBRARY_KEY );
		if ( ! handed || handed.type !== base.type ) {
			return base;
		}
		return {
			...base,
			title: handed.title || base.title,
			notes: handed.notes || '',
			code: handed.code || '',
			location: handed.location || base.location,
			location_args: handed.location_args || {},
			priority: handed.priority ?? base.priority,
			conditions: handed.conditions || base.conditions,
			options: { ...base.options, ...( handed.options || {} ) },
			tags: handed.tags || [],
			active: false,
			// Sent with the first save, so the Library knows the site has it.
			library: handed.library || '',
		};
	} catch {
		return base;
	}
}
