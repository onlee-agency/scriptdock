/**
 * S08: the ScriptDock sidebar in the block editor. What runs on this page,
 * in the order it prints, with the four counts from Pages, and a way to the
 * full code map. It reads what is saved, and reads it again after each
 * update.
 */
import apiFetch from '@wordpress/api-fetch';
import { useEffect, useRef, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as editorStore } from '@wordpress/editor';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { Button, Skeleton, cx } from '../components';
import { OPEN_SLOT } from './box';

const SLOT_OF = {
	head: 'head',
	body: 'body',
	content: 'content',
	footer: 'footer',
};

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot Page data from the server.
 * @return {Element} The sidebar's content.
 */
export default function Sidebar( { boot } ) {
	const [ plan, setPlan ] = useState( null );
	const [ failed, setFailed ] = useState( false );
	const saving = useSelect(
		( select ) =>
			select( editorStore ).isSavingPost() &&
			! select( editorStore ).isAutosavingPost(),
		[]
	);
	const wasSaving = useRef( false );

	const load = () =>
		apiFetch( { path: `/scriptdock/v1/pages/post/${ boot.postId }` } )
			.then( ( result ) => {
				setPlan( result );
				setFailed( false );
			} )
			.catch( () => setFailed( true ) );

	useEffect( () => {
		load();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// Read it again once an update has gone through.
	useEffect( () => {
		if ( wasSaving.current && ! saving ) {
			load();
		}
		wasSaving.current = saving;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ saving ] );

	const stats = [
		[ 'runs', __( 'Running', 'scriptdock' ) ],
		[ 'conditional', __( 'Conditional', 'scriptdock' ) ],
		[ 'skipped', __( 'Skipped', 'scriptdock' ) ],
		[ 'editable', __( 'Editable', 'scriptdock' ) ],
	];
	const states = {
		runs: __( 'Runs', 'scriptdock' ),
		conditional: __( 'Conditional', 'scriptdock' ),
		skipped: __( 'Skipped', 'scriptdock' ),
	};
	const blocks = plan
		? plan.blocks.filter(
				( block ) => block.kind !== 'page' || block.code.trim() !== ''
			)
		: [];

	const open = ( block ) => {
		if ( block.kind === 'page' ) {
			window.dispatchEvent(
				new window.CustomEvent( OPEN_SLOT, {
					detail: SLOT_OF[ block.section ],
				} )
			);
			return;
		}
		const url =
			block.kind === 'global'
				? boot.urls.global
				: block.snippet && block.snippet.editUrl;
		if ( url ) {
			window.open( url, '_blank', 'noopener' );
		}
	};

	return (
		<div className="sd-app sd-runorder">
			<div className="sd-runorder__stats">
				{ stats.map( ( [ key, label ] ) => (
					<div
						key={ key }
						className={ cx( 'sd-runorder__stat', `is-${ key }` ) }
					>
						<span className="sd-runorder__stat-number">
							<span
								className="sd-runorder__stat-dot"
								aria-hidden="true"
							/>
							{ plan ? plan.stats[ key ] : '–' }
						</span>
						<span className="sd-runorder__stat-label">
							{ label }
						</span>
					</div>
				) ) }
			</div>

			<Button
				size="sm"
				className="sd-runorder__edit"
				onClick={ () =>
					window.dispatchEvent(
						new window.CustomEvent( OPEN_SLOT, { detail: '' } )
					)
				}
			>
				{ __( 'Edit page code', 'scriptdock' ) }
			</Button>

			<div className="sd-runorder__list">
				<span className="sd-runorder__overline">
					{ __( 'Runs on this page, in order', 'scriptdock' ) }
				</span>
				{ ! plan &&
					! failed &&
					[ 0, 1, 2, 3 ].map( ( row ) => (
						<Skeleton key={ row } shimmer />
					) ) }
				{ failed && (
					<p className="sd-runorder__empty">
						{ __(
							'This page’s run order could not be loaded.',
							'scriptdock'
						) }
					</p>
				) }
				{ plan && ! blocks.length && (
					<p className="sd-runorder__empty">
						{ __( 'Nothing runs on this page.', 'scriptdock' ) }
					</p>
				) }
				{ blocks.map( ( block, index ) =>
					block.off_here ? (
						<div
							key={ block.key }
							className="sd-runorder__item is-off"
						>
							<span className="sd-runorder__num">
								{ index + 1 }
							</span>
							<span
								className="sd-runorder__dot"
								aria-hidden="true"
							/>
							<span className="sd-runorder__name">
								{ block.name }
								<a
									className="sd-runorder__change"
									href={ addQueryArgs( boot.urls.pages, {
										show: 'skipped',
									} ) }
								>
									{ __( 'Change in Pages', 'scriptdock' ) }
								</a>
							</span>
							<span className="sd-runorder__state is-skipped">
								{ __( 'Off on this page', 'scriptdock' ) }
							</span>
						</div>
					) : (
						<button
							key={ block.key }
							type="button"
							className={ cx(
								'sd-runorder__item',
								block.status === 'skipped' && 'is-skipped'
							) }
							onClick={ () => open( block ) }
						>
							<span className="sd-runorder__num">
								{ index + 1 }
							</span>
							<span
								className={ cx(
									'sd-runorder__dot',
									block.kind === 'page' && 'is-page'
								) }
								aria-hidden="true"
							/>
							<span className="sd-runorder__name">
								{ block.name }
							</span>
							<span
								className={ cx(
									'sd-runorder__state',
									`is-${ block.status }`
								) }
							>
								{ states[ block.status ] }
							</span>
						</button>
					)
				) }
			</div>

			<div className="sd-runorder__foot">
				<span className="sd-runorder__note">
					{ __(
						'This page’s own code is in the ScriptDock box under the content.',
						'scriptdock'
					) }
				</span>
				<Button size="sm" href={ boot.urls.pages }>
					{ __( 'Full code map in ScriptDock', 'scriptdock' ) }
				</Button>
			</div>
		</div>
	);
}
