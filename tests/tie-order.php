<?php
/**
 * Fixtures for "Pages shows the order the page prints in": a page with
 * code in every slot and snippets on the same hooks, some at exactly the
 * page code's priority, plus CSS and JavaScript served as files, which
 * WordPress prints whatever their own priority says: styles at wp_head 8,
 * scripts at 9, and both at wp_footer 20.
 * Prints the page URL and the M:tie-* markers in the order Pages lists
 * them, for check-frontend.sh to compare with the page. A file is
 * M:tie-file-<snippet ID>; the last line lists this fixture's file IDs.
 *
 * Run with: wp eval-file /tests/tie-order.php [clean] --user=admin
 * ("clean" only removes the fixtures).
 *
 * @package ScriptDock
 */

use ScriptDock\Compiler;
use ScriptDock\Page_Plan;
use ScriptDock\Page_Scripts;
use ScriptDock\Snippet;
use ScriptDock\Snippets;

// Leftovers from an earlier run.
foreach ( Snippets::query() as $old ) {
	if ( 0 === strpos( $old->title, 'Tie order ' ) ) {
		wp_delete_post( $old->id, true );
	}
}
$previous = get_page_by_path( 'tie-order' );
if ( $previous ) {
	wp_delete_post( $previous->ID, true );
}
if ( 'clean' === ( $args[0] ?? '' ) ) {
	Compiler::rebuild();
	return;
}

$post_id = wp_insert_post(
	array(
		'post_title'   => 'Tie order',
		'post_name'    => 'tie-order',
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_content' => '<p>M:tie-content</p>',
	)
);
Page_Scripts::save(
	$post_id,
	array(
		'head'     => '<!-- M:tie-page-head -->',
		'body'     => '<!-- M:tie-page-body -->',
		'content'  => '<!-- M:tie-page-content -->',
		'position' => 'after',
		'footer'   => '<!-- M:tie-page-foot -->',
	)
);
$fixtures = array(
	array( 'head 5', 'site_header', 5 ),
	array( 'head 10', 'site_header', 10 ),
	array( 'head css file', 'site_header', 30, 'css', '.sd-tie-head-file { color: red; }' ),
	array( 'head js file', 'site_header', 40, 'js', 'window.sdTieHeadFile = 1;' ),
	array( 'head 49', 'site_header', 49 ),
	array( 'head 50', 'site_header', 50 ),
	array( 'head 51', 'site_header', 51 ),
	array( 'body 20', 'site_body_open', 20 ),
	array( 'after 10', 'after_content', 10 ),
	array( 'foot 20', 'site_footer', 20 ),
	array( 'foot 21', 'site_footer', 21 ),
	array( 'foot js file', 'site_footer', 25, 'js', 'window.sdTieFile = 1;' ),
	array( 'foot css file', 'site_footer', 30, 'css', '.sd-tie-file { color: red; }' ),
);
$files = array();
foreach ( $fixtures as $fixture ) {
	$snippet = new Snippet();
	$snippet->fill(
		array(
			'title'      => 'Tie order ' . $fixture[0],
			'type'       => $fixture[3] ?? 'html',
			'location'   => $fixture[1],
			'priority'   => $fixture[2],
			'code'       => $fixture[4] ?? '<!-- M:tie-' . str_replace( ' ', '-', $fixture[0] ) . ' -->',
			'options'    => isset( $fixture[3] ) ? array( 'output' => 'file' ) : array(),
			'active'     => true,
			'conditions' => array(
				'enabled' => true,
				'action'  => 'show',
				'groups'  => array( array( array( 'rule' => 'post', 'operator' => 'is', 'value' => array( (string) $post_id ) ) ) ),
			),
		)
	);
	$snippet->save();
	if ( isset( $fixture[3] ) ) {
		$files[] = (int) $snippet->id;
	}
}
Compiler::rebuild();

$markers = array();
$plan    = Page_Plan::build( 'post', $post_id );
foreach ( $plan['blocks'] as $block ) {
	if ( 'skipped' === $block['status'] ) {
		continue;
	}
	if ( isset( $block['snippet']['id'] ) && in_array( (int) $block['snippet']['id'], $files, true ) ) {
		$markers[] = 'M:tie-file-' . $block['snippet']['id'];
	} elseif ( preg_match( '/M:tie-[a-z0-9-]+/', (string) $block['code'], $m ) ) {
		$markers[] = $m[0];
	}
}
WP_CLI::log( get_permalink( $post_id ) );
WP_CLI::log( implode( ' ', $markers ) );
// This fixture's files, so the page's other snippet files can be left out.
WP_CLI::log( implode( '|', $files ) );
