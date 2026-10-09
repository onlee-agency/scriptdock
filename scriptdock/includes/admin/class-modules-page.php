<?php
/**
 * The Addon Modules screen (S23): extra targeting options, each off until
 * it is switched on.
 *
 * @package ScriptDock
 */

namespace ScriptDock\Admin;

use ScriptDock\Module_Rules;
use ScriptDock\Post_Type;
use ScriptDock\Settings;
use ScriptDock\Snippet;
use ScriptDock\Snippets;

defined( 'ABSPATH' ) || exit;

/**
 * Prints the root the app mounts on, with which modules are on inlined so
 * the screen draws without waiting for a request.
 */
final class Modules_Page {

	/**
	 * Page slug.
	 */
	const SLUG = 'scriptdock-modules';

	/**
	 * Script and style handle.
	 */
	const HANDLE = 'scriptdock-modules';

	/**
	 * Hooks the screen.
	 */
	public static function init() {
		add_action( 'scriptdock_admin_assets', array( __CLASS__, 'assets' ) );
	}

	/**
	 * Prints the mount point.
	 */
	public static function render() {
		?>
		<div class="wrap sd-wrap">
			<hr class="wp-header-end">
			<div id="sd-modules" class="sd-app sd-modules-screen">
				<noscript>
					<p><?php esc_html_e( 'This screen needs JavaScript. Turn it on in your browser to switch modules on or off.', 'scriptdock' ); ?></p>
				</noscript>
			</div>
		</div>
		<?php
	}

	/**
	 * Enqueues the app on this screen.
	 */
	public static function assets() {
		if ( ! Admin::is_screen( self::SLUG ) ) {
			return;
		}
		$asset_file = SCRIPTDOCK_DIR . 'build/modules.asset.php';
		if ( ! file_exists( $asset_file ) ) {
			return;
		}
		$asset = include $asset_file;

		wp_enqueue_style( self::HANDLE, SCRIPTDOCK_URL . 'assets/css/app/modules.css', array( 'scriptdock-ui' ), Admin::asset_version( 'css/app/modules.css' ) );
		wp_enqueue_script( self::HANDLE, SCRIPTDOCK_URL . 'build/modules.js', $asset['dependencies'], $asset['version'], true );
		wp_set_script_translations( self::HANDLE, 'scriptdock', SCRIPTDOCK_DIR . 'languages' );
		wp_add_inline_script( self::HANDLE, 'window.sdModules = ' . wp_json_encode( self::bootstrap(), Admin::JSON_IN_SCRIPT ) . ';', 'before' );
	}

	/**
	 * What the app needs before its first request.
	 *
	 * @return array
	 */
	private static function bootstrap() {
		return array(
			'modules' => Settings::modules(),
			// Snippets carrying each module's rules, which keep running when
			// the module is off.
			'inUse'   => Module_Rules::counts(),
			'urls'    => array(
				'tryIt'    => self::try_it_url(),
				'snippets' => Snippets::list_url(),
			),
		);
	}

	/**
	 * "Open a snippet to see the tabs": the snippet changed last, leaving
	 * out PHP so the example is code that prints on the page, or a new one
	 * when there is none.
	 *
	 * @return string
	 */
	private static function try_it_url() {
		$ids = get_posts(
			array(
				'post_type'      => Post_Type::NAME,
				'post_status'    => array( 'publish', 'draft' ),
				'orderby'        => 'modified',
				'order'          => 'DESC',
				'posts_per_page' => 20,
				'fields'         => 'ids',
			)
		);
		foreach ( $ids as $id ) {
			if ( 'php' !== Snippet::from_post( get_post( $id ) )->type ) {
				return Snippets::edit_url( $id );
			}
		}
		return Snippets::edit_url();
	}
}
