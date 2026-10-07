/**
 * The addon modules: extra targeting tabs in the editor, each off until it
 * is switched on in Addon Modules. The editor and that screen list them
 * from here, in this order.
 */
import { __ } from '@wordpress/i18n';

/**
 * @return {Array} key, label and description.
 */
export function moduleList() {
	return [
		{
			key: 'audience',
			label: __( 'Audience', 'scriptdock' ),
			description: __(
				'Show code only to logged-in or logged-out visitors.',
				'scriptdock'
			),
		},
		{
			key: 'devices',
			label: __( 'Devices', 'scriptdock' ),
			description: __(
				'Run code only on desktop, or on mobile and tablet.',
				'scriptdock'
			),
		},
		{
			key: 'schedule',
			label: __( 'Schedule', 'scriptdock' ),
			description: __(
				'Run code on certain days of the week.',
				'scriptdock'
			),
		},
		{
			key: 'url',
			label: __( 'URL rules', 'scriptdock' ),
			description: __(
				'Also match pages by URL, including ones outside WordPress.',
				'scriptdock'
			),
		},
	];
}
