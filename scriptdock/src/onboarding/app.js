/**
 * S02: first run, in four steps, in one 720px window: Welcome, Save your
 * safe mode link, Bring your snippets, You're ready. It shows on the first
 * visit to ScriptDock and can be started again from Settings.
 *
 * The order is deliberate. The safe mode link comes second, before anything
 * has been written, because it is the one thing that is useless to hand
 * someone after their site has already broken.
 *
 * Every step can be left: setup is a help, not a gate.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { safeLinkKept } from '../settings/api';
import { Button, copyText, cx, useToast } from '../components';

const STEPS = 4;

/**
 * @param {Object} props      Props.
 * @param {Object} props.boot What setup found on this site.
 * @return {Element} The setup window.
 */
export default function App( { boot } ) {
	const toast = useToast();
	const [ step, setStep ] = useState( 1 );
	const [ busy, setBusy ] = useState( '' );
	const card = useRef();
	const firstStep = useRef( true );
	const sources = boot.sources.filter( ( source ) => source.count > 0 );
	const [ choice, setChoice ] = useState(
		sources.length ? sources[ 0 ].key : 'fresh'
	);
	const picked = sources.find( ( source ) => source.key === choice );

	// The button that moved them on is gone, so take focus to the new step's
	// heading rather than letting it drop to the page.
	useEffect( () => {
		if ( firstStep.current ) {
			firstStep.current = false;
			return;
		}
		card.current?.querySelector( '#sd-onboarding-title' )?.focus();
	}, [ step ] );

	// Setup is over as soon as they leave it, whichever way they go, so it
	// never greets them a second time.
	const leave = ( href ) => {
		setBusy( 'leaving' );
		apiFetch( { path: '/scriptdock/v1/onboarding/done', method: 'POST' } )
			.catch( () => {} )
			.finally( () => {
				window.location.href = href;
			} );
	};

	const copyLink = () =>
		copyText( boot.safeLink )
			.then( () => {
				safeLinkKept();
				toast.show( {
					message: __( 'Safe mode link copied', 'scriptdock' ),
				} );
			} )
			.catch( () =>
				toast.show( {
					tone: 'error',
					message: __(
						'The link could not be copied. Select it and copy it yourself.',
						'scriptdock'
					),
				} )
			);

	const emailLink = () => {
		setBusy( 'email' );
		apiFetch( {
			path: '/scriptdock/v1/onboarding/email-link',
			method: 'POST',
		} )
			.then( ( result ) =>
				toast.show( { message: result.notice.message } )
			)
			.catch( ( error ) =>
				toast.show( {
					tone: 'error',
					message:
						error.message ||
						__( 'The email could not be sent.', 'scriptdock' ),
				} )
			)
			.finally( () => setBusy( '' ) );
	};

	const options = [
		...sources.map( ( source ) => ( {
			key: source.key,
			label: source.label,
			sub: sprintf(
				/* translators: %d: number of snippets. */
				_n(
					'%d snippet found on this site',
					'%d snippets found on this site',
					source.count,
					'scriptdock'
				),
				source.count
			),
		} ) ),
		{
			key: 'file',
			label: __( 'A file from another site', 'scriptdock' ),
			sub: __(
				'JSON export from ScriptDock, WPCode or Code Snippets',
				'scriptdock'
			),
		},
		{
			key: 'fresh',
			label: __( 'Start fresh', 'scriptdock' ),
			sub: __( 'Skip importing for now', 'scriptdock' ),
		},
	];

	// The last step's sentence and main button follow the choice.
	let ready = __(
		'Start with a blank snippet or pick one from the library.',
		'scriptdock'
	);
	let primary = {
		label: __( 'Create your first snippet', 'scriptdock' ),
		href: boot.urls.new,
	};
	if ( picked ) {
		ready = sprintf(
			/* translators: 1: number of snippets, 2: plugin name, for example "WPCode". */
			_n(
				'Your %1$d %2$s snippet is ready to review. It comes in switched off, so nothing changes until you turn it on.',
				'Your %1$d %2$s snippets are ready to review. They come in switched off, so nothing changes until you turn them on.',
				picked.count,
				'scriptdock'
			),
			picked.count,
			picked.label
		);
		primary = {
			label: __( 'Review imported snippets', 'scriptdock' ),
			href: addQueryArgs( boot.urls.tools, { preview: picked.key } ),
		};
	} else if ( choice === 'file' ) {
		ready = __(
			'Pick your export file on the Import & Export screen. Everything comes in switched off.',
			'scriptdock'
		);
		primary = {
			label: __( 'Choose a file', 'scriptdock' ),
			href: boot.urls.tools,
		};
	}

	return (
		<div className="sd-onboarding">
			<section
				ref={ card }
				className="sd-onboarding__card"
				aria-labelledby="sd-onboarding-title"
			>
				<div className="sd-onboarding__band" aria-hidden="true" />
				<div className="sd-onboarding__body">
					<span className="sd-onboarding__step">
						{ sprintf(
							/* translators: 1: this step, 2: how many steps there are. */
							__( 'Step %1$d of %2$d', 'scriptdock' ),
							step,
							STEPS
						) }
					</span>

					{ step === 1 && (
						<>
							<h1
								id="sd-onboarding-title"
								tabIndex={ -1 }
								className="sd-onboarding__title"
							>
								{ __( 'Welcome to ScriptDock', 'scriptdock' ) }
							</h1>
							<p className="sd-onboarding__text">
								{ __(
									'Every tracking tag, style tweak and PHP hook on your site lives here. ScriptDock checks code before it goes live and switches off anything that breaks the site.',
									'scriptdock'
								) }
							</p>
							<div className="sd-onboarding__points">
								{ [
									[
										__( 'Snippets', 'scriptdock' ),
										__(
											'Code that runs site-wide or on pages you pick.',
											'scriptdock'
										),
									],
									[
										__( 'Pages', 'scriptdock' ),
										__(
											'Everything that runs on one page, in load order.',
											'scriptdock'
										),
									],
									[
										__( 'Safe mode', 'scriptdock' ),
										__(
											'One switch that stops all snippets at once.',
											'scriptdock'
										),
									],
								].map( ( [ title, text ] ) => (
									<span
										key={ title }
										className="sd-onboarding__point"
									>
										<strong>{ title }</strong>
										{ text }
									</span>
								) ) }
							</div>
						</>
					) }

					{ step === 2 && (
						<>
							<h1
								id="sd-onboarding-title"
								tabIndex={ -1 }
								className="sd-onboarding__title"
							>
								{ __(
									'Save your safe mode link',
									'scriptdock'
								) }
							</h1>
							<p className="sd-onboarding__text">
								{ __(
									'If a snippet ever locks you out of the admin, open this link. It turns on safe mode so you can log in and fix things. Keep it in your password manager.',
									'scriptdock'
								) }
							</p>
							<div className="sd-onboarding__link">
								<span
									className="sd-onboarding__link-text"
									dir="ltr"
								>
									{ boot.safeLink }
								</span>
								<Button size="sm" onClick={ copyLink }>
									{ __( 'Copy link', 'scriptdock' ) }
								</Button>
							</div>
							<button
								type="button"
								className="sd-onboarding__email"
								aria-busy={ busy === 'email' || undefined }
								onClick={ emailLink }
							>
								{ sprintf(
									/* translators: %s: email address. */
									__( 'Email it to me at %s', 'scriptdock' ),
									boot.email
								) }
							</button>
						</>
					) }

					{ step === 3 && (
						<>
							<h1
								id="sd-onboarding-title"
								tabIndex={ -1 }
								className="sd-onboarding__title"
							>
								{ __( 'Bring your snippets', 'scriptdock' ) }
							</h1>
							<p className="sd-onboarding__text">
								{ __(
									'Copy code over from another plugin. It arrives switched off.',
									'scriptdock'
								) }
							</p>
							<div
								className="sd-onboarding__options"
								role="radiogroup"
								aria-label={ __( 'Import from', 'scriptdock' ) }
							>
								{ options.map( ( option ) => (
									<button
										key={ option.key }
										type="button"
										role="radio"
										aria-checked={ choice === option.key }
										className={ cx(
											'sd-onboarding__option',
											choice === option.key &&
												'is-selected'
										) }
										onClick={ () =>
											setChoice( option.key )
										}
									>
										<span
											className="sd-onboarding__ring"
											aria-hidden="true"
										/>
										<span className="sd-onboarding__option-text">
											<span className="sd-onboarding__option-label">
												{ option.label }
											</span>
											<span className="sd-onboarding__option-sub">
												{ option.sub }
											</span>
										</span>
									</button>
								) ) }
							</div>
						</>
					) }

					{ step === 4 && (
						<>
							<h1
								id="sd-onboarding-title"
								tabIndex={ -1 }
								className="sd-onboarding__title"
							>
								{ __( 'You’re ready', 'scriptdock' ) }
							</h1>
							<p className="sd-onboarding__text">{ ready }</p>
						</>
					) }
				</div>

				<div className="sd-onboarding__foot">
					<span className="sd-onboarding__dots" aria-hidden="true">
						{ Array.from( { length: STEPS } ).map( ( _, index ) => (
							<span
								key={ index }
								className={ cx(
									'sd-onboarding__dot',
									index + 1 === step && 'is-here',
									index + 1 < step && 'is-done'
								) }
							/>
						) ) }
					</span>
					{ step < 4 && (
						<Button
							variant="tertiary"
							onClick={ () => leave( boot.urls.overview ) }
						>
							{ __( 'Skip setup', 'scriptdock' ) }
						</Button>
					) }
					{ step === 1 && (
						<Button
							variant="primary"
							onClick={ () => setStep( 2 ) }
						>
							{ __( 'Get started', 'scriptdock' ) }
						</Button>
					) }
					{ step === 2 && (
						<Button
							variant="primary"
							onClick={ () => {
								safeLinkKept();
								setStep( 3 );
							} }
						>
							{ __( 'I’ve saved it', 'scriptdock' ) }
						</Button>
					) }
					{ step === 3 && (
						<Button
							variant="primary"
							onClick={ () => setStep( 4 ) }
						>
							{ __( 'Continue', 'scriptdock' ) }
						</Button>
					) }
					{ step === 4 && (
						<>
							<Button
								onClick={ () => leave( boot.urls.overview ) }
							>
								{ __( 'Go to Overview', 'scriptdock' ) }
							</Button>
							<Button
								variant="primary"
								loading={ busy === 'leaving' }
								loadingLabel={ __(
									'Finishing…',
									'scriptdock'
								) }
								onClick={ () => leave( primary.href ) }
							>
								{ primary.label }
							</Button>
						</>
					) }
				</div>
			</section>
		</div>
	);
}
