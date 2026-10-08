/**
 * S13: Settings. How ScriptDock protects the site and who can use it, in
 * four groups (Safety, Editor, Access, Data), then the older settings under
 * Advanced, closed until opened. One bar saves them all.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Badge,
	Banner,
	Button,
	Checkbox,
	ConfirmDialog,
	Icon,
	NumberStepper,
	SegmentedControl,
	StatusSaveBar,
	Switch,
	copyText,
	cx,
	useToast,
} from '../components';
import useLeaveGuard from '../editor/use-leave-guard';
import * as api from './api';

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot The settings and what they mean here.
 * @return {Element} The screen.
 */
export default function App( { boot } ) {
	const toast = useToast();
	const [ item, setItem ] = useState( boot.item );
	const [ draft, setDraft ] = useState( boot.item.values );
	const [ saving, setSaving ] = useState( false );
	const [ confirm, setConfirm ] = useState( null );
	const [ busy, setBusy ] = useState( '' );
	const [ advanced, setAdvanced ] = useState(
		() => window.location.hash === '#advanced'
	);
	const [ leaving, setLeaving ] = useState( null );
	const dirty = JSON.stringify( draft ) !== JSON.stringify( item.values );
	const guard = useLeaveGuard( dirty, setLeaving );

	const set = ( change ) => setDraft( ( old ) => ( { ...old, ...change } ) );
	const fail = ( error ) =>
		toast.show( { tone: 'error', message: api.errorMessage( error ) } );

	const save = () => {
		if ( saving || ! dirty ) {
			return;
		}
		setSaving( true );
		api.saveSettings( draft )
			.then( ( result ) => {
				setItem( result.item );
				setDraft( result.item.values );
				toast.show( { message: __( 'Settings saved', 'scriptdock' ) } );
			} )
			.catch( fail )
			.finally( () => setSaving( false ) );
	};
	const saveRef = useRef();
	saveRef.current = save;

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

	const copyLink = () =>
		copyText( item.safe.url )
			.then( () => {
				api.safeLinkKept();
				toast.show( {
					message: __( 'Safe mode link copied', 'scriptdock' ),
				} );
			} )
			.catch( () =>
				toast.show( {
					tone: 'error',
					message: __(
						'The link could not be copied. Select it and copy it yourself.',
						'scriptdock'
					),
				} )
			);

	const sendTest = () => {
		setBusy( 'email' );
		api.testEmail( draft.alert_email )
			.then( ( result ) =>
				toast.show( { message: result.notice.message } )
			)
			.catch( fail )
			.finally( () => setBusy( '' ) );
	};

	// Safe mode applies straight away, outside the save bar.
	const switchSafeMode = ( on ) => {
		setConfirm( null );
		setBusy( 'safe' );
		api.switchSafeMode( on )
			.then( ( result ) => {
				setItem( result.item );
				toast.show( { message: result.notice.message } );
			} )
			.catch( fail )
			.finally( () => setBusy( '' ) );
	};

	const newLink = () => {
		setConfirm( null );
		setBusy( 'link' );
		api.newSafeLink()
			.then( ( result ) => {
				setItem( result.item );
				toast.show( { message: result.notice.message } );
			} )
			.catch( fail )
			.finally( () => setBusy( '' ) );
	};

	const types = [
		{ value: '12', label: __( 'Small', 'scriptdock' ) },
		{ value: '13', label: __( 'Medium', 'scriptdock' ) },
		{ value: '15', label: __( 'Large', 'scriptdock' ) },
	];

	return (
		<div className="sd-settings">
			<div className="sd-settings__head">
				<h1 className="sd-settings__title">
					{ __( 'Settings', 'scriptdock' ) }
				</h1>
				<p className="sd-settings__intro">
					{ __(
						'How ScriptDock protects your site and who can use it.',
						'scriptdock'
					) }
				</p>
			</div>

			<Group id="safety" label={ __( 'Safety', 'scriptdock' ) }>
				<Row
					title={ __( 'Safe mode', 'scriptdock' ) }
					text={
						item.safe.forced
							? __(
									'Forced on for everyone by SCRIPTDOCK_SAFE_MODE in wp-config.php.',
									'scriptdock'
								)
							: __(
									'Stops snippets for every visitor until you turn it off.',
									'scriptdock'
								)
					}
				>
					<Switch
						label={ __( 'Safe mode', 'scriptdock' ) }
						checked={ item.safe.forced || item.safe.site_wide }
						locked={ item.safe.forced }
						busy={ busy === 'safe' }
						onChange={ ( on ) =>
							on ? setConfirm( 'safe' ) : switchSafeMode( false )
						}
					/>
				</Row>
				<Row
					id="safe-mode"
					title={ __( 'Secret safe mode link', 'scriptdock' ) }
					text={
						<>
							<span className="sd-settings__link" dir="ltr">
								{ item.safe.url }
							</span>
							<span className="sd-settings__link-note">
								{ __(
									'Opens the site with snippets off for your browser only, so you can fix it. Keep it somewhere outside the site.',
									'scriptdock'
								) }
							</span>
						</>
					}
				>
					<Button
						size="sm"
						href={ item.safe.url }
						target="_blank"
						rel="noreferrer"
					>
						{ __( 'Try the link', 'scriptdock' ) }
					</Button>
					<Button size="sm" onClick={ copyLink }>
						{ __( 'Copy link', 'scriptdock' ) }
					</Button>
				</Row>
				<Row
					title={ __(
						'Switch off snippets that cause a fatal error',
						'scriptdock'
					) }
					text={ __(
						'The site stays up and the snippet is flagged on Overview.',
						'scriptdock'
					) }
				>
					<Switch
						label={ __( 'Auto disable', 'scriptdock' ) }
						checked={ draft.auto_disable }
						onChange={ ( on ) => set( { auto_disable: on } ) }
					/>
				</Row>
				<Row
					title={
						<>
							{ __(
								'Email me when something breaks',
								'scriptdock'
							) }
							<button
								type="button"
								className="sd-settings__inline-link"
								aria-busy={ busy === 'email' || undefined }
								onClick={ sendTest }
							>
								{ __( 'Send a test', 'scriptdock' ) }
							</button>
						</>
					}
					text={
						draft.error_email ? (
							<input
								type="email"
								className="sd-input sd-settings__email"
								aria-label={ __( 'Alert email', 'scriptdock' ) }
								value={ draft.alert_email }
								placeholder={ item.admin_email }
								onChange={ ( event ) =>
									set( { alert_email: event.target.value } )
								}
							/>
						) : null
					}
				>
					<Switch
						label={ __( 'Email alerts', 'scriptdock' ) }
						checked={ draft.error_email }
						onChange={ ( on ) => set( { error_email: on } ) }
					/>
				</Row>
			</Group>

			<Group id="editor" label={ __( 'Editor', 'scriptdock' ) }>
				<Row
					title={ __(
						'Start new snippets in test mode',
						'scriptdock'
					) }
					text={ __(
						'Only admins see them until you turn test mode off.',
						'scriptdock'
					) }
				>
					<Switch
						label={ __( 'Test mode default', 'scriptdock' ) }
						checked={ draft.test_mode_default }
						onChange={ ( on ) => set( { test_mode_default: on } ) }
					/>
				</Row>
				<Row title={ __( 'Wrap long lines', 'scriptdock' ) }>
					<Switch
						label={ __( 'Wrap long lines', 'scriptdock' ) }
						checked={ draft.line_wrap }
						onChange={ ( on ) => set( { line_wrap: on } ) }
					/>
				</Row>
				<Row title={ __( 'Code size', 'scriptdock' ) }>
					<SegmentedControl
						label={ __( 'Code size', 'scriptdock' ) }
						value={ String( draft.code_size ) }
						onChange={ ( size ) =>
							set( { code_size: Number( size ) } )
						}
						options={ types }
					/>
				</Row>
			</Group>

			<Group
				id="access"
				label={ __( 'Access', 'scriptdock' ) }
				note={ __(
					'Settings and Addon Modules stay with administrators.',
					'scriptdock'
				) }
			>
				<Row
					title={ __( 'Administrators', 'scriptdock' ) }
					text={ __( 'Always have full access.', 'scriptdock' ) }
				>
					<span className="sd-settings__always">
						{ __( 'Always on', 'scriptdock' ) }
					</span>
				</Row>
				{ item.roles.editor.exists && (
					<RoleRow
						title={ __( 'Editors', 'scriptdock' ) }
						text={ __(
							'Can edit HTML, CSS and JavaScript. Never PHP.',
							'scriptdock'
						) }
						access={ item.roles.editor }
						checked={ draft.role_editor }
						onChange={ ( on ) => set( { role_editor: on } ) }
					/>
				) }
				{ item.roles.shop.exists && (
					<RoleRow
						title={ __( 'Shop managers', 'scriptdock' ) }
						text={ __(
							'The same as editors: HTML, CSS and JavaScript. Never PHP.',
							'scriptdock'
						) }
						access={ item.roles.shop }
						checked={ draft.role_shop }
						onChange={ ( on ) => set( { role_shop: on } ) }
					/>
				) }
			</Group>

			<Group id="data" label={ __( 'Data', 'scriptdock' ) }>
				<Row
					title={ __(
						'Keep snippets if ScriptDock is deleted',
						'scriptdock'
					) }
					text={ __(
						'Turn off to remove every snippet and setting on uninstall.',
						'scriptdock'
					) }
				>
					<Switch
						label={ __( 'Keep data', 'scriptdock' ) }
						checked={ ! draft.delete_on_uninstall }
						onChange={ ( on ) =>
							set( { delete_on_uninstall: ! on } )
						}
					/>
				</Row>
				<Row
					title={ __( 'Welcome tour', 'scriptdock' ) }
					text={ __(
						'Show the four setup steps again.',
						'scriptdock'
					) }
				>
					<Button size="sm" href={ item.tour }>
						{ __( 'Start again', 'scriptdock' ) }
					</Button>
				</Row>
			</Group>

			<section
				id="advanced"
				className={ cx(
					'sd-settings__advanced',
					advanced && 'is-open'
				) }
			>
				<button
					type="button"
					className="sd-settings__advanced-toggle"
					aria-expanded={ advanced }
					aria-controls="sd-settings-advanced"
					onClick={ () => setAdvanced( ! advanced ) }
				>
					<span className="sd-settings__advanced-text">
						<span className="sd-settings__overline">
							{ __( 'Advanced', 'scriptdock' ) }
						</span>
						<span className="sd-settings__advanced-sub">
							{ __(
								'Admin bar, page code, performance, editor theme, history, and how the site is protected.',
								'scriptdock'
							) }
						</span>
					</span>
					<Icon
						name={ advanced ? 'chevron-up' : 'chevron-down' }
						size={ 18 }
						stroke={ 2 }
					/>
				</button>
				<div
					id="sd-settings-advanced"
					className="sd-settings__advanced-body"
					hidden={ ! advanced }
				>
					<Row
						title={ __( 'Admin bar inspector', 'scriptdock' ) }
						text={ __(
							'Shows which snippets ran on the page you are looking at, for admins only.',
							'scriptdock'
						) }
					>
						<Switch
							label={ __( 'Admin bar inspector', 'scriptdock' ) }
							checked={ draft.admin_bar }
							onChange={ ( on ) => set( { admin_bar: on } ) }
						/>
					</Row>
					<Row
						title={ __( 'Page code', 'scriptdock' ) }
						text={ __(
							'Which content types get their own page code, in Pages and when editing them.',
							'scriptdock'
						) }
						wide
					>
						<div className="sd-settings__checks">
							{ item.types.map( ( type ) => (
								<Checkbox
									key={ type.value }
									label={ type.label }
									checked={ draft.page_post_types.includes(
										type.value
									) }
									onChange={ ( on ) =>
										set( {
											page_post_types: on
												? [
														...draft.page_post_types,
														type.value,
													]
												: draft.page_post_types.filter(
														( entry ) =>
															entry !== type.value
													),
										} )
									}
								/>
							) ) }
						</div>
					</Row>
					<Row
						title={ __(
							'Serve CSS and JS as files',
							'scriptdock'
						) }
						text={ sprintf(
							/* translators: %s: folder the files are written to. */
							__(
								'Files load faster than inline code and can be cached by the browser. Written to %s.',
								'scriptdock'
							),
							item.files.path
						) }
					>
						<Switch
							label={ __( 'Serve as files', 'scriptdock' ) }
							checked={ draft.asset_files }
							onChange={ ( on ) => set( { asset_files: on } ) }
						/>
					</Row>
					<Row
						title={ __( 'Minify CSS', 'scriptdock' ) }
						text={ __(
							'Strips comments and spacing from CSS snippets as they are served.',
							'scriptdock'
						) }
					>
						<Switch
							label={ __( 'Minify CSS', 'scriptdock' ) }
							checked={ draft.minify_css }
							onChange={ ( on ) => set( { minify_css: on } ) }
						/>
					</Row>
					<Row
						title={ __( 'Editor theme', 'scriptdock' ) }
						text={ __(
							'The default for everyone; each person can switch it in the editor.',
							'scriptdock'
						) }
					>
						<SegmentedControl
							label={ __( 'Editor theme', 'scriptdock' ) }
							value={ draft.editor_theme }
							onChange={ ( theme ) =>
								set( { editor_theme: theme } )
							}
							options={ [
								{
									value: 'default',
									label: __( 'Light', 'scriptdock' ),
								},
								{
									value: 'dark',
									label: __( 'Dark', 'scriptdock' ),
								},
							] }
						/>
					</Row>
					<Row
						title={ __( 'Versions to keep', 'scriptdock' ) }
						text={ __(
							'Older versions stay in a snippet’s history so you can put them back.',
							'scriptdock'
						) }
					>
						<NumberStepper
							label={ __( 'Versions', 'scriptdock' ) }
							value={ draft.revisions }
							min={ 0 }
							max={ 200 }
							onChange={ ( revisions ) => set( { revisions } ) }
						/>
					</Row>
					<Row
						title={ __( 'New safe mode link', 'scriptdock' ) }
						text={
							<>
								{ __(
									'Makes a new secret link; the old one stops working. To force safe mode from wp-config.php:',
									'scriptdock'
								) }{ ' ' }
								<code className="sd-settings__code">
									{ item.safe.constant }
								</code>
							</>
						}
					>
						<Button
							size="sm"
							loading={ busy === 'link' }
							loadingLabel={ __( 'Making…', 'scriptdock' ) }
							onClick={ () => setConfirm( 'link' ) }
						>
							{ __( 'Make a new link', 'scriptdock' ) }
						</Button>
					</Row>
					<Row
						title={ __( 'Tamper protection', 'scriptdock' ) }
						text={
							item.tamper.on
								? `${ __(
										'Snippets are signed, so code changed straight in the database does not run.',
										'scriptdock'
									) } ${ item.tamper.source }`
								: item.tamper.off_note
						}
					>
						<Badge
							tone={ item.tamper.on ? 'success' : 'warning' }
							size="sm"
						>
							{ item.tamper.on
								? __( 'On', 'scriptdock' )
								: __( 'Off', 'scriptdock' ) }
						</Badge>
					</Row>
					{ item.tamper.review > 0 && (
						<Banner
							tone="danger"
							compact
							actions={
								<Button
									size="compact"
									variant="outline"
									href={ item.tamper.review_url }
								>
									{ __( 'Review', 'scriptdock' ) }
								</Button>
							}
						>
							{ sprintf(
								/* translators: %d: number of snippets. */
								_n(
									'%d snippet is waiting for review.',
									'%d snippets are waiting for review.',
									item.tamper.review,
									'scriptdock'
								),
								item.tamper.review
							) }
						</Banner>
					) }
					<Row
						title={ __( 'PHP snippets', 'scriptdock' ) }
						text={
							<>
								{ item.php.available
									? __(
											'You can write and run PHP snippets on this site. To switch them off, or to allow them without file editing:',
											'scriptdock'
										)
									: item.php.reason }
								{ item.php.available &&
									item.php.constants.map( ( line ) => (
										<code
											key={ line }
											className="sd-settings__code"
										>
											{ line }
										</code>
									) ) }
							</>
						}
					>
						<Badge
							tone={ item.php.available ? 'success' : 'warning' }
							size="sm"
						>
							{ item.php.available
								? __( 'Available', 'scriptdock' )
								: __( 'Unavailable', 'scriptdock' ) }
						</Badge>
					</Row>
					<Row
						title={ sprintf(
							/* translators: %s: version number. */
							__( 'ScriptDock %s', 'scriptdock' ),
							item.about.version
						) }
						text={ item.about.badges.join( ' · ' ) }
					/>
				</div>
			</section>

			<StatusSaveBar
				tone={ dirty ? 'dirty' : 'saved' }
				text={
					dirty
						? __( 'Unsaved changes', 'scriptdock' )
						: __( 'All settings saved', 'scriptdock' )
				}
				onDiscard={ () => setDraft( item.values ) }
				onSave={ save }
				saveLabel={ __( 'Save settings', 'scriptdock' ) }
				saveDisabled={ ! dirty }
				saving={ saving }
			/>

			<ConfirmDialog
				open={ confirm === 'safe' }
				title={ __(
					'Stop all snippets for every visitor?',
					'scriptdock'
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
						<Button
							variant="danger-solid"
							onClick={ () => switchSafeMode( true ) }
						>
							{ __( 'Turn on safe mode', 'scriptdock' ) }
						</Button>
					</>
				}
			>
				{ __( 'Analytics and other tracking stop too.', 'scriptdock' ) }
			</ConfirmDialog>

			<ConfirmDialog
				open={ confirm === 'link' }
				title={ __( 'Make a new safe mode link?', 'scriptdock' ) }
				onCancel={ () => setConfirm( null ) }
				actions={
					<>
						<Button
							variant="secondary"
							onClick={ () => setConfirm( null ) }
						>
							{ __( 'Keep the one I have', 'scriptdock' ) }
						</Button>
						<Button variant="primary" onClick={ newLink }>
							{ __( 'Make a new link', 'scriptdock' ) }
						</Button>
					</>
				}
			>
				{ __(
					'The link you saved stops working, so replace it wherever you keep it.',
					'scriptdock'
				) }
			</ConfirmDialog>

			<ConfirmDialog
				open={ !! leaving }
				title={ __( 'Discard unsaved changes?', 'scriptdock' ) }
				onCancel={ () => setLeaving( null ) }
				actions={
					<>
						<Button
							variant="secondary"
							onClick={ () => setLeaving( null ) }
						>
							{ __( 'Keep editing', 'scriptdock' ) }
						</Button>
						<Button
							variant="danger-solid"
							onClick={ () => guard.leave( leaving ) }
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
		</div>
	);
}

/**
 * A group of settings under an overline: Safety, Editor, Access, Data.
 *
 * @param {Object}  props          Props.
 * @param {string}  props.id       Anchor.
 * @param {string}  props.label    Overline.
 * @param {string}  props.note     Line under the rows.
 * @param {Element} props.children Rows.
 * @return {Element} The group.
 */
function Group( { id, label, note, children } ) {
	return (
		<section
			id={ id }
			className="sd-settings__group"
			aria-labelledby={ `sd-settings-${ id }` }
		>
			<h2 id={ `sd-settings-${ id }` } className="sd-settings__overline">
				{ label }
			</h2>
			<div className="sd-settings__rows">{ children }</div>
			{ note && <p className="sd-settings__note">{ note }</p> }
		</section>
	);
}

/**
 * One setting: what it is on the left, its control on the right.
 *
 * @param {Object}  props          Props.
 * @param {string}  props.id       Anchor.
 * @param {Element} props.title    Name.
 * @param {Element} props.text     Line under it.
 * @param {boolean} props.wide     The control takes its own line.
 * @param {Element} props.children Control.
 * @return {Element} The row.
 */
function Row( { id, title, text, wide, children } ) {
	return (
		<div
			id={ id }
			className={ cx( 'sd-settings__row', wide && 'is-wide' ) }
		>
			<span className="sd-settings__row-text">
				<span className="sd-settings__row-title">{ title }</span>
				{ text && (
					<span className="sd-settings__row-sub">{ text }</span>
				) }
			</span>
			{ children && (
				<span className="sd-settings__row-control">{ children }</span>
			) }
		</div>
	);
}

/**
 * A role Settings can let in. When the role cannot post unfiltered HTML
 * here, the switch is locked and a gray line says why.
 *
 * @param {Object}   props          Props.
 * @param {string}   props.title    Role.
 * @param {string}   props.text     What it can do.
 * @param {Object}   props.access   exists, ok, reason.
 * @param {boolean}  props.checked  Let in.
 * @param {Function} props.onChange Called with the new state.
 * @return {Element} The row.
 */
function RoleRow( { title, text, access, checked, onChange } ) {
	return (
		<Row
			title={ title }
			text={
				<>
					{ text }
					{ ! access.ok && (
						<span className="sd-settings__locked-note">
							{ access.reason }
						</span>
					) }
				</>
			}
		>
			<Switch
				label={ title }
				checked={ access.ok && checked }
				locked={ ! access.ok }
				onChange={ onChange }
			/>
		</Row>
	);
}
