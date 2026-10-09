<?php
/**
 * REST API checks that run inside WordPress, through rest_do_request().
 * Run: wp eval-file /tests/rest.php --user=admin
 *
 * Creates its own snippets and tags (titled "REST test …") and removes them
 * at the end. Fatal errors during a trial run end the request, so those are
 * covered over HTTP by tests/check-rest.sh instead.
 *
 * @package ScriptDock
 */

use ScriptDock\Snippet;
use ScriptDock\Post_Type;

$failures = 0;
$check    = static function ( $label, $ok, $detail = '' ) use ( &$failures ) {
	WP_CLI::log( ( $ok ? '  PASS ' : '  FAIL ' ) . $label . ( $detail ? ' — ' . $detail : '' ) );
	if ( ! $ok ) {
		++$failures;
	}
};

$call = static function ( $method, $route, array $params = array() ) {
	$request = new WP_REST_Request( $method, '/scriptdock/v1' . $route );
	foreach ( $params as $key => $value ) {
		$request->set_param( $key, $value );
	}
	$response = rest_do_request( $request );
	return array( $response->get_status(), $response->get_data() );
};

$make = static function ( array $data ) {
	$snippet = new Snippet();
	$snippet->fill( $data + array( 'type' => 'html', 'location' => 'site_footer', 'code' => '<!-- rest test -->' ) );
	$snippet->save();
	return $snippet->id;
};

$created = array();
$make_tracked = static function ( array $data ) use ( $make, &$created ) {
	$id        = $make( $data );
	$created[] = $id;
	return $id;
};

$sentence = static function ( $id ) use ( $call ) {
	list( , $data ) = $call( 'GET', '/snippets/' . $id );
	return $data['targeting'];
};

WP_CLI::log( 'Targeting sentences' );
$page  = (int) get_option( 'sd_smoke_post' );
$ids   = array();
$ids[] = $make_tracked(
	array(
		'title'      => 'REST test page and device',
		'location'   => 'site_header',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array(
				array(
					array( 'rule' => 'page_type', 'operator' => 'is', 'value' => array( 'front_page' ) ),
					array( 'rule' => 'device', 'operator' => 'is', 'value' => array( 'mobile' ) ),
					array( 'rule' => 'logged_in', 'operator' => 'is', 'value' => array( 'logged_out' ) ),
				),
			),
		),
	)
);
$t = $sentence( end( $ids ) );
$check( 'placement, page and visitors, who before device', 'Runs in the site header on Front page, for logged-out visitors, on mobile and tablet.' === $t['text'], $t['text'] );
$check( 'short summary', array( 'Front page', 'Logged out', 'Mobile' ) === $t['summary'], implode( ' · ', $t['summary'] ) );
$chips = wp_list_pluck( array_filter( $t['parts'], static function ( $part ) {
	return isset( $part['chip'] );
} ), 'step' );
$check( 'chips carry their step', array( 'placement', 'content', 'audience', 'audience' ) === array_values( $chips ), implode( ',', $chips ) );

$ids[] = $make_tracked(
	array(
		'title'      => 'REST test union',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array(
				array( array( 'rule' => 'post', 'operator' => 'is', 'value' => array( $page ) ) ),
				array( array( 'rule' => 'url', 'operator' => 'contains', 'value' => array( '/blog' ) ) ),
			),
		),
	)
);
$t = $sentence( end( $ids ) );
$check( 'groups of pages read as a list', 'Runs in the site footer on Smoke post and URLs containing /blog.' === $t['text'], $t['text'] );
$check( 'list summary counts the rest', array( 'Smoke post + 1 more' ) === $t['summary'], implode( ' · ', $t['summary'] ) );

$ids[] = $make_tracked(
	array(
		'title'      => 'REST test hide',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'hide',
			'groups'  => array( array( array( 'rule' => 'page_type', 'operator' => 'is', 'value' => array( 'search', '404' ) ) ) ),
		),
	)
);
$t = $sentence( end( $ids ) );
$check( 'hiding reads as except', 'Runs in the site footer on every page except Search results and 404 page.' === $t['text'], $t['text'] );
$check( 'two page types are named in the list', array( 'Except Search results, 404 page' ) === $t['summary'], implode( ' · ', $t['summary'] ) );

$ids[] = $make_tracked(
	array(
		'title'      => 'REST test custom',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array(
				array(
					array( 'rule' => 'page_type', 'operator' => 'is', 'value' => array( 'page' ) ),
					array( 'rule' => 'url', 'operator' => 'contains', 'value' => array( '/shop' ) ),
				),
			),
		),
	)
);
$t = $sentence( end( $ids ) );
$check( 'two page rules that must both match are custom', $t['custom'] && array( 'Custom rules' ) === $t['summary'], $t['text'] );

$ids[] = $make_tracked(
	array(
		'title'      => 'REST test time',
		'schedule'   => array( 'start' => wp_date( 'Y' ) . '-10-01T09:00', 'end' => '' ),
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array(
				array(
					array( 'rule' => 'day_of_week', 'operator' => 'is', 'value' => array( '1', '2', '3', '4', '5' ) ),
					array( 'rule' => 'time_of_day', 'operator' => 'between', 'value' => array( 'from' => '09:00', 'to' => '17:00' ) ),
				),
			),
		),
	)
);
$t     = $sentence( end( $ids ) );
$facts = wp_list_pluck( $t['facts'], 'value', 'key' );
$check( 'weekdays collapse to a range', false !== strpos( $t['text'], 'on Mon–Fri' ), $t['text'] );
$check( 'time of day reads as a range', false !== strpos( $t['text'], ', 9:00 am–5:00 pm,' ), $t['text'] );
$check( 'schedule joins the sentence', false !== strpos( $t['text'], 'from 1 Oct at 9:00 am.' ), $t['text'] );
$check( 'facts list the time', isset( $facts['time'] ) && false !== strpos( $facts['time'], 'Mon–Fri' ), isset( $facts['time'] ) ? $facts['time'] : '' );

$ids[] = $make_tracked(
	array(
		'title'         => 'REST test hook',
		'type'          => 'php',
		'location'      => 'custom_hook',
		'location_args' => array( 'hook' => 'rest_test_hook' ),
		'code'          => 'echo 1;',
	)
);
$t = $sentence( end( $ids ) );
$check( 'hook name is a code chip', 'Runs on the rest_test_hook action.' === $t['text'] && ! empty( $t['parts'][1]['code'] ), $t['text'] );

WP_CLI::log( 'Linked library parts' );
$part_a = $make_tracked( array( 'title' => 'REST test part A' ) );
$part_b = $make_tracked( array( 'title' => 'REST test part B', 'location' => 'site_footer' ) );
foreach ( array( $part_a, $part_b ) as $part ) {
	update_post_meta( $part, ScriptDock\Snippet::META_GROUP, array( 'id' => 'resttestgroup', 'name' => 'REST test template' ) );
}
list( , $data ) = $call( 'GET', '/snippets/' . $part_b );
$check( 'a part names its set and every part', 'REST test template' === $data['group']['name'] && array( $part_a, $part_b ) === wp_list_pluck( $data['group']['parts'], 'id' ), wp_json_encode( $data['group'] ) );
list( , $data ) = $call( 'GET', '/snippets/' . $ids[0] );
$check( 'a snippet on its own has no set', null === $data['group'] );

WP_CLI::log( 'Scope for the list (Where it runs, See it on)' );
$scope_of = static function ( $id ) use ( $call ) {
	list( , $data ) = $call( 'GET', '/snippets/' . $id );
	return $data['scope'];
};
$picked = $make_tracked(
	array(
		'title'      => 'REST test scope pick',
		'location'   => 'site_header',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'post', 'operator' => 'is', 'value' => array( $page ) ) ) ),
		),
	)
);
$scope = $scope_of( $picked );
$check( 'one page picked reads as its title', 'pick' === $scope['mode'] && get_the_title( $page ) === $scope['text'] && $page === $scope['items'][0]['id'] && 'post' === $scope['items'][0]['kind'], wp_json_encode( $scope ) );
$except = $make_tracked(
	array(
		'title'      => 'REST test scope except',
		'location'   => 'site_footer',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'post', 'operator' => 'is_not', 'value' => array( $page ) ) ) ),
		),
	)
);
$scope = $scope_of( $except );
$check( 'all except reads Except <title>', 'except' === $scope['mode'] && 'Except ' . get_the_title( $page ) === $scope['text'], wp_json_encode( $scope ) );
$scope = $scope_of( $make_tracked( array( 'title' => 'REST test scope all' ) ) );
$check( 'no rules reads Entire site', 'all' === $scope['mode'] && 'Entire site' === $scope['text'], wp_json_encode( $scope ) );

WP_CLI::log( 'List, filters and counts' );
list( $status, $all ) = $call( 'GET', '/snippets', array( 'per_page' => 100 ) );
$check( 'list answers 200', 200 === $status );
$counts = $all['counts'];
// Every row, not just the first page: the site may have more than 100.
$rows = $all['items'];
for ( $list_page = 2; $list_page <= (int) $all['total_pages']; $list_page++ ) {
	list( , $more ) = $call( 'GET', '/snippets', array( 'per_page' => 100, 'page' => $list_page ) );
	$rows = array_merge( $rows, $more['items'] );
}
$check( 'paging through the list returns every snippet once', count( $rows ) === (int) $all['total'] && count( $rows ) === count( array_unique( wp_list_pluck( $rows, 'id' ) ) ), count( $rows ) . ' of ' . $all['total'] );
// Snippets with an error or a change to review count there, not as active or inactive.
$flagged = count(
	array_filter(
		$rows,
		static function ( $item ) {
			return $item['error'] || ! $item['trusted'];
		}
	)
);
$check( 'all is active + inactive + flagged', $counts['all'] === $counts['active'] + $counts['inactive'] + $flagged, wp_json_encode( $counts ) );
$check( 'rows carry scope and test mode', isset( $all['items'][0]['scope']['mode'], $all['items'][0]['scope']['text'] ) && array_key_exists( 'test_mode', $all['items'][0] ) );
list( , $php ) = $call( 'GET', '/snippets', array( 'type' => array( 'php' ), 'per_page' => 100 ) );
$check( 'type filter', $php['items'] && ! array_diff( array_unique( wp_list_pluck( $php['items'], 'type' ) ), array( 'php' ) ) );
list( , $found ) = $call( 'GET', '/snippets', array( 'search' => 'REST test union' ) );
$check( 'search by title', 1 === $found['total'], (string) $found['total'] );
list( , $found ) = $call( 'GET', '/snippets', array( 'search' => 'rest test -->' ) );
$check( 'search in code', $found['total'] >= 5, (string) $found['total'] );
list( , $found ) = $call( 'GET', '/snippets', array( 'orderby' => 'title', 'order' => 'asc', 'search' => 'REST test' ) );
$titles = wp_list_pluck( $found['items'], 'title' );
$sorted = $titles;
natcasesort( $sorted );
$check( 'sort by title', array_values( $sorted ) === $titles, implode( ', ', $titles ) );
list( , $paged ) = $call( 'GET', '/snippets', array( 'per_page' => 2, 'page' => 2 ) );
$check( 'pagination', 2 === count( $paged['items'] ) && 2 === $paged['page'] && $paged['total_pages'] >= 2 );
$check( 'no months facet (filters dropped in 2.0)', ! isset( $all['months'] ) );
list( $status ) = $call( 'GET', '/snippets', array( 'view' => 'nonsense' ) );
$check( 'bad view is rejected', 400 === $status, (string) $status );

WP_CLI::log( 'Switching on and off' );
$html = $make_tracked( array( 'title' => 'REST test toggle' ) );
list( $status, $data ) = $call( 'POST', '/snippets/' . $html . '/activate' );
$check( 'activate answers with the row', 200 === $status && $data['item']['active'] && $data['item']['running'], (string) $status );
$check( 'activate answers with counts', isset( $data['counts']['active'] ) );
list( $status, $data ) = $call( 'POST', '/snippets/' . $html . '/deactivate' );
$check( 'deactivate', 200 === $status && ! $data['item']['active'] );

$throws = $make_tracked( array( 'title' => 'REST test throws', 'type' => 'php', 'location' => 'php_everywhere', 'code' => "throw new Exception( 'rest test boom' );" ) );
list( $status, $data ) = $call( 'POST', '/snippets/' . $throws . '/activate' );
$check( 'a snippet that throws is refused', 422 === $status && 'scriptdock_test_error' === $data['code'], $status . ' ' . ( isset( $data['code'] ) ? $data['code'] : '' ) );
$check( 'the error names the line', isset( $data['data']['error']['line'] ) && 1 === $data['data']['error']['line'] );
$check( 'it stays switched off', 'draft' === get_post_status( $throws ) );
list( , $row ) = $call( 'GET', '/snippets/' . $throws );
$check( 'the error is recorded', ! empty( $row['error']['message'] ) && in_array( 'error', wp_list_pluck( $row['badges'], 'key' ), true ) );

$syntax = $make_tracked( array( 'title' => 'REST test syntax', 'type' => 'php', 'location' => 'php_everywhere', 'code' => 'echo 1' ) );
list( $status, $data ) = $call( 'POST', '/snippets/' . $syntax . '/activate' );
$check( 'a syntax error is refused', 422 === $status && 'scriptdock_syntax' === $data['code'], (string) $status );

$tampered = $make_tracked( array( 'title' => 'REST test tampered', 'active' => true ) );
global $wpdb;
$wpdb->update( $wpdb->posts, array( 'post_content' => '<!-- changed outside -->' ), array( 'ID' => $tampered ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
clean_post_cache( $tampered );
list( , $row ) = $call( 'GET', '/snippets/' . $tampered );
$check( 'a changed snippet is paused', $row['paused'] && ! $row['running'] && 'changed' === $row['signature'] );
$check( 'and badged', in_array( 'review', wp_list_pluck( $row['badges'], 'key' ), true ) );
$call( 'POST', '/snippets/' . $tampered . '/deactivate' );
list( $status, $data ) = $call( 'POST', '/snippets/' . $tampered . '/activate' );
$check( 'switching a changed snippet on is refused', 409 === $status && 'scriptdock_untrusted' === $data['code'], (string) $status );
list( , $review ) = $call( 'GET', '/snippets', array( 'view' => 'review' ) );
$check( 'review view', in_array( $tampered, wp_list_pluck( $review['items'], 'id' ), true ) );
$wpdb->update( $wpdb->posts, array( 'post_content' => "<!-- rest test -->\n<script src=\"https://cdn-analytics-cache.xyz/a.js\"></script>" ), array( 'ID' => $tampered ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
clean_post_cache( $tampered );
list( $status, $data ) = $call( 'GET', '/snippets/' . $tampered . '/changes' );
$check( 'changes compare with the last signed version', 200 === $status && 1 === $data['added'] && 0 === $data['removed'] && $data['base']['trusted'], wp_json_encode( array( $data['added'], $data['removed'], $data['base'] ) ) );
$check( 'changes name the new site', array( 'cdn-analytics-cache.xyz' ) === $data['domains'] && false !== strpos( $data['text'], 'cdn-analytics-cache.xyz' ), $data['text'] );
$kinds = wp_list_pluck( $data['lines'], 'type' );
$check( 'changes carry the added line', in_array( 'add', $kinds, true ) && ! in_array( 'remove', $kinds, true ) );
list( , $row ) = $call( 'GET', '/snippets/' . $tampered );
$check( 'the row carries the change summary', isset( $row['review']['text'] ) && $row['review']['text'] === $data['text'] );
$check( 'and the added line, for the editor to mark', 2 === $row['review']['line'], wp_json_encode( $row['review']['line'] ) );
list( $status ) = $call( 'POST', '/snippets/' . $tampered . '/duplicate' );
$check( 'a changed snippet cannot be duplicated before review', 409 === $status, (string) $status );
list( $status, $data ) = $call( 'PUT', '/snippets/' . $tampered, array( 'title' => 'REST test changed, renamed' ) );
$check( 'renaming a changed snippet does not approve it', 200 === $status && ! $data['item']['trusted'], (string) $status );
list( $status, $data ) = $call( 'POST', '/snippets/' . $tampered . '/approve' );
$check( 'approve trusts the current code', 200 === $status && $data['item']['trusted'] && null === $data['item']['review'], (string) $status );
list( , $log ) = $call( 'GET', '/snippets/' . $tampered . '/revisions' );
$marks = wp_list_pluck( $log['items'], 'approved' );
$check( 'the approved version is marked in the history, and only that one', true === $marks[0] && 1 === count( array_filter( $marks ) ) && $log['items'][0]['same'], wp_json_encode( $marks ) );
$quiet = $make_tracked( array( 'title' => 'REST test changed in the database', 'active' => true ) );
$wpdb->update( $wpdb->posts, array( 'post_content' => '<!-- changed in the database -->' ), array( 'ID' => $quiet ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
clean_post_cache( $quiet );
$before = count( wp_get_post_revisions( $quiet ) );
$call( 'POST', '/snippets/' . $quiet . '/approve' );
list( , $log ) = $call( 'GET', '/snippets/' . $quiet . '/revisions' );
$check( 'code changed straight in the database joins the history when approved', count( $log['items'] ) === $before + 1 && $log['items'][0]['approved'] && $log['items'][0]['same'], wp_json_encode( array( $before, count( $log['items'] ) ) ) );

WP_CLI::log( 'Run on demand' );
$demand = $make_tracked( array( 'title' => 'REST test on demand', 'type' => 'php', 'location' => 'on_demand', 'code' => "echo 'ran ok';" ) );
list( $status, $data ) = $call( 'POST', '/snippets/' . $demand . '/run' );
$check( 'run returns output', 200 === $status && 'ran ok' === $data['output'], wp_json_encode( $data ) );

WP_CLI::log( 'Duplicate, trash and delete' );
list( $status, $data ) = $call( 'POST', '/snippets/' . $html . '/duplicate' );
$copy      = $data['item']['id'];
$created[] = $copy;
$check( 'duplicate makes a switched-off copy', 201 === $status && ! $data['item']['active'] && false !== strpos( $data['item']['title'], '(copy)' ) );
list( $status, $data ) = $call( 'DELETE', '/snippets/' . $copy, array( 'force' => true ) );
$check( 'deleting outside the trash is refused', 409 === $status );
list( $status, $data ) = $call( 'DELETE', '/snippets/' . $copy );
$check( 'trash', 200 === $status && 'trash' === $data['item']['status'] );
list( , $trash ) = $call( 'GET', '/snippets', array( 'view' => 'trash' ) );
$check( 'trash view', in_array( $copy, wp_list_pluck( $trash['items'], 'id' ), true ) && $trash['counts']['trash'] >= 1 );
list( $status, $data ) = $call( 'POST', '/snippets/' . $copy . '/untrash' );
$check( 'untrash comes back switched off', 200 === $status && 'draft' === $data['item']['status'] );
$call( 'DELETE', '/snippets/' . $copy );
list( $status, $data ) = $call( 'DELETE', '/snippets/' . $copy, array( 'force' => true ) );
$check( 'delete permanently from the trash', 200 === $status && $data['deleted'] && ! get_post( $copy ) );

WP_CLI::log( 'The editor saves' );
list( $status, $data ) = $call(
	'POST',
	'/snippets',
	array(
		'title'  => 'REST test created',
		'type'   => 'html',
		'code'   => '<b>hello</b>',
		'notes'  => 'A note',
		'tags'   => array( 'REST test editor tag' ),
		'active' => true,
	)
);
$new = isset( $data['item']['id'] ) ? (int) $data['item']['id'] : 0;
$created[] = $new;
$check( 'create answers 201 with the whole snippet', 201 === $status && $new && '<b>hello</b>' === $data['item']['code'] && 'A note' === $data['item']['notes'], (string) $status );
$check( 'it is switched on, signed and tagged', $new && $data['item']['active'] && 'valid' === $data['item']['signature'] && array( 'REST test editor tag' ) === wp_list_pluck( $data['item']['tags'], 'name' ) && null === $data['notice'] );
$check( 'the placement is the default for the type', $new && 'site_header' === $data['item']['placement']['key'], $new ? $data['item']['placement']['key'] : '' );

list( $status, $data ) = $call( 'PUT', '/snippets/' . $new, array( 'title' => 'REST test renamed in the editor' ) );
$check( 'update changes only what it was sent', 200 === $status && 'REST test renamed in the editor' === $data['item']['title'] && '<b>hello</b>' === $data['item']['code'] && $data['item']['active'] );

list( , $data ) = $call( 'PUT', '/snippets/' . $new, array( 'title' => "REST test <meta> tag  for 25%cafe\n& more", 'notes' => "Line one <b>kept</b>\r\nLine two %20" ) );
$check( 'titles and notes keep text that looks like HTML or an encoded character', 'REST test <meta> tag for 25%cafe & more' === $data['item']['title'] && "Line one <b>kept</b>\nLine two %20" === $data['item']['notes'], wp_json_encode( array( $data['item']['title'], $data['item']['notes'] ) ) );

list( , $data ) = $call( 'PUT', '/snippets/' . $new, array( 'options' => array( 'shortcodes' => true ) ) );
$check( 'options merge into the saved ones, the rest keep their values', true === $data['item']['options']['shortcodes'] && true === $data['item']['options']['smart_tags'] && 'inline' === $data['item']['options']['output'], wp_json_encode( $data['item']['options'] ) );

list( $status, $data ) = $call(
	'POST',
	'/snippets',
	array(
		'title'  => 'REST test broken on create',
		'type'   => 'php',
		'code'   => "add_filter( 'rest_test_broken', function () {\n\treturn 1\n} );",
		'active' => true,
	)
);
$created[] = isset( $data['item']['id'] ) ? (int) $data['item']['id'] : 0;
$check( 'code that does not parse is saved and left switched off', 201 === $status && ! $data['item']['active'] && 'syntax' === $data['notice']['code'] && ! empty( $data['notice']['error']['line'] ), isset( $data['notice']['code'] ) ? $data['notice']['code'] : 'no notice' );

list( , $data ) = $call( 'PUT', '/snippets/' . $new, array( 'location' => 'custom_hook', 'location_args' => array( 'hook' => '' ), 'active' => true ) );
$check( 'a custom hook with no hook name is saved and left switched off', ! $data['item']['active'] && 'hook_missing' === $data['notice']['code'], isset( $data['notice']['code'] ) ? $data['notice']['code'] : 'no notice' );
list( , $data ) = $call( 'PUT', '/snippets/' . $new, array( 'location_args' => array( 'hook' => 'rest_test_hook' ), 'active' => true ) );
$check( 'and it goes on once the hook is named', $data['item']['active'] && null === $data['notice'] );

$wpdb->update( $wpdb->posts, array( 'post_content' => '<b>changed by hand</b>' ), array( 'ID' => $new ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
clean_post_cache( $new );
list( , $data ) = $call( 'GET', '/snippets/' . $new );
$check( 'a snippet changed outside ScriptDock reads as changed', 'changed' === $data['signature'], $data['signature'] );
list( , $data ) = $call( 'PUT', '/snippets/' . $new, array( 'code' => '<b>changed in the editor</b>' ) );
$check( 'saving it signs the code again', 'valid' === $data['item']['signature'] );

WP_CLI::log( 'Syntax checks and unsaved targeting' );
list( $status, $data ) = $call( 'POST', '/snippets/lint', array( 'type' => 'php', 'code' => "if ( true ) {\n\techo 'hi';" ) );
$check( 'lint reports the line', 200 === $status && ! empty( $data['error']['line'] ) && ! empty( $data['error']['message'] ), wp_json_encode( $data ) );
list( , $data ) = $call( 'POST', '/snippets/lint', array( 'type' => 'php', 'code' => "echo 'hi';" ) );
$check( 'lint stays quiet on good code', null === $data['error'], wp_json_encode( $data ) );

list( $status, $data ) = $call(
	'POST',
	'/snippets/describe',
	array(
		'type'       => 'html',
		'location'   => 'site_header',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'page_type', 'operator' => 'is', 'value' => array( 'front_page' ) ) ) ),
		),
	)
);
$check( 'describe answers for settings that are not saved yet', 200 === $status && 'Runs in the site header on Front page.' === $data['targeting']['text'], isset( $data['targeting']['text'] ) ? $data['targeting']['text'] : '' );

WP_CLI::log( 'The targeting wizard' );
list( $status, $options ) = $call( 'GET', '/targeting/options' );
$groups = wp_list_pluck( $options['catalogue'], 'key' );
$rules  = array();
foreach ( $options['catalogue'] as $group ) {
	foreach ( $group['rules'] as $entry ) {
		$rules[] = $entry['rule'];
	}
}
$check( 'the catalogue has every group', 200 === $status && array( 'page', 'request', 'user', 'device', 'datetime', 'site', 'woocommerce', 'advanced' ) === $groups, implode( ',', $groups ) );
$check( 'and every rule the engine evaluates', ! array_diff( array_keys( ScriptDock\Conditions::RULE_OPERATORS ), $rules ), implode( ',', array_diff( array_keys( ScriptDock\Conditions::RULE_OPERATORS ), $rules ) ) );
$woo = null;
foreach ( $options['catalogue'] as $group ) {
	if ( 'woocommerce' === $group['key'] ) {
		$woo = $group['rules'][0];
	}
}
$check( 'WooCommerce rules are listed but locked without the plugin', $woo && ( ScriptDock\Registry::woocommerce_active() ? '' === $woo['locked'] : '' !== $woo['locked'] ), $woo ? $woo['locked'] : 'missing' );
$check( 'the lists cover what the steps pick from', ! array_diff( array( 'post_types', 'page_templates', 'roles', 'languages', 'themes', 'plugins', 'taxonomies', 'page_type', 'day_of_week' ), array_keys( $options['lists'] ) ) );
$days = $options['lists']['day_of_week'];
$check( 'days carry a short name for the chips', 7 === count( $days ) && ! empty( $days[0]['short'] ), wp_json_encode( $days[0] ) );
$check( 'the site timezone comes with it', ! empty( $options['timezone'] ), isset( $options['timezone'] ) ? $options['timezone'] : '' );

list( $status, $content ) = $call( 'GET', '/targeting/content', array( 'type' => 'page', 'per_page' => 3 ) );
$check( 'content comes a page at a time', 200 === $status && count( $content['items'] ) <= 3 && $content['total'] >= 1 );
$first = $content['items'] ? $content['items'][0] : array();
$check( 'each item carries what a card draws', isset( $first['title'], $first['path'], $first['status'], $first['date_label'], $first['children'] ), wp_json_encode( array_keys( $first ) ) );
list( $status ) = $call( 'GET', '/targeting/content', array( 'type' => 'scriptdock_snippet' ) );
$check( 'a type that cannot be browsed is refused', 400 === $status, (string) $status );
list( , $one ) = $call( 'GET', '/targeting/content', array( 'include' => array( $page ) ) );
$check( 'known IDs can be looked up for the tray', 1 === count( $one['items'] ) && $page === $one['items'][0]['id'] );

list( $status, $terms ) = $call( 'GET', '/targeting/terms', array( 'taxonomy' => 'category' ) );
$check( 'terms come with their counts', 200 === $status && $terms['items'] && isset( $terms['items'][0]['count'], $terms['items'][0]['parent'] ) );
list( , $people ) = $call( 'GET', '/targeting/users', array( 'search' => 'admin' ) );
$check( 'users can be searched', ! empty( $people['items'] ) );

list( $status, $all ) = $call( 'POST', '/targeting/estimate', array( 'conditions' => array() ) );
$check( 'no rules means every page', 200 === $status && $all['exact'] && $all['count'] === $all['total'] );
list( , $pages_only ) = $call(
	'POST',
	'/targeting/estimate',
	array(
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'post_type', 'operator' => 'is', 'value' => array( 'page' ) ) ) ),
		),
	)
);
$check( 'a content rule counts what it matches', ! $pages_only['exact'] && $pages_only['count'] > 0 && $pages_only['count'] <= $pages_only['total'] );
list( , $visitor ) = $call(
	'POST',
	'/targeting/estimate',
	array(
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'device', 'operator' => 'is', 'value' => array( 'mobile' ) ) ) ),
		),
	)
);
$check( 'a visitor rule says it cannot be counted in advance', $visitor['visitor'] && $visitor['count'] === $visitor['total'] );

list( $status, $tested ) = $call(
	'POST',
	'/targeting/test-url',
	array(
		'url'   => 'https://example.com/shop/kettles/?utm_source=news',
		'rules' => array(
			array( 'operator' => 'contains', 'value' => array( '/shop' ) ),
			array( 'operator' => 'is', 'value' => array( '/about' ) ),
		),
	)
);
$check( 'the URL tester says which rule matched', 200 === $status && $tested['matches'] && array( 0 ) === $tested['matched'], wp_json_encode( $tested ) );
list( , $missed ) = $call( 'POST', '/targeting/test-url', array( 'url' => '/blog/', 'rules' => array( array( 'operator' => 'starts_with', 'value' => array( '/shop' ) ) ) ) );
$check( 'and when none does', ! $missed['matches'] );

WP_CLI::log( 'Conditions the wizard added' );
$wizard = $make_tracked(
	array(
		'title'      => 'REST test wizard rules',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array(
				array(
					array( 'rule' => 'post_type', 'operator' => 'is', 'value' => array( 'page' ) ),
					array( 'rule' => 'logged_in', 'operator' => 'is', 'value' => array( 'logged_out' ) ),
				),
				array(
					array( 'rule' => 'post', 'operator' => 'is', 'value' => array( $page ) ),
					array( 'rule' => 'logged_in', 'operator' => 'is', 'value' => array( 'logged_out' ) ),
				),
			),
		),
	)
);
$t = $sentence( $wizard );
$check( 'rules repeated in every group read as one clause', false !== strpos( $t['text'], 'for logged-out visitors' ) && false === strpos( $t['text'], 'custom rules' ), $t['text'] );

$themed = $make_tracked(
	array(
		'title'      => 'REST test theme rule',
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'active_theme', 'operator' => 'is', 'value' => array( get_stylesheet() ) ) ) ),
		),
	)
);
$saved_theme = ScriptDock\Snippet::get( $themed );
$check( 'the active theme rule survives saving', 'active_theme' === $saved_theme->conditions['groups'][0][0]['rule'] );
$check( 'and matches the theme in use', ScriptDock\Conditions::match( $saved_theme->conditions ) );
$check( 'a rule the engine does not know is dropped', array() === ScriptDock\Conditions::sanitize( array( 'enabled' => true, 'action' => 'show', 'groups' => array( array( array( 'rule' => 'not_a_rule', 'operator' => 'is', 'value' => array( 1 ) ) ) ) ) )['groups'] );

WP_CLI::log( 'History' );
$versioned = $make_tracked( array( 'title' => 'REST test history', 'code' => '<!-- one -->' ) );
foreach ( array( '<!-- two -->', '<!-- three -->' ) as $round ) {
	$call( 'PUT', '/snippets/' . $versioned, array( 'code' => $round ) );
}
list( $status, $log ) = $call( 'GET', '/snippets/' . $versioned . '/revisions' );
$check( 'the history lists every saved version', 200 === $status && count( $log['items'] ) >= 2, (string) count( $log['items'] ) );
$check( 'with who saved it and how big it was', ! empty( $log['items'][0]['author'] ) && isset( $log['items'][0]['lines'], $log['items'][0]['approved'], $log['items'][0]['same'] ) );
$check( 'the code as it stands leads the list', isset( $log['current'] ) && $log['current']['approved'] && $log['can_restore'] );
$oldest = end( $log['items'] )['id'];

list( $status, $one ) = $call( 'GET', '/snippets/' . $versioned . '/revisions/' . $oldest );
$check( 'one version carries its code and what changed since', 200 === $status && '<!-- one -->' === $one['code'] && '<!-- three -->' === $one['current'] && 1 === $one['diff']['added'] && 1 === $one['diff']['removed'], wp_json_encode( array( $one['code'], $one['diff']['added'], $one['diff']['removed'] ) ) );
$check( 'the newest version matches the code now', $log['items'][0]['same'] );
$check( 'versions saved in the editor are not marked as approved after review', ! in_array( true, wp_list_pluck( $log['items'], 'approved' ), true ) );
list( $status ) = $call( 'GET', '/snippets/' . $versioned . '/revisions/999999' );
$check( 'a version that is not this snippet is not found', 404 === $status, (string) $status );

list( $status, $back ) = $call( 'POST', '/snippets/' . $versioned . '/revisions/' . $oldest );
$check( 'restoring puts that code back', 200 === $status && '<!-- one -->' === $back['item']['code'] && 'restored' === $back['notice']['code'], (string) $status );
$check( 'and the code it replaced is still in the history', count( $back['item']['revisions']['latest'] ) >= 2 );

WP_CLI::log( 'Restoring code that cannot run' );
$brokenv = $make_tracked(
	array(
		'title'    => 'REST test restore broken',
		'type'     => 'php',
		'location' => 'php_frontend',
		'code'     => "add_filter( 'rest_test_broken_restore', function () {\n\treturn 1\n} );",
	)
);
$call( 'PUT', '/snippets/' . $brokenv, array( 'code' => "add_filter( 'rest_test_broken_restore', '__return_true' );", 'active' => true ) );
list( , $state ) = $call( 'GET', '/snippets/' . $brokenv );
$check( 'the good version is switched on', $state['active'] );
list( , $log ) = $call( 'GET', '/snippets/' . $brokenv . '/revisions' );
$first = end( $log['items'] )['id'];
list( $status, $restored ) = $call( 'POST', '/snippets/' . $brokenv . '/revisions/' . $first );
$check( 'restoring code that does not parse switches it off and says so', 200 === $status && ! $restored['item']['active'] && 'restored' !== $restored['notice']['code'], isset( $restored['notice']['code'] ) ? $restored['notice']['code'] : 'no notice' );
$check( 'the message explains what happened', false !== strpos( $restored['notice']['message'], 'Restored, but left switched off' ), $restored['notice']['message'] );

WP_CLI::log( 'Overview' );
list( $status, $over ) = $call( 'GET', '/overview' );
$check( 'the Overview answers in one request', 200 === $status && isset( $over['greeting'], $over['health'], $over['stats'], $over['recent'], $over['checklist'], $over['tip'], $over['library'] ) );
$check( 'the greeting names the person', false !== strpos( $over['greeting']['text'], wp_get_current_user()->display_name ) || false !== strpos( $over['greeting']['text'], wp_get_current_user()->first_name ), $over['greeting']['text'] );
$tiles = wp_list_pluck( $over['stats'], 'key' );
$check( 'four tiles, in the order the design sets', array( 'running', 'inactive', 'errors', 'pages' ) === $tiles, implode( ',', $tiles ) );
list( , $list ) = $call( 'GET', '/snippets' );
$running = 0;
foreach ( $over['stats'] as $tile ) {
	if ( 'running' === $tile['key'] ) {
		$running = $tile['count'];
	}
}
$check( 'the tiles agree with the list', $running === $list['counts']['running'], $running . ' vs ' . $list['counts']['running'] );
$check( 'recently edited is the newest first, at most five', count( $over['recent'] ) <= 5 && ( ! $over['recent'] || $over['recent'][0]['id'] === $list['items'][0]['id'] ) );
$check( 'the checklist counts what is done', $over['checklist']['total'] === count( $over['checklist']['items'] ) && $over['checklist']['done'] <= $over['checklist']['total'] );
$check( 'the library offers three to start from', 3 === count( $over['library']['cards'] ) && $over['library']['total'] > 3 );
$check( 'the safe mode link is a plain URL', false === strpos( $over['safeMode']['exit'], '&amp;' ), $over['safeMode']['exit'] );

$crashed = $make_tracked( array( 'title' => 'REST test overview error', 'type' => 'php', 'location' => 'php_frontend', 'code' => "echo 'hi';" ) );
update_post_meta(
	$crashed,
	ScriptDock\Snippet::META_ERROR,
	array(
		'message' => 'Call to undefined function rest_test_missing()',
		'line'    => 12,
		'fatal'   => true,
		'url'     => '/cart/',
		'time'    => time() - 300,
	)
);
ScriptDock\Notices::add_error( $crashed, 'REST test overview error', array( 'message' => 'Call to undefined function rest_test_missing()', 'line' => 12, 'time' => time() - 300 ) );
list( , $over ) = $call( 'GET', '/overview' );
$card = $over['health']['cards'] ? $over['health']['cards'][0] : array();
$check( 'a crash becomes a card with the line and the page', ! $over['health']['ok'] && isset( $card['body'] ) && false !== strpos( $card['body'], 'line 12' ) && false !== strpos( $card['body'], '/cart/' ), isset( $card['body'] ) ? $card['body'] : 'no card' );
$check( 'and the card can be dismissed the way the admin notice is', ! empty( $card['dismiss'] ) && false !== strpos( $card['dismiss'], 'scriptdock_dismiss_notice' ) );

WP_CLI::log( 'Header & Footer' );
$before_global = ScriptDock\Global_Scripts::get();
list( $status, $glob ) = $call( 'GET', '/global' );
$areas = wp_list_pluck( $glob['areas'], 'key' );
$check( 'the three areas come in order', 200 === $status && array( 'head', 'body', 'footer' ) === $areas, implode( ',', $areas ) );
$check( 'each area says where it prints: first in the head and body, last in the footer', 'wp_head · 1' === $glob['areas'][0]['hook'] && 'wp_body_open · 1' === $glob['areas'][1]['hook'] && 'wp_footer · last' === $glob['areas'][2]['hook'], wp_json_encode( wp_list_pluck( $glob['areas'], 'hook' ) ) );
$check( 'they print there', has_action( 'wp_head', array( ScriptDock\Global_Scripts::class, 'print_head' ) ) === 1 && has_action( 'wp_body_open', array( ScriptDock\Global_Scripts::class, 'print_body' ) ) === 1 && has_action( 'wp_footer', array( ScriptDock\Global_Scripts::class, 'print_footer' ) ) === PHP_INT_MAX );
list( $status, $saved_global ) = $call( 'POST', '/global', array( 'head' => '<meta name="rest-test-global">', 'head_priority' => 3 ) );
$check( 'saving keeps what it was not sent', 200 === $status && '<meta name="rest-test-global">' === $saved_global['item']['areas'][0]['code'] && $saved_global['item']['areas'][1]['code'] === $glob['areas'][1]['code'] );
$check( 'and has no priority to set any more', ! array_key_exists( 'priority', $saved_global['item']['areas'][0] ) && ! array_key_exists( 'head_priority', get_option( 'scriptdock_global' ) ) );
$check( 'and signs the code', $saved_global['item']['trusted'] );
$raw         = get_option( 'scriptdock_global' );
$raw['head'] = '<meta name="rest-test-tampered">';
$wpdb->update( $wpdb->options, array( 'option_value' => maybe_serialize( $raw ) ), array( 'option_name' => 'scriptdock_global' ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
wp_cache_flush();
list( , $after_edit ) = $call( 'GET', '/global' );
$check( 'code changed outside ScriptDock is not trusted', ! $after_edit['trusted'] );
list( $status ) = $call( 'POST', '/global', array( 'footer' => '<!-- rest test footer -->' ) );
$check( 'saving one area does not approve changes to the others', 409 === $status && ! ScriptDock\Global_Scripts::is_trusted(), (string) $status );
// Sites from before 2.0 kept a priority per area; it is dropped and the code stays approved.
ScriptDock\Global_Scripts::save( array( 'head' => '<meta name="rest-test-global">' ) );
$old_global                    = get_option( 'scriptdock_global' );
$old_global['head_priority']   = 99;
$old_global['footer_priority'] = -5;
update_option( 'scriptdock_global', $old_global );
$old_global['body_priority']   = 10;
update_option( 'scriptdock_global', $old_global );
delete_option( ScriptDock\Global_Scripts::ORDER_NOTICE );
ScriptDock\Global_Scripts::drop_priorities();
$check( 'old priorities are dropped, the code stays approved', ! array_key_exists( 'head_priority', get_option( 'scriptdock_global' ) ) && ScriptDock\Global_Scripts::is_trusted() );
// Only areas with code and a priority other than the old 10 are noted.
$check( 'the areas whose custom order no longer applies are noted first', array( 'head' ) === get_option( ScriptDock\Global_Scripts::ORDER_NOTICE ), wp_json_encode( get_option( ScriptDock\Global_Scripts::ORDER_NOTICE ) ) );
require_once ABSPATH . 'wp-admin/includes/class-wp-screen.php';
require_once ABSPATH . 'wp-admin/includes/screen.php';
$order_notice = static function ( $page ) {
	$_GET['page'] = $page;
	set_current_screen( 'toplevel_page_' . $page );
	ob_start();
	ScriptDock\Global_Scripts::order_notice();
	unset( $_GET['page'] );
	return ob_get_clean();
};
$shown = $order_notice( 'scriptdock-global' );
$check( 'a ScriptDock screen says so once, linking to Pages → Home', false !== strpos( $shown, 'Header &amp; Footer code now prints first in the head and last in the footer. Your custom order for Header no longer applies.' ) && false !== strpos( $shown, esc_url( ScriptDock\Admin\Pages_Page::home_url() ) ) && false !== strpos( $shown, 'scriptdock_dismiss_global_order' ), wp_strip_all_tags( $shown ) );
$check( 'other admin screens stay quiet', '' === $order_notice( 'some-other-plugin' ) );
update_option( ScriptDock\Global_Scripts::ORDER_NOTICE, array( 'head', 'footer' ) );
$check( 'two areas read as a list', false !== strpos( $order_notice( 'scriptdock-global' ), 'Your custom order for Header and Footer no longer applies.' ) );
delete_option( ScriptDock\Global_Scripts::ORDER_NOTICE );
$check( 'once dismissed it is gone', '' === $order_notice( 'scriptdock-global' ) );
// Sites that kept the default order get no notice.
$old_global                  = get_option( 'scriptdock_global' );
$old_global['head_priority'] = 10;
update_option( 'scriptdock_global', $old_global );
ScriptDock\Global_Scripts::drop_priorities();
$check( 'the default order leaves no notice', false === get_option( ScriptDock\Global_Scripts::ORDER_NOTICE ) );
$GLOBALS['current_screen'] = null;
ScriptDock\Global_Scripts::save( $before_global );

WP_CLI::log( 'Site Files' );
$before_files = ScriptDock\Virtual_Files::get();
$file_of      = static function ( $item, $key ) {
	foreach ( $item['files'] as $file ) {
		if ( $key === $file['key'] ) {
			return $file;
		}
	}
	return null;
};
// Before 2.0 a file was served whenever it had contents.
update_option( ScriptDock\Virtual_Files::OPTION, array( 'ads_txt' => 'google.com, pub-old, DIRECT', 'llms_txt' => '' ) );
$check( 'a pre-2.0 file with contents is still served', ScriptDock\Virtual_Files::is_live( 'ads_txt' ) && ! ScriptDock\Virtual_Files::is_live( 'llms_txt' ) );
list( $status, $files ) = $call( 'GET', '/files' );
$names = wp_list_pluck( $files['files'], 'name' );
$check( 'the files come in one list, robots.txt first', 200 === $status && array( 'robots.txt', 'ads.txt', 'app-ads.txt', 'security.txt', 'llms.txt' ) === $names, implode( ',', $names ) );
$check( 'each says where it is served', '/.well-known/security.txt' === $file_of( $files, 'security_txt' )['path'] && false !== strpos( $file_of( $files, 'ads_txt' )['address'], '/ads.txt' ) );
list( $status, $one ) = $call( 'POST', '/files/ads_txt', array( 'content' => 'google.com, pub-rest-test, DIRECT, f08c47fec0942fa0' ) );
$check( 'Save file saves just that file', 200 === $status && 'ads.txt saved' === $one['notice']['message'] && false !== strpos( $file_of( $one['item'], 'ads_txt' )['content'], 'pub-rest-test' ) && 'live' === $file_of( $one['item'], 'ads_txt' )['state'], $one['notice']['message'] );
list( , $off ) = $call( 'POST', '/files/ads_txt', array( 'on' => false ) );
$check( 'switching a file off stops serving it and keeps its contents', 'off' === $file_of( $off['item'], 'ads_txt' )['state'] && false !== strpos( $file_of( $off['item'], 'ads_txt' )['content'], 'pub-rest-test' ) && ! ScriptDock\Virtual_Files::is_live( 'ads_txt' ) && 'ads.txt turned off. WordPress default is used.' === $off['notice']['message'], $off['notice']['message'] );
list( , $on ) = $call( 'POST', '/files/ads_txt', array( 'on' => true ) );
$check( 'and on again', 'live' === $file_of( $on['item'], 'ads_txt' )['state'] && 'ads.txt is now live at /ads.txt' === $on['notice']['message'], $on['notice']['message'] );
list( $status ) = $call( 'POST', '/files/llms_txt', array( 'on' => true ) );
$check( 'an empty file cannot be switched on', 400 === $status, (string) $status );
list( , $robots ) = $call( 'POST', '/files/robots_txt', array( 'content' => 'User-agent: GPTBot' . "\n" . 'Disallow: /', 'mode' => 'replace', 'on' => true ) );
$check( 'robots.txt keeps its mode', 'replace' === $file_of( $robots['item'], 'robots_txt' )['mode'] && 'live' === $file_of( $robots['item'], 'robots_txt' )['state'] );
$check( 'and replaces the WordPress rules while it is on', 0 === strpos( apply_filters( 'robots_txt', "User-agent: *\nDisallow: /wp-admin/\n", true ), 'User-agent: GPTBot' ) );
$call( 'POST', '/files/robots_txt', array( 'on' => false ) );
$check( 'switched off, WordPress writes robots.txt again', 0 === strpos( apply_filters( 'robots_txt', "User-agent: *\nDisallow: /wp-admin/\n", true ), 'User-agent: *' ) );
list( $status ) = $call( 'POST', '/files/nonsense', array( 'content' => 'x' ) );
$check( 'a file ScriptDock does not serve is refused', in_array( $status, array( 400, 404 ), true ), (string) $status );
update_option( ScriptDock\Virtual_Files::OPTION, $before_files );

WP_CLI::log( 'Library' );
list( $status, $lib ) = $call( 'GET', '/library' );
$check( 'the library lists what ships with the plugin', 200 === $status && $lib['total'] > 40 && count( $lib['templates'] ) === $lib['total'] );
$cats = wp_list_pluck( $lib['categories'], 'key' );
$check( 'categories lead with All', 'all' === $cats[0] && count( $cats ) === count( ScriptDock\Library::categories() ) + 1 );
$ga4 = null;
foreach ( $lib['templates'] as $template ) {
	if ( 'ga4' === $template['id'] ) {
		$ga4 = $template;
	}
}
$check( 'a template carries its fields and parts', $ga4 && 1 === count( $ga4['fields'] ) && 'measurement_id' === $ga4['fields'][0]['key'] && 1 === count( $ga4['snippets'] ) );
list( $status, $bad ) = $call( 'POST', '/library/ga4', array( 'values' => array( 'measurement_id' => 'nope' ) ) );
$check( 'a value in the wrong format is refused', 400 === $status && 'measurement_id' === $bad['data']['field'], (string) $status );
list( $status, $made ) = $call( 'POST', '/library/ga4', array( 'values' => array( 'measurement_id' => 'G-RESTTEST01' ), 'activate' => false ) );
$check( 'adding a template creates its snippet', 201 === $status && 1 === count( $made['created'] ) && ! $made['created'][0]['active'], (string) $status );
$created_id = $made['created'][0]['id'];
$created[]  = $created_id;
$snippet    = ScriptDock\Snippet::get( $created_id );
$check( 'with the value filled in and the library as its source', false !== strpos( $snippet->code, 'G-RESTTEST01' ) && 'library:ga4' === $snippet->source );
list( , $lib_again ) = $call( 'GET', '/library' );
$ga4_again = null;
foreach ( $lib_again['templates'] as $template ) {
	if ( 'ga4' === $template['id'] ) {
		$ga4_again = $template;
	}
}
$check( 'and the card knows the site has it', $ga4_again['added'] && '' !== $ga4_again['edit_url'] );
$templates_by_id = array();
foreach ( $lib_again['templates'] as $template ) {
	$templates_by_id[ $template['id'] ] = $template;
}
$check( 'placeholders read in capitals, the way the editor marks them', false !== strpos( $templates_by_id['ga4']['snippets'][0]['code'], '%%MEASUREMENT_ID%%' ) && '%%MEASUREMENT_ID%%' === $templates_by_id['ga4']['fields'][0]['token'] );
$check( 'fields carry their error and hint', 'Use the format G-XXXXXXXXXX' === $templates_by_id['ga4']['fields'][0]['error'] && '' !== $templates_by_id['ga4']['fields'][0]['help'] );
$check( 'Organization schema and Smooth scrolling are in the library', 'seo' === $templates_by_id['organization-schema']['category'] && 'content' === $templates_by_id['smooth-scrolling']['category'] );
// The six templates with a stricter ID rule.
$too_loose = array(
	array( 'ga4', 'measurement_id', 'G-AB12' ),
	array( 'gtm', 'container_id', 'GTM-ABCDEFGHIJ' ),
	array( 'clarity', 'project_id', 'abc1234' ),
	array( 'meta-pixel', 'pixel_id', '12345678901234' ),
	array( 'linkedin-insight', 'partner_id', '1234' ),
	array( 'organization-schema', 'org_url', 'http://lumen.coffee' ),
);
$refused = array();
foreach ( $too_loose as $case ) {
	list( $status, $bad ) = $call( 'POST', '/library/' . $case[0], array( 'values' => array( $case[1] => $case[2], 'org_name' => 'Lumen' ) ) );
	if ( 400 === $status && $case[1] === $bad['data']['field'] ) {
		$refused[] = $case[0];
	}
}
$check( 'IDs outside the stricter rules are refused', count( $too_loose ) === count( $refused ), implode( ',', $refused ) );
list( $status ) = $call( 'POST', '/library/ga4', array( 'values' => array( 'measurement_id' => 'G-RESTTEST01' ), 'placements' => array( array( 'location' => 'php_everywhere' ) ) ) );
$check( 'a placement the code cannot go to is refused', 400 === $status, (string) $status );
// Google Tag Manager: two linked parts, each with its own placement, the pages shared.
$gtm_rules = array(
	'enabled' => true,
	'action'  => 'show',
	'groups'  => array( array( array( 'rule' => 'post', 'operator' => 'is', 'value' => array( (string) $page ) ) ) ),
);
list( $status, $gtm ) = $call(
	'POST',
	'/library/gtm',
	array(
		'values'     => array( 'container_id' => 'GTM-REST7' ),
		'placements' => array( array( 'location' => 'site_header' ), array( 'location' => 'site_footer' ) ),
		'conditions' => $gtm_rules,
		'consent'    => 'marketing',
		'activate'   => true,
	)
);
$gtm_ids   = wp_list_pluck( $gtm['created'], 'id' );
$created   = array_merge( $created, $gtm_ids );
$gtm_parts = array_map( array( ScriptDock\Snippet::class, 'get' ), $gtm_ids );
$groups    = array_map(
	static function ( $id ) {
		return get_post_meta( $id, ScriptDock\Snippet::META_GROUP, true );
	},
	$gtm_ids
);
$check( 'a two-part template adds two linked snippets', 201 === $status && 2 === count( $gtm_ids ) && $groups[0]['id'] === $groups[1]['id'] && 'Google Tag Manager' === $groups[0]['name'], wp_json_encode( $groups ) );
$check( 'each part goes where it was put', 'site_header' === $gtm_parts[0]->location && 'site_footer' === $gtm_parts[1]->location && 'Tag Manager (head)' === $gtm_parts[0]->title );
$check( 'the pages, consent and switch apply to both', $gtm_parts[0]->conditions['groups'] === $gtm_parts[1]->conditions['groups'] && array( (string) $page ) === $gtm_parts[1]->conditions['groups'][0][0]['value'] && 'marketing' === $gtm_parts[1]->options['consent'] && $gtm_parts[0]->active && $gtm_parts[1]->active );
$check( 'the toast says both are running', '2 snippets added and running' === $gtm['notice']['message'], $gtm['notice']['message'] );
list( , $gtm_editor ) = $call( 'GET', '/snippets/' . $gtm_ids[0] );
$check( 'and the editor sees them as one set', 2 === count( $gtm_editor['group']['parts'] ) );
// Open both in the editor instead: added switched off, the ID still to fill.
list( $status, $later ) = $call( 'POST', '/library/gtm', array( 'values' => array(), 'unfinished' => true, 'activate' => true ) );
$later_ids = wp_list_pluck( $later['created'], 'id' );
$created   = array_merge( $created, $later_ids );
$later_one = ScriptDock\Snippet::get( $later_ids[0] );
$check( 'unfinished parts are added switched off, placeholders kept', 201 === $status && ! $later_one->active && false !== strpos( $later_one->code, '%%CONTAINER_ID%%' ) && false !== strpos( $later['notice']['message'], 'Finish them in the editor' ), $later['notice']['message'] );
// Free text inside JSON is escaped, not trusted.
list( $status, $org ) = $call( 'POST', '/library/organization-schema', array( 'values' => array( 'org_name' => 'Lumen "Coffee" </script>', 'org_url' => 'https://lumen.coffee/' ) ) );
$created[] = $org['created'][0]['id'];
$org_code  = ScriptDock\Snippet::get( $org['created'][0]['id'] )->code;
$escaped   = '"name": "Lumen \\"Coffee\\" ' . chr( 92 ) . 'u003C/script' . chr( 92 ) . 'u003E"';
$check( 'a company name cannot break out of the schema', 201 === $status && false !== strpos( $org_code, $escaped ) && false === strpos( $org_code, 'Coffee" </script>' ), $org_code );
$check( 'and the logo sits on the site address', false !== strpos( $org_code, '"logo": "https://lumen.coffee/logo.png"' ) );
// "Open in the editor instead": the first save records the template.
list( $status, $from_lib ) = $call( 'POST', '/snippets', array( 'type' => 'css', 'title' => 'REST smooth scrolling', 'code' => 'html { scroll-behavior: smooth; }', 'location' => 'site_header', 'library' => 'smooth-scrolling' ) );
$created[] = $from_lib['item']['id'];
list( $status_bogus, $not_lib ) = $call( 'POST', '/snippets', array( 'type' => 'css', 'title' => 'REST not from the library', 'code' => 'a { color: red; }', 'library' => 'no-such-template' ) );
$created[] = $not_lib['item']['id'];
list( , $lib_after ) = $call( 'GET', '/library' );
$smooth = null;
foreach ( $lib_after['templates'] as $template ) {
	if ( 'smooth-scrolling' === $template['id'] ) {
		$smooth = $template;
	}
}
$check( 'a snippet saved from the editor records its template', 201 === $status && 'library:smooth-scrolling' === ScriptDock\Snippet::get( $from_lib['item']['id'] )->source, (string) $status );
$check( 'and the card shows Added', $smooth && $smooth['added'] && false !== strpos( $smooth['edit_url'], 'snippet=' . $from_lib['item']['id'] ) );
$check( 'a template that does not exist is not recorded', 201 === $status_bogus && '' === ScriptDock\Snippet::get( $not_lib['item']['id'] )->source );
list( , $described ) = $call( 'POST', '/snippets/describe', array( 'type' => 'html', 'location' => 'site_header', 'conditions' => $gtm_rules ) );
$check( 'the setup modal can sum up the pages', 'pick' === $described['scope']['mode'] && 1 === count( $described['scope']['items'] ), wp_json_encode( $described['scope'] ) );

WP_CLI::log( 'WordPress lists: the Code column' );
$check( 'the column reads like the design', '2 page code · 1 snippet' === ScriptDock\Admin\Page_Column::words( 2, 1 ) && '3 snippets' === ScriptDock\Admin\Page_Column::words( 0, 3 ) && '' === ScriptDock\Admin\Page_Column::words( 0, 0 ) );
$column_page = wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'REST column page', 'post_status' => 'publish' ) );
ScriptDock\Page_Scripts::save( $column_page, array( 'head' => '<meta name="rest-column">', 'footer' => '<!-- rest column -->' ) );
$column_snip = $make_tracked( array( 'title' => 'REST column snippet', 'conditions' => array( 'enabled' => true, 'action' => 'show', 'groups' => array( array( array( 'rule' => 'post', 'operator' => 'is', 'value' => array( (string) $column_page ) ) ) ) ) ) );
$check( 'a page with two slots and a snippet picked for it', '2 page code · 1 snippet' === ScriptDock\Admin\Page_Column::label( $column_page ), ScriptDock\Admin\Page_Column::label( $column_page ) );
$actions = ScriptDock\Admin\Page_Column::row_actions( array( 'edit' => 'Edit', 'trash' => 'Trash' ), get_post( $column_page ) );
$check( 'Page code sits right after Edit', array( 'edit', 'scriptdock_page_code', 'trash' ) === array_keys( $actions ) && false !== strpos( $actions['scriptdock_page_code'], 'data-post="' . $column_page . '"' ) );
$slots = ScriptDock\Page_Scripts::slot_info();
$check( 'each slot says where it prints and on which hook', 'wp_head · 50' === $slots[0]['hook']['after'] && 'the_content · before · 10' === $slots[2]['hook']['before'] && 'wp_footer · 21' === $slots[3]['hook']['after'] );
wp_delete_post( $column_page, true );

WP_CLI::log( 'Per-page turn-offs from before 2.0' );
$off_page = wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'REST turned off here', 'post_status' => 'publish' ) );
$off_snip = $make_tracked( array( 'title' => 'REST site-wide for turn-off', 'location' => 'site_footer' ) );
$off_snippet         = ScriptDock\Snippet::get( $off_snip );
$off_snippet->active = true;
$off_snippet->save();
// The old sidebar stored the turn-off in the page's own code entry.
ScriptDock\Page_Scripts::save( $off_page, array( 'head' => '<meta name="rest-off">', 'disable' => array( $off_snip ) ) );
list( , $off_plan ) = $call( 'GET', '/pages/post/' . $off_page );
$off_row = null;
foreach ( $off_plan['blocks'] as $block ) {
	if ( 'snippet-' . $off_snip === $block['key'] ) {
		$off_row = $block;
	}
}
$check( 'a snippet turned off on a page is still skipped there, marked as off here', $off_row && 'skipped' === $off_row['status'] && true === $off_row['off_here'], wp_json_encode( $off_row ) );
// The block editor saves page code through the post's meta: the turn-off stays.
$meta_save = new WP_REST_Request( 'POST', '/wp/v2/pages/' . $off_page );
$meta_save->set_param( 'meta', array( ScriptDock\Page_Scripts::META => array_merge( ScriptDock\Page_Scripts::get( $off_page ), array( 'footer' => '<!-- rest box save -->', 'v' => 2 ) ) ) );
$meta_response = rest_do_request( $meta_save );
$after_box     = ScriptDock\Page_Scripts::get( $off_page );
$check( 'saving page code from the block editor keeps the turn-off', 200 === $meta_response->get_status() && in_array( $off_snip, array_map( 'intval', $after_box['disable'] ), true ) && '<!-- rest box save -->' === $after_box['footer'], (string) $meta_response->get_status() );
// "Turn off all site-wide code here", from before 2.0.
ScriptDock\Page_Scripts::save( $off_page, array( 'disable_all' => true ) );
list( , $all_plan ) = $call( 'GET', '/pages/post/' . $off_page );
$site_wide_off = array_filter(
	$all_plan['blocks'],
	static function ( $block ) {
		return in_array( $block['kind'], array( 'snippet', 'global' ), true ) && 'skipped' === $block['status'] && 'site-wide code is off on this page' === $block['reason'];
	}
);
$check( 'the old turn-everything-off is still respected and marked', $site_wide_off && ! in_array( false, wp_list_pluck( $site_wide_off, 'off_here' ), true ), (string) count( $site_wide_off ) );
wp_delete_post( $off_page, true );

WP_CLI::log( 'Import & Export' );
list( $status, $tools ) = $call( 'GET', '/tools' );
$check( 'the import screen answers', 200 === $status && isset( $tools['sources'], $tools['export']['cli'] ) );
$check( 'the export list names every snippet', count( $tools['snippets'] ) === count( ScriptDock\Snippets::query() ) && isset( $tools['snippets'][0]['title'], $tools['snippets'][0]['type'] ) );
$payload = ScriptDock\Import_Export::export( array( $created_id ) );
$check( 'an export leaves settings out unless asked', ! isset( $payload['settings'] ) );
$with = ScriptDock\Import_Export::export( array( $created_id ), true );
$check( 'with settings, it has them and the Header & Footer code, never the safe mode key', isset( $with['settings']['revisions'], $with['global']['footer'] ) && ! isset( $with['settings']['safe_mode_key'] ) );
list( $status, $exported ) = $call( 'GET', '/snippets/export', array( 'ids' => array( $created_id ), 'settings' => true ) );
$check( 'and the export endpoint offers it', 200 === $status && isset( $exported['data']['settings'] ) );
$had_imported = get_option( ScriptDock\Rest\Tools_Controller::IMPORTED_OPTION );
$json = ScriptDock\Import_Export::to_json( $payload );
list( $status, $seen ) = $call( 'POST', '/tools/preview', array( 'json' => $json, 'name' => 'rest-export.json' ) );
$check( 'a snippet the site already has is skipped', 200 === $status && 'skip' === $seen['rows'][0]['status'] && 'Skipped: you already have this snippet' === $seen['rows'][0]['note'] && 'rest-export.json' === $seen['from'], wp_json_encode( $seen['rows'] ) );
// Same name with other spacing and case, same code: still the same snippet.
$same = $payload;
$same['snippets'][0]['title'] = '  ' . strtoupper( $payload['snippets'][0]['title'] ) . ' ';
list( , $seen_same ) = $call( 'POST', '/tools/preview', array( 'json' => ScriptDock\Import_Export::to_json( $same ) ) );
$check( 'case and spaces in the name do not count', 'skip' === $seen_same['rows'][0]['status'] );
// Same name, other code: it comes in renamed.
$other = $payload;
$other['snippets'][0]['code'] = '<!-- REST different code -->';
list( , $seen_other ) = $call( 'POST', '/tools/preview', array( 'json' => ScriptDock\Import_Export::to_json( $other ) ) );
$renamed = $payload['snippets'][0]['title'] . ' (imported)';
$check( 'the same name with other code is renamed, not skipped', 'ready' === $seen_other['rows'][0]['status'] && $renamed === $seen_other['rows'][0]['title'] && 'Same name as an existing snippet · renamed' === $seen_other['rows'][0]['note'], wp_json_encode( $seen_other['rows'][0] ) );
list( , $got_other ) = $call( 'POST', '/tools/import', array( 'json' => ScriptDock\Import_Export::to_json( $other ) ) );
$created = array_merge( $created, $got_other['ids'] );
$check( 'and imported under that name', 1 === $got_other['imported'] && $renamed === ScriptDock\Snippet::get( $got_other['ids'][0] )->title );
// A copy under a new name, and one that loads a script from an unknown domain.
$payload['snippets'][0]['title'] = 'REST import copy';
$payload['snippets'][]           = array_merge( $payload['snippets'][0], array( 'title' => 'REST import unknown', 'code' => '<script src="https://cdn.unknown-rest.example/x.js"></script>' ) );
$payload['snippets'][]           = array_merge( $payload['snippets'][0], array( 'title' => 'REST import known', 'code' => '<script async src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>' ) );
$json = ScriptDock\Import_Export::to_json( $payload );
list( , $seen ) = $call( 'POST', '/tools/preview', array( 'json' => $json ) );
$check( 'the preview sorts snippets into ready, needs review and skipped', array( 'ready', 'review', 'ready' ) === wp_list_pluck( $seen['rows'], 'status' ) && 'Needs review: loads code from an unknown domain' === $seen['rows'][1]['note'], wp_json_encode( wp_list_pluck( $seen['rows'], 'status' ) ) );
$check( 'and saves nothing', ! get_posts( array( 'post_type' => 'scriptdock_snippet', 'title' => 'REST import copy', 'post_status' => 'any', 'fields' => 'ids' ) ) );
list( $status, $imported ) = $call( 'POST', '/tools/import', array( 'json' => $json, 'activate' => true ) );
$created = array_merge( $created, $imported['ids'] );
$copies  = array_map( array( ScriptDock\Snippet::class, 'get' ), $imported['ids'] );
$check( 'importing adds them all switched off, tagged imported', 200 === $status && 3 === $imported['imported'] && ! array_filter( wp_list_pluck( $copies, 'active' ) ) && in_array( 'imported', $copies[0]->tags, true ), wp_json_encode( $imported ) );
$check( 'code from an unknown domain waits for review', ! $copies[1]->is_trusted() && $copies[0]->is_trusted() && $copies[2]->is_trusted() && 1 === $imported['review'] );
list( , $paused ) = $call( 'GET', '/snippets/' . $imported['ids'][1] );
$check( 'and says it was imported, naming the domain', 'import' === $paused['review']['reason'] && false !== strpos( $paused['review']['text'], 'cdn.unknown-rest.example' ), wp_json_encode( $paused['review'] ) );
$copies[1]->save( true );
list( , $approved ) = $call( 'GET', '/snippets/' . $imported['ids'][1] );
$check( 'approving it clears that', $approved['trusted'] && ! get_post_meta( $imported['ids'][1], ScriptDock\Snippet::META_IMPORT_REVIEW, true ) );
$check( 'the toast says they are off, and the list shows what came in', '3 snippets imported, all switched off' === $imported['notice']['message'] && false !== strpos( $imported['list'], 'tag=' ), $imported['notice']['message'] );
$check( 'importing ticks the checklist', (bool) get_option( ScriptDock\Rest\Tools_Controller::IMPORTED_OPTION ) );
if ( ! $had_imported ) {
	delete_option( ScriptDock\Rest\Tools_Controller::IMPORTED_OPTION );
}
// WPCode's export file: a plain list, each snippet with its code_type.
$wpcode_json = wp_json_encode(
	array(
		array( 'id' => 9, 'title' => 'REST WPCode header', 'code' => '<meta name="rest-wpcode">', 'code_type' => 'html', 'location' => 'site_wide_header', 'auto_insert' => 1, 'priority' => 5, 'tags' => array( 'seo' ), 'note' => 'From WPCode' ),
		array( 'id' => 10, 'title' => 'REST WPCode shortcode', 'code' => 'echo 1;', 'code_type' => 'php', 'location' => '', 'auto_insert' => 0 ),
	)
);
$wpcode = ScriptDock\Import_Export::read_file( $wpcode_json );
$check( 'a WPCode export file is read', 'wpcode' === $wpcode['format'] && 'site_header' === $wpcode['items'][0]['location'] && 5 === $wpcode['items'][0]['priority'] && 'From WPCode' === $wpcode['items'][0]['description'] && 'on_demand' !== $wpcode['items'][1]['location'], wp_json_encode( wp_list_pluck( $wpcode['items'], 'location' ) ) );
list( $status, $sample ) = $call( 'POST', '/tools/preview', array( 'sample' => true ) );
$check( 'the sample export previews', 200 === $status && 6 === count( $sample['rows'] ) && 'sample-export.json' === $sample['from'] && 1 <= $sample['counts']['review'], wp_json_encode( $sample['counts'] ) );
// A file with settings and Header & Footer code applies them only when asked.
$settings_before = ScriptDock\Settings::all();
$global_before   = ScriptDock\Global_Scripts::get();
delete_option( ScriptDock\Global_Scripts::REVISIONS );
ScriptDock\Global_Scripts::save( array( 'head' => '<meta name="rest-before-import">', 'body' => '', 'footer' => '<!-- rest footer before -->' ) );
$with_extras             = ScriptDock\Import_Export::export( array( $created_id ), true );
$with_extras['snippets'][0]['title'] = 'REST import with extras';
$with_extras['settings']['revisions']     = 7;
$with_extras['settings']['safe_mode_key'] = 'aaaaaaaaaaaaaaaaaaaaaaaa';
$with_extras['global'] = array( 'head' => '<meta name="rest-from-file">', 'body' => '', 'footer' => '' );
$extras_json = ScriptDock\Import_Export::to_json( $with_extras );
list( , $seen_extras ) = $call( 'POST', '/tools/preview', array( 'json' => $extras_json ) );
$check( 'the preview says what the file would replace', array( 'Settings', 'Header' ) === $seen_extras['extras'], wp_json_encode( $seen_extras['extras'] ) );
list( , $plain ) = $call( 'POST', '/tools/import', array( 'json' => $extras_json ) );
$created = array_merge( $created, $plain['ids'] );
$check( 'left unticked, nothing but snippets changes', array() === $plain['applied'] && $settings_before['revisions'] === ScriptDock\Settings::get( 'revisions' ) && '<meta name="rest-before-import">' === ScriptDock\Global_Scripts::get()['head'] );
$with_extras['snippets'][0]['title'] = 'REST import with extras, applied';
list( , $applied ) = $call( 'POST', '/tools/import', array( 'json' => ScriptDock\Import_Export::to_json( $with_extras ), 'extras' => true ) );
$created = array_merge( $created, $applied['ids'] );
$now     = ScriptDock\Global_Scripts::get();
$check( 'ticked, the settings and the areas with code are replaced', array( 'Settings', 'Header' ) === $applied['applied'] && 7 === ScriptDock\Settings::get( 'revisions' ) && '<meta name="rest-from-file">' === $now['head'] && '<!-- rest footer before -->' === $now['footer'] && ScriptDock\Global_Scripts::is_trusted(), wp_json_encode( $applied['applied'] ) );
$check( 'never the safe mode key', $settings_before['safe_mode_key'] === ScriptDock\Settings::get( 'safe_mode_key' ) );
$check( 'the toast says what was replaced', false !== strpos( $applied['notice']['message'], 'Replaced: Settings, Header' ), $applied['notice']['message'] );
list( , $global_now ) = $call( 'GET', '/global' );
$check( 'Header & Footer offers the code from before', is_array( $global_now['replaced'] ) && 0 === $global_now['replaced']['index'] );
list( , $restored ) = $call( 'POST', '/global/revisions/0', array( 'action' => 'restore' ) );
$check( 'and restoring puts it back, approved, and lets the copy go', '<meta name="rest-before-import">' === ScriptDock\Global_Scripts::get()['head'] && ScriptDock\Global_Scripts::is_trusted() && null === $restored['item']['replaced'] && ! ScriptDock\Global_Scripts::revisions() );
// Keeping the imported code deletes the copy too.
ScriptDock\Global_Scripts::keep_revision( 'import' );
list( , $kept ) = $call( 'POST', '/global/revisions/0', array( 'action' => 'dismiss' ) );
$check( 'keeping the imported code deletes the saved copy', null === $kept['item']['replaced'] && ! ScriptDock\Global_Scripts::revisions() );
update_option( ScriptDock\Settings::OPTION, $settings_before );
ScriptDock\Settings::flush();
ScriptDock\Global_Scripts::save( $global_before );
delete_option( ScriptDock\Global_Scripts::REVISIONS );
list( $status, $broken_json ) = $call( 'POST', '/tools/import', array( 'json' => '{not json' ) );
$check( 'a file that is not an export is refused', 400 === $status, (string) $status );

// Code Snippets' own export leaves out whatever is at its default, the
// "run everywhere" scope included.
$cs_items = ScriptDock\Import_Export::parse(
	wp_json_encode(
		array(
			'generator' => 'Code Snippets v3.10.2',
			'snippets'  => array(
				array(
					'id'       => 7,
					'name'     => 'REST test CS global',
					'code'     => "add_filter( 'rest_test_cs', '__return_true' );",
					'priority' => 5,
					'language' => 'php',
				),
				array(
					'name'  => 'REST test CS css',
					'code'  => '.x{}',
					'scope' => 'site-css',
				),
			),
		)
	)
);
$check(
	'a Code Snippets export without a scope is PHP that runs everywhere',
	is_array( $cs_items ) && 'REST test CS global' === $cs_items[0]['title'] && 'php' === $cs_items[0]['type'] && 'php_everywhere' === $cs_items[0]['location'] && 5 === $cs_items[0]['priority'] && 'css' === $cs_items[1]['type'],
	wp_json_encode( $cs_items )
);

WP_CLI::log( 'Settings' );
$before_settings = ScriptDock\Settings::all();
list( $status, $settings ) = $call( 'GET', '/settings' );
$check( 'settings come with what they mean here', 200 === $status && isset( $settings['values'], $settings['safe']['url'], $settings['tamper']['on'], $settings['php']['available'], $settings['about']['version'] ) );
$check( 'the safe mode link is a working URL', false !== strpos( $settings['safe']['url'], 'scriptdock_safe_mode' ) && false === strpos( $settings['safe']['url'], '&amp;' ) );
list( , $saved_settings ) = $call( 'POST', '/settings', array( 'values' => array( 'minify_css' => false, 'revisions' => 7 ) ) );
$check( 'saving changes only what it was sent', false === $saved_settings['item']['values']['minify_css'] && 7 === $saved_settings['item']['values']['revisions'] && $saved_settings['item']['values']['admin_bar'] === $before_settings['admin_bar'] );
list( , $capped ) = $call( 'POST', '/settings', array( 'values' => array( 'revisions' => 9999 ) ) );
$check( 'and keeps values in range', 200 === $capped['item']['values']['revisions'], (string) $capped['item']['values']['revisions'] );
$old_link = $settings['safe']['url'];
list( , $new_link ) = $call( 'POST', '/settings/safe-link' );
$check( 'a new safe mode link replaces the old one', $new_link['item']['safe']['url'] !== $old_link );
list( , $chosen ) = $call( 'POST', '/settings', array( 'values' => array( 'safe_mode_key' => 'aaaaaaaaaaaaaaaaaaaaaaaa' ) ) );
$check( 'nobody can choose the safe mode key', $chosen['item']['safe']['url'] === $new_link['item']['safe']['url'] );
// 2.0 settings: what Settings saves, and what each does.
list( , $two ) = $call( 'POST', '/settings', array( 'values' => array( 'code_size' => 14, 'alert_email' => 'not an email', 'line_wrap' => true, 'test_mode_default' => true ) ) );
$check( 'code size takes only Small, Medium or Large, and a bad address is dropped', 13 === $two['item']['values']['code_size'] && '' === $two['item']['values']['alert_email'] && $two['item']['values']['line_wrap'] && $two['item']['values']['test_mode_default'], wp_json_encode( $two['item']['values'] ) );
list( , $two ) = $call( 'POST', '/settings', array( 'values' => array( 'code_size' => 15, 'alert_email' => 'alerts@example.com' ) ) );
$check( 'and keeps good values', 15 === $two['item']['values']['code_size'] && 'alerts@example.com' === ScriptDock\Crash_Email::recipient() );
$check( 'the screen knows the fallback address and the setup tour', '' !== $two['item']['admin_email'] && false !== strpos( $two['item']['tour'], 'scriptdock-setup' ) );
$sent_to = null;
$catch   = static function ( $return, $atts ) use ( &$sent_to ) {
	$sent_to = $atts['to'];
	return true;
};
add_filter( 'pre_wp_mail', $catch, 10, 2 );
list( $status, $tested ) = $call( 'POST', '/settings/test-email', array( 'to' => 'typed@example.com' ) );
$check( 'Send a test goes to the address typed in', 200 === $status && 'typed@example.com' === $sent_to && 'Test alert sent to typed@example.com' === $tested['notice']['message'], (string) $status );
list( $status ) = $call( 'POST', '/settings/test-email', array( 'to' => 'nope' ) );
$check( 'and refuses an address that is not one', 400 === $status, (string) $status );
remove_filter( 'pre_wp_mail', $catch, 10 );
// Safe mode for every visitor.
$reset_safe = static function () {
	$prop = new ReflectionProperty( ScriptDock\Safe_Mode::class, 'active' );
	$prop->setAccessible( true );
	$prop->setValue( null, null );
};
list( , $safe_on ) = $call( 'POST', '/settings/safe-mode', array( 'on' => true ) );
$reset_safe();
$check( 'the Safe mode switch stops snippets for everyone, straight away', ScriptDock\Safe_Mode::is_active() && $safe_on['item']['safe']['site_wide'] );
list( , $after_save ) = $call( 'POST', '/settings', array( 'values' => array( 'revisions' => 21 ) ) );
$check( 'and Save settings leaves it as it is', $after_save['item']['safe']['site_wide'] && ! array_key_exists( 'safe_mode', $after_save['item']['values'] ) );
list( , $safe_off ) = $call( 'POST', '/settings/safe-mode', array( 'on' => false ) );
$reset_safe();
$check( 'and off again', ! ScriptDock\Safe_Mode::is_active() && 'Safe mode is off. Snippets are running again.' === $safe_off['notice']['message'], $safe_off['notice']['message'] );
$check( 'each role says whether it can be let in', isset( $safe_off['item']['roles']['editor']['ok'] ) && $safe_off['item']['roles']['editor']['exists'] );
// Access: editors only when let in, never PHP, never settings.
$access_user = get_current_user_id();
$access_ed   = wp_insert_user( array( 'user_login' => 'rest_test_access_editor', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $access_ed );
$check( 'an editor has no access by default', ! ScriptDock\Capabilities::can_manage() );
ScriptDock\Settings::update( array( 'role_editor' => true ) );
wp_set_current_user( $access_ed );
$check( 'let in, an editor can manage HTML, CSS and JavaScript', ScriptDock\Capabilities::can_manage() );
$check( 'but never PHP', ! ScriptDock\Capabilities::can_manage_php() );
$check( 'and never the settings', ! ScriptDock\Capabilities::can_manage_settings() );
list( $status ) = $call( 'GET', '/settings' );
$check( 'so the settings answer no', 403 === $status, (string) $status );
list( $status ) = $call( 'POST', '/settings/modules', array( 'module' => 'url', 'on' => true ) );
$check( 'Addon Modules too', 403 === $status, (string) $status );
list( $status ) = $call( 'GET', '/snippets' );
$check( 'while the snippets answer', 200 === $status, (string) $status );
wp_set_current_user( $access_user );
ScriptDock\Settings::update( array( 'role_editor' => false ) );
require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( $access_ed );
$check( 'an administrator can always manage settings', ScriptDock\Capabilities::can_manage_settings() );
ScriptDock\Settings::update( array( 'alert_email' => '', 'code_size' => 13, 'line_wrap' => false, 'test_mode_default' => false, 'safe_mode' => false ) );
$modules_before = ScriptDock\Settings::modules();
list( , $mods ) = $call( 'POST', '/settings', array( 'values' => array( 'modules' => array( 'audience' => true, 'bogus' => true ) ) ) );
$check( 'addon modules save, unknown ones are dropped', array( 'audience' => true, 'devices' => false, 'schedule' => false, 'url' => false ) === $mods['item']['values']['modules'], wp_json_encode( $mods['item']['values']['modules'] ) );
list( , $mods ) = $call( 'POST', '/settings', array( 'values' => array( 'minify_css' => true ) ) );
$check( 'and stay when other settings save', true === $mods['item']['values']['modules']['audience'] );
// The Addon Modules screen switches one module at a time.
$minify_before = ScriptDock\Settings::get( 'minify_css' );
list( $status, $switched ) = $call( 'POST', '/settings/modules', array( 'module' => 'schedule', 'on' => true ) );
$check( 'a module switches on by itself', 200 === $status && true === $switched['modules']['schedule'] && true === $switched['modules']['audience'] && false === $switched['modules']['devices'], wp_json_encode( $switched ) );
list( , $switched ) = $call( 'POST', '/settings/modules', array( 'module' => 'audience', 'on' => false ) );
$check( 'and off, leaving the others', false === $switched['modules']['audience'] && true === $switched['modules']['schedule'] && ScriptDock\Settings::modules() === $switched['modules'] );
$check( 'and every other setting', ScriptDock\Settings::get( 'minify_css' ) === $minify_before );
list( $status ) = $call( 'POST', '/settings/modules', array( 'module' => 'bogus', 'on' => true ) );
$check( 'an unknown module is refused', 400 === $status, (string) $status );
$module_user = get_current_user_id();
$subscriber  = wp_insert_user( array( 'user_login' => 'rest_test_modules', 'user_pass' => wp_generate_password(), 'role' => 'subscriber' ) );
wp_set_current_user( $subscriber );
list( $status ) = $call( 'POST', '/settings/modules', array( 'module' => 'url', 'on' => true ) );
wp_set_current_user( $module_user );
require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( $subscriber );
$check( 'and so is anyone who cannot manage ScriptDock', 403 === $status && ! ScriptDock\Settings::modules()['url'], (string) $status );
// Rules a module set keep running when it is off; the screen counts them and
// the list can show just those snippets.
$module_rule = static function ( $rule, $operator, $value ) {
	return array(
		'enabled' => true,
		'action'  => 'show',
		'groups'  => array( array( array( 'rule' => $rule, 'operator' => $operator, 'value' => $value ) ) ),
	);
};
$counts_before = ScriptDock\Module_Rules::counts();
$uses_audience = $make_tracked( array( 'title' => 'REST module audience', 'conditions' => $module_rule( 'logged_in', 'is', array( 'yes' ) ) ) );
$url_contains  = $make_tracked( array( 'title' => 'REST module url contains', 'conditions' => $module_rule( 'url', 'contains', array( '/shop' ) ) ) );
$url_starts    = $make_tracked( array( 'title' => 'REST module url starts', 'conditions' => $module_rule( 'url', 'starts_with', array( '/shop' ) ) ) );
$counts_after  = ScriptDock\Module_Rules::counts();
$check( 'each module counts the snippets carrying its rules', 1 === $counts_after['audience'] - $counts_before['audience'] && 1 === $counts_after['url'] - $counts_before['url'] && $counts_after['devices'] === $counts_before['devices'], wp_json_encode( $counts_after ) );
list( $status, $module_list ) = $call( 'GET', '/snippets', array( 'module' => 'url', 'per_page' => 100 ) );
$module_ids = wp_list_pluck( $module_list['items'], 'id' );
$check( 'the list shows just the snippets with a module’s rules', 200 === $status && in_array( $url_starts, $module_ids, true ) && ! in_array( $url_contains, $module_ids, true ) && ! in_array( $uses_audience, $module_ids, true ), wp_json_encode( $module_ids ) );
list( $status ) = $call( 'GET', '/snippets', array( 'module' => 'bogus' ) );
$check( 'and refuses a module it does not know', 400 === $status, (string) $status );
$call( 'POST', '/settings', array( 'values' => array( 'modules' => $modules_before ) ) );
$had_page_types = get_option( ScriptDock\Rest\Settings_Controller::PAGE_TYPES_OPTION );
$call( 'POST', '/settings', array( 'values' => array( 'page_post_types' => $before_settings['page_post_types'] ) ) );
$check( 'saving page-script types ticks the checklist', (bool) get_option( ScriptDock\Rest\Settings_Controller::PAGE_TYPES_OPTION ) );
if ( ! $had_page_types ) {
	delete_option( ScriptDock\Rest\Settings_Controller::PAGE_TYPES_OPTION );
}
// Written as it was, key included: saving through Settings::sanitize() would keep the new key.
update_option( ScriptDock\Settings::OPTION, $before_settings );

WP_CLI::log( 'Bulk' );
$b1 = $make_tracked( array( 'title' => 'REST test bulk one' ) );
$b2 = $make_tracked( array( 'title' => 'REST test bulk two' ) );
list( $status, $data ) = $call( 'POST', '/snippets/bulk', array( 'action' => 'activate', 'ids' => array( $b1, $b2, $syntax ) ) );
$check( 'bulk activate reports each snippet', 200 === $status && array( $b1, $b2 ) === $data['done'] && 1 === count( $data['failed'] ) && $syntax === $data['failed'][0]['id'] );
list( , $data ) = $call( 'POST', '/snippets/bulk', array( 'action' => 'add_tag', 'ids' => array( $b1, $b2 ), 'tag' => 'REST test tag' ) );
$tag = get_term_by( 'name', 'REST test tag', Post_Type::TAXONOMY );
$check( 'bulk add tag creates the tag', $tag && array( $b1, $b2 ) === $data['done'] );
list( , $tagged ) = $call( 'GET', '/snippets', array( 'tag' => array( $tag->term_id ) ) );
$check( 'tag filter', 2 === $tagged['total'] );
list( , $data ) = $call( 'POST', '/snippets/bulk', array( 'action' => 'trash', 'ids' => array( $b1, $b2 ) ) );
$check( 'bulk trash', 'trash' === get_post_status( $b1 ) && 'trash' === get_post_status( $b2 ) );
list( , $data ) = $call( 'POST', '/snippets/bulk', array( 'action' => 'untrash', 'ids' => array( $b1 ) ) );
$check( 'bulk untrash', 'draft' === get_post_status( $b1 ) );

WP_CLI::log( 'Export' );
list( $status, $data ) = $call( 'GET', '/snippets/export', array( 'ids' => array( $b1 ) ) );
$check( 'export one', 200 === $status && 1 === count( $data['data']['snippets'] ) && preg_match( '/^REST-test-bulk-one-\d{4}-\d{2}-\d{2}\.json$/', $data['filename'] ), isset( $data['filename'] ) ? $data['filename'] : '' );

WP_CLI::log( 'Tags' );
list( $status, $data ) = $call( 'POST', '/tags', array( 'name' => 'REST test other' ) );
$other = isset( $data['id'] ) ? $data['id'] : 0;
$check( 'create a tag', 201 === $status && 0 === $data['count'] );
list( $status ) = $call( 'POST', '/tags', array( 'name' => 'REST test other' ) );
$check( 'duplicate names are refused', 409 === $status );
list( , $tags ) = $call( 'GET', '/tags' );
$by = wp_list_pluck( $tags, 'count', 'name' );
$check( 'counts include switched-off snippets', isset( $by['REST test tag'] ) && 1 === $by['REST test tag'], wp_json_encode( $by ) );
list( $status, $data ) = $call( 'PUT', '/tags/' . $other, array( 'name' => 'REST test renamed' ) );
$check( 'rename', 200 === $status && 'REST test renamed' === $data['name'] );
list( $status ) = $call( 'PUT', '/tags/' . $other, array( 'name' => 'REST test tag' ) );
$check( 'renaming onto another tag is refused', 409 === $status );
list( $status, $data ) = $call( 'POST', '/tags/' . $tag->term_id . '/merge', array( 'into' => $other ) );
$check( 'merge moves snippets and removes the tag', 200 === $status && 1 === $data['into']['count'] && ! get_term( $tag->term_id, Post_Type::TAXONOMY ) );
list( $status ) = $call( 'DELETE', '/tags/' . $other );
$check( 'delete a tag', 200 === $status && ! get_term( $other, Post_Type::TAXONOMY ) );

WP_CLI::log( 'An admin who cannot edit PHP: may remove code, not add or run it' );
$admin = get_current_user_id();
$php   = $make_tracked( array( 'title' => 'REST test PHP rights', 'type' => 'php', 'location' => 'php_everywhere', 'code' => "add_filter( 'rest_test_filter', '__return_true' );" ) );
$again = new Snippet();
$again->fill( array( 'code' => "add_filter( 'rest_test_filter', '__return_false' );" ) + get_object_vars( Snippet::get( $php ) ) );
$again->id = $php;
$again->save(); // A second version, so there is a revision to restore.
$revision = current( wp_get_post_revisions( $php ) );
$plain    = $make_tracked( array( 'title' => 'REST test plain markup', 'code' => '<!-- plain -->' ) );
$live     = $make_tracked( array( 'title' => 'REST test PHP live', 'type' => 'php', 'location' => 'php_everywhere', 'code' => "add_filter( 'rest_test_live', '__return_true' );", 'active' => true ) );

add_role( 'rest_test_manager', 'REST test manager', array( 'read' => true, 'manage_options' => true, 'unfiltered_html' => true ) );
$manager = wp_insert_user( array( 'user_login' => 'rest_test_manager', 'user_pass' => wp_generate_password(), 'role' => 'rest_test_manager' ) );
wp_set_current_user( $manager );
$check( 'the test user can manage snippets but not PHP', ScriptDock\Capabilities::can_manage() && ! ScriptDock\Capabilities::can_manage_php() );
list( $status ) = $call( 'POST', '/snippets/' . $php . '/activate' );
$check( 'cannot switch a PHP snippet on', 403 === $status, (string) $status );
list( $status, $data ) = $call( 'POST', '/snippets/' . $live . '/deactivate' );
$check( 'can switch a live PHP snippet off', 200 === $status && ! $data['item']['active'], (string) $status );
$check( 'and the row says it cannot go back on', isset( $data['item'] ) && ! $data['item']['can_activate'] && $data['item']['can_deactivate'] && '' !== $data['item']['locked_reason'] );
list( $status ) = $call( 'POST', '/snippets/' . $live . '/activate' );
$check( 'cannot switch it back on', 403 === $status, (string) $status );
list( $status ) = $call( 'POST', '/snippets/' . $php . '/duplicate' );
$check( 'cannot duplicate a PHP snippet', 403 === $status, (string) $status );
list( $status ) = $call( 'POST', '/snippets', array( 'title' => 'REST test not allowed', 'type' => 'php', 'code' => "echo 'hi';" ) );
$check( 'cannot create a PHP snippet', 403 === $status, (string) $status );
list( $status ) = $call( 'PUT', '/snippets/' . $php, array( 'title' => 'REST test renamed PHP' ) );
$check( 'cannot edit a PHP snippet', 403 === $status, (string) $status );
list( $status ) = $call( 'PUT', '/snippets/' . $plain, array( 'type' => 'php', 'code' => "echo 'hi';" ) );
$check( 'cannot turn a markup snippet into PHP', 403 === $status, (string) $status );
list( $status ) = $call( 'POST', '/snippets/lint', array( 'type' => 'php', 'code' => "echo 'hi';" ) );
$check( 'cannot check PHP syntax', 403 === $status, (string) $status );
list( , $php_log ) = $call( 'GET', '/snippets/' . $php . '/revisions' );
$check( 'the history says restoring is not available', ! $php_log['can_restore'] && '' !== $php_log['reason'], $php_log['reason'] );
if ( $php_log['items'] ) {
	list( $status ) = $call( 'POST', '/snippets/' . $php . '/revisions/' . $php_log['items'][0]['id'] );
	$check( 'and refuses a restore', 403 === $status, (string) $status );
}
list( $status, $data ) = $call( 'PUT', '/snippets/' . $plain, array( 'title' => 'REST test plain renamed' ) );
$check( 'can still edit markup', 200 === $status && 'REST test plain renamed' === $data['item']['title'], (string) $status );
list( $status ) = $call(
	'PUT',
	'/snippets/' . $plain,
	array(
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'php_function', 'operator' => 'is', 'value' => array( 'rest_test_callback' ) ) ) ),
		),
	)
);
$check( 'cannot add a PHP function condition', 403 === $status, (string) $status );
list( $status ) = $call( 'POST', '/snippets/' . $demand . '/run' );
$check( 'cannot run a PHP snippet', 403 === $status, (string) $status );
$check( 'cannot restore a PHP revision', is_wp_error( ScriptDock\Snippets::revision_restore_error( Snippet::get( $php ) ) ) );
require_once ABSPATH . 'wp-admin/includes/revision.php';
// Admin hooks load in wp-admin only; attach this one the way it is there.
add_filter( 'wp_prepare_revision_for_js', array( ScriptDock\Admin\Admin::class, 'revision_for_js' ), 10, 3 );
$screen = wp_prepare_revisions_for_js( get_post( $php ), $revision ? $revision->ID : 0 );
$urls   = wp_list_pluck( $screen['revisionData'], 'restoreUrl' );
$check( 'the revisions screen offers no restore', $urls && ! array_filter( $urls ) );
$wpdb->update( $wpdb->posts, array( 'post_content' => "add_filter( 'rest_test_changed', '__return_true' );" ), array( 'ID' => $php ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
clean_post_cache( $php );
list( $status ) = $call( 'POST', '/snippets/' . $php . '/approve' );
$check( 'cannot approve changed PHP', 403 === $status, (string) $status );
list( $status ) = $call( 'DELETE', '/snippets/' . $php );
$check( 'can trash a PHP snippet', 200 === $status && 'trash' === get_post_status( $php ), (string) $status );
list( $status ) = $call( 'POST', '/snippets/' . $php . '/untrash' );
$check( 'can untrash it, switched off', 200 === $status && 'draft' === get_post_status( $php ), (string) $status );
$call( 'DELETE', '/snippets/' . $php );
list( $status ) = $call( 'DELETE', '/snippets/' . $php, array( 'force' => true ) );
$check( 'can delete it permanently', 200 === $status && ! get_post( $php ), (string) $status );
wp_set_current_user( $admin );
$check( 'an admin who can edit PHP may restore revisions', null === ScriptDock\Snippets::revision_restore_error( Snippet::get( $demand ) ) );
require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( $manager );
remove_role( 'rest_test_manager' );

WP_CLI::log( 'First run' );
$was_onboarded = get_option( ScriptDock\Admin\Onboarding_Page::OPTION );
delete_option( ScriptDock\Admin\Onboarding_Page::OPTION );
$check( 'a fresh install has setup waiting', ! ScriptDock\Admin\Onboarding_Page::done() );

$mail = array();
$spy  = static function ( $null, $atts ) use ( &$mail ) {
	$mail = $atts;
	return true;
};
add_filter( 'pre_wp_mail', $spy, 10, 2 );
$had_link = ScriptDock\Safe_Mode::link_saved();
list( $status, $data ) = $call( 'POST', '/onboarding/email-link' );
remove_filter( 'pre_wp_mail', $spy );
$me = wp_get_current_user();
$check( 'the safe mode link can be emailed', 200 === $status, (string) $status );
// The link is a password in all but name, so it only ever goes to the
// address on the account asking for it.
$check( 'it goes to the asker and nobody else', isset( $mail['to'] ) && $me->user_email === $mail['to'] && $me->user_email === $data['sent'] );
$check( 'the email carries the link', isset( $mail['message'] ) && false !== strpos( $mail['message'], ScriptDock\Safe_Mode::recovery_url() ) );
$check( 'emailing it ticks the checklist', ScriptDock\Safe_Mode::link_saved() );
if ( ! $had_link ) {
	delete_user_option( get_current_user_id(), ScriptDock\Safe_Mode::LINK_SAVED );
}

list( $status ) = $call( 'POST', '/onboarding/done' );
$check( 'setup can be marked done', 200 === $status && ScriptDock\Admin\Onboarding_Page::done(), (string) $status );

if ( $was_onboarded ) {
	update_option( ScriptDock\Admin\Onboarding_Page::OPTION, $was_onboarded, true );
}

WP_CLI::log( 'The email sent when a snippet is switched off' );
$crashed = $make( array( 'title' => 'REST test crashed', 'type' => 'php', 'code' => 'return 1;' ) );
$created[] = $crashed;
$mail = array();
$spy  = static function ( $null, $atts ) use ( &$mail ) {
	$mail = $atts;
	return true;
};
add_filter( 'pre_wp_mail', $spy, 10, 2 );
$sent = ScriptDock\Crash_Email::send(
	get_post( $crashed ),
	array(
		'message' => 'Call to undefined function wc_get_customer_order_count()',
		'line'    => 12,
		'time'    => time(),
		'url'     => '/cart/',
	)
);
remove_filter( 'pre_wp_mail', $spy );
$body = isset( $mail['message'] ) ? $mail['message'] : '';
$check( 'it goes to the site admin', get_option( 'admin_email' ) === $sent, $sent );
$check( 'the subject names the snippet', isset( $mail['subject'] ) && false !== strpos( $mail['subject'], 'REST test crashed' ) );
$check( 'the body is HTML', 0 === strpos( $body, '<!DOCTYPE html>' ) );
$check( 'it shows the error, the line and the page', false !== strpos( $body, 'wc_get_customer_order_count' ) && false !== strpos( $body, 'Line</strong> 12' ) && false !== strpos( $body, '/cart/' ) );
$check( 'it links to the snippet and to Settings', false !== strpos( $body, esc_url( ScriptDock\Snippets::edit_url( $crashed ) ) ) && false !== strpos( $body, esc_url( ScriptDock\Settings::page_url() ) ) );
// Email clients strip <style>, so every rule has to be on the element.
$check( 'it carries no stylesheet', false === stripos( $body, '<style' ) && false === stripos( $body, '<link' ) );
$check( 'wp_mail is left as it was', ! has_filter( 'wp_mail_content_type' ) && ! has_action( 'phpmailer_init' ) );

WP_CLI::log( 'Page code, saved with the post by the block editor' );
$page = wp_insert_post(
	array(
		'post_type'    => 'page',
		'post_title'   => 'REST test page',
		'post_status'  => 'publish',
		'post_content' => 'Page for the page code checks.',
	)
);
$page_meta = static function ( $value ) use ( $page ) {
	$request = new WP_REST_Request( 'POST', '/wp/v2/pages/' . $page );
	$request->set_body_params( array( 'meta' => array( ScriptDock\Page_Scripts::META => $value ) ) );
	$response = rest_do_request( $request );
	$data     = $response->get_data();
	return array( $response->get_status(), isset( $data['meta'][ ScriptDock\Page_Scripts::META ] ) ? $data['meta'][ ScriptDock\Page_Scripts::META ] : null );
};

list( $status, $saved ) = $page_meta(
	array(
		'head'        => '<meta name="rest-test" content="1">',
		'content'     => '<p>rest content</p>',
		'position'    => 'before',
		'disable'     => array( 11, 11, 0, 12 ),
		'disable_all' => false,
	)
);
$check( 'the block editor can save page code', 200 === $status, (string) $status );
$check( 'the signature comes back with it', $saved && $saved['sig'], 'so the editor is not left dirty' );
$check( 'the switched-off list is tidied', $saved && array( 11, 12 ) === $saved['disable'], wp_json_encode( $saved ? $saved['disable'] : null ) );
$check( 'the Content position is kept', $saved && 'before' === $saved['position'] );

$stored = ScriptDock\Page_Scripts::get( $page );
$check( 'saved page code is trusted', ScriptDock\Page_Scripts::is_trusted( $page, $stored ) );
$check( 'code put straight into the database is not', ! ScriptDock\Page_Scripts::is_trusted( $page, array_merge( $stored, array( 'head' => '<script>bad()</script>' ) ) ) );
$check( 'nor is a moved Content block', ! ScriptDock\Page_Scripts::is_trusted( $page, array_merge( $stored, array( 'position' => 'after' ) ) ) );

list( , $saved ) = $page_meta( array( 'head' => '', 'content' => '', 'disable' => array(), 'disable_all' => false ) );
$check( 'clearing it removes the meta', ! metadata_exists( 'post', $page, ScriptDock\Page_Scripts::META ) );

$page_editor = wp_insert_user( array( 'user_login' => 'rest_test_page_editor', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $page_editor );
$page_meta( array( 'head' => '<style>body { display: none; }</style>' ) );
wp_set_current_user( $admin );
$check( 'an editor without ScriptDock rights cannot add page code', '' === trim( ScriptDock\Page_Scripts::get( $page )['head'] ) );

// Pages saved before 2.0 read in the new shape until they are migrated.
update_post_meta( $page, ScriptDock\Page_Scripts::META, array( 'css' => '.old {}', 'js' => 'old();', 'before' => '<p>b</p>', 'disable' => 'all' ) );
$page_cache = new ReflectionProperty( ScriptDock\Page_Scripts::class, 'cache' );
$page_cache->setAccessible( true );
$page_cache->setValue( null, array() );
$legacy = ScriptDock\Page_Scripts::get( $page );
$check( 'page code in the older shape still reads', true === $legacy['disable_all'] && array() === $legacy['disable'] );
$check( 'old CSS reads as a style tag in Head', false !== strpos( $legacy['head'], "<style>\n.old {}\n</style>" ), $legacy['head'] );
$check( 'old JavaScript reads as a script tag in Footer', false !== strpos( $legacy['footer'], "<script>\nold();\n</script>" ), $legacy['footer'] );
$check( 'old before-content reads as Content, before', '<p>b</p>' === $legacy['content'] && 'before' === $legacy['position'] );

// The classic editor keeps its meta box, and the panel steps aside for it.
require_once ABSPATH . 'wp-admin/includes/post.php';
delete_post_meta( $page, ScriptDock\Page_Scripts::META );
$page_cache->setValue( null, array() );
$page_post = get_post( $page );
$check( 'the panel handles a block editor page', ScriptDock\Admin\Block_Editor::applies( $page_post ) );
add_filter( 'use_block_editor_for_post', '__return_false' );
$check( 'the panel steps aside for the classic editor', ! ScriptDock\Admin\Block_Editor::applies( $page_post ) );
remove_filter( 'use_block_editor_for_post', '__return_false' );

$_POST['scriptdock_page_nonce'] = wp_create_nonce( ScriptDock\Admin\Page_Meta_Box::NONCE );
$_POST['post_ID']               = $page;
$_POST['scriptdock_page']       = array( 'head' => '<style>.classic {}</style>', 'position' => 'before', 'disable_mode' => 'all' );
ScriptDock\Admin\Page_Meta_Box::save( $page, $page_post );
$classic = ScriptDock\Page_Scripts::get( $page );
$check( 'the classic box still saves, signed', '<style>.classic {}</style>' === $classic['head'] && 'before' === $classic['position'] && $classic['disable_all'] && ScriptDock\Page_Scripts::is_trusted( $page, $classic ) );
$_POST['scriptdock_page'] = array( 'head' => '<style>.classic {}</style>', 'disable_mode' => 'some', 'disable' => array( '11', '12', 'x' ) );
ScriptDock\Admin\Page_Meta_Box::save( $page, $page_post );
$check( 'the classic box saves a chosen few', array( 11, 12 ) === ScriptDock\Page_Scripts::get( $page )['disable'] );
$check( 'and a form without the position keeps it', 'before' === ScriptDock\Page_Scripts::get( $page )['position'] );

// Code changed outside ScriptDock is not approved by an ordinary update of the post.
$stored         = get_post_meta( $page, ScriptDock\Page_Scripts::META, true );
$stored['head'] = '<style>.injected {}</style>';
$wpdb->update( $wpdb->postmeta, array( 'meta_value' => maybe_serialize( $stored ) ), array( 'post_id' => $page, 'meta_key' => ScriptDock\Page_Scripts::META ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
wp_cache_delete( $page, 'post_meta' );
// A fresh request would read it from the database; this one has it cached.
$page_cache->setValue( null, array() );
$_POST['scriptdock_page'] = array( 'head' => '<style>.injected {}</style>', 'disable_mode' => 'all' );
ScriptDock\Admin\Page_Meta_Box::save( $page, $page_post );
$check( 'updating the post does not approve changed page code', ! ScriptDock\Page_Scripts::is_trusted( $page, ScriptDock\Page_Scripts::get( $page ) ) );
$_POST['scriptdock_page']['approve'] = '1';
ScriptDock\Admin\Page_Meta_Box::save( $page, $page_post );
$check( 'ticking the box approves it', ScriptDock\Page_Scripts::is_trusted( $page, ScriptDock\Page_Scripts::get( $page ) ) );

// Another post saved in the same request keeps its own page code.
$_POST['post_ID']         = $page + 1000000;
$_POST['scriptdock_page'] = array( 'head' => '<style>.other {}</style>', 'disable_mode' => 'all' );
ScriptDock\Admin\Page_Meta_Box::save( $page, $page_post );
$check( 'the box only saves the post in the form', '<style>.injected {}</style>' === ScriptDock\Page_Scripts::get( $page )['head'] );
unset( $_POST['scriptdock_page'], $_POST['scriptdock_page_nonce'], $_POST['post_ID'] );

WP_CLI::log( 'Moving page code from seven slots to four (2.0)' );
$migration_before = get_option( ScriptDock\Page_Code_Migration::OPTION );
delete_option( ScriptDock\Page_Code_Migration::OPTION );
$old_page = wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'REST test old page', 'post_status' => 'publish' ) );
$old      = array(
	'head'    => '<meta name="old">',
	'css'     => '.old {}',
	'js'      => 'old();',
	'before'  => '<p>before</p>',
	'after'   => '<p>after</p>',
	'disable' => array( 7 ),
);
$old['sig'] = ScriptDock\Signer::sign( ScriptDock\Page_Scripts::legacy_payload( $old_page, $old ) );
update_post_meta( $old_page, ScriptDock\Page_Scripts::META, $old );
$untrusted_page = wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'REST test tampered old page', 'post_status' => 'publish' ) );
update_post_meta( $untrusted_page, ScriptDock\Page_Scripts::META, array( 'before' => '<p>x</p>', 'after' => '<p>y</p>', 'sig' => 'nope' ) );
$page_cache->setValue( null, array() );
// Written now, they are moved as they are written; run() picks up the rest.
$log      = ScriptDock\Page_Code_Migration::run();
$migrated = ScriptDock\Page_Scripts::get( $old_page );
$check( 'old page code is kept as a backup', $old['css'] === get_post_meta( $old_page, ScriptDock\Page_Code_Migration::BACKUP, true )['css'] );
$check( 'after-content code stays in Content, after', '<p>after</p>' === $migrated['content'] && 'after' === $migrated['position'] );
$check( 'CSS and JavaScript move into Head and Footer', 0 === strpos( $migrated['head'], "<style>\n.old {}\n</style>" ) && false !== strpos( $migrated['footer'], 'old();' ) );
$check( 'the switched-off list survives', array( 7 ) === $migrated['disable'] );
$check( 'approved code stays approved', ScriptDock\Page_Scripts::is_trusted( $old_page, $migrated ) );
$split = array_values( wp_list_filter( $log['split'], array( 'post' => $old_page ) ) );
$moved = $split ? ScriptDock\Snippet::from_post( get_post( $split[0]['snippet'] ) ) : null;
$check( 'before-content code becomes a snippet for that page only', $moved && 'REST test old page · before content' === $moved->title && 'before_content' === $moved->location && '<p>before</p>' === $moved->code && $moved->active, $moved ? $moved->title : 'none' );
$check( 'and it runs only there', $moved && 'pick' === ScriptDock\Targeting_Summary::scope( $moved )['mode'] && $old_page === ScriptDock\Targeting_Summary::scope( $moved )['items'][0]['id'] );
$tampered_split = array_values( wp_list_filter( $log['split'], array( 'post' => $untrusted_page ) ) );
$tampered_moved = $tampered_split ? ScriptDock\Snippet::from_post( get_post( $tampered_split[0]['snippet'] ) ) : null;
$check( 'code waiting for review keeps waiting, and its snippet stays off', $tampered_moved && ! $tampered_moved->active && ! ScriptDock\Page_Scripts::is_trusted( $untrusted_page, ScriptDock\Page_Scripts::get( $untrusted_page ) ) );
$again = ScriptDock\Page_Code_Migration::run();
$check( 'running it again changes nothing', count( $again['split'] ) === count( $log['split'] ) && 1 === count( wp_list_filter( $again['split'], array( 'post' => $old_page ) ) ) );
foreach ( $log['split'] as $entry ) {
	if ( in_array( (int) $entry['post'], array( $old_page, $untrusted_page ), true ) ) {
		wp_delete_post( (int) $entry['snippet'], true );
	}
}
wp_delete_post( $old_page, true );
wp_delete_post( $untrusted_page, true );
if ( false === $migration_before ) {
	delete_option( ScriptDock\Page_Code_Migration::OPTION );
} else {
	update_option( ScriptDock\Page_Code_Migration::OPTION, $migration_before, false );
}

WP_CLI::log( 'Pages screen' );
ScriptDock\Page_Scripts::save_for( 'post', $page, array( 'head' => '<meta name="plan">', 'content' => '<p>c</p>', 'position' => 'before', 'footer' => '', 'disable' => array(), 'disable_all' => false ) );
$site_wide = $make_tracked( array( 'title' => 'REST test plan site-wide', 'location' => 'site_footer', 'active' => true ) );
$only_here = $make_tracked(
	array(
		'title'      => 'REST test plan only here',
		'location'   => 'site_header',
		'active'     => true,
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'post', 'operator' => 'is', 'value' => array( (string) $page ) ) ) ),
		),
	)
);
$elsewhere = $make_tracked(
	array(
		'title'      => 'REST test plan elsewhere',
		'location'   => 'site_header',
		'active'     => true,
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'post', 'operator' => 'is', 'value' => array( '999999' ) ) ) ),
		),
	)
);
$visitors = $make_tracked(
	array(
		'title'      => 'REST test plan visitors',
		'location'   => 'site_footer',
		'active'     => true,
		'conditions' => array(
			'enabled' => true,
			'action'  => 'show',
			'groups'  => array( array( array( 'rule' => 'logged_in', 'operator' => 'is', 'value' => array( 'logged_out' ) ) ) ),
		),
	)
);
ScriptDock\Compiler::rebuild();
list( $status, $plan ) = $call( 'GET', '/pages/post/' . $page );
$find = static function ( $plan, $key ) {
	$found = wp_list_filter( $plan['blocks'], array( 'key' => $key ) );
	return $found ? reset( $found ) : null;
};
$check( 'a page plan answers', 200 === $status && 4 === count( wp_list_filter( $plan['blocks'], array( 'kind' => 'page' ) ) ), (string) $status );
$check( 'snippets picked for other pages are left out', null === $find( $plan, 'snippet-' . $elsewhere ) );
$check( 'a snippet only for this page is editable here', $find( $plan, 'snippet-' . $only_here )['editable'], wp_json_encode( $find( $plan, 'snippet-' . $only_here ) ) );
$check( 'a site-wide snippet is read-only and can be turned off here', ! $find( $plan, 'snippet-' . $site_wide )['editable'] && $find( $plan, 'snippet-' . $site_wide )['snippet']['canTurnOff'] );
$check( 'a visitor rule makes it Conditional', 'conditional' === $find( $plan, 'snippet-' . $visitors )['status'] && '' !== $find( $plan, 'snippet-' . $visitors )['condition'], wp_json_encode( $find( $plan, 'snippet-' . $visitors ) ) );
$hooks = wp_list_pluck( $plan['blocks'], 'hook', 'key' );
$check( 'page code hooks', 'wp_head · 50' === $hooks['page-head'] && 'wp_body_open · 20' === $hooks['page-body'] && 'the_content · before · 10' === $hooks['page-content'] && 'wp_footer · 21' === $hooks['page-footer'], wp_json_encode( $hooks ) );
$keys     = wp_list_pluck( $plan['blocks'], 'key' );
$sections = wp_list_pluck( $plan['blocks'], 'section' );
$check( 'blocks are in page order', array_values( array_unique( $sections ) ) === array_values( array_intersect( array( 'head', 'body', 'content', 'footer' ), $sections ) ) );
$check( 'the footer prints site-wide snippets at 10 before page code at 21', array_search( 'snippet-' . $site_wide, $keys, true ) < array_search( 'page-footer', $keys, true ) );
list( $status, $turned ) = $call( 'POST', '/pages/post/' . $page . '/snippets/' . $site_wide, array( 'off' => true ) );
$block = $find( $turned['plan'], 'snippet-' . $site_wide );
$check( 'turning a snippet off on one page skips it there', 200 === $status && 'skipped' === $block['status'] && 'turned off on this page' === $block['reason'] );
$check( 'without touching the page code approval', ScriptDock\Page_Scripts::is_trusted( $page, ScriptDock\Page_Scripts::get( $page ) ) );
list( , $turned ) = $call( 'POST', '/pages/post/' . $page . '/snippets/' . $site_wide, array( 'off' => false ) );
$check( 'and back on', 'runs' === $find( $turned['plan'], 'snippet-' . $site_wide )['status'] );
list( $status, $saved_plan ) = $call(
	'POST',
	'/pages/post/' . $page,
	array(
		'page'     => array( 'head' => '<meta name="plan2">', 'position' => 'after' ),
		'snippets' => array( (string) $only_here => '<!-- edited here -->', (string) $site_wide => '<!-- not allowed -->' ),
	)
);
$check( 'saving page code here signs it', 200 === $status && ScriptDock\Page_Scripts::is_trusted( $page, ScriptDock\Page_Scripts::get( $page ) ) && 'after' === ScriptDock\Page_Scripts::get( $page )['position'] && '<p>c</p>' === ScriptDock\Page_Scripts::get( $page )['content'] );
$check( 'a page-only snippet saves from here', '<!-- edited here -->' === ScriptDock\Snippet::from_post( get_post( $only_here ) )->code );
$check( 'a site-wide one does not', '<!-- not allowed -->' !== ScriptDock\Snippet::from_post( get_post( $site_wide ) )->code );
list( $status, $preview ) = $call( 'POST', '/pages/post/' . $page . '/preview', array( 'page' => array( 'head' => '<meta name="try">' ) ) );
$check( 'Test as me answers with a page address', 200 === $status && false !== strpos( $preview['url'], 'scriptdock_preview=' ) );
list( $status, $listed ) = $call( 'GET', '/pages', array( 'tab' => 'page', 'search' => 'REST test page' ) );
$row = $listed['items'] ? $listed['items'][0] : null;
$check( 'the list counts page code and picked snippets', 200 === $status && $row && 2 === $row['page'] && 1 === $row['snippets'], wp_json_encode( $row ) );
list( , $only ) = $call( 'GET', '/pages', array( 'tab' => 'page', 'only' => true ) );
$check( '"Only with code" leaves plain pages out', ! array_filter( $only['items'], static function ( $item ) { return ! $item['page'] && ! $item['snippets']; } ) );
list( $status ) = $call( 'GET', '/pages/post/999999' );
$check( 'a page that is not there answers 404', 404 === $status, (string) $status );

require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( $page_editor );
wp_delete_post( $page, true );

WP_CLI::log( 'Preferences' );
list( , $before ) = $call( 'GET', '/preferences' );
list( $status, $data ) = $call( 'POST', '/preferences', array( 'per_page' => 50 ) );
$check( 'preferences save', 200 === $status && 50 === $data['per_page'] );
$check( 'row density is gone (dropped in 2.0)', ! isset( $data['density'] ) );
list( $status ) = $call( 'POST', '/preferences', array( 'per_page' => 500 ) );
$check( 'per page is capped', 400 === $status, (string) $status );
$call( 'POST', '/preferences', $before );
$had_link = ScriptDock\Safe_Mode::link_saved();
$call( 'POST', '/preferences', array( 'safe_link_saved' => true ) );
$check( 'copying the safe mode link ticks the checklist', ScriptDock\Safe_Mode::link_saved() );
if ( ! $had_link ) {
	delete_user_option( get_current_user_id(), ScriptDock\Safe_Mode::LINK_SAVED );
}

WP_CLI::log( 'WordPress before 6.6' );
$scripts = wp_scripts();
$core    = $scripts->query( 'react-jsx-runtime', 'registered' );
$check( 'the JSX runtime every screen needs is registered', (bool) $core );
$scripts->remove( 'react-jsx-runtime' );
ScriptDock\Plugin::jsx_runtime( $scripts );
$ours = $scripts->query( 'react-jsx-runtime', 'registered' );
$check( 'without WordPress 6.6’s own, ScriptDock stands in for it', $ours && false !== strpos( $ours->src, 'assets/js/react-jsx-runtime.js' ) && array( 'react' ) === $ours->deps, $ours ? $ours->src : 'not registered' );
if ( $core ) {
	$scripts->remove( 'react-jsx-runtime' );
	$scripts->registered['react-jsx-runtime'] = $core;
	ScriptDock\Plugin::jsx_runtime( $scripts );
	$check( 'and leaves WordPress’s own alone when it has one', $core === $scripts->query( 'react-jsx-runtime', 'registered' ) );
}

WP_CLI::log( 'The runtime cache' );
$autoload = static function () {
	global $wpdb;
	return $wpdb->get_var( $wpdb->prepare( "SELECT autoload FROM $wpdb->options WHERE option_name = %s", ScriptDock\Compiler::OPTION ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
};
$loads = array( 'yes', 'on', 'auto', 'auto-on' );
$tiny  = static function () {
	return 10;
};
add_filter( 'wp_max_autoloaded_option_size', $tiny );
delete_option( ScriptDock\Compiler::OPTION );
ScriptDock\Compiler::rebuild();
$check( 'a runtime too big to autoload loads on its own', ! in_array( $autoload(), $loads, true ), (string) $autoload() );
remove_filter( 'wp_max_autoloaded_option_size', $tiny );
delete_option( ScriptDock\Compiler::OPTION );
$size = strlen( wp_json_encode( ScriptDock\Compiler::rebuild() ) );
$check( 'one within the limit is autoloaded', ( $size <= 150000 ) === in_array( $autoload(), $loads, true ), $size . ' bytes, ' . $autoload() );

WP_CLI::log( 'Permissions (logged-out requests are checked over HTTP in check-rest.sh)' );
$editor = wp_insert_user( array( 'user_login' => 'rest_test_editor', 'user_pass' => wp_generate_password(), 'role' => 'editor' ) );
wp_set_current_user( $editor );
list( $status ) = $call( 'GET', '/tags' );
$check( 'an editor gets 403', 403 === $status, (string) $status );
wp_set_current_user( $admin );
require_once ABSPATH . 'wp-admin/includes/user.php';
wp_delete_user( $editor );

WP_CLI::log( 'Clean up' );
foreach ( array_unique( $created ) as $id ) {
	if ( get_post( $id ) ) {
		wp_delete_post( $id, true );
	}
}
foreach ( array( 'REST test tag', 'REST test editor tag', 'REST test other', 'REST test renamed' ) as $name ) {
	$term = get_term_by( 'name', $name, Post_Type::TAXONOMY );
	if ( $term ) {
		wp_delete_term( $term->term_id, Post_Type::TAXONOMY );
	}
}
ScriptDock\Compiler::rebuild();

WP_CLI::log( $failures ? "FAILED: $failures" : 'ALL PASSED' );
