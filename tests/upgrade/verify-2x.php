<?php
/**
 * After the 1.x site has been switched to 2.0 and loaded once: is every
 * piece of 1.x data where 2.0 expects it?
 *
 * Run with: wp eval-file /tests/upgrade/verify-2x.php <pages json> --user=admin
 *
 * @package ScriptDock
 */

use ScriptDock\Global_Scripts;
use ScriptDock\Page_Code_Migration;
use ScriptDock\Page_Scripts;
use ScriptDock\Settings;
use ScriptDock\Snippets;
use ScriptDock\Virtual_Files;

$failures = 0;
$check    = static function ( $label, $ok, $detail = '' ) use ( &$failures ) {
	if ( $ok ) {
		WP_CLI::log( "  PASS $label" );
	} else {
		WP_CLI::log( "  FAIL $label" . ( '' !== $detail ? " — $detail" : '' ) );
		++$failures;
	}
};

$seed  = json_decode( (string) $args[0], true );
$pages = $seed['pages'];
$snips = $seed['snippets'];

WP_CLI::log( 'Version' );
$check( 'the plugin is 2.0.0 and says so', '2.0.0' === SCRIPTDOCK_VERSION && '2.0.0' === get_option( 'scriptdock_version' ), SCRIPTDOCK_VERSION . ' / ' . get_option( 'scriptdock_version' ) );

WP_CLI::log( 'Page code: seven slots to four' );
$a = Page_Scripts::get( $pages['a'] );
$check( 'Head starts with the old CSS, in its own <style>, then the old head', 0 === strpos( $a['head'], '<style' ) && false !== strpos( $a['head'], 'M:page-css' ) && false !== strpos( $a['head'], 'M:page-head' ), $a['head'] );
$check( 'Footer has the old footer, then the old JavaScript in its own <script>', false !== strpos( $a['footer'], 'M:page-foot' ) && false !== strpos( $a['footer'], '<script' ) && strpos( $a['footer'], 'M:page-foot' ) < strpos( $a['footer'], 'M:page-js' ), $a['footer'] );
$check( 'Content keeps the after-content code, after the content', false !== strpos( $a['content'], 'M:page-after' ) && 'after' === $a['position'], $a['content'] . ' / ' . $a['position'] );
$check( 'Body open is unchanged', false !== strpos( $a['body'], 'M:page-body' ) );
$check( 'the code is still approved', Page_Scripts::is_trusted( $pages['a'], $a ) );
$backup = get_post_meta( $pages['a'], Page_Code_Migration::BACKUP, true );
$check( 'the old data is kept as a backup', is_array( $backup ) && isset( $backup['css'], $backup['before'] ) && false !== strpos( $backup['before'], 'M:page-before' ) );

WP_CLI::log( 'Before-content code becomes a page-only snippet' );
$before = null;
foreach ( Snippets::query() as $snippet ) {
	if ( 'Upgrade A · before content' === $snippet->title ) {
		$before = $snippet;
	}
}
$check( 'a snippet "Upgrade A · before content" exists', null !== $before );
$check( 'it holds the code, before the content, switched on and approved', $before && false !== strpos( $before->code, 'M:page-before' ) && 'before_content' === $before->location && $before->active && $before->is_trusted() );
$check( 'it runs on that page only', $before && array( (string) $pages['a'] ) === array_map( 'strval', (array) $before->conditions['groups'][0][0]['value'] ) );
$log = get_option( Page_Code_Migration::OPTION );
$check( 'the migration is logged, with the notice still to show', is_array( $log ) && in_array( $pages['a'], $log['converted'], true ) && ! empty( $log['split'] ) && ! empty( $log['notice'] ) );

WP_CLI::log( 'Page code order' );
$order = isset( $log['order'] ) ? $log['order'] : array();
$check( 'pages whose code now prints in another order are logged, and only those', array( $pages['a'], $pages['b'] ) === array_map( 'intval', array_keys( $order ) ), wp_json_encode( array_keys( $order ) ) );
$check( 'Upgrade A now runs after some code (head, footer) and before some (content, global footer)', isset( $order[ $pages['a'] ] ) && array( 'after', 'before' ) === $order[ $pages['a'] ]['moves'] && $order[ $pages['a'] ]['snippets'] && $order[ $pages['a'] ]['global'], wp_json_encode( $order[ $pages['a'] ] ?? null ) );
$check( 'Upgrade B (head only) now runs after some code', isset( $order[ $pages['b'] ] ) && array( 'after' ) === $order[ $pages['b'] ]['moves'], wp_json_encode( $order[ $pages['b'] ] ?? null ) );
$check( 'the order notice is still to show', ! empty( $log['order_notice'] ) );

WP_CLI::log( 'Per-page turn-offs' );
$b = Page_Scripts::get( $pages['b'] );
$check( 'a snippet turned off on a page stays off there', in_array( (int) $snips['foot-10'], array_map( 'intval', $b['disable'] ), true ) && false !== strpos( $b['head'], 'M:pageb-head' ) );
$c = Page_Scripts::get( $pages['c'] );
$check( '"everything off" stays on', ! empty( $c['disable_all'] ) );

WP_CLI::log( 'Header & Footer' );
$global = get_option( Global_Scripts::OPTION );
$check( 'the old priorities are gone', is_array( $global ) && ! array_key_exists( 'head_priority', $global ) && ! array_key_exists( 'footer_priority', $global ) );
$check( 'the code is untouched and still approved', false !== strpos( $global['head'], 'M:global-head' ) && false !== strpos( $global['footer'], 'M:global-foot' ) && Global_Scripts::is_trusted() );
$check( 'the notice names the areas whose custom order changed', array( 'head', 'footer' ) === get_option( Global_Scripts::ORDER_NOTICE ), wp_json_encode( get_option( Global_Scripts::ORDER_NOTICE ) ) );

WP_CLI::log( 'Snippets' );
$all_ok = true;
foreach ( $snips as $id ) {
	$snippet = ScriptDock\Snippet::get( (int) $id );
	if ( ! $snippet || ! $snippet->active || ! $snippet->is_trusted() ) {
		$all_ok = false;
	}
}
$check( 'every snippet is still switched on and approved', $all_ok );

WP_CLI::log( 'Site files' );
$check( 'files with contents are still served', Virtual_Files::is_live( 'ads_txt' ) && Virtual_Files::is_live( 'robots_txt' ) );
$check( 'an empty file is still off', ! Virtual_Files::is_live( 'llms_txt' ) );
$files = Virtual_Files::get();
$check( 'file contents are unchanged', 'google.com, pub-upgrade, DIRECT, f08c47fec0942fa0' === $files['ads_txt'] && "User-agent: GPTBot\nDisallow: /" === $files['robots_txt'], wp_json_encode( array( $files['ads_txt'], $files['robots_txt'] ) ) );
$check( 'robots.txt still adds to WordPress\'s rules', 'append' === $files['robots_mode'] );

WP_CLI::log( 'Settings' );
$check( 'changed settings are kept', 7 === (int) Settings::get( 'revisions' ) && ! Settings::get( 'minify_css' ) && ! Settings::get( 'admin_bar' ) && array( 'post', 'page' ) === Settings::get( 'page_post_types' ) );
$check( 'new settings start at their defaults', ! Settings::get( 'safe_mode' ) && ! Settings::get( 'role_editor' ) && ! Settings::get( 'role_shop' ) && 13 === (int) Settings::get( 'code_size' ) && ! in_array( true, Settings::modules(), true ) );
$check( 'the safe mode key is kept', '' !== (string) Settings::get( 'safe_mode_key' ) );

WP_CLI::log( 0 === $failures ? 'DATA PASSED' : "DATA FAILED: $failures" );
