/**
 * What ScriptDock adds to the block editor: the sidebar with this page's run
 * order and the page code box under the content (S08), and the Snippet
 * block (S16).
 */
import { createRoot } from '@wordpress/element';
import { registerPlugin } from '@wordpress/plugins';
import { PluginSidebar, PluginSidebarMoreMenuItem } from '@wordpress/edit-post';
import { __ } from '@wordpress/i18n';
import domReady from '@wordpress/dom-ready';
import { ErrorBoundary } from '../components';
import Sidebar from './sidebar';
import PageCodeBox from './box';
import registerSnippetBlock from './snippet-block';

/**
 * ScriptDock's gradient dot: the header button and the menu item.
 *
 * @return {Element} The dot.
 */
function Dot() {
	return <span className="sd-sidebar-dot" aria-hidden="true" />;
}

const boot = window.sdBlockEditor || {};

registerSnippetBlock();

if ( boot.page ) {
	registerPlugin( 'scriptdock-page-code', {
		icon: <Dot />,
		render: () => (
			<>
				<PluginSidebarMoreMenuItem
					target="scriptdock-page-code"
					icon={ <Dot /> }
				>
					{ __( 'ScriptDock', 'scriptdock' ) }
				</PluginSidebarMoreMenuItem>
				<PluginSidebar
					name="scriptdock-page-code"
					title={ __( 'ScriptDock', 'scriptdock' ) }
					className="sd-sidebar"
					icon={ <Dot /> }
				>
					<Sidebar boot={ boot.page } />
				</PluginSidebar>
			</>
		),
	} );

	// The box under the content is a meta box WordPress draws; the code
	// editor goes inside it.
	domReady( () => {
		const mount = document.getElementById( 'sd-page-code-box' );
		if ( mount ) {
			createRoot( mount ).render(
				<ErrorBoundary label="Page code">
					<PageCodeBox boot={ boot.page } />
				</ErrorBoundary>
			);
		}
	} );
}
