/**
 * Mounts the Addon Modules screen.
 */
import { createRoot } from '@wordpress/element';
import { ErrorBoundary, ToastProvider } from '../components';
import App from './app';

const root = document.getElementById( 'sd-modules' );
if ( root && window.sdModules ) {
	createRoot( root ).render(
		<ErrorBoundary label="Addon Modules">
			<ToastProvider>
				<App boot={ window.sdModules } />
			</ToastProvider>
		</ErrorBoundary>
	);
}
