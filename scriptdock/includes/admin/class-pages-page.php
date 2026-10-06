<?php
/**
 * The Pages screen (S22): code that runs on each page, post and product.
 *
 * @package ScriptDock
 */

namespace ScriptDock\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * Prints the root the Pages app mounts on.
 *
 * Until the app is built (2.0.0 build step 4) the screen holds its place in
 * the menu and the top bar with a short note.
 */
final class Pages_Page {

	/**
	 * Page slug.
	 */
	const SLUG = 'scriptdock-pages';

	/**
	 * Hooks the screen.
	 */
	public static function init() {
		add_action( 'scriptdock_admin_assets', array( __CLASS__, 'assets' ) );
	}

	/**
	 * Prints the screen.
	 */
	public static function render() {
		?>
		<div class="wrap sd-wrap">
			<hr class="wp-header-end">
			<div id="sd-pages" class="sd-app sd-pages-screen">
				<div class="sd-empty">
					<div class="sd-empty__body">
						<h1 class="sd-empty__title"><?php esc_html_e( 'Pages', 'scriptdock' ); ?></h1>
						<p class="sd-empty__text"><?php esc_html_e( 'This screen is still being built.', 'scriptdock' ); ?></p>
					</div>
				</div>
			</div>
		</div>
		<?php
	}

	/**
	 * Loads the design system on this screen.
	 */
	public static function assets() {
		if ( Admin::is_screen( self::SLUG ) ) {
			Shell::register();
			wp_enqueue_style( 'scriptdock-ui' );
		}
	}
}
