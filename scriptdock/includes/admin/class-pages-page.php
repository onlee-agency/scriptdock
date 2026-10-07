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
	 * Prints the screen.
	 */
	public static function render() {
		$item = self::requested_item();
		?>
		<div class="wrap sd-wrap">
			<hr class="wp-header-end">
			<div id="sd-pages" class="sd-app sd-pages-screen">
				<div class="sd-empty">
					<div class="sd-empty__body">
						<h1 class="sd-empty__title"><?php esc_html_e( 'Pages', 'scriptdock' ); ?></h1>
						<p class="sd-empty__text"><?php esc_html_e( 'This screen is still being built.', 'scriptdock' ); ?></p>
						<?php if ( $item ) : ?>
							<p class="sd-empty__text" data-selected-item="<?php echo esc_attr( $item['kind'] . '-' . $item['id'] ); ?>">
								<?php
								/* translators: %s: page, post, product or category title. */
								echo esc_html( sprintf( __( 'Selected: %s', 'scriptdock' ), $item['title'] ) );
								?>
							</p>
						<?php endif; ?>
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
