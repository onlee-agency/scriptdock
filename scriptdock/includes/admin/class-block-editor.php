<?php
/**
 * ScriptDock inside the block editor.
 *
 * @package ScriptDock
 */

namespace ScriptDock\Admin;

use ScriptDock\Capabilities;
use ScriptDock\Page_Scripts;
use ScriptDock\Registry;
use ScriptDock\Snippet;
use ScriptDock\Snippets;

defined( 'ABSPATH' ) || exit;

/**
 * Loads two things into the block editor:
 *
 * - S08a/S08b, the page scripts panel and its full "Page code" window. The
 *   panel edits the post's own meta, so page code saves when the post does.
 * - S16, the "ScriptDock Snippet" block, which places a snippet in the canvas.
 *
 * The classic editor keeps its meta box (S08c); Page_Meta_Box steps aside on
 * posts the panel handles.
 */
final class Block_Editor {

	/**
	 * Script and style handle.
	 */
	const HANDLE = 'scriptdock-block-editor';

	/**
	 * Hooks the editor assets.
	 */
	public static function init() {
		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'assets' ) );
	}

	/**
	 * Whether the page scripts panel handles this post, rather than the
	 * classic meta box.
	 *
	 * @param \WP_Post|null $post Post being edited.
	 * @return bool
	 */
	public static function applies( $post ) {
		if ( ! $post instanceof \WP_Post || ! Capabilities::can_manage() ) {
			return false;
		}
		if ( ! in_array( $post->post_type, Page_Scripts::rest_post_types(), true ) ) {
			return false;
		}
		return function_exists( 'use_block_editor_for_post' ) && use_block_editor_for_post( $post );
	}

	/**
	 * Enqueues the editor bundle and the data it opens with.
	 */
	public static function assets() {
		$asset_file = SCRIPTDOCK_DIR . 'build/block-editor.asset.php';
		if ( ! file_exists( $asset_file ) || ! current_user_can( 'edit_posts' ) ) {
			return;
		}
		$asset = include $asset_file;
		$post  = get_post();
		$page  = self::applies( $post ) ? self::page_data( $post ) : null;

		Shell::register();
		wp_enqueue_style( 'scriptdock-page-code', SCRIPTDOCK_URL . 'assets/css/app/page-code.css', array( 'scriptdock-ui' ), Admin::asset_version( 'css/app/page-code.css' ) );
		wp_enqueue_style( self::HANDLE, SCRIPTDOCK_URL . 'assets/css/app/block-editor.css', array( 'scriptdock-page-code' ), Admin::asset_version( 'css/app/block-editor.css' ) );
		wp_enqueue_script( self::HANDLE, SCRIPTDOCK_URL . 'build/block-editor.js', $asset['dependencies'], $asset['version'], true );
		wp_set_script_translations( self::HANDLE, 'scriptdock', SCRIPTDOCK_DIR . 'languages' );
		wp_add_inline_script(
			self::HANDLE,
			'window.sdBlockEditor = ' . wp_json_encode(
				array(
					'page'  => $page,
					'block' => self::block_data(),
				),
				Admin::JSON_IN_SCRIPT
			) . ';',
			'before'
		);
	}

	/**
	 * What the sidebar and the page code box open with.
	 *
	 * @param \WP_Post $post Post being edited.
	 * @return array
	 */
	private static function page_data( $post ) {
		// Also enqueues CodeMirror and wp.codeEditor. False when the viewer
		// turned syntax highlighting off in their profile.
		$editors = Admin::code_editor_settings( array( 'html' ) );

		return array(
			'postId'      => (int) $post->ID,
			'path'        => wp_make_link_relative( (string) get_permalink( $post ) ),
			'metaKey'     => Page_Scripts::META,
			'slots'       => Page_Scripts::slot_info(),
			'trusted'     => Page_Scripts::is_trusted( $post->ID, Page_Scripts::get( $post->ID ) ),
			'codeEditors' => $editors ? $editors : null,
			'theme'       => Editor_App::theme(),
			'urls'        => array(
				'pages'  => Pages_Page::url( 'post', $post->ID ),
				'global' => admin_url( 'admin.php?page=' . Global_Page::SLUG ),
			),
		);
	}

	/**
	 * What the Snippet block can place: snippets set to "Shortcode or block
	 * only", which are the only ones a writer positions by hand.
	 *
	 * @return array
	 */
	private static function block_data() {
		$labels = Registry::type_labels();
		$list   = array();

		foreach ( Snippets::query(
			array(
				'post_status' => 'publish',
				'meta_key'    => Snippet::META_LOCATION, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
				'meta_value'  => 'shortcode', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
				'orderby'     => 'title',
			)
		) as $snippet ) {
			$list[] = array(
				'id'        => $snippet->id,
				'title'     => $snippet->title,
				'type'      => $snippet->type,
				'typeLabel' => isset( $labels[ $snippet->type ] ) ? $labels[ $snippet->type ] : $snippet->type,
				'editUrl'   => Capabilities::can_manage() ? Snippets::edit_url( $snippet->id ) : '',
			);
		}

		return array(
			'snippets' => $list,
			'canEdit'  => Capabilities::can_manage(),
			'newUrl'   => Capabilities::can_manage() ? Snippets::edit_url() : '',
		);
	}
}
