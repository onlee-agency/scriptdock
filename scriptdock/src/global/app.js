/**
 * S09: Header & Footer. Three areas of code that run on every page: first
 * in the head and after the opening body tag, last in the footer. Each
 * card shows when it has unsaved changes and checks its own code; one bar
 * saves them all, and is blocked while any has a problem.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Banner,
	Button,
	CodeEditor,
	ConfirmDialog,
	StatusSaveBar,
	cx,
	useToast,
} from '../components';
import useLeaveGuard from '../editor/use-leave-guard';
import * as api from './api';

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot The screen's data and the code editor settings.
 * @return {Element} The screen.
 */
export default function App( { boot } ) {
	const toast = useToast();
	const [ saved, setSaved ] = useState( boot.item );
	const [ draft, setDraft ] = useState( () => toDraft( boot.item ) );
	const [ errors, setErrors ] = useState( {} );
	const [ saving, setSaving ] = useState( false );
	const [ leaving, setLeaving ] = useState( null );

	const dirtyAreas = saved.areas.filter(
		( area ) => draft[ area.key ] !== area.code
	);
	const dirty = dirtyAreas.length > 0;
	const problems = Object.values( errors ).filter( Boolean ).length;

	const guard = useLeaveGuard( dirty, setLeaving );

	const [ restoring, setRestoring ] = useState( false );
	const revision = ( action ) => {
		if ( action === 'restore' && dirty ) {
			toast.show( {
				tone: 'error',
				message: __(
					'Save or discard your changes first',
					'scriptdock'
				),
			} );
			return;
		}
		setRestoring( action === 'restore' );
		api.revision( saved.replaced.index, action )
			.then( ( result ) => {
				setSaved( result.item );
				setDraft( toDraft( result.item ) );
				if ( result.notice ) {
					toast.show( { message: result.notice.message } );
				}
			} )
			.catch( ( problem ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( problem ),
				} )
			)
			.finally( () => setRestoring( false ) );
	};

	const save = () => {
		if ( saving || ! dirty ) {
			return;
		}
		if ( problems ) {
			toast.show( {
				tone: 'error',
				message: __( 'Fix the problems before saving', 'scriptdock' ),
			} );
			return;
		}
		setSaving( true );
		api.saveGlobal( draft )
			.then( ( result ) => {
				setSaved( result.item );
				setDraft( toDraft( result.item ) );
				toast.show( { message: result.notice.message } );
			} )
			.catch( ( problem ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( problem ),
				} )
			)
			.finally( () => setSaving( false ) );
	};
	const saveRef = useRef();
	saveRef.current = save;

	// ⌘S saves, the way the editor does.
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

	let bar = {
		tone: 'saved',
		text: __( 'All global code saved', 'scriptdock' ),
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
					dirtyAreas.length,
					'scriptdock'
				),
				dirtyAreas.length
			),
		};
	}

	return (
		<div className="sd-global">
			<div className="sd-global__head">
				<div className="sd-global__heading">
					<h1 className="sd-global__title">
						{ __( 'Header & Footer', 'scriptdock' ) }
					</h1>
					<p className="sd-global__intro">
						{ __(
							'Code here runs on every page of the site, before or after your snippets. To see it next to page code, open a page in Pages.',
							'scriptdock'
						) }
					</p>
				</div>
				<Button
					className="sd-global__pages"
					onClick={ () =>
						dirty
							? setLeaving( boot.urls.pages )
							: window.location.assign( boot.urls.pages )
					}
				>
					{ __( 'See it in Pages', 'scriptdock' ) }
				</Button>
			</div>

			{ saved.replaced && (
				<Banner
					tone="info"
					icon="history"
					title={ __( 'An import replaced this code', 'scriptdock' ) }
					actions={
						<>
							<Button
								variant="primary"
								size="compact"
								loading={ restoring }
								loadingLabel={ __(
									'Restoring…',
									'scriptdock'
								) }
								onClick={ () => revision( 'restore' ) }
							>
								{ __(
									'Restore the code from before',
									'scriptdock'
								) }
							</Button>
							<Button
								variant="tertiary"
								size="compact"
								onClick={ () => revision( 'dismiss' ) }
							>
								{ __( 'Keep the imported code', 'scriptdock' ) }
							</Button>
						</>
					}
				>
					{ saved.replaced.by
						? sprintf(
								/* translators: 1: time since, for example "2 minutes ago", 2: person's name. */
								__(
									'%1$s, by %2$s. The code from before was kept, so you can put it back.',
									'scriptdock'
								),
								saved.replaced.when,
								saved.replaced.by
							)
						: sprintf(
								/* translators: %s: time since, for example "2 minutes ago". */
								__(
									'%s. The code from before was kept, so you can put it back.',
									'scriptdock'
								),
								saved.replaced.when
							) }
				</Banner>
			) }

			{ ! saved.trusted && (
				<Banner
					tone="danger"
					icon="shield-alert"
					title={ __(
						'This code changed outside ScriptDock',
						'scriptdock'
					) }
				>
					{ __(
						'It is not being printed until you look at it. Saving here approves the code as it stands.',
						'scriptdock'
					) }
				</Banner>
			) }

			{ saved.areas.map( ( area ) => {
				const isDirty = draft[ area.key ] !== area.code;
				const error = errors[ area.key ];
				return (
					<section
						key={ area.key }
						className={ cx(
							'sd-global__card',
							isDirty && 'is-dirty',
							error && 'is-error'
						) }
						aria-labelledby={ `sd-global-${ area.key }` }
					>
						<div className="sd-global__card-head">
							<h2
								id={ `sd-global-${ area.key }` }
								className="sd-global__card-title"
							>
								{ area.label }
							</h2>
							<span className="sd-global__hook" dir="ltr">
								{ area.hook }
							</span>
							{ isDirty && (
								<span className="sd-global__unsaved">
									<span
										className="sd-global__unsaved-dot"
										aria-hidden="true"
									/>
									{ __( 'Unsaved', 'scriptdock' ) }
								</span>
							) }
						</div>
						<p className="sd-global__card-text">
							{ area.description }
						</p>
						<CodeEditor
							value={ draft[ area.key ] }
							onChange={ ( code ) =>
								setDraft( ( old ) => ( {
									...old,
									[ area.key ]: code,
								} ) )
							}
							onLint={ ( found ) =>
								setErrors( ( old ) => ( {
									...old,
									[ area.key ]: found[ 0 ] || null,
								} ) )
							}
							type="html"
							settings={
								boot.codeEditors ? boot.codeEditors.html : null
							}
							fileName={ `${ area.key }.html` }
							label={ sprintf(
								/* translators: %s: area name, for example "Header". */
								__( '%s code', 'scriptdock' ),
								area.label
							) }
							theme={ boot.theme }
							placeholder={ __(
								'Nothing here yet',
								'scriptdock'
							) }
							onSave={ () => saveRef.current() }
						/>
						{ error && (
							<span className="sd-global__error" role="alert">
								{ sprintf(
									/* translators: 1: line number, 2: what is wrong. */
									__( 'Line %1$d: %2$s', 'scriptdock' ),
									error.line,
									error.message
								) }
							</span>
						) }
					</section>
				);
			} ) }

			<StatusSaveBar
				tone={ bar.tone }
				text={ bar.text }
				onDiscard={ () => setDraft( toDraft( saved ) ) }
				onSave={ save }
				saveLabel={ __( 'Save global code', 'scriptdock' ) }
				saveDisabled={ ! dirty || problems > 0 }
				saving={ saving }
			/>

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
 * The editable copy of what is saved: code by area key.
 *
 * @param {Object} item Saved data.
 * @return {Object} Draft.
 */
function toDraft( item ) {
	const draft = {};
	item.areas.forEach( ( area ) => {
		draft[ area.key ] = area.code;
	} );
	return draft;
}
