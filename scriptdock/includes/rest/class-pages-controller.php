<?php
/**
 * REST routes for the Pages screen.
 *
 * @package ScriptDock
 */

namespace ScriptDock\Rest;

use ScriptDock\Capabilities;
use ScriptDock\Compiler;
use ScriptDock\Page_Plan;
use ScriptDock\Page_Scripts;
use ScriptDock\Snippets;
use ScriptDock\Targeting_Summary;

defined( 'ABSPATH' ) || exit;

/**
 * /scriptdock/v1/pages: the content list, one page's plan, saving its code,
 * switching a site-wide snippet off on it, and trying unsaved code on the
 * live page ("Test as me").
 */
final class Pages_Controller extends \WP_REST_Controller {

	/**
	 * Most items a tab lists.
	 */
	const LIMIT = 500;

	/**
	 * Sets the route base.
	 */
	public function __construct() {
		$this->namespace = Rest::ROUTE_NAMESPACE;
		$this->rest_base = 'pages';
	}

	/**
	 * Registers the routes.
	 */
	public function register_routes() {
		$manage = array( Rest::class, 'can_manage' );
		$item   = '/' . $this->rest_base . '/(?P<kind>post|term)/(?P<id>\d+)';

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base,
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_items' ),
				'permission_callback' => $manage,
				'args'                => array(
					'tab'    => array(
						'description' => __( 'Post type, "terms" for categories and tags, or "all" to search every tab (the command palette).', 'scriptdock' ),
						'type'        => 'string',
						'default'     => 'page',
					),
					'search' => array(
						'description' => __( 'Words to find in titles.', 'scriptdock' ),
						'type'        => 'string',
						'default'     => '',
					),
					'only'   => array(
						'description' => __( 'Only items with page code or snippets picked for them.', 'scriptdock' ),
						'type'        => 'boolean',
						'default'     => false,
					),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			$item,
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_item' ),
					'permission_callback' => $manage,
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'save_item' ),
					'permission_callback' => array( $this, 'can_edit_item' ),
					'args'                => array(
						'page'     => array(
							'description' => __( 'The four slots and the Content position.', 'scriptdock' ),
							'type'        => 'object',
						),
						'snippets' => array(
							'description' => __( 'New code for snippets used only on this page, by snippet ID.', 'scriptdock' ),
							'type'        => 'object',
						),
					),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			$item . '/snippets/(?P<snippet>\d+)',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'turn_snippet' ),
				'permission_callback' => array( $this, 'can_edit_item' ),
				'args'                => array(
					'off' => array(
						'description' => __( 'Whether the snippet is off on this page.', 'scriptdock' ),
						'type'        => 'boolean',
						'required'    => true,
					),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			$item . '/preview',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'preview' ),
				'permission_callback' => array( $this, 'can_edit_item' ),
				'args'                => array(
					'page' => array(
						'description' => __( 'The code to try.', 'scriptdock' ),
						'type'        => 'object',
					),
				),
			)
		);
	}

	/**
	 * Who may change a page's code: someone who manages ScriptDock and may
	 * edit that post or term.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return bool
	 */
	public function can_edit_item( $request ) {
		if ( ! Capabilities::can_manage() ) {
			return false;
		}
		return 'term' === $request['kind']
			? current_user_can( 'edit_term', (int) $request['id'] )
			: current_user_can( 'edit_post', (int) $request['id'] );
	}

	/**
	 * The content list for a tab, with each item's code counts.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function get_items( $request ) {
		$tabs   = $this->tabs();
		$search = trim( (string) $request['search'] );
		$picked = $this->picked_counts();

		// The command palette: matches from every tab, each saying which.
		if ( 'all' === $request['tab'] ) {
			$items = array();
			foreach ( $tabs as $key => $label ) {
				$found = 'terms' === $key ? $this->term_items( $picked ) : $this->post_items( $key, $picked );
				foreach ( $found as $item ) {
					if ( '' === $search || false !== stripos( $item['title'] . ' ' . $item['path'], $search ) ) {
						$items[] = $item + array( 'tabLabel' => $label );
					}
				}
			}
			return rest_ensure_response(
				array(
					'tab'   => 'all',
					'items' => array_slice( $items, 0, 20 ),
				)
			);
		}

		$tab = isset( $tabs[ $request['tab'] ] ) ? $request['tab'] : 'page';

		$all = 'terms' === $tab ? $this->term_items( $picked ) : $this->post_items( $tab, $picked );

		$with_code = count(
			array_filter(
				$all,
				static function ( $item ) {
					return $item['page'] || $item['snippets'];
				}
			)
		);
		$items     = array_values(
			array_filter(
				$all,
				static function ( $item ) use ( $search, $request ) {
					if ( $request['only'] && ! $item['page'] && ! $item['snippets'] ) {
						return false;
					}
					if ( '' !== $search && false === stripos( $item['title'] . ' ' . $item['path'], $search ) ) {
						return false;
					}
					return true;
				}
			)
		);

		$counts = array();
		foreach ( $tabs as $key => $label ) {
			$counts[] = array(
				'value' => $key,
				'label' => $label,
				'count' => $key === $tab ? count( $all ) : $this->tab_total( $key ),
			);
		}

		return rest_ensure_response(
			array(
				'tab'      => $tab,
				'tabs'     => $counts,
				'items'    => $items,
				'total'    => count( $all ),
				'withCode' => $with_code,
			)
		);
	}

	/**
	 * The tabs: post types with page code, then Categories.
	 *
	 * @return array value => label.
	 */
	private function tabs() {
		$tabs = array();
		foreach ( array( 'page', 'post', 'product' ) as $type ) {
			if ( in_array( $type, Page_Scripts::post_types(), true ) ) {
				$tabs[ $type ] = get_post_type_object( $type )->labels->name;
			}
		}
		foreach ( Page_Scripts::post_types() as $type ) {
			if ( ! isset( $tabs[ $type ] ) ) {
				$tabs[ $type ] = get_post_type_object( $type )->labels->name;
			}
		}
		if ( Page_Scripts::taxonomies() ) {
			$tabs['terms'] = __( 'Categories', 'scriptdock' );
		}
		return $tabs;
	}

	/**
	 * How many items a tab has.
	 *
	 * @param string $tab Tab.
	 * @return int
	 */
	private function tab_total( $tab ) {
		if ( 'terms' === $tab ) {
			$total = 0;
			foreach ( Page_Scripts::taxonomies() as $taxonomy ) {
				$total += (int) wp_count_terms( array( 'taxonomy' => $taxonomy, 'hide_empty' => false ) );
			}
			return $total;
		}
		$counts = wp_count_posts( $tab );
		$total  = 0;
		foreach ( array( 'publish', 'draft', 'future', 'pending', 'private' ) as $status ) {
			$total += isset( $counts->$status ) ? (int) $counts->$status : 0;
		}
		return min( $total, self::LIMIT );
	}

	/**
	 * How many snippets are picked for each post and term: "post-12" => 2.
	 * Site-wide snippets run everywhere, so they are not counted.
	 *
	 * @return array
	 */
	private function picked_counts() {
		$counts = array();
		foreach ( Snippets::query() as $snippet ) {
			$scope = Targeting_Summary::scope( $snippet );
			if ( 'pick' !== $scope['mode'] ) {
				continue;
			}
			foreach ( $scope['items'] as $entry ) {
				$key            = $entry['kind'] . '-' . $entry['id'];
				$counts[ $key ] = isset( $counts[ $key ] ) ? $counts[ $key ] + 1 : 1;
			}
		}
		return $counts;
	}

	/**
	 * Posts of one type, grouped: pages under their parent, posts under
	 * their first category, products under theirs.
	 *
	 * @param string $type   Post type.
	 * @param array  $picked picked_counts().
	 * @return array
	 */
	private function post_items( $type, array $picked ) {
		$posts = get_posts(
			array(
				'post_type'      => $type,
				'post_status'    => array( 'publish', 'draft', 'future', 'pending', 'private' ),
				'posts_per_page' => self::LIMIT,
				'orderby'        => 'page' === $type ? array( 'menu_order' => 'ASC', 'title' => 'ASC' ) : array( 'title' => 'ASC' ),
			)
		);
		update_meta_cache( 'post', wp_list_pluck( $posts, 'ID' ) );

		$top    = __( 'Top level', 'scriptdock' );
		$items  = array();
		$byid   = array();
		foreach ( $posts as $post ) {
			$byid[ $post->ID ] = $post;
		}
		foreach ( $posts as $post ) {
			$group = $top;
			$child = false;
			if ( 'page' === $type && $post->post_parent ) {
				$parent = isset( $byid[ $post->post_parent ] ) ? $byid[ $post->post_parent ] : get_post( $post->post_parent );
				$group  = $parent ? get_the_title( $parent ) : $top;
				$child  = true;
			} elseif ( 'page' !== $type ) {
				$taxonomy = 'product' === $type ? 'product_cat' : 'category';
				$terms    = taxonomy_exists( $taxonomy ) ? get_the_terms( $post, $taxonomy ) : array();
				$group    = is_array( $terms ) && $terms ? $terms[0]->name : __( 'Uncategorized', 'scriptdock' );
			}
			$page    = Page_Scripts::get_for( 'post', $post->ID );
			$items[] = array(
				'kind'     => 'post',
				'id'       => (int) $post->ID,
				'title'    => '' !== get_the_title( $post ) ? get_the_title( $post ) : __( '(no title)', 'scriptdock' ),
				'path'     => Page_Plan::path( $post ),
				'draft'    => 'publish' !== $post->post_status,
				'group'    => $group,
				'child'    => $child,
				'page'     => count( Page_Scripts::used_slots( $page ) ),
				'snippets' => isset( $picked[ 'post-' . $post->ID ] ) ? $picked[ 'post-' . $post->ID ] : 0,
			);
		}

		// Top-level pages first, then each parent's children.
		if ( 'page' === $type ) {
			usort(
				$items,
				static function ( $a, $b ) use ( $top ) {
					if ( $a['group'] === $b['group'] ) {
						return 0;
					}
					if ( $top === $a['group'] ) {
						return -1;
					}
					return $top === $b['group'] ? 1 : strnatcasecmp( $a['group'], $b['group'] );
				}
			);
		}
		return $items;
	}

	/**
	 * Categories, tags and product categories, grouped by taxonomy.
	 *
	 * @param array $picked picked_counts().
	 * @return array
	 */
	private function term_items( array $picked ) {
		$items = array();
		foreach ( Page_Scripts::taxonomies() as $taxonomy ) {
			$object = get_taxonomy( $taxonomy );
			$terms  = get_terms(
				array(
					'taxonomy'   => $taxonomy,
					'hide_empty' => false,
					'number'     => self::LIMIT,
				)
			);
			if ( is_wp_error( $terms ) ) {
				continue;
			}
			foreach ( $terms as $term ) {
				$link    = get_term_link( $term );
				$page    = Page_Scripts::get_for( 'term', $term->term_id );
				$items[] = array(
					'kind'     => 'term',
					'id'       => (int) $term->term_id,
					'title'    => $term->name,
					'path'     => is_wp_error( $link ) ? '' : wp_make_link_relative( $link ),
					'draft'    => false,
					'group'    => $object ? $object->labels->name : $taxonomy,
					'child'    => (bool) $term->parent,
					'page'     => count( Page_Scripts::used_slots( $page ) ),
					'snippets' => isset( $picked[ 'term-' . $term->term_id ] ) ? $picked[ 'term-' . $term->term_id ] : 0,
				);
			}
		}
		return $items;
	}

	/**
	 * One page's plan.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function get_item( $request ) {
		$plan = Page_Plan::build( $request['kind'], (int) $request['id'] );
		if ( ! $plan ) {
			return $this->not_found();
		}
		return rest_ensure_response( $plan );
	}

	/**
	 * Saves the page's code and the code of snippets used only on it.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function save_item( $request ) {
		$kind = $request['kind'];
		$id   = (int) $request['id'];
		if ( ! Page_Plan::target( $kind, $id ) ) {
			return $this->not_found();
		}

		$notices = array();
		$page    = $request['page'];
		if ( is_array( $page ) ) {
			// Page code is HTML that prints as it is.
			if ( ! current_user_can( 'unfiltered_html' ) ) {
				return new \WP_Error( 'scriptdock_forbidden', __( 'Only people who may add unfiltered HTML can change page code.', 'scriptdock' ), array( 'status' => 403 ) );
			}
			$input = array();
			foreach ( array_merge( Page_Scripts::FIELDS, array( 'position' ) ) as $field ) {
				if ( isset( $page[ $field ] ) && is_string( $page[ $field ] ) ) {
					$input[ $field ] = $page[ $field ];
				}
			}
			// Saving here is approving it, the same as saving a snippet.
			Page_Scripts::save_for( $kind, $id, $input, true );
		}

		// Snippets used only on this page are saved the way the editor saves
		// them, with the same checks.
		$plan     = Page_Plan::build( $kind, $id );
		$editable = array();
		foreach ( $plan['blocks'] as $block ) {
			if ( 'snippet' === $block['kind'] && $block['editable'] ) {
				$editable[] = $block['snippet']['id'];
			}
		}
		foreach ( (array) $request['snippets'] as $snippet_id => $code ) {
			if ( ! in_array( (int) $snippet_id, $editable, true ) || ! is_string( $code ) ) {
				continue;
			}
			$put = new \WP_REST_Request( 'PUT', '/' . Rest::ROUTE_NAMESPACE . '/snippets/' . (int) $snippet_id );
			$put->set_body_params( array( 'code' => $code ) );
			$response = rest_do_request( $put );
			$data     = $response->get_data();
			if ( $response->is_error() ) {
				$notices[] = array(
					'snippet' => (int) $snippet_id,
					'message' => isset( $data['message'] ) ? $data['message'] : __( 'The snippet could not be saved.', 'scriptdock' ),
				);
			} elseif ( ! empty( $data['notice'] ) ) {
				$notices[] = array(
					'snippet' => (int) $snippet_id,
					'message' => $data['notice']['message'],
				);
			}
		}

		return rest_ensure_response(
			array(
				'plan'    => Page_Plan::build( $kind, $id ),
				'notices' => $notices,
			)
		);
	}

	/**
	 * Switches a site-wide snippet off on this page, or back on.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function turn_snippet( $request ) {
		$kind = $request['kind'];
		$id   = (int) $request['id'];
		if ( ! Page_Plan::target( $kind, $id ) ) {
			return $this->not_found();
		}
		$snippet = (int) $request['snippet'];
		$page    = Page_Scripts::get_for( $kind, $id );
		$list    = array_values( array_diff( $page['disable'], array( $snippet ) ) );
		if ( $request['off'] ) {
			$list[] = $snippet;
		}
		// The list is not code, so changing it keeps the code as approved
		// (or not) as it was.
		$trusted = Page_Scripts::is_trusted_for( $kind, $id, $page );
		Page_Scripts::save_for( $kind, $id, array( 'disable' => $list ), $trusted );
		Compiler::mark_dirty();

		return rest_ensure_response( array( 'plan' => Page_Plan::build( $kind, $id ) ) );
	}

	/**
	 * Keeps unsaved code for "Test as me" and answers with the page URL that
	 * shows it, to the person who asked only.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function preview( $request ) {
		$kind   = $request['kind'];
		$id     = (int) $request['id'];
		$target = Page_Plan::target( $kind, $id );
		if ( ! $target || '' === $target['viewUrl'] ) {
			return $this->not_found();
		}
		$token = Page_Scripts::store_preview( $kind, $id, (array) $request['page'] );
		return rest_ensure_response( array( 'url' => add_query_arg( 'scriptdock_preview', $token, $target['viewUrl'] ) ) );
	}

	/**
	 * The answer for a page that is not there.
	 *
	 * @return \WP_Error
	 */
	private function not_found() {
		return new \WP_Error( 'scriptdock_not_found', __( 'That page does not exist, or it cannot have page code.', 'scriptdock' ), array( 'status' => 404 ) );
	}
}
