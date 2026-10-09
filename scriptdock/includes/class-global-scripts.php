<?php
/**
 * Site-wide header, body and footer code.
 *
 * @package ScriptDock
 */

namespace ScriptDock;

defined( 'ABSPATH' ) || exit;

/**
 * The quick "Header & Footer" screen: three boxes of code printed on every
 * front-end page. Signed like snippets.
 *
 * The order is fixed: first in the head and after the opening body tag,
 * last in the footer. It is hooked as the plugin loads, before snippets
 * are, so at the same priority it still comes first. Before 2.0 each area
 * had its own priority; those values are dropped.
 */
final class Global_Scripts {

	/**
	 * Option name.
	 */
	const OPTION = 'scriptdock_global';

	/**
	 * Code areas.
	 */
	const AREAS = array( 'head', 'body', 'footer' );

	/**
	 * Option listing the areas whose pre-2.0 custom order was dropped, while
	 * the notice about it still shows.
	 */
	const ORDER_NOTICE = 'scriptdock_global_order_notice';

	/**
	 * Option keeping the code from before the last import replaced it, so
	 * it can be restored. It stays until it is restored or dismissed.
	 */
	const REVISIONS = 'scriptdock_global_revisions';

	/**
	 * How many earlier versions are kept: the one before the last import.
	 */
	const REVISIONS_KEPT = 1;

	/**
	 * The pre-2.0 priorities dropped during this request, by area, so the
	 * page code migration that runs later in the same request can tell
	 * whose order changed. Null when nothing was dropped.
	 *
	 * @var array|null
	 */
	public static $dropped = null;

	/**
	 * Where each area prints: hook and priority. The footer prints last.
	 */
	const HOOKS = array(
		'head'   => array( 'wp_head', 1 ),
		'body'   => array( 'wp_body_open', 1 ),
		'footer' => array( 'wp_footer', PHP_INT_MAX ),
	);

	/**
	 * Hooks output.
	 */
	public static function init() {
		foreach ( self::HOOKS as $area => $hook ) {
			add_action( $hook[0], array( __CLASS__, 'print_' . $area ), $hook[1] );
		}
		add_action( 'init', array( __CLASS__, 'drop_priorities' ) );
		add_action( 'admin_notices', array( __CLASS__, 'order_notice' ) );
		add_action( 'admin_post_scriptdock_dismiss_global_order', array( __CLASS__, 'dismiss_order_notice' ) );
	}

	/**
	 * The hook line the screens show: "wp_head · 1", "wp_footer · last".
	 *
	 * @param string $area head, body or footer.
	 * @return string
	 */
	public static function hook_label( $area ) {
		list( $hook, $priority ) = self::HOOKS[ $area ];
		return $hook . ' · ' . ( PHP_INT_MAX === $priority ? _x( 'last', 'hook priority: runs after everything else', 'scriptdock' ) : $priority );
	}

	/**
	 * Takes the pre-2.0 per-area priorities out of the stored option, once.
	 * The code itself is untouched, so its signature still holds.
	 *
	 * Areas that had code and a priority other than the old default of 10
	 * are noted first, so a one-time notice can say whose order changed.
	 */
	public static function drop_priorities() {
		$stored = get_option( self::OPTION );
		if ( ! is_array( $stored ) || ! array_key_exists( 'head_priority', $stored ) ) {
			return;
		}
		$custom        = array();
		self::$dropped = array();
		foreach ( self::AREAS as $area ) {
			$key                    = $area . '_priority';
			self::$dropped[ $area ] = isset( $stored[ $key ] ) ? (int) $stored[ $key ] : 10;
			if ( isset( $stored[ $key ] ) && 10 !== (int) $stored[ $key ] && isset( $stored[ $area ] ) && '' !== trim( (string) $stored[ $area ] ) ) {
				$custom[] = $area;
			}
		}
		if ( $custom ) {
			update_option( self::ORDER_NOTICE, $custom, false );
		}
		unset( $stored['head_priority'], $stored['body_priority'], $stored['footer_priority'] );
		update_option( self::OPTION, $stored, true );
	}

	/**
	 * Tells, once, that the custom order of some areas no longer applies.
	 * Shown on ScriptDock screens until dismissed.
	 */
	public static function order_notice() {
		$areas = get_option( self::ORDER_NOTICE );
		if ( ! is_array( $areas ) || ! $areas || ! Capabilities::can_manage() || ! Admin\Admin::is_plugin_screen() ) {
			return;
		}
		$names = array(
			'head'   => __( 'Header', 'scriptdock' ),
			'body'   => __( 'Body opening', 'scriptdock' ),
			'footer' => __( 'Footer', 'scriptdock' ),
		);
		$names = array_values( array_intersect_key( $names, array_flip( $areas ) ) );
		if ( ! $names ) {
			return;
		}
		$dismiss = wp_nonce_url( admin_url( 'admin-post.php?action=scriptdock_dismiss_global_order' ), 'scriptdock_dismiss_global_order' );
		echo '<div class="notice notice-info"><p>';
		esc_html_e( 'Header & Footer code now prints first in the head and last in the footer.', 'scriptdock' );
		echo ' ';
		/* translators: %l: area names, for example "Header and Footer". */
		echo esc_html( wp_sprintf( __( 'Your custom order for %l no longer applies.', 'scriptdock' ), $names ) );
		echo ' <a href="' . esc_url( Admin\Pages_Page::home_url() ) . '">' . esc_html__( 'Check Pages to see the new order.', 'scriptdock' ) . '</a>';
		echo ' | <a href="' . esc_url( $dismiss ) . '">' . esc_html__( 'Dismiss', 'scriptdock' ) . '</a></p></div>';
	}

	/**
	 * Hides the order notice for good.
	 */
	public static function dismiss_order_notice() {
		if ( ! Capabilities::can_manage() ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to do that.', 'scriptdock' ), 403 );
		}
		check_admin_referer( 'scriptdock_dismiss_global_order' );
		delete_option( self::ORDER_NOTICE );
		wp_safe_redirect( wp_get_referer() ? wp_get_referer() : admin_url() );
		exit;
	}

	/**
	 * Stored data merged with defaults.
	 *
	 * @return array
	 */
	public static function get() {
		$stored = get_option( self::OPTION, array() );
		return wp_parse_args(
			is_array( $stored ) ? $stored : array(),
			array(
				'head'   => '',
				'body'   => '',
				'footer' => '',
				'sig'    => '',
			)
		);
	}

	/**
	 * Saves and signs the code.
	 *
	 * @param array $input Unslashed input.
	 */
	public static function save( array $input ) {
		$data = self::get();
		unset( $data['head_priority'], $data['body_priority'], $data['footer_priority'] );
		foreach ( self::AREAS as $area ) {
			$data[ $area ] = isset( $input[ $area ] ) ? str_replace( "\r\n", "\n", (string) $input[ $area ] ) : '';
		}
		$data['sig'] = Signer::sign( self::payload( $data ) );
		update_option( self::OPTION, $data, true );
	}

	/**
	 * Keeps the code as it is now, before something replaces it.
	 *
	 * @param string $reason Why it is being replaced: "import".
	 */
	public static function keep_revision( $reason ) {
		$data = self::get();
		$user      = wp_get_current_user();
		$revisions = self::revisions();
		array_unshift(
			$revisions,
			array(
				'time'   => time(),
				'by'     => $user && $user->exists() ? $user->display_name : '',
				'reason' => sanitize_key( $reason ),
				'head'   => (string) $data['head'],
				'body'   => (string) $data['body'],
				'footer' => (string) $data['footer'],
			)
		);
		update_option( self::REVISIONS, array_slice( $revisions, 0, self::REVISIONS_KEPT ), false );
	}

	/**
	 * Earlier versions, newest first.
	 *
	 * @return array
	 */
	public static function revisions() {
		$revisions = get_option( self::REVISIONS, array() );
		return is_array( $revisions ) ? array_values( $revisions ) : array();
	}

	/**
	 * Puts an earlier version back and approves it, keeping the code it
	 * replaces as a version too.
	 *
	 * @param int $index Version, 0 for the newest.
	 * @return bool Whether there was one to restore.
	 */
	public static function restore_revision( $index ) {
		$revisions = self::revisions();
		if ( ! isset( $revisions[ $index ] ) ) {
			return false;
		}
		$restore = $revisions[ $index ];
		unset( $revisions[ $index ] );
		update_option( self::REVISIONS, array_values( $revisions ), false );
		self::save(
			array(
				'head'   => $restore['head'],
				'body'   => $restore['body'],
				'footer' => $restore['footer'],
			)
		);
		return true;
	}

	/**
	 * Keeps the code as it is and lets the earlier version go.
	 *
	 * @param int $index Version, 0 for the newest.
	 */
	public static function dismiss_revision( $index ) {
		$revisions = self::revisions();
		unset( $revisions[ $index ] );
		update_option( self::REVISIONS, array_values( $revisions ), false );
	}

	/**
	 * Data covered by the signature.
	 *
	 * @param array $data Data.
	 * @return string
	 */
	private static function payload( array $data ) {
		return wp_json_encode( array( 'global-v1', (string) $data['head'], (string) $data['body'], (string) $data['footer'] ) );
	}

	/**
	 * Whether the stored code matches its signature.
	 *
	 * @param array|null $data Data, or null to load it.
	 * @return bool
	 */
	public static function is_trusted( $data = null ) {
		$data = null === $data ? self::get() : $data;
		if ( '' === trim( $data['head'] . $data['body'] . $data['footer'] ) ) {
			return true;
		}
		return Signer::verify( self::payload( $data ), $data['sig'] );
	}

	/**
	 * Prints an area's code, when it may run here.
	 *
	 * @param string $area head, body or footer.
	 */
	private static function print_area( $area ) {
		if ( is_admin() || Safe_Mode::is_active() || Page_Scripts::globals_disabled_here() ) {
			return;
		}
		$data = self::get();
		if ( '' === trim( (string) $data[ $area ] ) || ! self::is_trusted( $data ) ) {
			return;
		}
		echo Smart_Tags::replace( $data[ $area ], 'html' ) . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Unfiltered code written by an administrator.
	}

	/**
	 * Prints the head code.
	 */
	public static function print_head() {
		self::print_area( 'head' );
	}

	/**
	 * Prints the body-opening code.
	 */
	public static function print_body() {
		self::print_area( 'body' );
	}

	/**
	 * Prints the footer code.
	 */
	public static function print_footer() {
		self::print_area( 'footer' );
	}
}
