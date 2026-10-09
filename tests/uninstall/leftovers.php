<?php
/**
 * Lists every piece of ScriptDock data on the site, as JSON: options,
 * post, term and user meta, snippets and their revisions, tags, transients,
 * role capabilities and the uploads folder. Also reports whether the site's
 * own post and category (from seed.php) are intact.
 *
 * Runs with ScriptDock active or already uninstalled, so it reads the
 * database directly and names no plugin class.
 *
 * Run with: wp eval-file /tests/uninstall/leftovers.php <post id> <term id> --skip-plugins=scriptdock
 *
 * @package ScriptDock
 */

global $wpdb;

$like  = '%' . $wpdb->esc_like( 'scriptdock' ) . '%';
$found = array();

// Core keeps the plugin's file name in these; they are WordPress's own.
$core_options = array( 'active_plugins', 'recently_activated', 'uninstall_plugins', 'cron', 'rewrite_rules' );
foreach ( $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s", $like ) ) as $name ) {
	$found['options'][] = $name;
}
foreach ( $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name NOT LIKE %s AND option_value LIKE %s", $like, $like ) ) as $name ) {
	if ( ! in_array( $name, $core_options, true ) ) {
		$found['option values'][] = $name;
	}
}
foreach ( array( 'postmeta', 'termmeta', 'usermeta' ) as $table ) {
	$keys = $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT meta_key FROM {$wpdb->$table} WHERE meta_key LIKE %s", $like ) );
	if ( 'usermeta' === $table && is_multisite() ) {
		// One table for the whole network: this site's keys carry its
		// prefix. Keys without one are shared and reported by the main site.
		$prefix = $wpdb->get_blog_prefix();
		$keys   = array_values(
			array_filter(
				$keys,
				static function ( $key ) use ( $prefix ) {
					if ( 0 === strpos( $key, $prefix ) ) {
						return 0 === strpos( substr( $key, strlen( $prefix ) ), 'scriptdock' );
					}
					return is_main_site() && 0 === strpos( $key, 'scriptdock' );
				}
			)
		);
	}
	if ( $keys ) {
		$found[ $table ] = $keys;
	}
}
$snippets = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_type = %s", 'scriptdock_snippet' ) );
if ( $snippets ) {
	$found['snippets'] = count( $snippets );
}
$orphans = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->posts} r LEFT JOIN {$wpdb->posts} p ON p.ID = r.post_parent WHERE r.post_type = 'revision' AND p.ID IS NULL" );
if ( $orphans ) {
	$found['orphan revisions'] = $orphans;
}
$revisions = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->posts} r JOIN {$wpdb->posts} p ON p.ID = r.post_parent WHERE r.post_type = 'revision' AND p.post_type = %s", 'scriptdock_snippet' ) );
if ( $revisions ) {
	$found['snippet revisions'] = $revisions;
}
$tags = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->term_taxonomy} WHERE taxonomy = %s", 'scriptdock_tag' ) );
if ( $tags ) {
	$found['tags'] = $tags;
}
$links = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->term_relationships} r LEFT JOIN {$wpdb->term_taxonomy} t ON t.term_taxonomy_id = r.term_taxonomy_id WHERE t.term_taxonomy_id IS NULL" );
if ( $links ) {
	$found['orphan tag links'] = $links;
}
$terms = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->terms} t LEFT JOIN {$wpdb->term_taxonomy} x ON x.term_id = t.term_id WHERE x.term_id IS NULL" );
if ( $terms ) {
	$found['orphan terms'] = $terms;
}
foreach ( wp_roles()->roles as $role => $info ) {
	foreach ( array_keys( $info['capabilities'] ) as $cap ) {
		if ( false !== strpos( $cap, 'scriptdock' ) ) {
			$found['role capabilities'][] = "$role: $cap";
		}
	}
}
$uploads = wp_get_upload_dir();
if ( is_dir( trailingslashit( $uploads['basedir'] ) . 'scriptdock' ) ) {
	$found['uploads folder'] = 'wp-content/uploads/scriptdock';
}

$post = get_post( (int) ( $args[0] ?? 0 ) );
$term = get_term( (int) ( $args[1] ?? 0 ), 'category' );
WP_CLI::log(
	wp_json_encode(
		array(
			'found'     => (object) $found,
			'site_kept' => $post && 'publish' === $post->post_status && false !== strpos( $post->post_content, 'Stays.' ) && $term && ! is_wp_error( $term ),
		)
	)
);
