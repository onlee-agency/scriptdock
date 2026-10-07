/**
 * S23: Addon Modules. A card per module with a switch. Turning one on adds
 * its tab under Where it runs in the editor straight away; turning it off
 * only hides the tab, and rules it set keep running.
 */
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, Switch, cx, useToast } from '../components';
import { moduleList } from '../targeting/modules';
import * as api from './api';

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot Which modules are on, and links.
 * @return {Element} The screen.
 */
export default function App( { boot } ) {
	const toast = useToast();
	const [ modules, setModules ] = useState( boot.modules );
	const [ busy, setBusy ] = useState( {} );
	const list = moduleList();
	const onCount = list.filter( ( item ) => modules[ item.key ] ).length;

	const toggle = ( item, on ) => {
		setModules( ( old ) => ( { ...old, [ item.key ]: on } ) );
		setBusy( ( old ) => ( { ...old, [ item.key ]: true } ) );
		api.switchModule( item.key, on )
			.then( ( result ) => {
				// Only this module's answer: another switch may be on its way.
				setModules( ( old ) => ( {
					...old,
					[ item.key ]: !! result.modules[ item.key ],
				} ) );
				toast.show( {
					message: on
						? sprintf(
								/* translators: %s: module name, for example "Audience". */
								__(
									'%s turned on. Open a snippet to see its tab.',
									'scriptdock'
								),
								item.label
							)
						: sprintf(
								/* translators: %s: module name, for example "Audience". */
								__( '%s turned off', 'scriptdock' ),
								item.label
							),
				} );
			} )
			.catch( ( problem ) => {
				setModules( ( old ) => ( { ...old, [ item.key ]: ! on } ) );
				toast.show( {
					tone: 'error',
					message: api.errorMessage( problem ),
				} );
			} )
			.finally( () =>
				setBusy( ( old ) => ( { ...old, [ item.key ]: false } ) )
			);
	};

	return (
		<div className="sd-modules">
			<div className="sd-modules__head">
				<div className="sd-modules__heading">
					<h1 className="sd-modules__title">
						{ __( 'Addon Modules', 'scriptdock' ) }
					</h1>
					<p className="sd-modules__intro">
						{ __(
							'Placement and pages are always there. Turn on a module to add its tab under the code editor. Changes apply straight away.',
							'scriptdock'
						) }
					</p>
				</div>
				<span className="sd-modules__count" aria-live="polite">
					{ sprintf(
						/* translators: 1: modules on, 2: all modules. */
						__( '%1$d of %2$d on', 'scriptdock' ),
						onCount,
						list.length
					) }
				</span>
				<Button href={ boot.urls.tryIt }>
					{ __( 'Open a snippet to see the tabs', 'scriptdock' ) }
				</Button>
			</div>

			<div className="sd-modules__grid">
				{ list.map( ( item ) => {
					const on = !! modules[ item.key ];
					return (
						<section
							key={ item.key }
							className={ cx(
								'sd-modules__card',
								on && 'is-on'
							) }
							aria-labelledby={ `sd-module-${ item.key }` }
						>
							<div className="sd-modules__card-head">
								<h2
									id={ `sd-module-${ item.key }` }
									className="sd-modules__name"
								>
									{ item.label }
								</h2>
								<Switch
									className="sd-modules__switch"
									checked={ on }
									label={ item.label }
									busy={ !! busy[ item.key ] }
									onChange={ ( next ) =>
										toggle( item, next )
									}
								/>
							</div>
							<p className="sd-modules__text">
								{ item.description }
							</p>
							<span className="sd-modules__status">
								{ on
									? __(
											'On · adds a tab in the editor',
											'scriptdock'
										)
									: __( 'Off', 'scriptdock' ) }
							</span>
						</section>
					);
				} ) }
			</div>
		</div>
	);
}
