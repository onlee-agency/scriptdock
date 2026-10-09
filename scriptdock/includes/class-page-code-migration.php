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
 *
 * Page code also moved to new priorities (see Page_Scripts::HOOKS), so on
 * some pages it now prints before or after code it used to follow or lead.
 * The migration works out which pages, against the snippets and Header &
 * Footer code that run on each, and says so once in a second notice.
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
	 * Where pre-2.0 page code printed: wp_head, wp_body_open and wp_footer
	 * at 12, page JavaScript at wp_footer 21, and before- and after-content
	 * code at the_content 21, outside the snippets' content filter (20).
	 */
	const OLD_PRIORITY = 12;

	/**
	 * Where CSS and JavaScript snippets served as files print in the
	 * footer: WordPress prints footer scripts at wp_footer 20.
	 */
	const FOOTER_FILES = 20;

	/**
	 * Hooks the migration and its notice.
	 */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'maybe_run' ), 25 );
		add_action( 'admin_notices', array( __CLASS__, 'notice' ) );
		add_action( 'admin_post_scriptdock_dismiss_page_migration', array( __CLASS__, 'dismiss' ) );
		add_action( 'admin_notices', array( __CLASS__, 'order_notice' ) );
		add_action( 'admin_post_scriptdock_dismiss_page_order', array( __CLASS__, 'dismiss_order' ) );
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
			$log = self::convert( $post_id, $log, true );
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
		$log      = get_option( self::OPTION );
		$defaults = array(
			'converted'    => array(),
			'split'        => array(),
			'notice'       => true,
			'order'        => array(),
			'order_notice' => false,
		);
		return is_array( $log ) ? $log + $defaults : $defaults;
	}

	/**
	 * Converts one post, if it is in the pre-2.0 shape.
	 *
	 * @param int   $post_id Post ID.
	 * @param array $log     The log.
	 * @param bool  $order   Also note whether its print order changed: only
	 *                       for code that printed on this site before 2.0.
	 * @return array The log.
	 */
	private static function convert( $post_id, array $log, $order = false ) {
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

		$snippet_id = 0;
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

		if ( $order && $trusted ) {
			$change = self::order_change( $post_id, $stored, $converted['data'], $snippet_id );
			if ( $change['moves'] ) {
				$log['order'][ $post_id ] = $change;
				$log['order_notice']      = true;
			}
		}
		return $log;
	}

	/**
	 * How a page's code moved relative to the other code that runs on it:
	 * for each snippet or Header & Footer area it now prints after where it
	 * used to print before, "after", and the other way round, "before".
	 *
	 * Code hooked to the same hook at the same priority runs in the order it
	 * was hooked. Page code was hooked first in 1.x and still is, so a tie
	 * puts page code first both before and after the update.
	 *
	 * @param int   $post_id    Page.
	 * @param array $legacy     The pre-2.0 page code.
	 * @param array $data       The 2.0 page code it became.
	 * @param int   $snippet_id The "before content" snippet made from it,
	 *                          if any; the other notice covers that one.
	 * @return array moves (list of "before"/"after"), snippets and global
	 *               (whether snippets or Header & Footer code are involved).
	 */
	public static function order_change( $post_id, array $legacy, array $data, $snippet_id = 0 ) {
		$change = array(
			'moves'    => array(),
			'snippets' => false,
			'global'   => false,
		);
		$has    = static function ( ...$fields ) use ( $legacy ) {
			foreach ( $fields as $field ) {
				if ( isset( $legacy[ $field ] ) && '' !== trim( (string) $legacy[ $field ] ) ) {
					return true;
				}
			}
			return false;
		};
		$plan   = Page_Plan::build( 'post', $post_id );
		if ( ! $plan ) {
			return $change;
		}
		$old_global = is_array( Global_Scripts::$dropped ) ? Global_Scripts::$dropped : array();
		$position   = isset( $data['position'] ) && 'before' === $data['position'] ? 'before' : 'after';
		$content    = isset( $data['content'] ) && '' !== trim( (string) $data['content'] );
		$safe_skip  = __( 'safe mode is on', 'scriptdock' );
		$new        = Page_Scripts::HOOKS;

		foreach ( $plan['blocks'] as $block ) {
			// Code that does not run here cannot change places with it.
			// Safe mode only pauses code, so that still counts.
			if ( 'skipped' === $block['status'] && $safe_skip !== $block['reason'] ) {
				continue;
			}
			$move = '';
			if ( 'snippet' === $block['kind'] ) {
				$id = (int) substr( $block['key'], strlen( 'snippet-' ) );
				if ( $id === (int) $snippet_id ) {
					continue;
				}
				$priority = (int) $block['priority'];
				$snippet  = Snippet::get( $id );
				$file     = $snippet && isset( $snippet->options['output'] ) && 'file' === $snippet->options['output'] && in_array( $snippet->type, array( 'css', 'js' ), true );
				switch ( $block['section'] ) {
					case 'head':
						// Files print at wp_head 8 and 9, before both.
						$move = ! $file && $has( 'head', 'css' ) && $priority >= self::OLD_PRIORITY && $priority < $new['head'][1] ? 'after' : '';
						break;
					case 'body':
						$move = $has( 'body' ) && $priority >= self::OLD_PRIORITY && $priority < $new['body'][1] ? 'after' : '';
						break;
					case 'footer':
						$printed = $file ? self::FOOTER_FILES : $priority;
						$move    = $has( 'footer' ) && $printed >= self::OLD_PRIORITY && $printed < $new['footer'][1] ? 'after' : '';
						break;
					case 'content':
						// The page's code used to wrap the snippets' and is now
						// wrapped by them.
						if ( $content && $block['side'] === $position ) {
							$move = 'before' === $position ? 'after' : 'before';
						}
						break;
				}
				if ( $move ) {
					$change['snippets'] = true;
				}
			} elseif ( 'global' === $block['kind'] ) {
				$area = $block['section'];
				$old  = isset( $old_global[ $area ] ) ? (int) $old_global[ $area ] : 10;
				if ( 'footer' === $area ) {
					// It printed before page code below 12 (21 for page
					// JavaScript) and now prints last.
					$move = ( $has( 'footer' ) && $old < self::OLD_PRIORITY ) || ( $has( 'js' ) && $old < $new['footer'][1] ) ? 'before' : '';
				} elseif ( 'head' === $area ) {
					// It was hooked after page code, so it followed it from 12
					// up, and now prints first.
					$move = $has( 'head', 'css' ) && $old >= self::OLD_PRIORITY ? 'after' : '';
				} else {
					$move = $has( 'body' ) && $old >= self::OLD_PRIORITY ? 'after' : '';
				}
				if ( $move ) {
					$change['global'] = true;
				}
			}
			if ( $move && ! in_array( $move, $change['moves'], true ) ) {
				$change['moves'][] = $move;
			}
		}
		sort( $change['moves'] );
		return $change;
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

	/**
	 * Says, once, on which pages the page code now prints in a different
	 * order. Shown on ScriptDock screens until dismissed.
	 */
	public static function order_notice() {
		if ( ! Capabilities::can_manage() || ! Admin\Admin::is_plugin_screen() ) {
			return;
		}
		$log = get_option( self::OPTION );
		if ( ! is_array( $log ) || empty( $log['order_notice'] ) || empty( $log['order'] ) ) {
			return;
		}
		$pages = array_filter( array_keys( $log['order'] ), 'get_post' );
		if ( ! $pages ) {
			return;
		}
		$moves    = array();
		$snippets = false;
		$global   = false;
		foreach ( $pages as $post_id ) {
			$moves    = array_merge( $moves, $log['order'][ $post_id ]['moves'] );
			$snippets = $snippets || ! empty( $log['order'][ $post_id ]['snippets'] );
			$global   = $global || ! empty( $log['order'][ $post_id ]['global'] );
		}
		$moves = array_unique( $moves );
		$where = 2 === count( $moves ) ? 'both' : reset( $moves );
		/* translators: %d: number of pages. */
		$count = sprintf( _n( '%d page', '%d pages', count( $pages ), 'scriptdock' ), count( $pages ) );
		if ( $snippets ) {
			$texts = array(
				/* translators: %s: number of pages, for example "3 pages". */
				'after'  => __( 'On %s, it now runs after some snippets.', 'scriptdock' ),
				/* translators: %s: number of pages, for example "3 pages". */
				'before' => __( 'On %s, it now runs before some snippets.', 'scriptdock' ),
				/* translators: %s: number of pages, for example "3 pages". */
				'both'   => __( 'On %s, it now runs before some snippets and after others.', 'scriptdock' ),
			);
		} else {
			$texts = array(
				/* translators: %s: number of pages, for example "3 pages". */
				'after'  => __( 'On %s, it now runs after your Header & Footer code.', 'scriptdock' ),
				/* translators: %s: number of pages, for example "3 pages". */
				'before' => __( 'On %s, it now runs before your Header & Footer code.', 'scriptdock' ),
				/* translators: %s: number of pages, for example "3 pages". */
				'both'   => __( 'On %s, it now runs before some of your Header & Footer code and after the rest.', 'scriptdock' ),
			);
		}
		$dismiss = wp_nonce_url( admin_url( 'admin-post.php?action=scriptdock_dismiss_page_order' ), 'scriptdock_dismiss_page_order' );
		echo '<div class="notice notice-info"><p>';
		esc_html_e( 'Page code now prints at a fixed point in each area.', 'scriptdock' );
		echo ' ' . esc_html( sprintf( $texts[ $where ], $count ) );
		if ( $snippets && $global ) {
			echo ' ' . esc_html__( 'Header & Footer code is affected too.', 'scriptdock' );
		}
		echo ' <a href="' . esc_url( Admin\Pages_Page::url( 'post', (int) reset( $pages ) ) ) . '">' . esc_html__( 'Check Pages to see the new order.', 'scriptdock' ) . '</a>';
		echo ' | <a href="' . esc_url( $dismiss ) . '">' . esc_html__( 'Dismiss', 'scriptdock' ) . '</a></p></div>';
	}

	/**
	 * Hides the order notice for good.
	 */
	public static function dismiss_order() {
		if ( ! Capabilities::can_manage() ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to do that.', 'scriptdock' ), 403 );
		}
		check_admin_referer( 'scriptdock_dismiss_page_order' );
		$log = get_option( self::OPTION );
		if ( is_array( $log ) ) {
			$log['order_notice'] = false;
			update_option( self::OPTION, $log, false );
		}
		wp_safe_redirect( wp_get_referer() ? wp_get_referer() : admin_url() );
		exit;
	}
}
