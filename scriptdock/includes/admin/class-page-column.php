<?php
/**
 * The Code column and the Page code row action on WordPress's own lists of
 * pages, posts and products (S24).
 *
 * @package ScriptDock
 */

namespace ScriptDock\Admin;

use ScriptDock\Capabilities;
use ScriptDock\Page_Scripts;
use ScriptDock\Snippets;
use ScriptDock\Targeting_Summary;

defined( 'ABSPATH' ) || exit;

/**
 * Each row says what ScriptDock adds to it ("1 page code · 2 snippets"), and
 * "Page code" under the title edits that page's code in a modal, without
 * leaving the list.
 */
final class Page_Column {

	/**
	 * Script and style handle.
	 */
	const HANDLE = 'scriptdock-wp-list';

	/**
	 * Snippets picked to run on each post, worked out once per request.
	 *
	 * @var array<int, int>|null
	 */
	private static $picked = null;

	/**
	 * Hooks the columns for every content type that has page code.
	 */
	public static function init() {
		add_action( 'admin_init', array( __CLASS__, 'hook_lists' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
	}

	/**
	 * Adds the column and the row action to each list.
	 */
	public static function hook_lists() {
		if ( ! Capabilities::can_manage() ) {
			return;
		}
		foreach ( Page_Scripts::post_types() as $post_type ) {
			add_filter( "manage_{$post_type}_posts_columns", array( __CLASS__, 'columns' ) );
			add_action( "manage_{$post_type}_posts_custom_column", array( __CLASS__, 'cell' ), 10, 2 );
		}
		add_filter( 'page_row_actions', array( __CLASS__, 'row_actions' ), 10, 2 );
		add_filter( 'post_row_actions', array( __CLASS__, 'row_actions' ), 10, 2 );
	}

	/**
	 * The Code column, after the title.
	 *
	 * @param array $columns Columns.
	 * @return array
	 */
	public static function columns( $columns ) {
		$out = array();
		foreach ( $columns as $key => $label ) {
			$out[ $key ] = $label;
			if ( 'title' === $key || 'name' === $key ) {
				$out['scriptdock_code'] = '<span class="sd-code-col__head"><span class="sd-code-col__dot" aria-hidden="true"></span>' . esc_html__( 'Code', 'scriptdock' ) . '</span>';
			}
		}
		if ( ! isset( $out['scriptdock_code'] ) ) {
			$out['scriptdock_code'] = esc_html__( 'Code', 'scriptdock' );
		}
		return $out;
	}

	/**
	 * One row's cell: "1 page code · 2 snippets", or a dash.
	 *
	 * @param string $column  Column.
	 * @param int    $post_id Post ID.
	 */
	public static function cell( $column, $post_id ) {
		if ( 'scriptdock_code' !== $column ) {
			return;
		}
		$label = self::label( (int) $post_id );
		printf(
			'<span class="sd-code-col" data-post="%1$d" data-snippets="%2$d">%3$s</span>',
			(int) $post_id,
			(int) self::picked_count( (int) $post_id ),
			'' === $label
				? '<span class="sd-code-col__none" aria-label="' . esc_attr__( 'None', 'scriptdock' ) . '">—</span>'
				: '<button type="button" class="sd-code-col__open sd-page-code-open" data-post="' . (int) $post_id . '"><span class="sd-code-col__dot" aria-hidden="true"></span>' . esc_html( $label ) . '</button>'
		);
	}

	/**
	 * "Page code" between Edit and the rest of the row actions.
	 *
	 * @param array    $actions Row actions.
	 * @param \WP_Post $post    Post.
	 * @return array
	 */
	public static function row_actions( $actions, $post ) {
		if ( ! in_array( $post->post_type, Page_Scripts::post_types(), true ) || 'trash' === $post->post_status ) {
			return $actions;
		}
		$link = sprintf(
			'<a href="%1$s" class="sd-page-code-action sd-page-code-open" data-post="%2$d" aria-label="%3$s">%4$s</a>',
			esc_url( Pages_Page::url( 'post', $post->ID ) ),
			(int) $post->ID,
			/* translators: %s: page title. */
			esc_attr( sprintf( __( 'Page code for “%s”', 'scriptdock' ), get_the_title( $post ) ) ),
			esc_html__( 'Page code', 'scriptdock' )
		);
		$out = array();
		foreach ( $actions as $key => $action ) {
			$out[ $key ] = $action;
			if ( 'edit' === $key ) {
				$out['scriptdock_page_code'] = $link;
			}
		}
		if ( ! isset( $out['scriptdock_page_code'] ) ) {
			$out = array( 'scriptdock_page_code' => $link ) + $out;
		}
		return $out;
	}

	/**
	 * What ScriptDock adds to a post, in a few words.
	 *
	 * @param int $post_id Post ID.
	 * @return string "1 page code · 2 snippets", or '' for nothing.
	 */
	public static function label( $post_id ) {
		return self::words( self::slots_with_code( $post_id ), self::picked_count( $post_id ) );
	}

	/**
	 * The column's words for a number of filled slots and picked snippets.
	 *
	 * @param int $slots    Page code slots with code.
	 * @param int $snippets Snippets picked to run on the post.
	 * @return string
	 */
	public static function words( $slots, $snippets ) {
		$parts = array();
		if ( $slots ) {
			/* translators: %d: number of page code slots with code. */
			$parts[] = sprintf( __( '%d page code', 'scriptdock' ), $slots );
		}
		if ( $snippets ) {
			/* translators: %d: number of snippets. */
			$parts[] = sprintf( _n( '%d snippet', '%d snippets', $snippets, 'scriptdock' ), $snippets );
		}
		return implode( ' · ', $parts );
	}

	/**
	 * Page code slots with code in them.
	 *
	 * @param int $post_id Post ID.
	 * @return int
	 */
	private static function slots_with_code( $post_id ) {
		$data  = Page_Scripts::get( $post_id );
		$count = 0;
		foreach ( Page_Scripts::FIELDS as $field ) {
			if ( isset( $data[ $field ] ) && '' !== trim( (string) $data[ $field ] ) ) {
				++$count;
			}
		}
		return $count;
	}

	/**
	 * Snippets (not PHP, not in the trash) picked to run on a post with
	 * "Only these".
	 *
	 * @param int $post_id Post ID.
	 * @return int
	 */
	private static function picked_count( $post_id ) {
		if ( null === self::$picked ) {
			self::$picked = array();
			foreach ( Snippets::query() as $snippet ) {
				if ( $snippet->is_php() ) {
					continue;
				}
				$scope = Targeting_Summary::scope( $snippet );
				if ( 'pick' !== $scope['mode'] ) {
					continue;
				}
				foreach ( $scope['items'] as $item ) {
					if ( 'post' === $item['kind'] ) {
						self::$picked[ $item['id'] ] = isset( self::$picked[ $item['id'] ] ) ? self::$picked[ $item['id'] ] + 1 : 1;
					}
				}
			}
		}
		return isset( self::$picked[ $post_id ] ) ? self::$picked[ $post_id ] : 0;
	}

	/**
	 * The Page code modal and the column's look, on the lists that have it.
	 *
	 * @param string $hook_suffix Admin page.
	 */
	public static function assets( $hook_suffix ) {
		if ( 'edit.php' !== $hook_suffix || ! Capabilities::can_manage() ) {
			return;
		}
		$screen = get_current_screen();
		if ( ! $screen || ! in_array( $screen->post_type, Page_Scripts::post_types(), true ) ) {
			return;
		}
		$asset_file = SCRIPTDOCK_DIR . 'build/wp-list.asset.php';
		if ( ! file_exists( $asset_file ) ) {
			return;
		}
		$asset = include $asset_file;

		// Also enqueues CodeMirror and wp.codeEditor.
		$editors = Admin::code_editor_settings( array( 'html' ) );

		Shell::register();
		wp_enqueue_style( self::HANDLE, SCRIPTDOCK_URL . 'assets/css/app/page-code.css', array( 'scriptdock-ui' ), Admin::asset_version( 'css/app/page-code.css' ) );
		wp_enqueue_script( self::HANDLE, SCRIPTDOCK_URL . 'build/wp-list.js', $asset['dependencies'], $asset['version'], true );
		wp_set_script_translations( self::HANDLE, 'scriptdock', SCRIPTDOCK_DIR . 'languages' );
		wp_add_inline_script(
			self::HANDLE,
			'window.sdWpList = ' . wp_json_encode(
				array(
					'slots'       => Page_Scripts::slot_info(),
					'codeEditors' => $editors ? $editors : null,
					'theme'       => Editor_App::theme(),
					'pagesUrl'    => Pages_Page::url(),
				),
				Admin::JSON_IN_SCRIPT
			) . ';',
			'before'
		);
	}
}
