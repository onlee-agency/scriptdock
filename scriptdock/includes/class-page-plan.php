<?php
/**
 * Everything that runs on one page, in order.
 *
 * @package ScriptDock
 */

namespace ScriptDock;

defined( 'ABSPATH' ) || exit;

/**
 * Works out, for one post, page, product or category, every block of code
 * that prints there: Header & Footer, snippets and the page's own code, in
 * the order they print, each marked Runs, Conditional or Skipped with the
 * reason.
 *
 * Page rules (which page, type, category and so on) are checked the way the
 * runtime checks them, against a WordPress query set up for that page.
 * Visitor and time rules cannot be known ahead of a visit, so a snippet
 * that has them is Conditional.
 */
final class Page_Plan {

	/**
	 * Sections, in page order.
	 */
	const SECTIONS = array( 'head', 'body', 'content', 'footer' );

	/**
	 * Placements that print into a section: section and, for content,
	 * which side of it.
	 */
	const PLACES = array(
		'site_header'      => array( 'head', '' ),
		'site_body_open'   => array( 'body', '' ),
		'site_footer'      => array( 'footer', '' ),
		'before_content'   => array( 'content', 'before' ),
		'after_content'    => array( 'content', 'after' ),
		'before_paragraph' => array( 'content', 'inside' ),
		'after_paragraph'  => array( 'content', 'inside' ),
	);

	/**
	 * Where WordPress prints CSS and JavaScript snippets served as files,
	 * by section and type: its wp_print_styles (wp_head 8) and
	 * wp_print_head_scripts (wp_head 9), and in the footer late styles,
	 * then scripts (wp_footer 20).
	 */
	const FILE_PRIORITIES = array(
		'head'   => array(
			'css' => 8,
			'js'  => 9,
		),
		'footer' => array(
			'css' => 20,
			'js'  => 20,
		),
	);

	/**
	 * Rules about the page itself, which can be checked ahead of a visit.
	 */
	const PAGE_RULES = array( 'page_type', 'post_type', 'post', 'post_parent', 'taxonomy_term', 'page_template', 'post_author', 'post_meta' );

	/**
	 * Run order of blocks that share a hook and priority: the order their
	 * callbacks are added. Page code and Header & Footer are hooked as the
	 * plugin loads, in that order; snippets only on plugins_loaded.
	 */
	const KIND_ORDER = array(
		'page'    => 0,
		'global'  => 1,
		'snippet' => 2,
	);

	/**
	 * What the plan is about: the post or term, described for the screen.
	 *
	 * @param string $kind post or term.
	 * @param int    $id   ID.
	 * @return array|null kind, id, title, path, typeLabel, draft, crumb,
	 *                    editUrl, viewUrl; null when page code does not
	 *                    apply to it.
	 */
	public static function target( $kind, $id ) {
		if ( 'term' === $kind ) {
			$term = get_term( (int) $id );
			if ( ! $term instanceof \WP_Term || ! in_array( $term->taxonomy, Page_Scripts::taxonomies(), true ) ) {
				return null;
			}
			$taxonomy = get_taxonomy( $term->taxonomy );
			$link     = get_term_link( $term );
			return array(
				'kind'      => 'term',
				'id'        => (int) $term->term_id,
				'title'     => $term->name,
				'path'      => is_wp_error( $link ) ? '' : wp_make_link_relative( $link ),
				'typeLabel' => __( 'Archive', 'scriptdock' ),
				'draft'     => false,
				'crumb'     => array( __( 'Categories', 'scriptdock' ), $taxonomy ? $taxonomy->labels->singular_name : $term->taxonomy ),
				'editUrl'   => (string) get_edit_term_link( $term ),
				'viewUrl'   => is_wp_error( $link ) ? '' : $link,
				'taxonomy'  => $term->taxonomy,
			);
		}

		$post = get_post( (int) $id );
		if ( ! $post || ! in_array( $post->post_type, Page_Scripts::post_types(), true ) || in_array( $post->post_status, array( 'trash', 'auto-draft' ), true ) ) {
			return null;
		}
		$type   = get_post_type_object( $post->post_type );
		$crumb  = array( $type ? $type->labels->name : $post->post_type );
		$parent = $post->post_parent ? get_post( $post->post_parent ) : null;
		if ( $parent ) {
			$crumb[] = get_the_title( $parent );
		}
		$draft = 'publish' !== $post->post_status;
		$link  = $draft ? get_preview_post_link( $post ) : get_permalink( $post );
		return array(
			'kind'      => 'post',
			'id'        => (int) $post->ID,
			'title'     => '' !== get_the_title( $post ) ? get_the_title( $post ) : __( '(no title)', 'scriptdock' ),
			'path'      => self::path( $post ),
			'typeLabel' => $type ? $type->labels->singular_name : $post->post_type,
			'draft'     => $draft,
			'crumb'     => $crumb,
			'editUrl'   => (string) get_edit_post_link( $post, 'raw' ),
			'viewUrl'   => (string) $link,
			'postType'  => $post->post_type,
		);
	}

	/**
	 * A post's path: "/about/team/". Drafts, which have no pretty link yet,
	 * get the one they will have.
	 *
	 * @param \WP_Post $post Post.
	 * @return string
	 */
	public static function path( \WP_Post $post ) {
		if ( 'publish' !== $post->post_status ) {
			// An admin-only helper; REST requests do not load it.
			if ( ! function_exists( 'get_sample_permalink' ) ) {
				require_once ABSPATH . 'wp-admin/includes/post.php';
			}
			list( $permalink, $name ) = get_sample_permalink( $post->ID );
			$link                     = str_replace( array( '%pagename%', '%postname%' ), $name, $permalink );
		} else {
			$link = get_permalink( $post );
		}
		return $link ? wp_make_link_relative( $link ) : '';
	}

	/**
	 * Every block on the page, in run order, and the counts.
	 *
	 * @param string $kind post or term.
	 * @param int    $id   ID.
	 * @return array|null item, page, blocks, stats; null when page code does
	 *                    not apply.
	 */
	public static function build( $kind, $id ) {
		$item = self::target( $kind, $id );
		if ( ! $item ) {
			return null;
		}
		$is_term = 'term' === $kind;
		$safe    = Safe_Mode::is_active();
		$page    = Page_Scripts::get_for( $kind, $item['id'] );
		$trusted = Page_Scripts::is_trusted_for( $kind, $item['id'], $page );
		$blocks  = array();

		// Header & Footer.
		$globals = Global_Scripts::get();
		$names   = array(
			'head'   => __( 'Global header', 'scriptdock' ),
			'body'   => __( 'Global body opening', 'scriptdock' ),
			'footer' => __( 'Global footer', 'scriptdock' ),
		);
		$global_ok = Global_Scripts::is_trusted( $globals );
		foreach ( $names as $area => $name ) {
			if ( '' === trim( (string) $globals[ $area ] ) ) {
				continue;
			}
			$priority = Global_Scripts::HOOKS[ $area ][1];
			$skip     = null;
			if ( $safe ) {
				$skip = self::safe_reason();
			} elseif ( $page['disable_all'] ) {
				$skip = array( __( 'site-wide code is off on this page', 'scriptdock' ), '', true );
			} elseif ( ! $global_ok ) {
				$skip = array( __( 'it changed outside ScriptDock', 'scriptdock' ), __( 'Approve it in Header & Footer.', 'scriptdock' ) );
			}
			$blocks[] = self::block(
				array(
					'key'      => 'global-' . $area,
					'kind'     => 'global',
					'section'  => $area,
					'priority' => $priority,
					'name'     => $name,
					'type'     => 'html',
					'hook'     => Global_Scripts::hook_label( $area ),
					'scope'    => __( 'Global · every page', 'scriptdock' ),
					'code'     => (string) $globals[ $area ],
				),
				$skip
			);
		}

		// Snippets.
		$snippets = Snippets::query();
		$states   = self::with_query(
			$item,
			static function () use ( $snippets, $item, $is_term ) {
				$out = array();
				foreach ( $snippets as $snippet ) {
					if ( ! isset( self::PLACES[ $snippet->location ] ) || ( $is_term && 'content' === self::PLACES[ $snippet->location ][0] ) ) {
						continue;
					}
					$out[ $snippet->id ] = self::conditions_state( $snippet->conditions, $item['path'] );
				}
				return $out;
			}
		);
		$item_key = $item['kind'] . '-' . $item['id'];
		foreach ( $snippets as $snippet ) {
			if ( ! array_key_exists( $snippet->id, $states ) ) {
				continue;
			}
			$state = $states[ $snippet->id ];
			$scope = Targeting_Summary::scope( $snippet );
			if ( false === $state && 'except' !== $scope['mode'] ) {
				// Picked for other pages: it does not belong here.
				continue;
			}
			$blocks[] = self::snippet_block( $snippet, $state, $scope, $item_key, $page, $safe );
		}

		// The page's own code: every slot, empty ones too, which the screen
		// draws as "+ Add code" rows.
		foreach ( Page_Scripts::FIELDS as $slot ) {
			if ( $is_term && 'content' === $slot ) {
				continue;
			}
			list( $hook, $priority ) = Page_Scripts::HOOKS[ $slot ];
			$code                    = (string) $page[ $slot ];
			$skip                    = null;
			if ( $safe ) {
				$skip = self::safe_reason();
			} elseif ( ! $trusted ) {
				$skip = array( __( 'it changed outside ScriptDock', 'scriptdock' ), __( 'Saving it here approves it.', 'scriptdock' ) );
			}
			$label  = array(
				'head'    => __( 'Head code', 'scriptdock' ),
				'body'    => __( 'Body open code', 'scriptdock' ),
				'content' => __( 'Content code', 'scriptdock' ),
				'footer'  => __( 'Footer code', 'scriptdock' ),
			);
			$block  = self::block(
				array(
					'key'      => 'page-' . $slot,
					'kind'     => 'page',
					'section'  => $slot,
					'side'     => 'content' === $slot ? $page['position'] : '',
					'priority' => $priority,
					'name'     => $label[ $slot ],
					'type'     => 'html',
					'hook'     => 'content' === $slot ? 'the_content · ' . $page['position'] . ' · ' . $priority : $hook . ' · ' . $priority,
					'scope'    => __( 'Only this page', 'scriptdock' ),
					'code'     => $code,
					'editable' => true,
				),
				$skip
			);
			$block['slot']  = $slot;
			$block['empty'] = '' === trim( $code );
			$blocks[]       = $block;
		}

		usort( $blocks, array( __CLASS__, 'compare' ) );

		$stats = array(
			'runs'        => 0,
			'conditional' => 0,
			'skipped'     => 0,
			'editable'    => 0,
		);
		foreach ( $blocks as $block ) {
			if ( ! empty( $block['empty'] ) ) {
				continue;
			}
			if ( 'skipped' === $block['status'] ) {
				++$stats['skipped'];
			} else {
				++$stats['runs'];
				if ( 'conditional' === $block['status'] ) {
					++$stats['conditional'];
				}
			}
			if ( $block['editable'] ) {
				++$stats['editable'];
			}
		}

		return array(
			'item'     => $item,
			'page'     => array(
				'head'     => $page['head'],
				'body'     => $page['body'],
				'content'  => $is_term ? '' : $page['content'],
				'position' => $page['position'],
				'footer'   => $page['footer'],
				'trusted'  => $trusted,
			),
			'blocks'   => $blocks,
			'stats'    => $stats,
			'safeMode' => $safe,
		);
	}

	/**
	 * A snippet's block.
	 *
	 * @param Snippet   $snippet  Snippet.
	 * @param bool|null $state    Whether its rules match this page (null:
	 *                            it depends on the visitor).
	 * @param array     $scope    Targeting_Summary::scope().
	 * @param string    $item_key "post-12" or "term-5".
	 * @param array     $page     Page data.
	 * @param bool      $safe     Safe mode is on.
	 * @return array
	 */
	private static function snippet_block( Snippet $snippet, $state, array $scope, $item_key, array $page, $safe ) {
		list( $section, $side ) = self::PLACES[ $snippet->location ];
		$disabled               = in_array( (int) $snippet->id, $page['disable'], true );
		$trusted                = $snippet->is_trusted();
		$now                    = time();
		$start                  = Compiler::to_timestamp( $snippet->schedule['start'] );
		$end                    = Compiler::to_timestamp( $snippet->schedule['end'] );

		$skip = null;
		if ( $safe ) {
			$skip = self::safe_reason();
		} elseif ( false === $state ) {
			$skip = array(
				__( 'a rule excludes this page', 'scriptdock' ),
				/* translators: %s: page titles. */
				sprintf( __( 'It skips %s.', 'scriptdock' ), implode( _x( ', ', 'separator between page titles', 'scriptdock' ), wp_list_pluck( $scope['items'], 'title' ) ) ),
			);
		} elseif ( ! $trusted ) {
			$skip = array( __( 'it is paused for review', 'scriptdock' ), __( 'Its code changed outside ScriptDock.', 'scriptdock' ) );
		} elseif ( ! $snippet->active ) {
			$skip = array( __( 'the snippet is turned off', 'scriptdock' ), __( 'Turn it on in the snippet to run it here.', 'scriptdock' ) );
		} elseif ( $disabled ) {
			$skip = array( __( 'turned off on this page', 'scriptdock' ), '', true );
		} elseif ( $page['disable_all'] ) {
			$skip = array( __( 'site-wide code is off on this page', 'scriptdock' ), '', true );
		} elseif ( $end && $now >= $end ) {
			/* translators: %s: date. */
			$skip = array( __( 'its schedule has ended', 'scriptdock' ), sprintf( __( 'It ended %s.', 'scriptdock' ), Targeting_Summary::date_label( $end ) ) );
		} elseif ( $start && $now < $start ) {
			/* translators: %s: date. */
			$skip = array( __( 'it has not started yet', 'scriptdock' ), sprintf( __( 'It starts %s.', 'scriptdock' ), Targeting_Summary::date_label( $start ) ) );
		} elseif ( $snippet->is_php() && ! Capabilities::php_enabled() ) {
			$skip = array( __( 'PHP is switched off on this site', 'scriptdock' ), '' );
		}

		$condition = array();
		if ( null === $state ) {
			$text = Targeting_Summary::visitor_text( $snippet );
			if ( '' !== $text ) {
				$condition[] = $text;
			}
		}
		if ( ! empty( $snippet->options['test_mode'] ) ) {
			$condition[] = __( 'Admins only (test mode)', 'scriptdock' );
		}

		// Shared: picked for this page and others.
		$others = array();
		foreach ( 'pick' === $scope['mode'] ? $scope['items'] : array() as $entry ) {
			if ( $entry['kind'] . '-' . $entry['id'] !== $item_key ) {
				$others[] = $entry['title'];
			}
		}
		$only_here = 'pick' === $scope['mode'] && count( $scope['items'] ) === 1 && ! $others;
		$site_wide = in_array( $scope['mode'], array( 'all', 'except' ), true );

		$scope_text = __( 'Site-wide · every page', 'scriptdock' );
		if ( 'except' === $scope['mode'] ) {
			$scope_text = __( 'Site-wide, with exceptions', 'scriptdock' );
		} elseif ( 'custom' === $scope['mode'] ) {
			$scope_text = __( 'Custom rules', 'scriptdock' );
		} elseif ( $only_here ) {
			$scope_text = __( 'Only this page', 'scriptdock' );
		} elseif ( 'pick' === $scope['mode'] ) {
			/* translators: %d: number of other pages. */
			$scope_text = sprintf( _n( 'Used on %d more page', 'Used on %d more pages', count( $others ), 'scriptdock' ), count( $others ) );
		}

		$hook = Registry::hook_label( $snippet->location );
		if ( 'inside' === $side ) {
			$number = isset( $snippet->location_args['paragraph'] ) ? (int) $snippet->location_args['paragraph'] : 1;
			/* translators: %d: paragraph number. */
			$hook = sprintf( 'before_paragraph' === $snippet->location ? __( 'the_content · before paragraph %d', 'scriptdock' ) : __( 'the_content · after paragraph %d', 'scriptdock' ), $number );
		}

		// CSS and JavaScript served as files print where WordPress prints
		// its queued styles and scripts, whatever their own priority says.
		$priority = (int) $snippet->priority;
		$file     = isset( self::FILE_PRIORITIES[ $section ][ $snippet->type ] ) && self::prints_as_file( $snippet );
		if ( $file ) {
			$priority = self::FILE_PRIORITIES[ $section ][ $snippet->type ];
		}

		$block = self::block(
			array(
				'key'       => 'snippet-' . $snippet->id,
				'kind'      => 'snippet',
				'section'   => $section,
				'side'      => $side,
				'priority'  => $priority,
				'file'      => $file,
				'own'       => (int) $snippet->priority,
				'name'      => $snippet->title,
				'type'      => $snippet->type,
				'hook'      => $hook . ' · ' . $priority,
				'scope'     => $scope_text,
				'others'    => $others,
				'code'      => $snippet->code,
				'editable'  => $only_here && Capabilities::can_edit_type( $snippet->type ) && $trusted && ( ! $skip || $safe ),
				'condition' => implode( '; ', $condition ),
			),
			$skip
		);

		$block['snippet'] = array(
			'id'       => (int) $snippet->id,
			'editUrl'  => Snippets::edit_url( $snippet->id ),
			'disabled' => $disabled,
			// Site-wide snippets can be switched off for one page.
			'canTurnOff' => $site_wide,
		);
		return $block;
	}

	/**
	 * Safe mode's skip reason.
	 *
	 * @return array reason and detail.
	 */
	private static function safe_reason() {
		return array( __( 'safe mode is on', 'scriptdock' ), __( 'Turn off safe mode to run snippets again.', 'scriptdock' ) );
	}

	/**
	 * A block with its status filled in.
	 *
	 * @param array      $fields Block fields.
	 * @param array|null $skip   reason, detail and (optional) whether it is
	 *                           turned off on this page, when it does not
	 *                           run here.
	 * @return array
	 */
	private static function block( array $fields, $skip ) {
		$block = array_merge(
			array(
				'side'      => '',
				'others'    => array(),
				'editable'  => false,
				'condition' => '',
			),
			$fields
		);
		// Turned off on this page: by its own switch, or by "turn off all
		// site-wide code here" from before 2.0.
		$block['off_here'] = $skip && ! empty( $skip[2] );
		if ( $skip ) {
			$block['status'] = 'skipped';
			$block['reason'] = $skip[0];
			$block['detail'] = $skip[1];
		} else {
			$block['status'] = '' !== $block['condition'] ? 'conditional' : 'runs';
			$block['reason'] = '';
			$block['detail'] = '';
		}
		return $block;
	}

	/**
	 * Run order: section, then side of the content, then hook priority,
	 * then page code before Header & Footer before snippets.
	 *
	 * In the content, ScriptDock's snippets wrap the page's own code: the
	 * page code filter runs first (priority 10), the snippets' after it
	 * (20), so snippets before the content print first and snippets after
	 * it print last.
	 *
	 * @param array $a Block.
	 * @param array $b Block.
	 * @return int
	 */
	public static function compare( array $a, array $b ) {
		$section = array_search( $a['section'], self::SECTIONS, true ) - array_search( $b['section'], self::SECTIONS, true );
		if ( 0 !== $section ) {
			return $section;
		}
		if ( 'content' === $a['section'] ) {
			$sides = array(
				'before' => 0,
				'inside' => 1,
				'after'  => 2,
			);
			$side  = $sides[ $a['side'] ] - $sides[ $b['side'] ];
			if ( 0 !== $side ) {
				return $side;
			}
			if ( $a['kind'] !== $b['kind'] && ( 'page' === $a['kind'] || 'page' === $b['kind'] ) ) {
				$page_first = 'after' === $a['side'];
				return ( 'page' === $a['kind'] ) === $page_first ? -1 : 1;
			}
		}
		if ( $a['priority'] !== $b['priority'] ) {
			// The global footer runs at PHP_INT_MAX, so no subtraction.
			return $a['priority'] <=> $b['priority'];
		}
		if ( 'snippet' === $a['kind'] && 'snippet' === $b['kind'] && ( ! empty( $a['file'] ) || ! empty( $b['file'] ) ) ) {
			// WordPress hooks its printers before any plugin, so files come
			// before inline snippets at the same priority. In the footer it
			// prints late styles, then scripts; each in the order they were
			// queued, which is by their own priority.
			if ( empty( $a['file'] ) !== empty( $b['file'] ) ) {
				return empty( $a['file'] ) ? 1 : -1;
			}
			if ( $a['type'] !== $b['type'] && in_array( 'css', array( $a['type'], $b['type'] ), true ) ) {
				return 'css' === $a['type'] ? -1 : 1;
			}
			return $a['own'] <=> $b['own'];
		}
		return self::KIND_ORDER[ $a['kind'] ] - self::KIND_ORDER[ $b['kind'] ];
	}

	/**
	 * Whether a snippet prints as a file through WordPress's queues. Active
	 * snippets are read from the compiled runtime, which knows whether the
	 * file was written; others as they would be compiled.
	 *
	 * @param Snippet $snippet Snippet.
	 * @return bool
	 */
	private static function prints_as_file( Snippet $snippet ) {
		$compiled = Compiler::get();
		if ( isset( $compiled['snippets'][ $snippet->id ] ) ) {
			return Runtime::prints_as_file( $compiled['snippets'][ $snippet->id ] );
		}
		return Runtime::prints_as_file(
			array(
				'type'    => $snippet->type,
				'options' => $snippet->options,
				'file'    => Compiler::wants_file( $snippet ) ? 'pending' : '',
			)
		);
	}

	/**
	 * Runs a callback with WordPress's main query set up as a visit to the
	 * page, so the runtime's own rule checks answer for it.
	 *
	 * @param array    $item     target().
	 * @param callable $callback Work to do.
	 * @return mixed What the callback returns.
	 */
	private static function with_query( array $item, callable $callback ) {
		global $wp_query, $wp_the_query;
		$saved = array( $wp_query, $wp_the_query );

		if ( 'term' === $item['kind'] ) {
			if ( 'category' === $item['taxonomy'] ) {
				$args = array( 'cat' => $item['id'] );
			} elseif ( 'post_tag' === $item['taxonomy'] ) {
				$args = array( 'tag_id' => $item['id'] );
			} else {
				$term = get_term( $item['id'] );
				$args = array( $item['taxonomy'] => $term instanceof \WP_Term ? $term->slug : '' );
			}
		} elseif ( 'page' === $item['postType'] ) {
			$args = array( 'page_id' => $item['id'] );
		} else {
			$args = array(
				'p'         => $item['id'],
				'post_type' => $item['postType'],
			);
		}
		$args += array(
			'post_status'    => 'any',
			'posts_per_page' => 1,
			'no_found_rows'  => true,
		);

		$wp_query     = new \WP_Query( $args ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Put back below.
		$wp_the_query = $wp_query; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Put back below.
		try {
			return $callback();
		} finally {
			list( $wp_query, $wp_the_query ) = $saved; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Restoring.
		}
	}

	/**
	 * Whether a rule set matches the page: true, false, or null when it
	 * depends on who visits or when.
	 *
	 * @param array  $conditions Rule set.
	 * @param string $path       The page's path, for URL rules.
	 * @return bool|null
	 */
	public static function conditions_state( $conditions, $path ) {
		if ( ! Conditions::is_active( $conditions ) ) {
			return true;
		}
		$any     = false;
		$unknown = false;
		foreach ( $conditions['groups'] as $group ) {
			if ( ! $group ) {
				continue;
			}
			$result = true;
			foreach ( $group as $rule ) {
				$state = self::rule_state( $rule, $path );
				if ( false === $state ) {
					$result = false;
					break;
				}
				if ( null === $state ) {
					$result = null;
				}
			}
			if ( true === $result ) {
				$any = true;
				break;
			}
			if ( null === $result ) {
				$unknown = true;
			}
		}
		if ( $any ) {
			$state = true;
		} else {
			$state = $unknown ? null : false;
		}
		if ( 'hide' === $conditions['action'] && null !== $state ) {
			$state = ! $state;
		}
		return $state;
	}

	/**
	 * One rule against the page.
	 *
	 * @param array  $rule Rule.
	 * @param string $path Path.
	 * @return bool|null
	 */
	private static function rule_state( array $rule, $path ) {
		$key = isset( $rule['rule'] ) ? $rule['rule'] : '';
		if ( 'url' === $key ) {
			return Conditions::matches_url( isset( $rule['operator'] ) ? $rule['operator'] : 'contains', $path, (array) $rule['value'] );
		}
		if ( in_array( $key, self::PAGE_RULES, true ) ) {
			return Conditions::evaluate( $rule );
		}
		return null;
	}
}
