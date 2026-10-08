<?php
/**
 * DEV ONLY - never ships. Seeds the Lumen Coffee demo site with the sample
 * data of the v2 design (design handoff README §7), read from
 * sample-data.json: pages, posts, products and categories, the 12 snippets
 * with their states, page code, Header & Footer code and site files.
 *
 * Run on a fresh install with dev/demo/reseed.sh, which resets the site
 * first. To run by hand, from dev/demo:
 *   docker compose run --rm -v "$PWD:/demo" cli eval-file /demo/seed.php --user=maya
 *
 * @package ScriptDock
 */

use ScriptDock\Post_Type;
use ScriptDock\Snippet;

if ( get_posts( array( 'post_type' => Post_Type::NAME, 'post_status' => 'any', 'numberposts' => 1, 'fields' => 'ids' ) ) ) {
	WP_CLI::error( 'This site already has snippets. Run reseed.sh, which starts from a fresh install.' );
}

$data = json_decode( file_get_contents( __DIR__ . '/sample-data.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
if ( ! is_array( $data ) ) {
	WP_CLI::error( 'sample-data.json is missing or broken. Run: node dev/demo/extract-sample-data.js' );
}

global $wpdb;
$now = time();

/**
 * Sets a post's dates, as if it was last saved $ago seconds ago.
 */
$age = static function ( $id, $ago, $created = null ) use ( $wpdb, $now ) {
	$modified = $now - $ago;
	$created  = null === $created ? $modified : $now - $created;
	$wpdb->update(
		$wpdb->posts,
		array(
			'post_date'         => get_date_from_gmt( gmdate( 'Y-m-d H:i:s', $created ) ),
			'post_date_gmt'     => gmdate( 'Y-m-d H:i:s', $created ),
			'post_modified'     => get_date_from_gmt( gmdate( 'Y-m-d H:i:s', $modified ) ),
			'post_modified_gmt' => gmdate( 'Y-m-d H:i:s', $modified ),
		),
		array( 'ID' => $id )
	);
	clean_post_cache( $id );
};

WP_CLI::log( 'Site and people' );
update_option( 'blogname', 'Lumen Coffee Roasters' );
update_option( 'blogdescription', 'Small-batch coffee, roasted fresh every week' );
update_option( 'timezone_string', 'America/New_York' );
update_option( 'permalink_structure', '/%category%/%postname%/' );
update_option( 'date_format', 'M j, Y' );
// The demo is an established site, so first-run setup is already behind it.
ScriptDock\Admin\Onboarding_Page::finish();

$maya = get_user_by( 'login', 'maya' );
wp_update_user(
	array(
		'ID'           => $maya->ID,
		'display_name' => 'Maya Chen',
		'first_name'   => 'Maya',
		'last_name'    => 'Chen',
		'nickname'     => 'Maya',
		'user_email'   => 'maya@lumen.coffee',
	)
);
wp_set_current_user( $maya->ID );

add_role( 'customer', 'Customer', array( 'read' => true ) );
add_role( 'wholesale_customer', 'Wholesale customer', array( 'read' => true ) );
wp_insert_user(
	array(
		'user_login'   => 'leo',
		'user_pass'    => wp_generate_password( 24 ),
		'user_email'   => 'leo@lumen.coffee',
		'display_name' => 'Leo Park',
		'first_name'   => 'Leo',
		'last_name'    => 'Park',
		'role'         => 'editor',
	)
);

// Sample item IDs ("pricing", "coldbrew", "pc-beans") to WordPress IDs.
$ids   = array();
$terms = array();

WP_CLI::log( 'Pages' );
$parents = array(
	'Our story'      => 'about',
	'Team'           => 'about',
	'Order received' => 'checkout',
);
$slug    = static function ( $path ) {
	$parts = array_values( array_filter( explode( '/', trim( $path, '/' ) ) ) );
	return $parts ? end( $parts ) : 'home';
};
foreach ( $data['items']['pages'] as $item ) {
	$parent = isset( $parents[ $item['title'] ] ) ? $ids[ $parents[ $item['title'] ] ] : 0;
	$args   = array(
		'post_type'    => 'page',
		'post_title'   => $item['title'],
		'post_name'    => $slug( $item['path'] ),
		'post_parent'  => $parent,
		'post_status'  => empty( $item['draft'] ) ? 'publish' : 'draft',
		'post_content' => '<!-- wp:paragraph --><p>' . esc_html( $item['title'] ) . ' at Lumen Coffee Roasters.</p><!-- /wp:paragraph -->',
	);
	// Reuse the page WordPress created for "About us".
	if ( 'about' === $item['id'] && get_post( 2 ) ) {
		$args['ID'] = 2;
		wp_update_post( wp_slash( $args ) );
		$ids['about'] = 2;
		continue;
	}
	$ids[ $item['id'] ] = wp_insert_post( wp_slash( $args ) );
}
update_option( 'show_on_front', 'page' );
update_option( 'page_on_front', $ids['home'] );

WP_CLI::log( 'Categories and tags' );
$taxonomy = array(
	'Post categories'    => 'category',
	'Product categories' => 'product_cat',
	'Tags'               => 'post_tag',
);
foreach ( $data['items']['categories'] as $item ) {
	$term = wp_insert_term( $item['title'], $taxonomy[ $item['group'] ], array( 'slug' => $slug( $item['path'] ) ) );
	$terms[ $item['id'] ] = is_wp_error( $term ) ? (int) $term->get_error_data() : (int) $term['term_id'];
}
// Product groups without an archive of their own in the sample (Subscriptions).
$product_cat = static function ( $name ) use ( &$terms ) {
	$key = 'pc-' . sanitize_title( $name );
	foreach ( array( 'pc-beans' => 'Coffee beans', 'pc-equip' => 'Equipment' ) as $id => $title ) {
		if ( $title === $name ) {
			return $terms[ $id ];
		}
	}
	if ( ! isset( $terms[ $key ] ) ) {
		$term          = wp_insert_term( $name, 'product_cat' );
		$terms[ $key ] = is_wp_error( $term ) ? (int) $term->get_error_data() : (int) $term['term_id'];
	}
	return $terms[ $key ];
};

WP_CLI::log( 'Posts' );
$post_cat = array(
	'News'    => $terms['cat-news'],
	'Brewing' => $terms['cat-brewing'],
);
foreach ( $data['items']['posts'] as $index => $item ) {
	$args = array(
		'post_title'    => $item['title'],
		'post_name'     => $slug( $item['path'] ),
		'post_status'   => empty( $item['draft'] ) ? 'publish' : 'draft',
		'post_category' => array( $post_cat[ $item['group'] ] ),
		'post_content'  => '<!-- wp:paragraph --><p>' . esc_html( $item['title'] ) . '.</p><!-- /wp:paragraph -->',
	);
	if ( 0 === $index && get_post( 1 ) ) {
		// Reuse "Hello world!".
		$args['ID'] = 1;
		wp_update_post( wp_slash( $args ) );
		$ids[ $item['id'] ] = 1;
	} else {
		$ids[ $item['id'] ] = wp_insert_post( wp_slash( $args ) );
	}
}
wp_set_object_terms( $ids['coldbrew'], array( $terms['tag-decaf'] ), 'post_tag' );

WP_CLI::log( 'Products' );
foreach ( $data['items']['products'] as $item ) {
	$ids[ $item['id'] ] = wp_insert_post(
		wp_slash(
			array(
				'post_type'   => 'product',
				'post_title'  => $item['title'],
				'post_name'   => $slug( $item['path'] ),
				'post_status' => empty( $item['draft'] ) ? 'publish' : 'draft',
			)
		)
	);
	wp_set_object_terms( $ids[ $item['id'] ], array( $product_cat( $item['group'] ) ), 'product_cat' );
}

WP_CLI::log( 'Snippets' );
$types  = array(
	'HTML'       => 'html',
	'CSS'        => 'css',
	'JavaScript' => 'js',
	'PHP'        => 'php',
);
$places = array(
	'head'       => 'site_header',
	'body'       => 'site_body_open',
	'footer'     => 'site_footer',
	'before'     => 'before_content',
	'after'      => 'after_content',
	'everywhere' => 'php_everywhere',
	'front'      => 'php_frontend',
	'admin'      => 'php_admin',
);
$made   = array();
foreach ( $data['snippets'] as $row ) {
	$targets    = array_map( 'strval', array_map( static function ( $id ) use ( $ids ) {
		return $ids[ $id ];
	}, $row['pages'] ) );
	$conditions = array();
	if ( 'pick' === $row['scope'] || ( 'except' === $row['scope'] && $targets ) ) {
		$conditions = array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array(
				array(
					array(
						'rule'     => 'post',
						'operator' => 'pick' === $row['scope'] ? 'is' : 'is_not',
						'value'    => $targets,
					),
				),
			),
		);
	}

	// The sale bar runs at weekends: a Schedule rule, so Addon Modules has
	// one snippet to say keeps its rules while the module is off.
	if ( 'promo' === $row['id'] ) {
		$conditions = array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'day_of_week', 'operator' => 'is', 'value' => array( '5', '6', '7' ) ) ) ),
		);
	}

	$code = $row['code'];
	// Paused for review: ScriptDock signed the code without the line that was
	// added later, straight in the database.
	if ( 'review' === $row['status'] && ! empty( $row['reviewLine'] ) ) {
		$lines = explode( "\n", $code );
		array_splice( $lines, $row['reviewLine'] - 1, 1 );
		$code = implode( "\n", $lines );
	}

	$snippet = new Snippet();
	$snippet->fill(
		array(
			'title'       => $row['name'],
			'description' => $row['desc'],
			'type'        => $types[ $row['type'] ],
			'location'    => $places[ $row['place'] ],
			'code'        => $code,
			'priority'    => $row['prio'],
			'tags'        => $row['tags'],
			'conditions'  => $conditions,
			'options'     => array_merge( Snippet::default_options(), array( 'test_mode' => ! empty( $row['test'] ) ) ),
			'active'      => (bool) $row['active'],
		)
	);
	$result = $snippet->save();
	if ( is_wp_error( $result ) ) {
		WP_CLI::error( $row['name'] . ': ' . $result->get_error_message() );
	}
	$made[ $row['id'] ] = $snippet->id;

	if ( 'review' === $row['status'] ) {
		$wpdb->update( $wpdb->posts, array( 'post_content' => $row['code'] ), array( 'ID' => $snippet->id ) );
		clean_post_cache( $snippet->id );
	}
	if ( 'error' === $row['status'] ) {
		wp_update_post(
			array(
				'ID'          => $snippet->id,
				'post_status' => 'draft',
			)
		);
		update_post_meta(
			$snippet->id,
			Snippet::META_ERROR,
			array(
				'message' => $row['errMsg'],
				// ScriptDock stores PHP without its opening <?php line, so the
				// design's line numbers are one ahead of the stored code.
				'line'    => (int) $row['errLine'] - ( 0 === strpos( ltrim( $row['code'] ), '<?php' ) ? 1 : 0 ),
				'time'    => $now - $row['upd'] * MINUTE_IN_SECONDS,
				'fatal'   => true,
				'url'     => $row['errWhere'],
			)
		);
	}
}

// Dates last, since every save above touched them.
foreach ( $data['snippets'] as $row ) {
	$ago = $row['upd'] * MINUTE_IN_SECONDS;
	$age( $made[ $row['id'] ], $ago, $ago + 2 * WEEK_IN_SECONDS );
	// The reviewed snippet was signed three weeks before its code changed.
	$saved = 'review' === $row['status'] ? 3 * WEEK_IN_SECONDS : $ago;
	foreach ( wp_get_post_revisions( $made[ $row['id'] ] ) as $revision ) {
		$age( $revision->ID, $saved );
	}
}

WP_CLI::log( 'Page code' );
// Products carry page code too (Ethiopia Yirgacheffe).
ScriptDock\Settings::update( array( 'page_post_types' => array( 'post', 'page', 'product' ) ) );
// The design ships with every addon module off; turn them on in Addon Modules.
ScriptDock\Settings::update( array( 'modules' => array_fill_keys( ScriptDock\Settings::MODULES, false ) ) );
foreach ( $data['pageCode'] as $item => $slots ) {
	$kind = isset( $ids[ $item ] ) ? 'post' : 'term';
	$id   = 'post' === $kind ? $ids[ $item ] : $terms[ $item ];
	$code = array(
		'head'     => isset( $slots['header'] ) ? $slots['header'] : '',
		'body'     => isset( $slots['body'] ) ? $slots['body'] : '',
		'content'  => isset( $slots['content'] ) ? $slots['content'] : '',
		'position' => isset( $data['pagePosition'][ $item ] ) ? $data['pagePosition'][ $item ] : 'after',
		'footer'   => isset( $slots['footer'] ) ? $slots['footer'] : '',
	);
	ScriptDock\Page_Scripts::save_for( $kind, $id, $code );
}
// The demo starts in the 2.0 shape, so there is nothing to migrate.
update_option(
	ScriptDock\Page_Code_Migration::OPTION,
	array(
		'converted' => array(),
		'split'     => array(),
		'notice'    => false,
		'time'      => time(),
	),
	false
);

WP_CLI::log( 'Header & Footer and site files' );
ScriptDock\Global_Scripts::save( $data['globals'] );
$files = array( 'on' => array() );
foreach ( $data['files'] as $file ) {
	// Every file has its contents; security.txt and llms.txt are switched off.
	$key                 = 'robots' === $file['id'] ? 'robots_txt' : $file['id'] . '_txt';
	$files[ $key ]       = $file['code'];
	$files['on'][ $key ] = (bool) $file['on'];
}
ScriptDock\Virtual_Files::save( $files );

ScriptDock\Compiler::rebuild();
wp_cache_flush();
WP_CLI::success( sprintf( 'Seeded %d snippets and page code on %d pages.', count( $made ), count( $data['pageCode'] ) ) );
