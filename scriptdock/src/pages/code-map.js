/**
 * The code map: one section per place in the page (Head, Body open,
 * Content, Footer), each a table of the blocks that print there, in the
 * order they print. Page code and snippets used only on this page are
 * edited in place; everything else is read here and edited where it lives.
 */
import { useLayoutEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, SegmentedControl, TYPE_LABELS, cx } from '../components';
import { tokens } from './highlight';

/**
 * The sections, in page order.
 *
 * @return {Array} key, label, tag.
 */
export function sectionList() {
	return [
		{
			key: 'head',
			label: __( 'Head', 'scriptdock' ),
			tag: '<head> … </head>',
		},
		{
			key: 'body',
			label: __( 'Body open', 'scriptdock' ),
			tag: __( 'right after <body>', 'scriptdock' ),
		},
		{
			key: 'content',
			label: __( 'Content', 'scriptdock' ),
			tag: __( 'around the page content', 'scriptdock' ),
		},
		{
			key: 'footer',
			label: __( 'Footer', 'scriptdock' ),
			tag: __( 'before </body>', 'scriptdock' ),
		},
	];
}

/**
 * "No head code for this page", and the others.
 *
 * @param {string} slot Slot.
 * @return {string} Text.
 */
function emptyText( slot ) {
	return {
		head: __( 'No head code for this page', 'scriptdock' ),
		body: __( 'No body open code for this page', 'scriptdock' ),
		content: __( 'No content code for this page', 'scriptdock' ),
		footer: __( 'No footer code for this page', 'scriptdock' ),
	}[ slot ];
}

/**
 * The blocks of one section in the order they print, with the page's
 * Content code on the side its Position says and the content marker
 * between the two sides.
 *
 * @param {Array}  blocks   The plan's blocks for the section.
 * @param {string} section  Section key.
 * @param {string} position Content position being edited.
 * @return {Array} Blocks, and { marker: true } in the content.
 */
export function orderSection( blocks, section, position ) {
	if ( section !== 'content' ) {
		return blocks;
	}
	const page = blocks.find( ( block ) => block.kind === 'page' );
	const rest = blocks.filter( ( block ) => block.kind !== 'page' );
	const before = rest.filter( ( block ) => block.side === 'before' );
	const inside = rest.filter( ( block ) => block.side === 'inside' );
	const after = rest.filter( ( block ) => block.side === 'after' );
	// Page code is wrapped by snippets: last before the content, first after.
	return [
		...before,
		...( page && position === 'before' ? [ page ] : [] ),
		{ marker: true, key: 'marker' },
		...inside,
		...( page && position === 'after' ? [ page ] : [] ),
		...after,
	];
}

/**
 * @param {Object}   props            Props.
 * @param {Array}    props.blocks     The plan's blocks.
 * @param {Object}   props.state      Screen state: edits, position,
 *                                    added, open, showCode, showSkipped,
 *                                    errors, shared.
 * @param {Object}   props.actions    setEdit, setPosition, add, toggle,
 *                                    toggleShared, turnOff, turnOn, go.
 * @param {Object}   props.urls       Screen URLs.
 * @param {boolean}  props.canEdit    May edit page code.
 * @param {Function} props.sectionRef section key => ref callback.
 * @return {Element} The map.
 */
export default function CodeMap( {
	blocks,
	state,
	actions,
	urls,
	canEdit,
	sectionRef,
} ) {
	let number = 0;
	return (
		<div className="sd-codemap">
			{ sectionList().map( ( section, index ) => {
				const own = blocks.filter(
					( block ) => block.section === section.key
				);
				if ( ! own.length ) {
					return null;
				}
				const rows = orderSection( own, section.key, state.position )
					.filter(
						( block ) =>
							block.marker ||
							state.showSkipped ||
							block.status !== 'skipped'
					)
					.map( ( block ) => {
						if ( block.marker ) {
							return block;
						}
						const empty =
							block.empty &&
							! state.added.includes( block.key ) &&
							state.edits[ block.key ] === undefined;
						if ( ! empty ) {
							number++;
						}
						return { ...block, isEmpty: empty, number };
					} );
				const count = rows.filter(
					( row ) => ! row.marker && ! row.isEmpty
				).length;
				return (
					<section
						key={ section.key }
						ref={ sectionRef( section.key ) }
						className="sd-codemap__section"
						aria-labelledby={ `sd-codemap-${ section.key }` }
					>
						<div className="sd-codemap__head">
							<span
								className="sd-codemap__index"
								aria-hidden="true"
							>
								{ String( index + 1 ).padStart( 2, '0' ) }
							</span>
							<h2
								id={ `sd-codemap-${ section.key }` }
								className="sd-codemap__label"
							>
								{ section.label }
							</h2>
							<span className="sd-codemap__tag" dir="ltr">
								{ section.tag }
							</span>
							<span className="sd-codemap__count">
								{ count
									? sprintf(
											/* translators: %d: number of blocks. */
											_n(
												'%d block',
												'%d blocks',
												count,
												'scriptdock'
											),
											count
										)
									: __( 'Nothing here', 'scriptdock' ) }
							</span>
						</div>
						<div className="sd-codemap__table">
							<div
								className="sd-codemap__columns"
								aria-hidden="true"
							>
								<span>#</span>
								<span>{ __( 'Block', 'scriptdock' ) }</span>
								<span>{ __( 'Type', 'scriptdock' ) }</span>
								<span>{ __( 'Source', 'scriptdock' ) }</span>
								<span>{ __( 'Status', 'scriptdock' ) }</span>
								<span />
							</div>
							{ rows.map( ( row ) => {
								if ( row.marker ) {
									return (
										<div
											key="marker"
											className="sd-codemap__marker"
										>
											{ __(
												'Page content renders here',
												'scriptdock'
											) }
										</div>
									);
								}
								if ( row.isEmpty ) {
									return (
										<EmptySlot
											key={ row.key }
											block={ row }
											canEdit={ canEdit }
											onAdd={ () =>
												actions.add( row.key )
											}
										/>
									);
								}
								return (
									<Block
										key={ row.key }
										block={ row }
										state={ state }
										actions={ actions }
										urls={ urls }
										canEdit={ canEdit }
									/>
								);
							} ) }
						</div>
					</section>
				);
			} ) }
		</div>
	);
}

/**
 * An empty page code slot: a quiet dashed row with "+ Add code".
 *
 * @param {Object}   props         Props.
 * @param {Object}   props.block   The slot's block.
 * @param {boolean}  props.canEdit May add code.
 * @param {Function} props.onAdd   Opens it for editing.
 * @return {Element} The row.
 */
function EmptySlot( { block, canEdit, onAdd } ) {
	return (
		<div className="sd-codemap__empty">
			<span className="sd-codemap__empty-ring" aria-hidden="true" />
			<span className="sd-codemap__empty-text">
				{ emptyText( block.slot ) }
			</span>
			<span className="sd-codemap__empty-hook" dir="ltr">
				{ block.hook }
			</span>
			{ canEdit && (
				<button
					type="button"
					className="sd-codemap__add"
					onClick={ onAdd }
				>
					{ __( '+ Add code', 'scriptdock' ) }
				</button>
			) }
		</div>
	);
}

/**
 * The block's name, cut with an ellipsis when long, and the full name in a
 * tooltip on hover, only when it was cut.
 *
 * @param {Object} props      Props.
 * @param {string} props.name Name.
 * @param {string} props.tone skipped or ''.
 * @return {Element} The name.
 */
function Name( { name, tone } ) {
	const ref = useRef();
	const [ tip, setTip ] = useState( false );
	return (
		<span className="sd-codemap__name-wrap">
			<span
				ref={ ref }
				className={ cx( 'sd-codemap__name', tone && `is-${ tone }` ) }
				dir="auto"
				onMouseEnter={ () =>
					setTip(
						ref.current &&
							ref.current.scrollWidth > ref.current.clientWidth
					)
				}
				onMouseLeave={ () => setTip( false ) }
			>
				{ name }
			</span>
			{ tip && (
				<span className="sd-codemap__tip" role="tooltip" dir="auto">
					{ name }
				</span>
			) }
		</span>
	);
}

/**
 * Code with a line-number gutter, edited in place.
 *
 * @param {Object}   props             Props.
 * @param {string}   props.value       Code.
 * @param {Function} props.onChange    Called with new code.
 * @param {string}   props.label       Accessible name.
 * @param {Object}   props.error       { line, message } or null.
 * @param {boolean}  props.dirty       Changed.
 * @param {boolean}  props.focusNow    Focus it now (after + Add code).
 * @param {string}   props.placeholder Placeholder.
 * @return {Element} The editor.
 */
function CodeBox( {
	value,
	onChange,
	label,
	error,
	dirty,
	focusNow,
	placeholder,
} ) {
	const area = useRef();
	const lines = Math.max( value.split( '\n' ).length, 3 );
	useLayoutEffect( () => {
		if ( focusNow && area.current ) {
			area.current.focus();
		}
	}, [ focusNow ] );
	return (
		<div
			className={ cx(
				'sd-codebox',
				dirty && 'is-dirty',
				error && 'is-error'
			) }
		>
			<div className="sd-codebox__gutter" aria-hidden="true">
				{ Array.from( { length: lines } ).map( ( _, index ) => (
					<div
						key={ index }
						className={
							error && error.line === index + 1
								? 'is-error'
								: undefined
						}
					>
						{ index + 1 }
					</div>
				) ) }
			</div>
			<textarea
				ref={ area }
				className="sd-codebox__input"
				aria-label={ label }
				aria-invalid={ error ? true : undefined }
				value={ value }
				onChange={ ( event ) => onChange( event.target.value ) }
				onClick={ ( event ) => event.stopPropagation() }
				spellCheck={ false }
				wrap="off"
				dir="ltr"
				placeholder={ placeholder }
				style={ { blockSize: `${ lines * 22 + 20 }px` } }
			/>
		</div>
	);
}

/**
 * Read-only code, lightly highlighted, with line numbers.
 *
 * @param {Object} props       Props.
 * @param {string} props.code  Code.
 * @param {string} props.label Accessible name.
 * @return {Element} The view.
 */
function CodeView( { code, label } ) {
	const lines = ( code || '' ).replace( /\n$/, '' ).split( '\n' );
	return (
		<div
			className="sd-codeview"
			tabIndex={ 0 }
			role="region"
			aria-label={ label }
			dir="ltr"
		>
			{ lines.map( ( line, index ) => (
				<div key={ index } className="sd-codeview__line">
					<span className="sd-codeview__number" aria-hidden="true">
						{ index + 1 }
					</span>
					<span className="sd-codeview__text">
						{ tokens( line ).map( ( piece, at ) =>
							piece.kind ? (
								<span
									key={ at }
									className={ `is-${ piece.kind }` }
								>
									{ piece.text }
								</span>
							) : (
								piece.text
							)
						) }
					</span>
				</div>
			) ) }
		</div>
	);
}

/**
 * One block: the row, and when open, its details and code.
 *
 * @param {Object}  props         Props.
 * @param {Object}  props.block   Block, with number.
 * @param {Object}  props.state   Screen state.
 * @param {Object}  props.actions Screen actions.
 * @param {Object}  props.urls    Screen URLs.
 * @param {boolean} props.canEdit May edit page code.
 * @return {Element} The block.
 */
function Block( { block, state, actions, urls, canEdit } ) {
	const editable = block.editable && ( block.kind !== 'page' || canEdit );
	const value =
		state.edits[ block.key ] !== undefined
			? state.edits[ block.key ]
			: block.code;
	const isContentCode = block.kind === 'page' && block.slot === 'content';
	const moved = isContentCode && state.position !== state.savedPosition;
	const dirty = ( editable && value !== block.code ) || moved;
	const error = editable ? state.errors[ block.key ] : null;
	const open =
		state.showCode ||
		state.open === block.key ||
		dirty ||
		!! error ||
		state.added.includes( block.key );
	const skipped = block.status === 'skipped';
	const sources = {
		global: __( 'Global', 'scriptdock' ),
		snippet: __( 'Snippet', 'scriptdock' ),
		page: __( 'This page', 'scriptdock' ),
	};
	const statuses = {
		runs: __( 'Runs', 'scriptdock' ),
		conditional: __( 'Conditional', 'scriptdock' ),
		skipped: __( 'Skipped', 'scriptdock' ),
	};
	const hook = isContentCode
		? `the_content · ${ state.position } · 10`
		: block.hook;
	const sharedOpen = state.shared.includes( block.key );
	const canToggle = ! state.showCode && ! dirty && ! error;

	let note = '';
	let action = null;
	if ( block.kind === 'global' ) {
		note = __( 'Edit it in Header & Footer.', 'scriptdock' );
		action = {
			label: __( 'Edit in Header & Footer', 'scriptdock' ),
			onClick: () => actions.go( urls.global ),
		};
	} else if ( block.kind === 'page' ) {
		note = __( 'Saves with this page.', 'scriptdock' );
	} else if ( editable ) {
		note = __(
			'Only used on this page, so you can edit it here. Saving updates the snippet.',
			'scriptdock'
		);
		action = {
			label: __( 'Snippet settings', 'scriptdock' ),
			onClick: () => actions.go( block.snippet.editUrl ),
		};
	} else {
		note = __( 'Edit it in the snippet.', 'scriptdock' );
		action = {
			label: __( 'Edit snippet', 'scriptdock' ),
			onClick: () => actions.go( block.snippet.editUrl ),
		};
	}

	return (
		<div
			className={ cx(
				'sd-codemap__block',
				open && 'is-open',
				skipped && 'is-skipped'
			) }
		>
			<div
				className={ cx( 'sd-codemap__row', canToggle && 'is-toggle' ) }
				role={ canToggle ? 'button' : undefined }
				tabIndex={ canToggle ? 0 : undefined }
				aria-expanded={ canToggle ? open : undefined }
				onClick={ () => canToggle && actions.toggle( block.key ) }
				onKeyDown={ ( event ) => {
					if (
						canToggle &&
						( event.key === 'Enter' || event.key === ' ' )
					) {
						event.preventDefault();
						actions.toggle( block.key );
					}
				} }
			>
				<span className="sd-codemap__number">{ block.number }</span>
				<span className="sd-codemap__name-cell">
					<Name
						name={ block.name }
						tone={ skipped ? 'skipped' : '' }
					/>
					{ dirty && (
						<span
							className="sd-codemap__dirty"
							role="img"
							aria-label={ __( 'unsaved', 'scriptdock' ) }
						/>
					) }
				</span>
				<span>
					<span className={ `sd-codemap__type is-${ block.type }` }>
						{ TYPE_LABELS[ block.type ] || block.type }
					</span>
				</span>
				<span
					className={ cx(
						'sd-codemap__source',
						block.kind === 'page' && 'is-page'
					) }
				>
					{ sources[ block.kind ] }
				</span>
				<span className={ `sd-codemap__status is-${ block.status }` }>
					<span
						className="sd-codemap__status-dot"
						aria-hidden="true"
					/>
					{ statuses[ block.status ] }
				</span>
				<Icon
					name="chevron-down"
					size={ 12 }
					stroke={ 2.4 }
					className={ cx( 'sd-codemap__chevron', open && 'is-open' ) }
				/>
			</div>
			{ open && (
				<div className="sd-codemap__detail">
					{ isContentCode && (
						<div className="sd-codemap__position">
							<span className="sd-codemap__position-label">
								{ __( 'Position', 'scriptdock' ) }
							</span>
							<SegmentedControl
								size="sm"
								label={ __( 'Position', 'scriptdock' ) }
								value={ state.position }
								onChange={ ( next ) =>
									canEdit && actions.setPosition( next )
								}
								options={ [
									{
										value: 'before',
										label: __(
											'Before content',
											'scriptdock'
										),
									},
									{
										value: 'after',
										label: __(
											'After content',
											'scriptdock'
										),
									},
								] }
							/>
						</div>
					) }
					<span className="sd-codemap__meta">
						<span dir="ltr" className="sd-codemap__hook">
							{ hook }
						</span>
						<span aria-hidden="true">·</span>
						{ block.others.length > 0 ? (
							<button
								type="button"
								className="sd-codemap__shared"
								aria-expanded={ sharedOpen }
								onClick={ () =>
									actions.toggleShared( block.key )
								}
							>
								{ block.scope }
								<Icon
									name="chevron-down"
									size={ 10 }
									stroke={ 2.6 }
									className={ cx(
										'sd-codemap__chevron',
										sharedOpen && 'is-open'
									) }
								/>
							</button>
						) : (
							<span>{ block.scope }</span>
						) }
						{ block.kind === 'snippet' &&
							block.snippet.canTurnOff &&
							! block.snippet.disabled &&
							! skipped &&
							canEdit && (
								<>
									<span aria-hidden="true">·</span>
									<button
										type="button"
										className="sd-codemap__turn"
										onClick={ () =>
											actions.turnOff( block )
										}
									>
										{ __(
											'Turn off on this page',
											'scriptdock'
										) }
									</button>
								</>
							) }
					</span>
					{ sharedOpen && (
						<span className="sd-codemap__others">
							{ block.others.map( ( title ) => (
								<span
									key={ title }
									className="sd-codemap__other"
									dir="auto"
								>
									{ title }
								</span>
							) ) }
						</span>
					) }
					{ skipped && (
						<span className="sd-codemap__reason">
							<strong>
								{ sprintf(
									/* translators: %s: why the block does not run, for example "the snippet is turned off". */
									__( 'Not running here: %s.', 'scriptdock' ),
									block.reason
								) }
							</strong>
							{ block.detail && ` ${ block.detail }` }
							{ block.kind === 'snippet' &&
								block.snippet.disabled &&
								canEdit && (
									<button
										type="button"
										className="sd-codemap__turn"
										onClick={ () =>
											actions.turnOn( block )
										}
									>
										{ __( 'Turn back on', 'scriptdock' ) }
									</button>
								) }
						</span>
					) }
					{ ! skipped && block.condition && (
						<span className="sd-codemap__condition">
							<strong>
								{ __( 'Runs only for:', 'scriptdock' ) }
							</strong>{ ' ' }
							{ block.condition }
						</span>
					) }
					{ editable ? (
						<CodeBox
							value={ value }
							onChange={ ( next ) =>
								actions.setEdit( block, next )
							}
							label={ block.name }
							error={ error }
							dirty={ value !== block.code }
							focusNow={ state.focus === block.key }
							placeholder={ sprintf(
								/* translators: %s: block name, for example "Head code". */
								__( '<!-- %s for this page -->', 'scriptdock' ),
								block.name
							) }
						/>
					) : (
						<CodeView code={ block.code } label={ block.name } />
					) }
					{ error && (
						<span className="sd-codemap__error" role="alert">
							{ sprintf(
								/* translators: 1: line number, 2: what is wrong. */
								__( 'Line %1$d: %2$s', 'scriptdock' ),
								error.line,
								error.message
							) }
						</span>
					) }
					<div className="sd-codemap__foot">
						<span className="sd-codemap__note">{ note }</span>
						{ action && (
							<button
								type="button"
								className="sd-codemap__action"
								onClick={ action.onClick }
							>
								{ action.label }
							</button>
						) }
					</div>
				</div>
			) }
		</div>
	);
}
