<?php
/**
 * Per-page code.
 *
 * @package ScriptDock
 */

namespace ScriptDock;

defined( 'ABSPATH' ) || exit;

/**
 * Code added to a single post, page, product or category, in four slots,
 * plus the site-wide snippets switched off there.
 *
 * | Slot      | Hook · priority                    |
 * |-----------|------------------------------------|
 * | head      | wp_head · 50                       |
 * | body      | wp_body_open · 20                  |
 * | content   | the_content · 10, before or after  |
 * | footer    | wp_footer · 21 (after footer JS)   |
 *
 * Posts keep it in post meta, categories and tags in term meta, under the
 * same key. It is signed like snippets, so code written straight into the
 * database is ignored until someone approves it. Archives have no
 * the_content, so a term's code has no Content slot.
 *
 * Before 2.0 there were seven slots (head, body, footer, before, after, css,
 * js). Page_Code_Migration converts them; until it has run, normalize()
 * reads them in the same way so nothing stops printing.
 */
final class Page_Scripts {

	/**
	 * Meta key, on posts and on terms.
	 */
	const META = '_scriptdock_page';

	/**
	 * Code slots.
	 */
	const FIELDS = array( 'head', 'body', 'content', 'footer' );

	/**
	 * Where each slot prints: hook and priority. Content is a filter.
	 */
	const HOOKS = array(
		'head'    => array( 'wp_head', 50 ),
		'body'    => array( 'wp_body_open', 20 ),
		'content' => array( 'the_content', 10 ),
		'footer'  => array( 'wp_footer', 21 ),
	);

	/**
	 * The fields of the pre-2.0 shape.
	 */
	const LEGACY_FIELDS = array( 'head', 'body', 'footer', 'before', 'after', 'css', 'js' );

	/**
	 * Request cache of raw data, keyed "post-12" or "term-5".
	 *
	 * @var array
	 */
	private static $cache = array();

	/**
	 * True while this class is writing the meta itself, so the signing hook
	 * leaves its own work alone.
	 *
	 * @var bool
	 */
	private static $writing = false;

	/**
	 * Hooks front-end output.
	 */
	public static function init() {
		foreach ( array( 'head', 'body', 'footer' ) as $slot ) {
			add_action( self::HOOKS[ $slot ][0], array( __CLASS__, 'print_' . $slot ), self::HOOKS[ $slot ][1] );
		}
		add_filter( 'the_content', array( __CLASS__, 'filter_content' ), self::HOOKS['content'][1] );

		// The block editor saves page code with the post, through this meta.
		add_action( 'init', array( __CLASS__, 'register_meta' ), 20 );
		add_action( 'added_post_meta', array( __CLASS__, 'sign_saved' ), 10, 4 );
		add_action( 'updated_post_meta', array( __CLASS__, 'sign_saved' ), 10, 4 );
	}

	/**
	 * The four places page code can go, as the editing screens show them:
	 * label, the hook line for each position, and where it prints.
	 *
	 * @return array key, label, hook (before, after), where (before, after).
	 */
	public static function slot_info() {
		$labels = array(
			'head'    => __( 'Head', 'scriptdock' ),
			'body'    => __( 'Body open', 'scriptdock' ),
			'content' => __( 'Content', 'scriptdock' ),
			'footer'  => __( 'Footer', 'scriptdock' ),
		);
		$where  = array(
			'head'    => __( 'inside <head>', 'scriptdock' ),
			'body'    => __( 'right after <body>', 'scriptdock' ),
			'footer'  => __( 'before </body>', 'scriptdock' ),
		);
		$slots  = array();
		foreach ( self::HOOKS as $key => $hook ) {
			if ( 'content' === $key ) {
				$slots[] = array(
					'key'   => $key,
					'label' => $labels[ $key ],
					'hook'  => array(
						'before' => $hook[0] . ' · before · ' . $hook[1],
						'after'  => $hook[0] . ' · after · ' . $hook[1],
					),
					'where' => array(
						'before' => __( 'just above the page content', 'scriptdock' ),
						'after'  => __( 'just below the page content', 'scriptdock' ),
					),
				);
				continue;
			}
			$line    = $hook[0] . ' · ' . $hook[1];
			$slots[] = array(
				'key'   => $key,
				'label' => $labels[ $key ],
				'hook'  => array(
					'before' => $line,
					'after'  => $line,
				),
				'where' => array(
					'before' => $where[ $key ],
					'after'  => $where[ $key ],
				),
			);
		}
		return $slots;
	}

	/**
	 * Post types that can have page code.
	 *
	 * @return string[]
	 */
	public static function post_types() {
		return array_values( array_filter( (array) Settings::get( 'page_post_types' ), 'post_type_exists' ) );
	}

	/**
	 * Taxonomies whose archive pages can have page code: categories, tags
	 * and product categories.
	 *
	 * @return string[]
	 */
	public static function taxonomies() {
		return array_values( array_filter( array( 'category', 'post_tag', 'product_cat' ), 'taxonomy_exists' ) );
	}

	/**
	 * Post types where the block editor panel can read and write the code.
	 *
	 * The panel edits the post's own meta so that page code saves when the post
	 * does. WordPress only exposes meta on post types that support custom
	 * fields, so anything else keeps the classic box instead.
	 *
	 * @return string[]
	 */
	public static function rest_post_types() {
		return array_values(
			array_filter(
				self::post_types(),
				static function ( $type ) {
					return post_type_supports( $type, 'custom-fields' );
				}
			)
		);
	}

	/**
	 * Registers the meta so the block editor can read and write it.
	 */
	public static function register_meta() {
		foreach ( self::rest_post_types() as $post_type ) {
			register_post_meta(
				$post_type,
				self::META,
				array(
					'single'            => true,
					'type'              => 'object',
					'description'       => __( 'Code added to this page only, and site-wide snippets switched off on it.', 'scriptdock' ),
					'show_in_rest'      => array( 'schema' => self::meta_schema() ),
					'auth_callback'     => array( __CLASS__, 'can_edit_meta' ),
					'sanitize_callback' => array( __CLASS__, 'sanitize_meta' ),
				)
			);
		}
	}

	/**
	 * Shape of the meta over REST.
	 *
	 * @return array
	 */
	private static function meta_schema() {
		$properties = array();
		foreach ( self::FIELDS as $field ) {
			$properties[ $field ] = array( 'type' => 'string' );
		}
		$properties['position']    = array(
			'type' => 'string',
			'enum' => array( 'before', 'after' ),
		);
		$properties['disable']     = array(
			'type'  => 'array',
			'items' => array( 'type' => 'integer' ),
		);
		$properties['disable_all'] = array( 'type' => 'boolean' );
		// Written by the plugin after every save; anything sent here is ignored.
		$properties['sig'] = array( 'type' => 'string' );
		$properties['v']   = array( 'type' => 'integer' );

		return array(
			'type'                 => 'object',
			// Only in the editor's answers, never in public reads of the post.
			'context'              => array( 'edit' ),
			'properties'           => $properties,
			'additionalProperties' => false,
		);
	}

	/**
	 * Who may read and write the meta: the same people who may manage
	 * ScriptDock, and only on posts they may edit.
	 *
	 * @param bool   $allowed  Whether the edit is allowed so far.
	 * @param string $meta_key Meta key.
	 * @param int    $post_id  Post ID.
	 * @param int    $user_id  User ID.
	 * @return bool
	 */
	public static function can_edit_meta( $allowed, $meta_key, $post_id, $user_id ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found -- Filter signature.
		return user_can( $user_id, Capabilities::MANAGE ) && user_can( $user_id, 'edit_post', $post_id );
	}

	/**
	 * Puts saved meta into the stored shape. The signature is added afterwards,
	 * in sign_saved(), which is the only place that knows the post ID.
	 *
	 * @param mixed $value Meta value.
	 * @return array
	 */
	public static function sanitize_meta( $value ) {
		$value = is_array( $value ) ? $value : array();
		// The pre-2.0 shape is stored as it came, so the migration (which
		// sign_saved() hands it to) still sees every slot.
		if ( self::is_legacy( $value ) ) {
			return array_intersect_key( $value, array_flip( array_merge( self::LEGACY_FIELDS, array( 'disable', 'disable_all', 'sig' ) ) ) );
		}
		return self::normalize( $value );
	}

	/**
	 * Signs page code saved outside save(), which is how the block editor
	 * saves it: with the post, through the meta.
	 *
	 * Signing approves the code, so it only happens for someone allowed to
	 * edit page code on this post. Anything else that writes the meta — another
	 * plugin copying it to a new post, an import, a feature acting for an
	 * editor — leaves it unsigned, and the code waits for review like any
	 * other change made outside ScriptDock.
	 *
	 * @param int    $meta_id  Meta row ID.
	 * @param int    $post_id  Post ID.
	 * @param string $meta_key Meta key.
	 * @param mixed  $value    Saved value.
	 */
	public static function sign_saved( $meta_id, $post_id, $meta_key, $value ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found -- Hook signature.
		if ( self::META !== $meta_key || self::$writing ) {
			return;
		}
		unset( self::$cache[ 'post-' . (int) $post_id ] );
		// Code in the pre-2.0 shape (an import from an older site, say) goes
		// through the migration, which keeps every slot's code.
		if ( is_array( $value ) && self::is_legacy( $value ) ) {
			Page_Code_Migration::migrate_post( $post_id );
			return;
		}
		if ( ! self::can_edit_meta( false, $meta_key, $post_id, get_current_user_id() ) ) {
			return;
		}
		self::save( $post_id, is_array( $value ) ? $value : array() );
	}

	/**
	 * Empty data set.
	 *
	 * @return array
	 */
	public static function empty_data() {
		$data                = array_fill_keys( self::FIELDS, '' );
		$data['position']    = 'after';
		$data['disable']     = array();
		$data['disable_all'] = false;
		$data['sig']         = '';
		return $data;
	}

	/**
	 * Whether stored data is in the pre-2.0 shape.
	 *
	 * @param array $stored Stored data.
	 * @return bool
	 */
	public static function is_legacy( array $stored ) {
		if ( isset( $stored['v'] ) && 2 === (int) $stored['v'] ) {
			return false;
		}
		foreach ( array( 'before', 'after', 'css', 'js' ) as $field ) {
			if ( array_key_exists( $field, $stored ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The four slots made from the seven pre-2.0 ones, as they printed:
	 * CSS in a style tag ahead of the head code, the footer code then the
	 * JavaScript, and the content code after the content (or before it when
	 * that was the only one used). Where both before and after were used,
	 * the before code is returned separately: the migration turns it into a
	 * page-only snippet.
	 *
	 * @param array $stored Pre-2.0 data.
	 * @return array data (four slots and position) and before (left over).
	 */
	public static function from_legacy( array $stored ) {
		$text = static function ( $key ) use ( $stored ) {
			return isset( $stored[ $key ] ) ? str_replace( "\r\n", "\n", (string) $stored[ $key ] ) : '';
		};
		$css    = trim( $text( 'css' ) );
		$js     = trim( $text( 'js' ) );
		$before = $text( 'before' );
		$after  = $text( 'after' );

		$head = $text( 'head' );
		if ( '' !== $css ) {
			$head = "<style>\n" . $css . "\n</style>" . ( '' !== trim( $head ) ? "\n" . $head : '' );
		}
		$footer = $text( 'footer' );
		if ( '' !== $js ) {
			$footer = ( '' !== trim( $footer ) ? $footer . "\n" : '' ) . "<script>\n" . $js . "\n</script>";
		}

		$left     = '';
		$position = 'after';
		$content  = $after;
		if ( '' !== trim( $before ) && '' === trim( $after ) ) {
			$content  = $before;
			$position = 'before';
		} elseif ( '' !== trim( $before ) ) {
			$left = $before;
		}

		return array(
			'data'   => array(
				'head'     => $head,
				'body'     => $text( 'body' ),
				'content'  => $content,
				'position' => $position,
				'footer'   => $footer,
			),
			'before' => $left,
		);
	}

	/**
	 * Any input, in the stored shape. Missing keys come back empty. The
	 * pre-2.0 shape is read as from_legacy() converts it.
	 *
	 * Earlier builds stored "disable" as either the string "all" or a list
	 * of IDs; both are still read here.
	 *
	 * @param array $input Raw data.
	 * @return array
	 */
	private static function normalize( array $input ) {
		$data   = self::empty_data();
		$source = self::is_legacy( $input ) ? self::from_legacy( $input )['data'] : $input;
		foreach ( self::FIELDS as $field ) {
			$data[ $field ] = isset( $source[ $field ] ) ? str_replace( "\r\n", "\n", (string) $source[ $field ] ) : '';
		}
		$data['position'] = isset( $source['position'] ) && 'before' === $source['position'] ? 'before' : 'after';

		$disable = isset( $input['disable'] ) ? $input['disable'] : array();
		if ( 'all' === $disable || ! empty( $input['disable_all'] ) ) {
			$data['disable_all'] = true;
		}
		if ( is_array( $disable ) ) {
			$data['disable'] = array_values( array_unique( array_filter( array_map( 'absint', $disable ) ) ) );
		}

		$data['sig'] = isset( $input['sig'] ) ? (string) $input['sig'] : '';
		return $data;
	}

	/**
	 * Raw stored meta for a post or term.
	 *
	 * @param string $kind post or term.
	 * @param int    $id   ID.
	 * @return array
	 */
	public static function stored( $kind, $id ) {
		$stored = 'term' === $kind ? get_term_meta( (int) $id, self::META, true ) : get_post_meta( (int) $id, self::META, true );
		return is_array( $stored ) ? $stored : array();
	}

	/**
	 * Stored data for a post, without signature checks.
	 *
	 * @param int $post_id Post ID.
	 * @return array
	 */
	public static function get( $post_id ) {
		return self::get_for( 'post', $post_id );
	}

	/**
	 * Stored data for a post or term, without signature checks.
	 *
	 * @param string $kind post or term.
	 * @param int    $id   ID.
	 * @return array
	 */
	public static function get_for( $kind, $id ) {
		$key = $kind . '-' . (int) $id;
		if ( ! isset( self::$cache[ $key ] ) ) {
			self::$cache[ $key ] = self::normalize( self::stored( $kind, $id ) );
			if ( 'term' === $kind ) {
				self::$cache[ $key ]['content'] = '';
			}
		}
		return self::$cache[ $key ];
	}

	/**
	 * Whether there is any page code.
	 *
	 * @param array $data Page data.
	 * @return bool
	 */
	public static function has_code( array $data ) {
		return (bool) self::used_slots( $data );
	}

	/**
	 * The slots that hold code.
	 *
	 * @param array $data Page data.
	 * @return string[]
	 */
	public static function used_slots( array $data ) {
		$used = array();
		foreach ( self::FIELDS as $field ) {
			if ( isset( $data[ $field ] ) && '' !== trim( (string) $data[ $field ] ) ) {
				$used[] = $field;
			}
		}
		return $used;
	}

	/**
	 * Whether stored post code matches its signature.
	 *
	 * @param int   $post_id Post ID.
	 * @param array $data    Page data.
	 * @return bool
	 */
	public static function is_trusted( $post_id, array $data ) {
		return self::is_trusted_for( 'post', $post_id, $data );
	}

	/**
	 * Whether stored code matches its signature.
	 *
	 * @param string $kind post or term.
	 * @param int    $id   ID.
	 * @param array  $data Page data.
	 * @return bool
	 */
	public static function is_trusted_for( $kind, $id, array $data ) {
		if ( ! self::has_code( $data ) ) {
			return true;
		}
		// Pre-2.0 data is signed over the seven slots.
		$stored = self::stored( $kind, $id );
		if ( 'post' === $kind && self::is_legacy( $stored ) ) {
			return Signer::verify( self::legacy_payload( $id, $stored ), $data['sig'] );
		}
		return Signer::verify( self::payload( $kind, $id, $data ), $data['sig'] );
	}

	/**
	 * Saves post data and signs it.
	 *
	 * @param int   $post_id Post ID.
	 * @param array $input   Unslashed input.
	 * @param bool  $sign    Whether to sign the code, which approves it.
	 */
	public static function save( $post_id, array $input, $sign = true ) {
		self::save_for( 'post', $post_id, $input, $sign );
	}

	/**
	 * Saves data for a post or term and signs it.
	 *
	 * Fields left out of the input keep their stored value, so a form that
	 * does not show the Content position cannot reset it.
	 *
	 * @param string $kind  post or term.
	 * @param int    $id    ID.
	 * @param array  $input Unslashed input.
	 * @param bool   $sign  Whether to sign the code, which approves it.
	 */
	public static function save_for( $kind, $id, array $input, $sign = true ) {
		$current = self::get_for( $kind, $id );
		$merged  = self::is_legacy( $input ) ? $input : array_merge( $current, array_intersect_key( $input, array_flip( array_merge( self::FIELDS, array( 'position', 'disable', 'disable_all' ) ) ) ) );
		$data    = self::normalize( $merged );
		if ( 'term' === $kind ) {
			$data['content'] = '';
		}

		unset( self::$cache[ $kind . '-' . (int) $id ] );

		self::$writing = true;
		if ( ! self::has_code( $data ) && ! $data['disable_all'] && ! $data['disable'] ) {
			if ( 'term' === $kind ) {
				delete_term_meta( (int) $id, self::META );
			} else {
				delete_post_meta( (int) $id, self::META );
			}
		} else {
			$data['sig'] = $sign && self::has_code( $data ) ? Signer::sign( self::payload( $kind, $id, $data ) ) : '';
			$data['v']   = 2;
			if ( 'term' === $kind ) {
				update_term_meta( (int) $id, self::META, wp_slash( $data ) );
			} else {
				update_post_meta( (int) $id, self::META, wp_slash( $data ) );
			}
		}
		self::$writing = false;
		unset( self::$cache[ $kind . '-' . (int) $id ] );
	}

	/**
	 * Data that the signature covers.
	 *
	 * @param string $kind post or term.
	 * @param int    $id   ID.
	 * @param array  $data Page data.
	 * @return string
	 */
	private static function payload( $kind, $id, array $data ) {
		$parts = array( 'page-v2', $kind, (int) $id );
		foreach ( self::FIELDS as $field ) {
			$parts[] = str_replace( "\r\n", "\n", (string) $data[ $field ] );
		}
		$parts[] = 'before' === $data['position'] ? 'before' : 'after';
		return wp_json_encode( $parts );
	}

	/**
	 * What a pre-2.0 signature covered.
	 *
	 * @param int   $post_id Post ID.
	 * @param array $stored  Pre-2.0 data.
	 * @return string
	 */
	public static function legacy_payload( $post_id, array $stored ) {
		$parts = array( 'page-v1', (int) $post_id );
		foreach ( self::LEGACY_FIELDS as $field ) {
			$parts[] = str_replace( "\r\n", "\n", isset( $stored[ $field ] ) ? (string) $stored[ $field ] : '' );
		}
		return wp_json_encode( $parts );
	}

	/**
	 * The page being viewed, when page code applies to it: a post of a
	 * chosen type, or a category, tag or product category archive.
	 *
	 * @return array|null kind and id.
	 */
	public static function current_target() {
		if ( is_admin() || ! did_action( 'wp' ) ) {
			return null;
		}
		if ( is_category() || is_tag() || is_tax() ) {
			$term = get_queried_object();
			if ( $term instanceof \WP_Term && in_array( $term->taxonomy, self::taxonomies(), true ) ) {
				return array(
					'kind' => 'term',
					'id'   => (int) $term->term_id,
				);
			}
			return null;
		}
		$post_id = self::current_post_id();
		return $post_id ? array(
			'kind' => 'post',
			'id'   => $post_id,
		) : null;
	}

	/**
	 * ID of the post being viewed, when page code applies to it.
	 *
	 * @return int
	 */
	public static function current_post_id() {
		if ( is_admin() || ! did_action( 'wp' ) ) {
			return 0;
		}
		$post = Conditions::queried_post();
		if ( ! $post || ! in_array( $post->post_type, self::post_types(), true ) ) {
			return 0;
		}
		return (int) $post->ID;
	}

	/**
	 * Settings for the page being viewed: the switched-off snippets.
	 *
	 * @return array|null Page data, or null when page code does not apply.
	 */
	private static function current_data() {
		$target = self::current_target();
		return $target ? self::get_for( $target['kind'], $target['id'] ) : null;
	}

	/**
	 * Verified code for the current page. "Test as me" swaps in the code
	 * being edited, for the person testing it only.
	 *
	 * @return array|null
	 */
	private static function current_code() {
		if ( Safe_Mode::is_active() ) {
			return null;
		}
		$target = self::current_target();
		if ( ! $target ) {
			return null;
		}
		$preview = self::preview_for( $target );
		if ( $preview ) {
			return $preview;
		}
		$data = self::get_for( $target['kind'], $target['id'] );
		if ( ! self::has_code( $data ) || ! self::is_trusted_for( $target['kind'], $target['id'], $data ) ) {
			return null;
		}
		return $data;
	}

	/**
	 * Transient key for a preview.
	 *
	 * @param string $token Preview token.
	 * @return string
	 */
	private static function preview_key( $token ) {
		return 'scriptdock_preview_' . $token;
	}

	/**
	 * Stores code to try on a page without saving it, for the current user,
	 * for ten minutes. Returns the token "Test as me" adds to the page URL.
	 *
	 * @param string $kind  post or term.
	 * @param int    $id    ID.
	 * @param array  $input The four slots and the position.
	 * @return string Token.
	 */
	public static function store_preview( $kind, $id, array $input ) {
		$token = wp_generate_password( 20, false );
		$data  = self::normalize( array_intersect_key( $input, array_flip( array_merge( self::FIELDS, array( 'position' ) ) ) ) );
		set_transient(
			self::preview_key( $token ),
			array(
				'user' => get_current_user_id(),
				'kind' => $kind,
				'id'   => (int) $id,
				'data' => $data,
			),
			10 * MINUTE_IN_SECONDS
		);
		return $token;
	}

	/**
	 * The code being tested on this page, if the person who asked for the
	 * test is the one looking.
	 *
	 * @param array $target kind and id.
	 * @return array|null
	 */
	private static function preview_for( array $target ) {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- The token is the check: it is random, short-lived and tied to one user.
		$token = isset( $_GET['scriptdock_preview'] ) ? sanitize_key( wp_unslash( $_GET['scriptdock_preview'] ) ) : '';
		if ( '' === $token || ! is_user_logged_in() ) {
			return null;
		}
		$preview = get_transient( self::preview_key( $token ) );
		if ( ! is_array( $preview ) || (int) $preview['user'] !== get_current_user_id() || $preview['kind'] !== $target['kind'] || (int) $preview['id'] !== $target['id'] || ! Capabilities::can_manage() ) {
			return null;
		}
		return $preview['data'];
	}

	/**
	 * Whether a site-wide snippet is switched off on the current page.
	 *
	 * @param int $snippet_id Snippet ID.
	 * @return bool
	 */
	public static function is_disabled_here( $snippet_id ) {
		$data = self::current_data();
		return $data && ( $data['disable_all'] || in_array( (int) $snippet_id, $data['disable'], true ) );
	}

	/**
	 * Whether all site-wide code (snippets and the global header/footer) is off here.
	 *
	 * @return bool
	 */
	public static function globals_disabled_here() {
		$data = self::current_data();
		return $data && $data['disable_all'];
	}

	/**
	 * Prints a slot's code.
	 *
	 * @param string $slot head, body or footer.
	 */
	private static function print_slot( $slot ) {
		$data = self::current_code();
		if ( $data && '' !== trim( $data[ $slot ] ) ) {
			echo Smart_Tags::replace( $data[ $slot ], 'html' ) . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Unfiltered code written by an administrator.
		}
	}

	/**
	 * Prints head code.
	 */
	public static function print_head() {
		self::print_slot( 'head' );
	}

	/**
	 * Prints code after the opening body tag.
	 */
	public static function print_body() {
		self::print_slot( 'body' );
	}

	/**
	 * Prints footer code.
	 */
	public static function print_footer() {
		self::print_slot( 'footer' );
	}

	/**
	 * Adds the Content code before or after the post content.
	 *
	 * @param string $content Content.
	 * @return string
	 */
	public static function filter_content( $content ) {
		if ( is_admin() || is_feed() || ! is_singular() || ! in_the_loop() || ! is_main_query() || doing_filter( 'get_the_excerpt' ) ) {
			return $content;
		}
		if ( (int) get_the_ID() !== self::current_post_id() ) {
			return $content;
		}
		$data = self::current_code();
		if ( ! $data || '' === trim( $data['content'] ) ) {
			return $content;
		}
		$code = Smart_Tags::replace( $data['content'], 'html' );
		return 'before' === $data['position'] ? $code . $content : $content . $code;
	}
}
