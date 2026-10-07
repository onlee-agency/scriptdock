<?php
/**
 * Moves page code from the seven pre-2.0 slots to the four 2.0 slots.
 *
 * @package ScriptDock
 */

namespace ScriptDock;

defined( 'ABSPATH' ) || exit;

/**
 * Runs once, on the first request after the update, and is safe to run
 * again: a page already in the new shape is left alone.
 *
 * For each page it keeps the old meta as a backup, then converts it the way
 * Page_Scripts::from_legacy() describes. A page that used both "before
 * content" and "after content" keeps the after code in its Content slot;
 * the before code becomes a snippet that runs only on that page, named
 * "<Page title> · before content", switched on when the page code was
 * approved. Those pages are listed once in a notice.
 */
final class Page_Code_Migration {

	/**
	 * Option holding the log: time, converted (post IDs), split (post and
	 * snippet IDs) and notice (whether the notice still shows).
	 */
	const OPTION = 'scriptdock_page_code_v2';

	/**
	 * Post meta keeping the pre-2.0 data.
	 */
	const BACKUP = '_scriptdock_page_v1';

	/**
	 * Hooks the migration and its notice.
	 */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'maybe_run' ), 25 );
		add_action( 'admin_notices', array( __CLASS__, 'notice' ) );
		add_action( 'admin_post_scriptdock_dismiss_page_migration', array( __CLASS__, 'dismiss' ) );
	}

	/**
	 * Runs the migration unless it has run on this site.
	 */
	public static function maybe_run() {
		if ( false === get_option( self::OPTION ) ) {
			self::run();
		}
	}

	/**
	 * Converts every page still in the pre-2.0 shape.
	 *
	 * @return array The log.
	 */
	public static function run() {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- A one-time scan of one meta key.
		$ids = array_map( 'intval', $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT post_id FROM {$wpdb->postmeta} WHERE meta_key = %s", Page_Scripts::META ) ) );

		$log = self::log();
		foreach ( $ids as $post_id ) {
			$log = self::convert( $post_id, $log );
		}
		$log['time'] = time();
		update_option( self::OPTION, $log, false );
		if ( $log['split'] ) {
			Compiler::rebuild();
		}
		return $log;
	}

	/**
	 * Converts one post written in the pre-2.0 shape after the migration
	 * ran, such as by an import, and adds it to the log.
	 *
	 * @param int $post_id Post ID.
	 */
	public static function migrate_post( $post_id ) {
		$log = self::convert( (int) $post_id, self::log() );
		update_option( self::OPTION, $log, false );
		if ( $log['split'] ) {
			Compiler::mark_dirty();
		}
	}

	/**
	 * The log so far.
	 *
	 * @return array
	 */
	private static function log() {
		$log = get_option( self::OPTION );
		return is_array( $log ) ? $log + array(
			'converted' => array(),
			'split'     => array(),
			'notice'    => true,
		) : array(
			'converted' => array(),
			'split'     => array(),
			'notice'    => true,
		);
	}

	/**
	 * Converts one post, if it is in the pre-2.0 shape.
	 *
	 * @param int   $post_id Post ID.
	 * @param array $log     The log.
	 * @return array The log.
	 */
	private static function convert( $post_id, array $log ) {
		$stored = Page_Scripts::stored( 'post', $post_id );
		if ( ! Page_Scripts::is_legacy( $stored ) ) {
			return $log;
		}
		if ( '' === get_post_meta( $post_id, self::BACKUP, true ) ) {
			add_post_meta( $post_id, self::BACKUP, wp_slash( $stored ), true );
		}

		// Approved code stays approved; code that was waiting for review
		// keeps waiting.
		$sig      = isset( $stored['sig'] ) ? (string) $stored['sig'] : '';
		$has_code = false;
		foreach ( Page_Scripts::LEGACY_FIELDS as $field ) {
			if ( isset( $stored[ $field ] ) && '' !== trim( (string) $stored[ $field ] ) ) {
				$has_code = true;
			}
		}
		$trusted   = ! $has_code || Signer::verify( Page_Scripts::legacy_payload( $post_id, $stored ), $sig );
		$converted = Page_Scripts::from_legacy( $stored );

		$input = $converted['data'];
		foreach ( array( 'disable', 'disable_all' ) as $key ) {
			if ( isset( $stored[ $key ] ) ) {
				$input[ $key ] = $stored[ $key ];
			}
		}
		$input['v'] = 2;
		Page_Scripts::save( $post_id, $input, $trusted );
		$log['converted'][] = $post_id;
		$log['converted']   = array_values( array_unique( $log['converted'] ) );

		if ( '' !== trim( $converted['before'] ) ) {
			$snippet_id = self::before_snippet( $post_id, $converted['before'], $trusted );
			if ( $snippet_id ) {
				$log['split'][] = array(
					'post'    => $post_id,
					'snippet' => $snippet_id,
				);
				$log['notice']  = true;
			}
		}
		return $log;
	}

	/**
	 * Makes the page-only snippet that holds a page's old "before content"
	 * code.
	 *
	 * @param int    $post_id Page.
	 * @param string $code    The before-content code.
	 * @param bool   $trusted Whether the page code was approved.
	 * @return int Snippet ID, or 0.
	 */
	private static function before_snippet( $post_id, $code, $trusted ) {
		$title   = get_the_title( $post_id );
		$snippet = new Snippet();
		$snippet->fill(
			array(
				/* translators: %s: page title. */
				'title'       => sprintf( __( '%s · before content', 'scriptdock' ), '' !== $title ? $title : '#' . $post_id ),
				'description' => __( 'Moved from this page’s “Before content” code when ScriptDock 2.0 combined the page code slots.', 'scriptdock' ),
				'type'        => 'html',
				'location'    => 'before_content',
				'code'        => $code,
				'conditions'  => array(
					'enabled' => true,
					'action'  => 'show',
					'groups'  => array(
						array(
							array(
								'rule'     => 'post',
								'operator' => 'is',
								'value'    => array( (string) $post_id ),
							),
						),
					),
				),
				'active'      => $trusted,
			)
		);
		$result = $snippet->save( $trusted );
		return is_wp_error( $result ) ? 0 : (int) $snippet->id;
	}

	/**
	 * Lists, once, the pages whose before-content code became a snippet.
	 */
	public static function notice() {
		if ( ! Capabilities::can_manage() ) {
			return;
		}
		$log = get_option( self::OPTION );
		if ( ! is_array( $log ) || empty( $log['notice'] ) || empty( $log['split'] ) ) {
			return;
		}
		// Pages or snippets deleted since are left out.
		$log['split'] = array_filter(
			$log['split'],
			static function ( $entry ) {
				return get_post( (int) $entry['post'] ) && get_post( (int) $entry['snippet'] );
			}
		);
		if ( ! $log['split'] ) {
			return;
		}
		$dismiss = wp_nonce_url( admin_url( 'admin-post.php?action=scriptdock_dismiss_page_migration' ), 'scriptdock_dismiss_page_migration' );
		echo '<div class="notice notice-info"><p><strong>' . esc_html__( 'ScriptDock 2.0 combined the page code slots.', 'scriptdock' ) . '</strong> ';
		esc_html_e( 'Each page now has one Content slot, before or after the content. These pages used both, so their after-content code stayed and their before-content code moved to a snippet that runs only on that page:', 'scriptdock' );
		echo '</p><ul class="ul-disc">';
		foreach ( $log['split'] as $entry ) {
			$title = get_the_title( (int) $entry['post'] );
			printf(
				'<li><a href="%1$s">%2$s</a> · <a href="%3$s">%4$s</a></li>',
				esc_url( Admin\Pages_Page::url( 'post', (int) $entry['post'] ) ),
				esc_html( '' !== $title ? $title : '#' . (int) $entry['post'] ),
				esc_url( Snippets::edit_url( (int) $entry['snippet'] ) ),
				esc_html__( 'Open the snippet', 'scriptdock' )
			);
		}
		echo '</ul><p><a href="' . esc_url( $dismiss ) . '">' . esc_html__( 'Dismiss', 'scriptdock' ) . '</a></p></div>';
	}

	/**
	 * Hides the notice for good.
	 */
	public static function dismiss() {
		if ( ! Capabilities::can_manage() ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to do that.', 'scriptdock' ), 403 );
		}
		check_admin_referer( 'scriptdock_dismiss_page_migration' );
		$log = get_option( self::OPTION );
		if ( is_array( $log ) ) {
			$log['notice'] = false;
			update_option( self::OPTION, $log, false );
		}
		wp_safe_redirect( wp_get_referer() ? wp_get_referer() : admin_url() );
		exit;
	}
}
