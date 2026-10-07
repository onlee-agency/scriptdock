/**
 * The toolbar over the list: search, the type control, the tag and module
 * filter chips and the sort.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, Icon, SearchField, SegmentedControl } from '../components';
import { moduleList } from '../targeting/modules';

const SEARCH_DELAY = 300;

/**
 * @param {Object}   props          Props.
 * @param {Object}   props.query    List query.
 * @param {Function} props.onQuery  Called with a query change.
 * @param {Array}    props.tags     Tags: id, name.
 * @param {Element}  props.children Extra controls at the end (Empty trash).
 * @return {Element} The toolbar.
 */
export default function Toolbar( { query, onQuery, tags, children } ) {
	const [ search, setSearch ] = useState( query.search );
	const timer = useRef();

	// The list follows the search as you type, a moment after you stop.
	useEffect( () => {
		setSearch( query.search );
	}, [ query.search ] );
	useEffect( () => () => window.clearTimeout( timer.current ), [] );

	const onSearch = ( value ) => {
		setSearch( value );
		window.clearTimeout( timer.current );
		timer.current = window.setTimeout(
			() => onQuery( { search: value.trim() } ),
			SEARCH_DELAY
		);
	};

	const tag = query.tag && tags.find( ( item ) => item.id === query.tag );
	const module =
		query.module &&
		moduleList().find( ( item ) => item.key === query.module );

	return (
		<div className="sd-snippets__toolbar">
			<SearchField
				className="sd-snippets__search"
				label={ __( 'Search snippets', 'scriptdock' ) }
				placeholder={ __(
					'Search snippets, code or tags…',
					'scriptdock'
				) }
				value={ search }
				onChange={ onSearch }
			/>
			<SegmentedControl
				label={ __( 'Type', 'scriptdock' ) }
				className="sd-snippets__types"
				value={ query.type }
				onChange={ ( type ) => onQuery( { type } ) }
				options={ [
					{ value: '', label: __( 'All types', 'scriptdock' ) },
					{ value: 'html', label: 'HTML' },
					{ value: 'css', label: 'CSS' },
					{ value: 'js', label: 'JS' },
					{ value: 'php', label: 'PHP' },
				] }
			/>
			{ !! query.tag && (
				<span className="sd-snippets__tag-filter">
					{ sprintf(
						/* translators: %s: tag name. */
						__( 'Tag: %s', 'scriptdock' ),
						tag ? tag.name : `#${ query.tag }`
					) }
					<button
						type="button"
						className="sd-snippets__tag-clear"
						aria-label={ __( 'Remove tag filter', 'scriptdock' ) }
						onClick={ () => onQuery( { tag: 0 } ) }
					>
						<Icon name="close" size={ 9 } stroke={ 3.2 } />
					</button>
				</span>
			) }
			{ !! module && (
				<span className="sd-snippets__tag-filter">
					{ sprintf(
						/* translators: %s: addon module name, for example "Audience". */
						__( 'Module: %s', 'scriptdock' ),
						module.label
					) }
					<button
						type="button"
						className="sd-snippets__tag-clear"
						aria-label={ __(
							'Remove module filter',
							'scriptdock'
						) }
						onClick={ () => onQuery( { module: '' } ) }
					>
						<Icon name="close" size={ 9 } stroke={ 3.2 } />
					</button>
				</span>
			) }
			<span className="sd-snippets__toolbar-end">
				{ children }
				<span className="sd-select sd-snippets__sort">
					<select
						className="sd-select__control"
						aria-label={ __( 'Sort', 'scriptdock' ) }
						value={ query.orderby }
						onChange={ ( event ) =>
							onQuery( { orderby: event.target.value } )
						}
					>
						<option value="modified">
							{ __( 'Last modified', 'scriptdock' ) }
						</option>
						<option value="title">
							{ __( 'Name', 'scriptdock' ) }
						</option>
						<option value="priority">
							{ __( 'Priority', 'scriptdock' ) }
						</option>
					</select>
					<span className="sd-select__chevron" aria-hidden="true">
						<Icon name="chevron-down" size={ 16 } stroke={ 2 } />
					</span>
				</span>
			</span>
		</div>
	);
}

/**
 * Empty trash, at the end of the toolbar in the Trash view.
 *
 * @param {Object}   props         Props.
 * @param {number}   props.count   Snippets in the trash.
 * @param {Function} props.onEmpty Asks to empty it.
 * @return {Element|null} The button.
 */
export function EmptyTrashButton( { count, onEmpty } ) {
	if ( ! count ) {
		return null;
	}
	return (
		<Button
			variant="tertiary"
			className="sd-snippets__empty-trash"
			onClick={ onEmpty }
		>
			{ __( 'Empty trash', 'scriptdock' ) }
		</Button>
	);
}
