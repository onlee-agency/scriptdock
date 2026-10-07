/**
 * Mounts the Pages screen.
 */
import { createRoot } from '@wordpress/element';
import { ErrorBoundary, ToastProvider } from '../components';
import App from './app';

const root = document.getElementById( 'sd-pages' );
if ( root && window.sdPages ) {
	createRoot( root ).render(
		<ErrorBoundary label="Pages">
			<ToastProvider>
				<App boot={ window.sdPages } />
			</ToastProvider>
		</ErrorBoundary>
	);
}
