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
	 */
	public static function drop_priorities() {
		$stored = get_option( self::OPTION );
		if ( ! is_array( $stored ) || ! array_key_exists( 'head_priority', $stored ) ) {
			return;
		}
		unset( $stored['head_priority'], $stored['body_priority'], $stored['footer_priority'] );
		update_option( self::OPTION, $stored, true );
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
