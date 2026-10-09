<?php
/**
 * Fills a site with every kind of data ScriptDock 2.0 stores, through the
 * same paths the screens use, then sets "Keep snippets if ScriptDock is
 * deleted" as asked.
 *
 * Run with: wp eval-file /tests/uninstall/seed.php keep|delete [round name] --user=admin
 *
 * Prints the IDs of the site's own post and category, which uninstall must
 * leave alone.
 *
 * @package ScriptDock
 */

use ScriptDock\Global_Scripts;
use ScriptDock\Page_Code_Migration;
use ScriptDock\Page_Scripts;
use ScriptDock\Safe_Mode;
use ScriptDock\Snippet;
use ScriptDock\Admin\Editor_App;
use ScriptDock\Admin\Snippets_Page;
use ScriptDock\Rest\Tools_Controller;

$keep = 'keep' === ( $args[0] ?? '' );

$rest = static function ( $method, $route, array $params = array() ) {
	$request = new WP_REST_Request( $method, '/scriptdock/v1' . $route );
	foreach ( $params as $key => $value ) {
		$request->set_param( $key, $value );
	}
	$response = rest_do_request( $request );
	if ( $response->is_error() ) {
		WP_CLI::error( "$method $route: " . wp_json_encode( $response->get_data() ) );
	}
	return $response->get_data();
};

// Snippets: one with a tag, a group and a few revisions, one imported for
// review, one written to a file in uploads/scriptdock.
$tagged = $rest(
	'POST',
	'/snippets',
	array(
		'title'    => 'Uninstall: tagged',
		'type'     => 'html',
		'location' => 'site_footer',
		'code'     => '<!-- one -->',
		'tags'     => array( 'uninstall-tag' ),
	)
);
$rest( 'PUT', '/snippets/' . (int) $tagged['item']['id'], array( 'code' => '<!-- two -->' ) );
$rest( 'PUT', '/snippets/' . (int) $tagged['item']['id'], array( 'code' => '<!-- three -->' ) );
update_post_meta( (int) $tagged['item']['id'], Snippet::META_GROUP, array( 'id' => 'uninstall', 'name' => 'Uninstall group' ) );

$rest(
	'POST',
	'/snippets',
	array(
		'title'    => 'Uninstall: file',
		'type'     => 'js',
		'location' => 'site_footer',
		'code'     => 'window.sdUninstall = 1;',
		'active'   => true,
		'options'  => array( 'output' => 'file' ),
	)
);

$review = new Snippet();
$review->fill( array( 'title' => 'Uninstall: imported for review', 'type' => 'html', 'location' => 'site_footer', 'code' => '<script src="https://unknown.example/x.js"></script>' ) );
$review_id = $review->save( false );
update_post_meta( $review_id, Snippet::META_IMPORT_REVIEW, 'Loads a script from unknown.example.' );

// The site's own content, with page code on it.
$post_id = wp_insert_post(
	array(
		'post_title'   => 'Uninstall: a page with code',
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_content' => '<p>Stays.</p>',
	)
);
Page_Scripts::save( $post_id, array( 'head' => '<!-- page head -->', 'content' => '<!-- page content -->' ) );
update_post_meta( $post_id, Page_Code_Migration::BACKUP, array( 'css' => '/* old */' ) );
$term = wp_insert_term( trim( 'Uninstall category ' . ( $keep ? 'kept' : 'deleted' ) . ' ' . ( $args[1] ?? '' ) ), 'category' );
Page_Scripts::save_for( 'term', $term['term_id'], array( 'head' => '<!-- term head -->' ) );
Page_Scripts::store_preview( 'post', $post_id, array( 'head' => '<!-- preview -->' ) );

// Header & Footer, with the copy an import keeps, and the order notice.
$rest( 'POST', '/global', array( 'head' => '<!-- global head -->' ) );
Global_Scripts::keep_revision( 'import' );
update_option( Global_Scripts::ORDER_NOTICE, array( 'head' ), false );

// Site files, with their switches.
$rest( 'POST', '/files/robots_txt', array( 'content' => 'Disallow: /uninstall/', 'on' => true ) );

// Settings: modules, role grants and the uninstall choice, as Settings saves them.
$rest( 'POST', '/settings/modules', array( 'module' => 'devices', 'on' => true ) );
$rest(
	'POST',
	'/settings',
	array(
		'values' => array(
			'role_editor'         => true,
			'role_shop'           => true,
			'delete_on_uninstall' => ! $keep,
		),
	)
);

// Everyone's preferences, and the flags setup and the checklist keep.
$user = get_current_user_id();
update_user_meta( $user, Snippets_Page::PER_PAGE_OPTION, 50 );
update_user_option( $user, Editor_App::THEME_OPTION, 'dark' );
update_user_option( $user, Safe_Mode::LINK_SAVED, 1 );
update_option( Tools_Controller::IMPORTED_OPTION, 1 );

$settings = get_option( 'scriptdock_settings' );
WP_CLI::log(
	wp_json_encode(
		array(
			'post'   => $post_id,
			'term'   => $term['term_id'],
			'delete' => ! empty( $settings['delete_on_uninstall'] ),
			'roles'  => ! empty( $settings['role_editor'] ) && ! empty( $settings['role_shop'] ),
		)
	)
);
