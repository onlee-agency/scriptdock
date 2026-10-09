<?php
/**
 * Uninstall routine.
 *
 * Data is only removed when "Delete all snippets ... when the plugin is
 * deleted" is ticked in ScriptDock > Settings.
 *
 * @package ScriptDock
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

/**
 * Removes ScriptDock data from the current site.
 *
 * @return bool Whether it did: false when the site keeps its snippets.
 */
function scriptdock_uninstall_site() {
	global $wpdb;

	$settings = get_option( 'scriptdock_settings' );
	if ( ! is_array( $settings ) || empty( $settings['delete_on_uninstall'] ) ) {
		return false;
	}

	// Snippets, their revisions and meta.
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- One-time cleanup; the post type is not registered during uninstall.
	$ids = $wpdb->get_col( $wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_type = %s", 'scriptdock_snippet' ) );
	foreach ( $ids as $id ) {
		wp_delete_post( (int) $id, true );
	}

	// Tags, and the links between them and the snippets. wp_delete_post()
	// above cannot remove those links: it only knows registered taxonomies.
	// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- One-time cleanup; the taxonomy is not registered during uninstall.
	$tags = $wpdb->get_results( $wpdb->prepare( "SELECT term_id, term_taxonomy_id FROM {$wpdb->term_taxonomy} WHERE taxonomy = %s", 'scriptdock_tag' ) );
	foreach ( $tags as $tag ) {
		$wpdb->delete( $wpdb->term_relationships, array( 'term_taxonomy_id' => (int) $tag->term_taxonomy_id ) );
		$wpdb->delete( $wpdb->term_taxonomy, array( 'term_taxonomy_id' => (int) $tag->term_taxonomy_id ) );
		// A term another taxonomy still uses stays.
		if ( ! $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->term_taxonomy} WHERE term_id = %d", $tag->term_id ) ) ) {
			$wpdb->delete( $wpdb->terms, array( 'term_id' => (int) $tag->term_id ) );
			$wpdb->delete( $wpdb->termmeta, array( 'term_id' => (int) $tag->term_id ) );
		}
	}
	// phpcs:enable

	// Page code on posts and on category and tag pages, and the copy kept
	// when 2.0 moved it to four slots.
	delete_post_meta_by_key( '_scriptdock_page' );
	delete_post_meta_by_key( '_scriptdock_page_v1' );
	delete_metadata( 'term', 0, '_scriptdock_page', '', true );

	foreach ( array( 'scriptdock_settings', 'scriptdock_runtime', 'scriptdock_global', 'scriptdock_files', 'scriptdock_error_notices', 'scriptdock_version', 'scriptdock_onboarded', 'scriptdock_imported', 'scriptdock_page_types_chosen', 'scriptdock_page_code_v2', 'scriptdock_global_order_notice', 'scriptdock_global_revisions' ) as $option ) {
		delete_option( $option );
	}
	delete_site_transient( 'scriptdock_update_info' );

	// Unsaved page code kept for "Test as me". It expires on its own, but
	// only when something asks for it.
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- One-time cleanup of transients with unknown names.
	$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s", $wpdb->esc_like( '_transient_scriptdock_preview_' ) . '%', $wpdb->esc_like( '_transient_timeout_scriptdock_preview_' ) . '%' ) );

	// Everyone's preferences for ScriptDock's screens, stored per site.
	foreach ( array( 'scriptdock_list_density', 'scriptdock_editor_theme', 'scriptdock_safe_link_saved' ) as $key ) {
		delete_metadata( 'user', 0, $wpdb->get_blog_prefix() . $key, '', true );
	}

	// Cached CSS and JS files.
	$uploads = wp_get_upload_dir();
	$dir     = trailingslashit( $uploads['basedir'] ) . 'scriptdock';
	if ( is_dir( $dir ) ) {
		require_once ABSPATH . 'wp-admin/includes/file.php';
		if ( WP_Filesystem() ) {
			global $wp_filesystem;
			$wp_filesystem->delete( $dir, true );
		}
	}
	return true;
}

$scriptdock_all_deleted = true;
if ( is_multisite() ) {
	foreach ( get_sites( array( 'fields' => 'ids', 'number' => 0 ) ) as $scriptdock_site_id ) {
		switch_to_blog( $scriptdock_site_id );
		$scriptdock_all_deleted = scriptdock_uninstall_site() && $scriptdock_all_deleted;
		restore_current_blog();
	}
} else {
	$scriptdock_all_deleted = scriptdock_uninstall_site();
}

// Rows per page is stored without the site prefix, the way the Screen
// Options form keeps it, so on a network every site shares it. It goes
// only when no site keeps its snippets.
if ( $scriptdock_all_deleted ) {
	delete_metadata( 'user', 0, 'scriptdock_snippets_per_page', '', true );
}
