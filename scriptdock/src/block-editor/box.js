/**
 * S08: "ScriptDock: page code", the box at the foot of the post in the block
 * editor. WordPress-style tabs for the four slots, the hook, the Content
 * position, the code, and "Larger editor". The code is part of the post, so
 * it saves when the writer updates the page.
 */
import { useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Banner, CodeEditor, cx } from '../components';
import PageCodeModal from '../page-code/modal';
import usePageCode, { unsavedCount } from './page-code';

/**
 * Event the sidebar sends to open the box, at a slot when it names one.
 */
export const OPEN_SLOT = 'sd:page-code-slot';

/**
 * Brings the box into view: opens WordPress's "Meta Boxes" pane (WordPress
 * 7 keeps it closed at the foot of the editor), opens the box if it was
 * folded, and scrolls to it.
 */
export function revealBox() {
	const pane = document.querySelector(
		'.edit-post-meta-boxes-main button[aria-expanded="false"]'
	);
	if ( pane ) {
		pane.click();
	}
	const box = document.getElementById( 'scriptdock-page-code' );
	if ( ! box ) {
		return;
	}
	if ( box.classList.contains( 'closed' ) ) {
		box.querySelector( '.handlediv' )?.click();
	}
	// After the pane has opened.
	window.setTimeout(
		() => box.scrollIntoView( { behavior: 'smooth', block: 'start' } ),
		250
	);
}

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot Page data from the server.
 * @return {Element} The box.
 */
export default function PageCodeBox( { boot } ) {
	const { data, saved, update, title } = usePageCode( boot.metaKey );
	const [ current, setCurrent ] = useState( 'head' );
	const [ problem, setProblem ] = useState( null );
	const [ large, setLarge ] = useState( false );
	const active =
		boot.slots.find( ( item ) => item.key === current ) || boot.slots[ 0 ];
	const unsaved = unsavedCount( data, saved );
	const name = title || __( '(no title)', 'scriptdock' );

	// The sidebar's run order opens a slot here.
	useEffect( () => {
		const onOpen = ( event ) => {
			if ( event.detail ) {
				setCurrent( event.detail );
			}
			revealBox();
		};
		window.addEventListener( OPEN_SLOT, onOpen );
		return () => window.removeEventListener( OPEN_SLOT, onOpen );
	}, [] );

	return (
		<div className="sd-pagebox">
			<div className="sd-pagebox__head">
				<span className="sd-pagebox__dot" aria-hidden="true" />
				<span className="sd-pagebox__only">
					{ sprintf(
						/* translators: %s: page title. */
						__( 'Runs on %s only', 'scriptdock' ),
						name
					) }
				</span>
				{ unsaved > 0 && (
					<span className="sd-pagebox__unsaved">
						{ sprintf(
							/* translators: %d: number of unsaved changes. */
							__( '%d unsaved', 'scriptdock' ),
							unsaved
						) }
					</span>
				) }
			</div>

			{ ! boot.trusted && (
				<Banner tone="danger" inline>
					{ __(
						'The code on this page was changed outside ScriptDock, so it is not running. Look it over — updating the page approves it.',
						'scriptdock'
					) }
				</Banner>
			) }

			<div className="sd-pagebox__tabs">
				<div
					className="sd-pagebox__tablist"
					role="tablist"
					aria-label={ __( 'Where the code goes', 'scriptdock' ) }
				>
					{ boot.slots.map( ( item ) => (
						<button
							key={ item.key }
							type="button"
							role="tab"
							id={ `sd-pagebox-tab-${ item.key }` }
							aria-selected={ item.key === active.key }
							aria-controls="sd-pagebox-panel"
							className="sd-pagebox__tab"
							onClick={ () => setCurrent( item.key ) }
						>
							{ item.label }
							{ data[ item.key ].trim() && (
								<span
									className="sd-pagebox__tab-dot"
									role="img"
									aria-label={ __(
										'has code',
										'scriptdock'
									) }
								/>
							) }
						</button>
					) ) }
				</div>
				<span className="sd-pagebox__hook" dir="ltr">
					{ active.hook[ data.position ] }
				</span>
			</div>

			<div
				id="sd-pagebox-panel"
				role="tabpanel"
				aria-labelledby={ `sd-pagebox-tab-${ active.key }` }
				className="sd-pagebox__panel"
			>
				{ active.key === 'content' && (
					<div className="sd-pcm__position">
						<span
							className="sd-pcm__position-label"
							id="sd-pagebox-pos"
						>
							{ __( 'Position', 'scriptdock' ) }
						</span>
						<div
							className="sd-pcm__position-options"
							role="radiogroup"
							aria-labelledby="sd-pagebox-pos"
						>
							{ [
								[
									'before',
									__( 'Before content', 'scriptdock' ),
								],
								[
									'after',
									__( 'After content', 'scriptdock' ),
								],
							].map( ( [ value, label ] ) => (
								<button
									key={ value }
									type="button"
									role="radio"
									aria-checked={ data.position === value }
									className="sd-pcm__position-option"
									onClick={ () =>
										update( { position: value } )
									}
								>
									{ label }
								</button>
							) ) }
						</div>
					</div>
				) }

				<div
					className={ cx(
						'sd-pagebox__editor',
						problem && 'is-error',
						! problem &&
							data[ active.key ] !== saved[ active.key ] &&
							'is-dirty'
					) }
				>
					<CodeEditor
						key={ active.key }
						value={ data[ active.key ] }
						onChange={ ( code ) =>
							update( { [ active.key ]: code } )
						}
						onLint={ ( found ) => setProblem( found[ 0 ] || null ) }
						type="html"
						settings={
							boot.codeEditors ? boot.codeEditors.html : null
						}
						theme={ boot.theme }
						fileName={ `${ active.key }.html` }
						label={ sprintf(
							/* translators: 1: slot, for example "Head", 2: page title. */
							__( '%1$s code for %2$s', 'scriptdock' ),
							active.label,
							name
						) }
						placeholder={ sprintf(
							/* translators: %s: page title. */
							__( 'Code here runs on %s only', 'scriptdock' ),
							name
						) }
					/>
				</div>

				<div className="sd-pagebox__foot">
					{ problem && (
						<span className="sd-pagebox__error" role="alert">
							{ sprintf(
								/* translators: 1: line number, 2: what is wrong. */
								__( 'Line %1$d: %2$s', 'scriptdock' ),
								problem.line,
								problem.message
							) }
						</span>
					) }
					<span
						className={ cx(
							'sd-pagebox__state',
							unsaved > 0 && 'is-dirty'
						) }
					>
						{ unsaved > 0
							? sprintf(
									/* translators: %d: number of unsaved changes. */
									_n(
										'%d unsaved page code change. Update the page to save.',
										'%d unsaved page code changes. Update the page to save.',
										unsaved,
										'scriptdock'
									),
									unsaved
								)
							: __(
									'Page code saves when you update the page.',
									'scriptdock'
								) }
					</span>
					<button
						type="button"
						className="sd-pagebox__large"
						onClick={ () => setLarge( true ) }
					>
						{ __( 'Larger editor', 'scriptdock' ) }
					</button>
				</div>
			</div>

			{ large && (
				<PageCodeModal
					mode="apply"
					title={ title }
					path={ boot.path }
					slots={ boot.slots }
					initial={ data }
					slot={ active.key }
					codeEditors={ boot.codeEditors }
					theme={ boot.theme }
					mapUrl={ boot.urls.pages }
					onDone={ ( draft ) => {
						update( {
							head: draft.head,
							body: draft.body,
							content: draft.content,
							footer: draft.footer,
							position: draft.position,
						} );
						setLarge( false );
					} }
					onClose={ () => setLarge( false ) }
				/>
			) }
		</div>
	);
}
