<?php
/**
 * Seeds a ScriptDock 1.0.0 site the way a real one looks before the 2.0
 * upgrade: snippets at several priorities, Header & Footer with custom
 * priorities, page code in all seven of the old slots, a page with one
 * site-wide snippet turned off and one with everything turned off, site
 * files and changed settings.
 *
 * Every piece of output carries a marker (M:name) so check-upgrade.sh can
 * compare where each one prints before and after.
 *
 * Run with: wp eval-file /tests/upgrade/seed-1x.php --user=admin
 *
 * @package ScriptDock
 */

use ScriptDock\Global_Scripts;
use ScriptDock\Page_Scripts;
use ScriptDock\Settings;
use ScriptDock\Snippet;
use ScriptDock\Virtual_Files;

$snippet = static function ( $title, $type, $location, $code, $priority = 10 ) {
	$s = new Snippet();
	$s->fill(
		array(
			'title'    => $title,
			'type'     => $type,
			'location' => $location,
			'code'     => $code,
			'priority' => $priority,
			'active'   => true,
		)
	);
	$s->save();
	return $s->id;
};

$ids = array(
	'head-5'   => $snippet( 'Upgrade head 5', 'html', 'site_header', '<!-- M:snip-head-5 -->', 5 ),
	'head-20'  => $snippet( 'Upgrade head 20', 'html', 'site_header', '<!-- M:snip-head-20 -->', 20 ),
	'head-60'  => $snippet( 'Upgrade head 60', 'html', 'site_header', '<!-- M:snip-head-60 -->', 60 ),
	'body-10'  => $snippet( 'Upgrade body 10', 'html', 'site_body_open', '<!-- M:snip-body-10 -->', 10 ),
	'body-30'  => $snippet( 'Upgrade body 30', 'html', 'site_body_open', '<!-- M:snip-body-30 -->', 30 ),
	'before'   => $snippet( 'Upgrade before content', 'html', 'before_content', '<!-- M:snip-before -->' ),
	'after'    => $snippet( 'Upgrade after content', 'html', 'after_content', '<!-- M:snip-after -->' ),
	'foot-10'  => $snippet( 'Upgrade footer 10', 'html', 'site_footer', '<!-- M:snip-foot-10 -->', 10 ),
	'foot-15'  => $snippet( 'Upgrade footer 15', 'html', 'site_footer', '<!-- M:snip-foot-15 -->', 15 ),
	'foot-30'  => $snippet( 'Upgrade footer 30', 'html', 'site_footer', '<!-- M:snip-foot-30 -->', 30 ),
);

// Header & Footer: the head and footer were moved off the defaults.
Global_Scripts::save(
	array(
		'head'            => '<!-- M:global-head -->',
		'head_priority'   => 30,
		'body'            => '<!-- M:global-body -->',
		'body_priority'   => 10,
		'footer'          => '<!-- M:global-foot -->',
		'footer_priority' => 12,
	)
);

$page = static function ( $title, $slug ) {
	return wp_insert_post(
		array(
			'post_type'    => 'page',
			'post_title'   => $title,
			'post_name'    => $slug,
			'post_status'  => 'publish',
			'post_content' => '<p>M:content-' . $slug . '</p>',
		)
	);
};

// A page using all seven old slots, before and after content both.
$a = $page( 'Upgrade A', 'upgrade-a' );
Page_Scripts::save(
	$a,
	array(
		'head'   => '<!-- M:page-head -->',
		'body'   => '<!-- M:page-body -->',
		'footer' => '<!-- M:page-foot -->',
		'before' => '<!-- M:page-before -->',
		'after'  => '<!-- M:page-after -->',
		'css'    => '/* M:page-css */',
		'js'     => '/* M:page-js */',
	)
);

// One site-wide snippet turned off on this page.
$b = $page( 'Upgrade B', 'upgrade-b' );
Page_Scripts::save(
	$b,
	array(
		'head'    => '<!-- M:pageb-head -->',
		'disable' => array( $ids['foot-10'] ),
	)
);

// Everything site-wide turned off here.
$c = $page( 'Upgrade C', 'upgrade-c' );
Page_Scripts::save( $c, array( 'disable_all' => true ) );

Virtual_Files::save(
	array(
		'ads_txt'     => 'google.com, pub-upgrade, DIRECT, f08c47fec0942fa0',
		'robots_txt'  => "User-agent: GPTBot\nDisallow: /",
		'robots_mode' => 'append',
		'llms_txt'    => '',
	)
);

Settings::update(
	array(
		'revisions'       => 7,
		'minify_css'      => false,
		'admin_bar'       => false,
		'page_post_types' => array( 'post', 'page' ),
	)
);

update_option( 'permalink_structure', '/%postname%/' );
flush_rewrite_rules();

echo wp_json_encode(
	array(
		'pages'    => array( 'a' => $a, 'b' => $b, 'c' => $c ),
		'snippets' => $ids,
		'version'  => SCRIPTDOCK_VERSION,
	)
);
