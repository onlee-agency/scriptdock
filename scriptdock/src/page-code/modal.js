/**
 * The Page code modal: one page's four slots (Head, Body open, Content,
 * Footer) in one window, with the Content position, a code check, the hook
 * and where the code prints.
 *
 * It opens from "Page code" on WordPress's lists, where Save page code
 * writes straight away, and from "Larger editor" in the block editor, where
 * Done hands the code back to the post, which saves it with Update.
 */
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, CodeEditor, Modal } from '../components';

export const SLOT_FIELDS = [ 'head', 'body', 'content', 'footer' ];

/**
 * @param {Object}   props             Props.
 * @param {string}   props.title       Page title.
 * @param {string}   props.path        Page address, for the header.
 * @param {Array}    props.slots       key, label, hook and where by position.
 * @param {Object}   props.initial     head, body, content, footer, position.
 * @param {string}   props.slot        Slot to open on.
 * @param {Object}   props.codeEditors CodeMirror settings by language.
 * @param {string}   props.theme       Editor theme.
 * @param {string}   props.mapUrl      Pages, with this page selected.
 * @param {string}   props.mode        "save" (lists) or "apply" (block
 *                                     editor).
 * @param {boolean}  props.saving      Saving now.
 * @param {Function} props.onDone      Called with the code: saves it, or
 *                                     hands it back.
 * @param {Function} props.onClose     Closes without keeping changes.
 * @return {Element} The modal.
 */
export default function PageCodeModal( {
	title,
	path,
	slots,
	initial,
	slot,
	codeEditors,
	theme,
	mapUrl,
	mode = 'save',
	saving = false,
	onDone,
	onClose,
} ) {
	const [ draft, setDraft ] = useState( () => ( {
		position: 'after',
		...initial,
	} ) );
	const [ current, setCurrent ] = useState( slot || 'head' );
	const [ problems, setProblems ] = useState( {} );
	const active = slots.find( ( item ) => item.key === current ) || slots[ 0 ];
	const position = draft.position === 'before' ? 'before' : 'after';
	const blocked = Object.values( problems ).some( Boolean );
	const name = title || __( '(no title)', 'scriptdock' );

	return (
		<Modal
			open
			size="lg"
			className="sd-pcm"
			title={ sprintf(
				/* translators: %s: page title. */
				__( 'Page code · %s', 'scriptdock' ),
				name
			) }
			subtitle={ path }
			headerExtra={
				mapUrl && (
					<Button size="sm" href={ mapUrl } className="sd-pcm__map">
						{ __( 'See everything that runs here', 'scriptdock' ) }
					</Button>
				)
			}
			onClose={ onClose }
			footer={
				<>
					<span className="sd-pcm__where">
						{ sprintf(
							/* translators: 1: where in the page, for example "inside <head>", 2: page title. */
							__( 'Runs %1$s on %2$s only', 'scriptdock' ),
							active.where[ position ],
							name
						) }
						<span className="sd-pcm__hook" dir="ltr">
							{ active.hook[ position ] }
						</span>
					</span>
					<Button onClick={ onClose }>
						{ __( 'Cancel', 'scriptdock' ) }
					</Button>
					<Button
						variant="primary"
						dot="check"
						aria-disabled={ blocked || undefined }
						loading={ saving }
						loadingLabel={ __( 'Saving…', 'scriptdock' ) }
						onClick={ () => ! blocked && onDone( draft ) }
					>
						{ mode === 'apply'
							? __( 'Done', 'scriptdock' )
							: __( 'Save page code', 'scriptdock' ) }
					</Button>
				</>
			}
		>
			<div className="sd-pcm__bar">
				<div
					className="sd-pcm__slots"
					role="group"
					aria-label={ __( 'Where the code goes', 'scriptdock' ) }
				>
					{ slots.map( ( item ) => (
						<button
							key={ item.key }
							type="button"
							className="sd-pcm__slot"
							aria-pressed={ item.key === active.key }
							onClick={ () => setCurrent( item.key ) }
						>
							{ item.label }
							{ ( draft[ item.key ] || '' ).trim() && (
								<span
									className="sd-pcm__slot-dot"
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
			</div>

			{ active.key === 'content' && (
				<div className="sd-pcm__position">
					<span className="sd-pcm__position-label" id="sd-pcm-pos">
						{ __( 'Position', 'scriptdock' ) }
					</span>
					<div
						className="sd-pcm__position-options"
						role="radiogroup"
						aria-labelledby="sd-pcm-pos"
					>
						{ [
							[ 'before', __( 'Before content', 'scriptdock' ) ],
							[ 'after', __( 'After content', 'scriptdock' ) ],
						].map( ( [ value, label ] ) => (
							<button
								key={ value }
								type="button"
								role="radio"
								aria-checked={ position === value }
								className="sd-pcm__position-option"
								onClick={ () =>
									setDraft( ( old ) => ( {
										...old,
										position: value,
									} ) )
								}
							>
								{ label }
							</button>
						) ) }
					</div>
					<span className="sd-pcm__position-hint">
						{ __(
							'Prints above or below the page content.',
							'scriptdock'
						) }
					</span>
				</div>
			) }

			<div className="sd-pcm__editor">
				<CodeEditor
					key={ active.key }
					value={ draft[ active.key ] || '' }
					onChange={ ( code ) =>
						setDraft( ( old ) => ( {
							...old,
							[ active.key ]: code,
						} ) )
					}
					onLint={ ( found ) =>
						setProblems( ( old ) => ( {
							...old,
							[ active.key ]: found[ 0 ] || null,
						} ) )
					}
					type="html"
					settings={ codeEditors ? codeEditors.html : null }
					theme={ theme }
					fileName={ `${ active.key }.html` }
					label={ sprintf(
						/* translators: 1: slot, for example "Head", 2: page title. */
						__( '%1$s code for %2$s', 'scriptdock' ),
						active.label,
						name
					) }
					placeholder={ __(
						'Code here runs on this page only',
						'scriptdock'
					) }
					onSave={ () => ! blocked && onDone( draft ) }
				/>
			</div>
		</Modal>
	);
}
