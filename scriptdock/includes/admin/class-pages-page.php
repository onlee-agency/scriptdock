<?php
/**
 * The Pages screen (S22): code that runs on each page, post and product.
 *
 * @package ScriptDock
 */

namespace ScriptDock\Admin;

use ScriptDock\Rest\Rest;
use ScriptDock\Snippets;

defined( 'ABSPATH' ) || exit;

/**
 * Prints the root the Pages app mounts on, with the first list and plan
 * inlined so the screen draws without waiting for a request.
 */
final class Pages_Page {

	/**
	 * Page slug.
	 */
	const SLUG = 'scriptdock-pages';

	/**
	 * The screen's address, optionally with one page, post, product or term
	 * selected: `item=post-12` or `item=term-5`.
	 *
	 * @param string $kind post or term; '' for none.
	 * @param int    $id   Its ID.
	 * @return string
	 */
	public static function url( $kind = '', $id = 0 ) {
		$args = array( 'page' => self::SLUG );
		if ( in_array( $kind, array( 'post', 'term' ), true ) && $id ) {
			$args['item'] = $kind . '-' . (int) $id;
		}
		return add_query_arg( $args, admin_url( 'admin.php' ) );
	}

	/**
	 * Pages with the home page open, when the home page is a page.
	 *
	 * @return string
	 */
	public static function home_url() {
		$home = 'page' === get_option( 'show_on_front' ) ? (int) get_option( 'page_on_front' ) : 0;
		return $home ? self::url( 'post', $home ) : self::url();
	}

	/**
	 * The item the address asks for.
	 *
	 * @return array|null kind, id and title, or null.
	 */
	public static function requested_item() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only reads which item to select.
		$item = isset( $_GET['item'] ) ? sanitize_key( wp_unslash( $_GET['item'] ) ) : '';
		if ( ! preg_match( '/^(post|term)-(\d+)$/', $item, $match ) ) {
			return null;
		}
		$id = (int) $match[2];
		if ( 'term' === $match[1] ) {
			$term = get_term( $id );
			return $term instanceof \WP_Term ? array( 'kind' => 'term', 'id' => $id, 'title' => $term->name ) : null;
		}
		$post = get_post( $id );
		return $post ? array( 'kind' => 'post', 'id' => $id, 'title' => get_the_title( $post ) ) : null;
	}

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
			<div id="sd-pages" class="sd-app sd-pages-screen">
				<noscript>
					<p><?php esc_html_e( 'The Pages screen needs JavaScript. Turn it on in your browser to see the code on each page.', 'scriptdock' ); ?></p>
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
		$asset_file = SCRIPTDOCK_DIR . 'build/pages.asset.php';
		if ( ! file_exists( $asset_file ) ) {
			return;
		}
		$asset = include $asset_file;

		// Also loads the linters (HTMLHint, CSSLint, JSHint) the screen checks
		// code with. False when the viewer turned syntax highlighting off.
		$editors = Admin::code_editor_settings( array( 'html', 'css', 'js' ) );

		Shell::register();
		wp_enqueue_style( 'scriptdock-pages', SCRIPTDOCK_URL . 'assets/css/app/pages.css', array( 'scriptdock-ui' ), Admin::asset_version( 'css/app/pages.css' ) );
		wp_enqueue_script( 'scriptdock-pages', SCRIPTDOCK_URL . 'build/pages.js', $asset['dependencies'], $asset['version'], true );
		wp_set_script_translations( 'scriptdock-pages', 'scriptdock', SCRIPTDOCK_DIR . 'languages' );
		wp_add_inline_script( 'scriptdock-pages', 'window.sdPages = ' . wp_json_encode( self::bootstrap( $editors ), Admin::JSON_IN_SCRIPT ) . ';', 'before' );
	}

	/**
	 * What the app needs before its first request: the list for the first
	 * tab and the plan for the page that opens.
	 *
	 * @param array|false $editors Code editor settings per type.
	 * @return array
	 */
	private static function bootstrap( $editors ) {
		$item = self::requested_item();
		$tab  = 'page';
		if ( $item && 'term' === $item['kind'] ) {
			$tab = 'terms';
		} elseif ( $item ) {
			$tab = get_post_type( $item['id'] );
		}
		$list = self::rest( 'GET', '/pages', array( 'tab' => $tab ) );

		// Without a page asked for, open the first one that has code.
		if ( ! $item && $list && $list['items'] ) {
			$first = $list['items'][0];
			foreach ( $list['items'] as $candidate ) {
				if ( $candidate['page'] || $candidate['snippets'] ) {
					$first = $candidate;
					break;
				}
			}
			$item = array(
				'kind' => $first['kind'],
				'id'   => $first['id'],
			);
		}
		$plan = $item ? self::rest( 'GET', '/pages/' . $item['kind'] . '/' . (int) $item['id'] ) : null;

		return array(
			'list'        => $list,
			'plan'        => $plan,
			'lint'        => $editors ? array(
				'html' => isset( $editors['html']['htmlhint'] ) ? $editors['html']['htmlhint'] : null,
				'css'  => isset( $editors['css']['csslint'] ) ? $editors['css']['csslint'] : null,
				'js'   => isset( $editors['js']['jshint'] ) ? $editors['js']['jshint'] : null,
			) : null,
			'canEditCode' => current_user_can( 'unfiltered_html' ),
			'urls'        => array(
				'pages'  => self::url(),
				'global' => admin_url( 'admin.php?page=' . Global_Page::SLUG ),
				'list'   => Snippets::list_url(),
			),
		);
	}

	/**
	 * A REST answer from inside the page, or null on an error.
	 *
	 * @param string $method Method.
	 * @param string $route  Route under the namespace.
	 * @param array  $params Query parameters.
	 * @return array|null
	 */
	private static function rest( $method, $route, array $params = array() ) {
		$request = new \WP_REST_Request( $method, '/' . Rest::ROUTE_NAMESPACE . $route );
		$request->set_query_params( $params );
		$response = rest_do_request( $request );
		return $response->is_error() ? null : $response->get_data();
	}
}
