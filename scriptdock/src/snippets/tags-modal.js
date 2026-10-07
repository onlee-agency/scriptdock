/**
 * Manage tags (S14): every tag with how many snippets use it. Click a tag to
 * filter the list by it; rename in place (merging when the new name is
 * taken), delete with a confirmation, and add new tags at the bottom.
 * Replaces WordPress's tag screen for snippets.
 */
import { Fragment, useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { Button, ConfirmDialog, Modal } from '../components';
import { errorMessage, tagsApi } from './api';

/**
 * @param {Object}   props          Props.
 * @param {boolean}  props.open     Open.
 * @param {Array}    props.tags     Tags with counts.
 * @param {Function} props.onTags   Called with the new tag list.
 * @param {Function} props.onFilter Called with a tag ID to filter by.
 * @param {Function} props.onClose  Closes the dialog.
 * @return {Element} The dialog.
 */
export default function TagsModal( { open, tags, onTags, onFilter, onClose } ) {
	const [ editing, setEditing ] = useState( null ); // Tag ID being renamed.
	const [ name, setName ] = useState( '' );
	const [ fresh, setFresh ] = useState( '' );
	const [ problem, setProblem ] = useState( null ); // { where, message, mergeInto }.
	const [ saving, setSaving ] = useState( false );
	const [ deleting, setDeleting ] = useState( null );
	const input = useRef();

	useEffect( () => {
		if ( editing !== null && input.current ) {
			input.current.focus();
			input.current.select();
		}
	}, [ editing ] );

	useEffect( () => {
		if ( ! open ) {
			setEditing( null );
			setFresh( '' );
			setProblem( null );
		}
	}, [ open ] );

	const refresh = () => tagsApi.list().then( onTags );

	const startRename = ( tag ) => {
		setEditing( tag.id );
		setName( tag.name );
		setProblem( null );
	};

	const cancel = () => {
		setEditing( null );
		setProblem( null );
	};

	const rename = () => {
		const value = name.trim();
		if ( ! value ) {
			setProblem( {
				where: 'rename',
				message: __( 'Enter a tag name.', 'scriptdock' ),
			} );
			return;
		}
		setSaving( true );
		tagsApi
			.rename( editing, value )
			.then( () => refresh() )
			.then( () => {
				speak( __( 'Tag renamed.', 'scriptdock' ) );
				setEditing( null );
			} )
			.catch( ( error ) => {
				const existing =
					error &&
					error.code === 'scriptdock_tag_exists' &&
					error.data &&
					tags.find( ( tag ) => tag.id === error.data.id );
				setProblem( {
					where: 'rename',
					message: errorMessage( error ),
					mergeInto: existing || null,
				} );
			} )
			.finally( () => setSaving( false ) );
	};

	// New tags are trimmed and lower case, the way the list shows them.
	const add = () => {
		const value = fresh.trim().toLowerCase();
		if ( ! value ) {
			return;
		}
		setSaving( true );
		tagsApi
			.create( value )
			.then( () => refresh() )
			.then( () => {
				speak( __( 'Tag added.', 'scriptdock' ) );
				setFresh( '' );
				setProblem( null );
			} )
			.catch( ( error ) =>
				setProblem( { where: 'add', message: errorMessage( error ) } )
			)
			.finally( () => setSaving( false ) );
	};

	const merge = ( into ) => {
		setSaving( true );
		tagsApi
			.merge( editing, into.id )
			.then( () => refresh() )
			.then( () => {
				speak( __( 'Tags merged.', 'scriptdock' ) );
				setEditing( null );
				setProblem( null );
			} )
			.catch( ( error ) =>
				setProblem( {
					where: 'rename',
					message: errorMessage( error ),
				} )
			)
			.finally( () => setSaving( false ) );
	};

	const remove = () => {
		const tag = deleting;
		setDeleting( null );
		tagsApi
			.remove( tag.id )
			.then( () => refresh() )
			.then( () => speak( __( 'Tag deleted.', 'scriptdock' ) ) )
			.catch( ( error ) =>
				setProblem( { where: 'add', message: errorMessage( error ) } )
			);
	};

	const onRenameKey = ( event ) => {
		if ( event.key === 'Enter' ) {
			event.preventDefault();
			rename();
		} else if ( event.key === 'Escape' ) {
			// Leave the dialog open; just stop renaming.
			event.preventDefault();
			event.stopPropagation();
			cancel();
		}
	};

	const renameRow = (
		<li className="sd-tags-manager__row is-editing">
			<label className="sd-visually-hidden" htmlFor="sd-tag-name">
				{ __( 'Tag name', 'scriptdock' ) }
			</label>
			<input
				ref={ input }
				id="sd-tag-name"
				type="text"
				className="sd-input"
				value={ name }
				onChange={ ( event ) => setName( event.target.value ) }
				onKeyDown={ onRenameKey }
				aria-invalid={ problem ? true : undefined }
				aria-describedby={ problem ? 'sd-tag-problem' : undefined }
				maxLength={ 190 }
			/>
			<span className="sd-tags-manager__buttons">
				<Button
					variant="primary"
					size="sm"
					onClick={ rename }
					loading={ saving }
				>
					{ __( 'Save', 'scriptdock' ) }
				</Button>
				<Button variant="tertiary" size="sm" onClick={ cancel }>
					{ __( 'Cancel', 'scriptdock' ) }
				</Button>
			</span>
			{ problem && problem.where === 'rename' && (
				<p
					id="sd-tag-problem"
					className="sd-tags-manager__problem"
					role="alert"
				>
					{ problem.message }
					{ problem.mergeInto && (
						<Button
							size="sm"
							onClick={ () => merge( problem.mergeInto ) }
						>
							{ sprintf(
								/* translators: %s: tag name. */
								__( 'Merge into “%s”', 'scriptdock' ),
								problem.mergeInto.name
							) }
						</Button>
					) }
				</p>
			) }
		</li>
	);

	return (
		<>
			<Modal
				open={ open }
				onClose={ onClose }
				title={ __( 'Manage tags', 'scriptdock' ) }
				subtitle={ __(
					'Click a tag to filter snippets by it.',
					'scriptdock'
				) }
				className="sd-tags-manager"
				footer={
					<div className="sd-tags-manager__add">
						<label
							className="sd-visually-hidden"
							htmlFor="sd-tag-new"
						>
							{ __( 'New tag', 'scriptdock' ) }
						</label>
						<input
							id="sd-tag-new"
							type="text"
							className="sd-input"
							placeholder={ __( 'New tag name', 'scriptdock' ) }
							value={ fresh }
							onChange={ ( event ) =>
								setFresh( event.target.value )
							}
							onKeyDown={ ( event ) => {
								if ( event.key === 'Enter' ) {
									event.preventDefault();
									add();
								}
							} }
							aria-invalid={
								problem && problem.where === 'add'
									? true
									: undefined
							}
							aria-describedby={
								problem && problem.where === 'add'
									? 'sd-tag-add-problem'
									: undefined
							}
							maxLength={ 190 }
						/>
						<Button
							variant="primary"
							onClick={ add }
							disabled={ ! fresh.trim() || saving }
						>
							{ __( 'Add tag', 'scriptdock' ) }
						</Button>
						{ problem && problem.where === 'add' && (
							<p
								id="sd-tag-add-problem"
								className="sd-tags-manager__problem"
								role="alert"
							>
								{ problem.message }
							</p>
						) }
					</div>
				}
			>
				{ tags.length === 0 && (
					<p className="sd-tags-manager__empty">
						{ __(
							'No tags yet. Tags help you find snippets by purpose, such as analytics or design.',
							'scriptdock'
						) }
					</p>
				) }
				<ul className="sd-tags-manager__list">
					{ tags.map( ( tag ) =>
						editing === tag.id ? (
							<Fragment key={ tag.id }>{ renameRow }</Fragment>
						) : (
							<li key={ tag.id } className="sd-tags-manager__row">
								<button
									type="button"
									className="sd-tags-manager__name"
									dir="auto"
									onClick={ () => onFilter( tag.id ) }
									aria-label={ sprintf(
										/* translators: %s: tag name. */
										__(
											'Show snippets tagged %s',
											'scriptdock'
										),
										tag.name
									) }
								>
									{ tag.name }
								</button>
								<span className="sd-tags-manager__count">
									{ sprintf(
										/* translators: %d: number of snippets. */
										_n(
											'%d snippet',
											'%d snippets',
											tag.count,
											'scriptdock'
										),
										tag.count
									) }
								</span>
								<span className="sd-tags-manager__buttons">
									<button
										type="button"
										className="sd-tags-manager__text-button"
										onClick={ () => startRename( tag ) }
										aria-label={ sprintf(
											/* translators: %s: tag name. */
											__( 'Rename %s tag', 'scriptdock' ),
											tag.name
										) }
									>
										{ __( 'Rename', 'scriptdock' ) }
									</button>
									<button
										type="button"
										className="sd-tags-manager__text-button is-danger"
										onClick={ () => setDeleting( tag ) }
										aria-label={ sprintf(
											/* translators: %s: tag name. */
											__( 'Delete %s tag', 'scriptdock' ),
											tag.name
										) }
									>
										{ __( 'Delete', 'scriptdock' ) }
									</button>
								</span>
							</li>
						)
					) }
				</ul>
			</Modal>
			<ConfirmDialog
				open={ !! deleting }
				title={
					deleting
						? sprintf(
								/* translators: %s: tag name. */
								__( 'Delete the “%s” tag?', 'scriptdock' ),
								deleting.name
							)
						: ''
				}
				onCancel={ () => setDeleting( null ) }
				actions={
					<>
						<Button
							variant="secondary"
							onClick={ () => setDeleting( null ) }
						>
							{ __( 'Cancel', 'scriptdock' ) }
						</Button>
						<Button variant="danger-solid" onClick={ remove }>
							{ __( 'Delete tag', 'scriptdock' ) }
						</Button>
					</>
				}
			>
				{ deleting && deleting.count
					? sprintf(
							/* translators: %d: number of snippets. */
							_n(
								'It comes off %d snippet. The snippet itself stays.',
								'It comes off %d snippets. The snippets themselves stay.',
								deleting.count,
								'scriptdock'
							),
							deleting.count
						)
					: __( 'No snippet uses it.', 'scriptdock' ) }
			</ConfirmDialog>
		</>
	);
}
