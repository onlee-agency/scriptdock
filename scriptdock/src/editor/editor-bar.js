/**
 * The editor bar, a pill under the top bar: back, name, type, the Active
 * switch, the save status, trash, more actions and Save snippet. Phones get
 * a slimmer bar at the top and Save in a bar at the bottom.
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	DropdownMenu,
	Icon,
	IconButton,
	Switch,
	TYPE_LABELS,
	cx,
} from '../components';

/**
 * "Unsaved changes", with the orange dot.
 *
 * @param {Object}  props       Props.
 * @param {boolean} props.short "Unsaved" (phones).
 * @return {Element} The note.
 */
export function Unsaved( { short = false } ) {
	return (
		<span className="sd-editbar__unsaved" role="status">
			<span className="sd-editbar__dot" aria-hidden="true" />
			{ short
				? __( 'Unsaved', 'scriptdock' )
				: __( 'Unsaved changes', 'scriptdock' ) }
		</span>
	);
}

/**
 * The Active switch with its word.
 *
 * @param {Object}   props                Props.
 * @param {boolean}  props.active         On.
 * @param {Function} props.onChange       Called with the new state.
 * @param {boolean}  props.locked         Cannot be changed here.
 * @param {boolean}  props.paused         Paused for review.
 * @param {Function} props.onBlockedClick Called when locked or paused.
 * @param {boolean}  props.hideWord       Switch only (phones).
 * @return {Element} The switch.
 */
export function ActiveSwitch( {
	active,
	onChange,
	locked,
	paused,
	onBlockedClick,
	hideWord = false,
} ) {
	return (
		<span className="sd-editbar__active">
			<Switch
				checked={ active }
				onChange={ onChange }
				label={ __( 'Active', 'scriptdock' ) }
				locked={ locked }
				paused={ paused }
				onBlockedClick={ onBlockedClick }
			/>
			{ ! hideWord && (
				<span className="sd-editbar__word" aria-hidden="true">
					{ active && ! paused
						? __( 'Active', 'scriptdock' )
						: __( 'Inactive', 'scriptdock' ) }
				</span>
			) }
		</span>
	);
}

/**
 * The type select: a pill in the type's colours. Types the viewer may not
 * edit (PHP without PHP rights) are listed but cannot be picked.
 *
 * @param {Object}   props          Props.
 * @param {Array}    props.types    value, label, allowed.
 * @param {string}   props.value    Current type.
 * @param {Function} props.onChange Called with the new type.
 * @param {boolean}  props.readOnly Cannot be changed.
 * @return {Element} The select.
 */
function TypeSelect( { types, value, onChange, readOnly } ) {
	return (
		<span className={ cx( 'sd-editbar__type', `is-${ value }` ) }>
			<select
				aria-label={ __( 'Code type', 'scriptdock' ) }
				value={ value }
				onChange={ ( event ) => onChange( event.target.value ) }
				disabled={ readOnly }
			>
				{ types.map( ( type ) => (
					<option
						key={ type.value }
						value={ type.value }
						disabled={ ! type.allowed && type.value !== value }
					>
						{ type.label }
					</option>
				) ) }
			</select>
			<Icon name="chevron-down" size={ 12 } stroke={ 2.6 } />
		</span>
	);
}

/**
 * The editor bar: back, name, type, the Active switch, what state the
 * snippet is in, trash, more actions and Save snippet.
 *
 * @param {Object}   props             Props.
 * @param {Object}   props.draft       Draft.
 * @param {Function} props.onTitle     Called with the new title.
 * @param {Array}    props.types       Types for the type select.
 * @param {Function} props.onType      Called with the new type.
 * @param {boolean}  props.isNew       Not saved yet.
 * @param {boolean}  props.canEdit     May change it.
 * @param {Object}   props.status      tone (error, dirty or saved) and text.
 * @param {Object}   props.switchProps ActiveSwitch props.
 * @param {Object}   props.save        { onSave, disabled, saving }.
 * @param {Function} props.onTrash     Asks to move it to the trash.
 * @param {Array}    props.menuItems   The ⋯ menu.
 * @param {string}   props.listUrl     The snippets list.
 * @return {Element} The bar.
 */
export default function EditorBar( {
	draft,
	onTitle,
	types,
	onType,
	isNew,
	canEdit,
	status,
	switchProps,
	save,
	onTrash,
	menuItems,
	listUrl,
} ) {
	return (
		<div className="sd-editbar">
			<IconButton
				icon="chevron-left"
				label={ __( 'Back to snippets', 'scriptdock' ) }
				href={ listUrl }
				variant="outline"
				className="sd-editbar__back sd-flip"
				iconSize={ 16 }
				stroke={ 2 }
			/>
			<input
				className="sd-editbar__name"
				type="text"
				dir="auto"
				aria-label={ __( 'Snippet name', 'scriptdock' ) }
				value={ draft.title }
				placeholder={ __( 'Untitled snippet', 'scriptdock' ) }
				onChange={ ( event ) => onTitle( event.target.value ) }
				readOnly={ ! canEdit }
				maxLength={ 200 }
				autoComplete="off"
			/>
			<TypeSelect
				types={ types }
				value={ draft.type }
				onChange={ onType }
				readOnly={ ! canEdit }
			/>
			<ActiveSwitch { ...switchProps } />
			<span
				className={ cx( 'sd-editbar__status', `is-${ status.tone }` ) }
				role="status"
			>
				{ status.text }
			</span>
			{ ! isNew && (
				<IconButton
					icon="trash"
					label={ __( 'Move to trash', 'scriptdock' ) }
					variant="outline"
					className="sd-editbar__trash"
					iconSize={ 16 }
					onClick={ onTrash }
				/>
			) }
			{ menuItems.length > 0 && (
				<DropdownMenu
					label={ __( 'More actions', 'scriptdock' ) }
					items={ menuItems }
					align="end"
					toggleVariant="outline"
					toggleSize="md"
				/>
			) }
			{ canEdit && (
				<Button
					variant="primary"
					dot="check"
					className="sd-editbar__save"
					onClick={ save.onSave }
					disabled={ save.disabled }
					loading={ save.saving }
					loadingLabel={ __( 'Saving…', 'scriptdock' ) }
				>
					{ __( 'Save snippet', 'scriptdock' ) }
				</Button>
			) }
		</div>
	);
}

/**
 * The phone bar: back, title with type and placement, and the switch.
 *
 * @param {Object} props             Props.
 * @param {Object} props.draft       Draft.
 * @param {string} props.placement   Placement name.
 * @param {string} props.listUrl     The snippets list.
 * @param {Object} props.switchProps ActiveSwitch props.
 * @return {Element} The bar.
 */
export function PhoneBar( { draft, placement, listUrl, switchProps } ) {
	return (
		<div className="sd-editbar sd-editbar--phone">
			<IconButton
				icon="chevron-left"
				label={ __( 'Back to snippets', 'scriptdock' ) }
				href={ listUrl }
				size="compact"
				className="sd-flip"
			/>
			<div className="sd-editbar__phone-title">
				<span className="sd-editbar__phone-name" dir="auto">
					{ draft.title || __( 'Untitled snippet', 'scriptdock' ) }
				</span>
				<span className="sd-editbar__phone-meta">
					{ `${ TYPE_LABELS[ draft.type ] } · ${ placement }` }
				</span>
			</div>
			<ActiveSwitch { ...switchProps } hideWord />
		</div>
	);
}

/**
 * The phone's save bar, at the bottom of the screen.
 *
 * @param {Object}  props       Props.
 * @param {boolean} props.dirty Unsaved changes.
 * @param {Object}  props.save  Save props (see EditorBar).
 * @return {Element} The bar.
 */
export function PhoneSaveBar( { dirty, save } ) {
	return (
		<div className={ cx( 'sd-editor-savebar', dirty && 'is-dirty' ) }>
			{ dirty && <Unsaved short /> }
			<Button
				variant="primary"
				size="lg"
				dot="check"
				onClick={ save.onSave }
				disabled={ save.disabled }
				loading={ save.saving }
				loadingLabel={ __( 'Saving…', 'scriptdock' ) }
			>
				{ __( 'Save', 'scriptdock' ) }
			</Button>
		</div>
	);
}
