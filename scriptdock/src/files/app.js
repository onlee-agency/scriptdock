/**
 * S11: Site files. The small text files a site is expected to serve at its
 * root, written here instead of over FTP. The files are listed on the left
 * with whether each is live; the one picked is edited on the right, with a
 * "Serve this file" switch that applies straight away and Save file for the
 * contents.
 *
 * A real file on the server always wins, so the list says when one is
 * answering instead.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Banner,
	Button,
	ConfirmDialog,
	Icon,
	SegmentedControl,
	SwitchField,
	cx,
	useToast,
} from '../components';
import useLeaveGuard from '../editor/use-leave-guard';
import * as api from './api';

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot The screen's data.
 * @return {Element} The screen.
 */
export default function App( { boot } ) {
	const toast = useToast();
	const [ saved, setSaved ] = useState( boot.item );
	// Unsaved contents and robots.txt mode, by file key.
	const [ drafts, setDrafts ] = useState( {} );
	const [ selected, setSelected ] = useState( boot.item.files[ 0 ].key );
	const [ saving, setSaving ] = useState( false );
	const [ switching, setSwitching ] = useState( false );
	const [ leaving, setLeaving ] = useState( null );

	const file =
		saved.files.find( ( item ) => item.key === selected ) ||
		saved.files[ 0 ];
	const draftOf = ( item ) => ( {
		content: item.content,
		mode: item.mode,
		...( drafts[ item.key ] || {} ),
	} );
	const isDirty = ( item ) => {
		const draft = draftOf( item );
		return draft.content !== item.content || draft.mode !== item.mode;
	};
	const draft = draftOf( file );
	const dirty = isDirty( file );
	const anyDirty = saved.files.some( isDirty );

	const guard = useLeaveGuard( anyDirty, setLeaving );

	const change = ( fields ) =>
		setDrafts( ( old ) => ( {
			...old,
			[ file.key ]: { ...draftOf( file ), ...fields },
		} ) );
	const discard = () =>
		setDrafts( ( old ) => {
			const next = { ...old };
			delete next[ file.key ];
			return next;
		} );

	const save = () => {
		if ( saving || ! dirty ) {
			return;
		}
		setSaving( true );
		const data = { content: draft.content };
		if ( file.key === 'robots_txt' ) {
			data.mode = draft.mode;
		}
		api.saveFile( file.key, data )
			.then( ( result ) => {
				setSaved( result.item );
				discard();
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

	const toggle = ( on ) => {
		setSwitching( true );
		api.saveFile( file.key, { on } )
			.then( ( result ) => {
				setSaved( result.item );
				toast.show( { message: result.notice.message } );
			} )
			.catch( ( problem ) =>
				toast.show( {
					tone: 'error',
					message: api.errorMessage( problem ),
				} )
			)
			.finally( () => setSwitching( false ) );
	};

	// ⌘S saves the file that is open.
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

	let status = __( 'Off. Turn it on to serve this file.', 'scriptdock' );
	if ( dirty ) {
		status = __( 'Unsaved changes', 'scriptdock' );
	} else if ( file.state === 'overridden' ) {
		status = __(
			'A file on the server is answering instead.',
			'scriptdock'
		);
	} else if ( file.state === 'live' ) {
		status = sprintf(
			/* translators: %s: where the file is served, for example "lumen.coffee/ads.txt". */
			__( 'Live at %s', 'scriptdock' ),
			file.address
		);
	}

	return (
		<div className="sd-files">
			<div className="sd-files__head">
				<h1 className="sd-files__title">
					{ __( 'Site files', 'scriptdock' ) }
				</h1>
				<p className="sd-files__intro">
					{ __(
						'Plain-text files served from the root of your site, without FTP.',
						'scriptdock'
					) }
				</p>
			</div>

			{ boot.item.subfolder && (
				<Banner
					tone="warning"
					title={ __( 'WordPress is in a subfolder', 'scriptdock' ) }
				>
					{ sprintf(
						/* translators: %s: the folder WordPress is installed in, for example "/blog". */
						__(
							'This site runs from %s, so crawlers look for these files at the domain root, where ScriptDock cannot serve them. Put real files there instead.',
							'scriptdock'
						),
						boot.item.subfolder
					) }
				</Banner>
			) }

			<div className="sd-files__layout">
				<nav
					className="sd-files__list"
					aria-label={ __( 'Files', 'scriptdock' ) }
				>
					{ saved.files.map( ( item ) => (
						<button
							key={ item.key }
							type="button"
							className={ cx(
								'sd-files__item',
								item.key === file.key && 'is-selected'
							) }
							aria-current={
								item.key === file.key ? 'true' : undefined
							}
							onClick={ () => setSelected( item.key ) }
						>
							<span className="sd-files__item-top">
								<span className="sd-files__item-name">
									{ item.name }
								</span>
								{ isDirty( item ) && (
									<span
										className="sd-files__item-dirty"
										role="img"
										aria-label={ __(
											'Unsaved changes',
											'scriptdock'
										) }
									/>
								) }
								<span
									className={ cx(
										'sd-files__item-state',
										`is-${ item.state }`
									) }
								>
									<span
										className="sd-files__item-dot"
										aria-hidden="true"
									/>
									{ stateLabel( item.state ) }
								</span>
							</span>
							<span className="sd-files__item-path" dir="ltr">
								{ item.path }
							</span>
						</button>
					) ) }
				</nav>

				<section
					className="sd-files__panel"
					aria-labelledby="sd-files-name"
				>
					<div className="sd-files__panel-head">
						<span className="sd-files__panel-text">
							<h2 id="sd-files-name" className="sd-files__name">
								{ file.name }
							</h2>
							<span className="sd-files__desc">
								{ file.description }
							</span>
						</span>
						<SwitchField
							label={ __( 'Serve this file', 'scriptdock' ) }
							labelSize="md"
							checked={ file.on }
							busy={ switching }
							onChange={ toggle }
						/>
					</div>

					{ file.state === 'overridden' && (
						<p className="sd-files__note">
							{ sprintf(
								/* translators: %s: the file's path, for example "/ads.txt". */
								__(
									'A real file already sits at %s on the server, and that one is served. Remove it to use this one.',
									'scriptdock'
								),
								file.path
							) }
						</p>
					) }
					{ file.key === 'robots_txt' && ! saved.blog_public && (
						<p className="sd-files__note">
							{ __(
								'WordPress is set to ask search engines not to index this site, so robots.txt says so too.',
								'scriptdock'
							) }
						</p>
					) }
					{ file.key === 'robots_txt' && (
						<SegmentedControl
							label={ __(
								'How these rules are used',
								'scriptdock'
							) }
							className="sd-files__mode"
							value={ draft.mode }
							onChange={ ( mode ) => change( { mode } ) }
							options={ [
								{
									value: 'append',
									label: __(
										'Add to WordPress rules',
										'scriptdock'
									),
								},
								{
									value: 'replace',
									label: __( 'Replace them', 'scriptdock' ),
								},
							] }
						/>
					) }

					<LinedText
						label={ file.name }
						value={ draft.content }
						placeholder={ file.example }
						onChange={ ( content ) => change( { content } ) }
					/>

					<div className="sd-files__bar">
						<span
							className={ cx(
								'sd-files__status',
								dirty && 'is-dirty'
							) }
						>
							{ status }
							{ ! dirty && file.state === 'live' && (
								<a
									className="sd-files__view"
									href={ file.url }
									target="_blank"
									rel="noreferrer"
								>
									{ __( 'View', 'scriptdock' ) }
									<span className="sd-visually-hidden">
										{ ' ' +
											__(
												'(opens in a new tab)',
												'scriptdock'
											) }
									</span>
									<Icon
										name="external"
										size={ 12 }
										stroke={ 2 }
									/>
								</a>
							) }
						</span>
						{ draft.content.trim() === '' && (
							<Button
								variant="tertiary"
								size="sm"
								onClick={ () =>
									change( { content: file.example } )
								}
							>
								{ __( 'Insert example', 'scriptdock' ) }
							</Button>
						) }
						{ dirty && (
							<Button size="sm" onClick={ discard }>
								{ __( 'Discard', 'scriptdock' ) }
							</Button>
						) }
						<Button
							variant="primary"
							size="sm"
							dot="check"
							disabled={ ! dirty }
							loading={ saving }
							loadingLabel={ __( 'Saving…', 'scriptdock' ) }
							onClick={ save }
						>
							{ __( 'Save file', 'scriptdock' ) }
						</Button>
					</div>
				</section>
			</div>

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
 * A plain-text editor with line numbers that scroll with the text.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.label       Accessible name.
 * @param {string}   props.value       Text.
 * @param {string}   props.placeholder Shown while empty.
 * @param {Function} props.onChange    Called with the new text.
 * @return {Element} The editor.
 */
function LinedText( { label, value, placeholder, onChange } ) {
	const gutter = useRef();
	const lines = Math.max( 1, value.split( '\n' ).length );
	return (
		<div className="sd-files__editor" dir="ltr">
			<div className="sd-files__gutter" ref={ gutter } aria-hidden="true">
				{ Array.from( { length: lines }, ( _, index ) => (
					<div key={ index }>{ index + 1 }</div>
				) ) }
			</div>
			<textarea
				className="sd-files__text"
				aria-label={ label }
				value={ value }
				placeholder={ placeholder }
				spellCheck="false"
				wrap="off"
				onChange={ ( event ) => onChange( event.target.value ) }
				onScroll={ ( event ) => {
					if ( gutter.current ) {
						gutter.current.scrollTop = event.target.scrollTop;
					}
				} }
			/>
		</div>
	);
}

/**
 * Live, Off, or a server file answering instead.
 *
 * @param {string} state live, off or overridden.
 * @return {string} Label.
 */
function stateLabel( state ) {
	if ( state === 'live' ) {
		return __( 'Live', 'scriptdock' );
	}
	if ( state === 'overridden' ) {
		return __( 'Server file', 'scriptdock' );
	}
	return __( 'Off', 'scriptdock' );
}
