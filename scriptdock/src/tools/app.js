/**
 * S12: Import & Export. Import on the left: a file from ScriptDock, WPCode
 * or Code Snippets, another snippet plugin on this site, or a sample. Each
 * shows what it would do first ("Ready to import"), and everything comes
 * in switched off. Export on the right: tick the snippets, optionally add
 * the settings and Header & Footer code, and download one JSON file.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Button,
	Checkbox,
	Icon,
	Modal,
	SwitchField,
	TypeChip,
	cx,
	useToast,
} from '../components';
import { FLASH_KEY } from '../editor/draft';
import * as api from './api';

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot What can be imported, and every snippet.
 * @return {Element} The screen.
 */
export default function App( { boot } ) {
	const toast = useToast();
	const data = boot.item;
	const [ busy, setBusy ] = useState( '' );
	const [ preview, setPreview ] = useState( null );
	const [ over, setOver ] = useState( false );
	const [ picked, setPicked ] = useState( () =>
		data.snippets.map( ( item ) => item.id )
	);
	const [ withSettings, setWithSettings ] = useState( false );
	const input = useRef();
	const sources = data.sources.filter( ( source ) => source.count > 0 );

	const fail = ( problem ) =>
		toast.show( { tone: 'error', message: api.errorMessage( problem ) } );

	// Setup's "Review imported snippets" lands here with the plugin to read.
	useEffect( () => {
		const source = new URLSearchParams( window.location.search ).get(
			'preview'
		);
		if ( source && sources.some( ( item ) => item.key === source ) ) {
			look( { source }, source );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// Reads what was chosen and shows what importing it would do.
	const look = ( what, key ) => {
		setBusy( key );
		api.preview( what )
			.then( ( result ) => setPreview( { ...result, what } ) )
			.catch( fail )
			.finally( () => setBusy( '' ) );
	};

	const openFile = ( file ) => {
		if ( ! file ) {
			return;
		}
		if ( file.size > data.max ) {
			toast.show( {
				tone: 'error',
				message: __(
					'That file is too large (5 MB is the limit).',
					'scriptdock'
				),
			} );
			return;
		}
		file.text()
			.then( ( json ) => look( { json, name: file.name }, 'file' ) )
			.catch( fail );
	};

	const confirm = ( extras ) => {
		setBusy( 'import' );
		api.importSnippets( { ...preview.what, extras } )
			.then( ( result ) => {
				try {
					window.sessionStorage.setItem(
						FLASH_KEY,
						result.notice.message
					);
				} catch {}
				window.location.assign( result.list );
			} )
			.catch( ( problem ) => {
				setBusy( '' );
				fail( problem );
			} );
	};

	const all = picked.length === data.snippets.length;
	const download = () => {
		if ( ! picked.length ) {
			return;
		}
		setBusy( 'export' );
		api.exportSnippets( all ? [] : picked, withSettings )
			.then( ( payload ) => {
				api.download( payload.filename, payload.data );
				toast.show( {
					message: sprintf(
						/* translators: 1: number of snippets, 2: file name. */
						_n(
							'Exported %1$d snippet to %2$s',
							'Exported %1$d snippets to %2$s',
							picked.length,
							'scriptdock'
						),
						picked.length,
						payload.filename
					),
				} );
			} )
			.catch( fail )
			.finally( () => setBusy( '' ) );
	};

	return (
		<div className="sd-tools">
			<div className="sd-tools__head">
				<h1 className="sd-tools__title">
					{ __( 'Import & Export', 'scriptdock' ) }
				</h1>
				<p className="sd-tools__intro">
					{ __(
						'Move snippets between sites, or bring them in from another plugin. Imported snippets always arrive switched off.',
						'scriptdock'
					) }
				</p>
			</div>

			<div className="sd-tools__grid">
				<section
					className="sd-tools__card"
					aria-labelledby="sd-tools-import"
				>
					<h2 id="sd-tools-import" className="sd-tools__card-title">
						{ __( 'Import', 'scriptdock' ) }
					</h2>
					<button
						type="button"
						className={ cx( 'sd-tools__drop', over && 'is-over' ) }
						aria-busy={ busy === 'file' || undefined }
						onClick={ () => input.current?.click() }
						onDragOver={ ( event ) => {
							event.preventDefault();
							setOver( true );
						} }
						onDragLeave={ () => setOver( false ) }
						onDrop={ ( event ) => {
							event.preventDefault();
							setOver( false );
							openFile( event.dataTransfer.files[ 0 ] );
						} }
					>
						<Icon name="upload" size={ 28 } stroke={ 1.6 } />
						<span className="sd-tools__drop-title">
							{ __( 'Choose an export file', 'scriptdock' ) }
						</span>
						<span className="sd-tools__drop-text">
							{ __(
								'JSON from ScriptDock, WPCode or Code Snippets',
								'scriptdock'
							) }
						</span>
					</button>
					<input
						ref={ input }
						type="file"
						accept=".json,application/json"
						className="sd-visually-hidden"
						tabIndex={ -1 }
						aria-hidden="true"
						onChange={ ( event ) => {
							openFile( event.target.files[ 0 ] );
							event.target.value = '';
						} }
					/>

					{ sources.map( ( source ) => (
						<div key={ source.key } className="sd-tools__source">
							<span className="sd-tools__source-text">
								<span className="sd-tools__source-name">
									{ source.active
										? sprintf(
												/* translators: %s: plugin name, for example "WPCode". */
												__(
													'%s is installed on this site',
													'scriptdock'
												),
												source.label
											)
										: sprintf(
												/* translators: %s: plugin name, for example "WPCode". */
												__(
													'Snippets from %s are still on this site',
													'scriptdock'
												),
												source.label
											) }
								</span>
								<span className="sd-tools__source-sub">
									{ sprintf(
										/* translators: %d: number of snippets. */
										_n(
											'%d snippet can be copied over.',
											'%d snippets can be copied over.',
											source.count,
											'scriptdock'
										),
										source.count
									) }
									{ source.active &&
										' ' +
											sprintf(
												/* translators: %s: plugin name, for example "WPCode". */
												__(
													'%s keeps working until you remove it.',
													'scriptdock'
												),
												source.label
											) }
								</span>
							</span>
							<Button
								size="sm"
								loading={ busy === source.key }
								loadingLabel={ __( 'Reading…', 'scriptdock' ) }
								onClick={ () =>
									look( { source: source.key }, source.key )
								}
							>
								{ __( 'Copy them over', 'scriptdock' ) }
							</Button>
						</div>
					) ) }

					<button
						type="button"
						className="sd-tools__sample"
						onClick={ () => look( { sample: true }, 'sample' ) }
					>
						{ __(
							'No file to hand? Try a sample export',
							'scriptdock'
						) }
					</button>
				</section>

				<section
					className="sd-tools__card"
					aria-labelledby="sd-tools-export"
				>
					<div className="sd-tools__card-head">
						<h2
							id="sd-tools-export"
							className="sd-tools__card-title"
						>
							{ __( 'Export', 'scriptdock' ) }
						</h2>
						<span className="sd-tools__count" aria-live="polite">
							{ sprintf(
								/* translators: 1: snippets ticked, 2: all snippets. */
								__( '%1$d of %2$d selected', 'scriptdock' ),
								picked.length,
								data.snippets.length
							) }
						</span>
					</div>
					<div className="sd-tools__checklist">
						<Checkbox
							className="sd-tools__all"
							label={ __( 'All snippets', 'scriptdock' ) }
							checked={ all && picked.length > 0 }
							indeterminate={ picked.length > 0 && ! all }
							onChange={ () =>
								setPicked(
									all
										? []
										: data.snippets.map(
												( item ) => item.id
											)
								)
							}
						/>
						<div className="sd-tools__rows">
							{ data.snippets.map( ( item ) => (
								<div key={ item.id } className="sd-tools__row">
									<Checkbox
										label={ item.title }
										checked={ picked.includes( item.id ) }
										onChange={ ( on ) =>
											setPicked( ( old ) =>
												on
													? [ ...old, item.id ]
													: old.filter(
															( id ) =>
																id !== item.id
														)
											)
										}
									/>
									<TypeChip type={ item.type } size="sm" />
								</div>
							) ) }
						</div>
					</div>
					<SwitchField
						label={ __(
							'Include settings and Header & Footer code',
							'scriptdock'
						) }
						labelSize="md"
						checked={ withSettings }
						onChange={ setWithSettings }
					/>
					<Button
						variant="primary"
						dot="download"
						className="sd-tools__download"
						disabled={ ! picked.length }
						loading={ busy === 'export' }
						loadingLabel={ __( 'Preparing…', 'scriptdock' ) }
						onClick={ download }
					>
						{ sprintf(
							/* translators: %d: number of snippets. */
							_n(
								'Download %d snippet',
								'Download %d snippets',
								picked.length,
								'scriptdock'
							),
							picked.length
						) }
					</Button>
					<p className="sd-tools__cli">
						{ __( 'From the command line:', 'scriptdock' ) }{ ' ' }
						<code>{ data.export.cli }</code>
					</p>
				</section>
			</div>

			{ preview && (
				<Results
					preview={ preview }
					busy={ busy === 'import' }
					onClose={ () => setPreview( null ) }
					onConfirm={ confirm }
				/>
			) }
		</div>
	);
}

/**
 * "Ready to import": a row per snippet, ready, needing review or skipped.
 *
 * @param {Object}   props           Props.
 * @param {Object}   props.preview   from, rows, counts, warnings.
 * @param {boolean}  props.busy      Importing.
 * @param {Function} props.onClose   Closes it.
 * @param {Function} props.onConfirm Imports.
 * @return {Element} The modal.
 */
function Results( { preview, busy, onClose, onConfirm } ) {
	const { counts } = preview;
	const adding = counts.ready + counts.review;
	const extras = preview.extras || [];
	const [ apply, setApply ] = useState( false );
	return (
		<Modal
			open
			size="lg"
			className="sd-imports"
			title={ __( 'Ready to import', 'scriptdock' ) }
			subtitle={ sprintf(
				/* translators: 1: file or plugin name, 2: ready, 3: needing review, 4: skipped. */
				__(
					'From %1$s · %2$d ready · %3$d need review · %4$d skipped',
					'scriptdock'
				),
				preview.from,
				counts.ready,
				counts.review,
				counts.skip
			) }
			onClose={ onClose }
			footer={
				<>
					<span className="sd-imports__note">
						{ __(
							'Everything comes in switched off.',
							'scriptdock'
						) }
					</span>
					<Button onClick={ onClose }>
						{ __( 'Cancel', 'scriptdock' ) }
					</Button>
					<Button
						variant="primary"
						disabled={ ! adding && ! apply }
						loading={ busy }
						loadingLabel={ __( 'Importing…', 'scriptdock' ) }
						onClick={ () => onConfirm( apply ) }
					>
						{ sprintf(
							/* translators: %d: number of snippets. */
							_n(
								'Add %d snippet',
								'Add %d snippets',
								adding,
								'scriptdock'
							),
							adding
						) }
					</Button>
				</>
			}
		>
			<ul className="sd-imports__rows">
				{ preview.rows.map( ( row, index ) => (
					<li
						key={ index }
						className={ cx(
							'sd-imports__row',
							`is-${ row.status }`
						) }
					>
						<span className="sd-imports__dot" aria-hidden="true" />
						<span className="sd-imports__text">
							<span className="sd-imports__name">
								{ row.title }
							</span>
							<span className="sd-imports__row-note">
								{ row.note }
							</span>
						</span>
						<TypeChip type={ row.type } size="sm" />
					</li>
				) ) }
			</ul>
			{ extras.length > 0 && (
				<div className="sd-imports__extras">
					<Checkbox
						label={ __(
							'Also apply settings and Header & Footer code from this file',
							'scriptdock'
						) }
						checked={ apply }
						onChange={ setApply }
					/>
					<span className="sd-imports__replaces">
						{ sprintf(
							/* translators: %s: what would be replaced, for example "Settings, Header, Footer". */
							__( 'Replaces: %s', 'scriptdock' ),
							extras.join( ', ' )
						) }
					</span>
				</div>
			) }
			{ preview.warnings.length > 0 && (
				<ul className="sd-imports__warnings">
					{ preview.warnings.map( ( warning, index ) => (
						<li key={ index }>
							<Icon name="alert" size={ 14 } stroke={ 2 } />
							{ warning }
						</li>
					) ) }
				</ul>
			) }
		</Modal>
	);
}
