<?php
/**
 * REST: the screens that edit one stored thing — the site-wide header and
 * footer code, and the files ScriptDock serves at the site root.
 *
 * @package ScriptDock
 */

namespace ScriptDock\Rest;

use ScriptDock\Global_Scripts;
use ScriptDock\Virtual_Files;

defined( 'ABSPATH' ) || exit;

/**
 * /scriptdock/v1/global and /scriptdock/v1/files.
 */
final class Content_Controller extends \WP_REST_Controller {

	/**
	 * Sets the namespace.
	 */
	public function __construct() {
		$this->namespace = Rest::ROUTE_NAMESPACE;
	}

	/**
	 * Registers the routes.
	 */
	public function register_routes() {
		$manage = array( Rest::class, 'can_manage' );

		register_rest_route(
			$this->namespace,
			'/global',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_global' ),
					'permission_callback' => $manage,
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'save_global' ),
					'permission_callback' => $manage,
					'args'                => $this->global_params(),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			'/global/revisions/(?P<index>\d+)',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'global_revision' ),
				'permission_callback' => $manage,
				'args'                => array(
					'index'  => array(
						'description' => __( 'Version, 0 for the newest.', 'scriptdock' ),
						'type'        => 'integer',
						'minimum'     => 0,
					),
					'action' => array(
						'description' => __( 'restore puts it back; dismiss keeps the code as it is. Either way the saved copy is deleted.', 'scriptdock' ),
						'type'        => 'string',
						'enum'        => array( 'restore', 'dismiss' ),
						'required'    => true,
					),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			'/files',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_files' ),
					'permission_callback' => $manage,
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'save_files' ),
					'permission_callback' => $manage,
					'args'                => $this->file_params(),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			'/files/(?P<key>[a-z_]+)',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'save_file' ),
				'permission_callback' => $manage,
				'args'                => array(
					'key'     => array(
						'description' => __( 'Which file.', 'scriptdock' ),
						'type'        => 'string',
						'enum'        => Virtual_Files::keys(),
						'required'    => true,
					),
					'content' => array(
						'description' => __( 'File contents.', 'scriptdock' ),
						'type'        => 'string',
					),
					'on'      => array(
						'description' => __( 'Whether the file is served.', 'scriptdock' ),
						'type'        => 'boolean',
					),
					'mode'    => array(
						'description' => __( 'robots.txt only: append to the WordPress rules or replace them.', 'scriptdock' ),
						'type'        => 'string',
						'enum'        => array( 'append', 'replace' ),
					),
				),
			)
		);
	}

	/**
	 * What the Header & Footer screen saves.
	 *
	 * @return array
	 */
	private function global_params() {
		$args = array();
		foreach ( Global_Scripts::AREAS as $area ) {
			$args[ $area ] = array(
				'description' => __( 'Code for this area.', 'scriptdock' ),
				'type'        => 'string',
			);
		}
		return $args;
	}

	/**
	 * What the Site Files screen saves.
	 *
	 * @return array
	 */
	private function file_params() {
		$args = array(
			'robots_txt'  => array(
				'description' => __( 'Extra robots.txt rules.', 'scriptdock' ),
				'type'        => 'string',
			),
			'robots_mode' => array(
				'description' => __( 'append or replace.', 'scriptdock' ),
				'type'        => 'string',
				'enum'        => array( 'append', 'replace' ),
			),
		);
		foreach ( array_keys( Virtual_Files::files() ) as $key ) {
			$args[ $key ] = array(
				'description' => __( 'File contents.', 'scriptdock' ),
				'type'        => 'string',
			);
		}
		return $args;
	}

	/**
	 * The site-wide code, with what each area prints on and whether the code
	 * still matches its signature.
	 *
	 * @return \WP_REST_Response
	 */
	public function get_global() {
		return rest_ensure_response( $this->global_data() );
	}

	/**
	 * Saves the site-wide code. Saving signs it again, which approves code
	 * that was changed outside ScriptDock.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function save_global( $request ) {
		$data = Global_Scripts::get();
		// Saving approves all three areas, so code changed outside ScriptDock
		// is only approved by a save that sent all of it back.
		if ( ! Global_Scripts::is_trusted( $data ) ) {
			foreach ( Global_Scripts::AREAS as $area ) {
				if ( null === $request[ $area ] ) {
					return new \WP_Error( 'scriptdock_untrusted', __( 'The site-wide code changed outside ScriptDock. Review all three areas and save them together to approve the change.', 'scriptdock' ), array( 'status' => 409 ) );
				}
			}
		}
		$input = array();
		foreach ( Global_Scripts::AREAS as $area ) {
			$input[ $area ] = null !== $request[ $area ]
				? (string) $request[ $area ]
				: $data[ $area ];
		}
		Global_Scripts::save( $input );

		return rest_ensure_response(
			array(
				'item'   => $this->global_data(),
				'notice' => array(
					'code'    => 'saved',
					'message' => __( 'Header & Footer code saved', 'scriptdock' ),
				),
			)
		);
	}

	/**
	 * The three areas as the screen draws them.
	 *
	 * @return array
	 */
	private function global_data() {
		$data   = Global_Scripts::get();
		$labels = array(
			'head'   => array(
				__( 'Header', 'scriptdock' ),
				__( 'Runs inside <head> on every page. Good for meta tags, fonts and verification codes.', 'scriptdock' ),
			),
			'body'   => array(
				__( 'Body opening', 'scriptdock' ),
				__( 'Runs right after <body> on every page. Good for noscript fallbacks.', 'scriptdock' ),
			),
			'footer' => array(
				__( 'Footer', 'scriptdock' ),
				__( 'Runs before </body> on every page. Good for scripts that can load last.', 'scriptdock' ),
			),
		);

		$areas = array();
		foreach ( Global_Scripts::AREAS as $area ) {
			$areas[] = array(
				'key'         => $area,
				'label'       => $labels[ $area ][0],
				'description' => $labels[ $area ][1],
				'hook'        => Global_Scripts::hook_label( $area ),
				'code'        => (string) $data[ $area ],
			);
		}

		// The code the last import replaced, until it is restored or let go.
		$replaced  = null;
		$revisions = Global_Scripts::revisions();
		if ( $revisions && 'import' === $revisions[0]['reason'] ) {
			$replaced = array(
				'index' => 0,
				/* translators: %s: time since, for example "2 hours ago". */
				'when'  => sprintf( __( '%s ago', 'scriptdock' ), human_time_diff( (int) $revisions[0]['time'] ) ),
				'by'    => (string) $revisions[0]['by'],
			);
		}

		return array(
			'areas'    => $areas,
			'replaced' => $replaced,
			'trusted'  => Global_Scripts::is_trusted( $data ),
		);
	}

	/**
	 * Puts back the Header & Footer code an import replaced, or keeps the
	 * code as it is. Either way the saved copy goes.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function global_revision( $request ) {
		$index = (int) $request['index'];
		if ( 'dismiss' === $request['action'] ) {
			Global_Scripts::dismiss_revision( $index );
			return rest_ensure_response( array( 'item' => $this->global_data() ) );
		}
		if ( ! Global_Scripts::restore_revision( $index ) ) {
			return new \WP_Error( 'scriptdock_not_found', __( 'That version is no longer kept.', 'scriptdock' ), array( 'status' => 404 ) );
		}
		return rest_ensure_response(
			array(
				'item'   => $this->global_data(),
				'notice' => array(
					'code'    => 'restored',
					'message' => __( 'Header & Footer code restored', 'scriptdock' ),
				),
			)
		);
	}

	/**
	 * The files ScriptDock can serve, with their state.
	 *
	 * @return \WP_REST_Response
	 */
	public function get_files() {
		return rest_ensure_response( $this->files_data() );
	}

	/**
	 * Saves the files.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function save_files( $request ) {
		$data  = Virtual_Files::get();
		$input = array();
		foreach ( array_merge( array_keys( Virtual_Files::files() ), array( 'robots_txt' ) ) as $key ) {
			$input[ $key ] = null !== $request[ $key ] ? (string) $request[ $key ] : (string) $data[ $key ];
		}
		$input['robots_mode'] = null !== $request['robots_mode'] ? (string) $request['robots_mode'] : $data['robots_mode'];
		$input['on']          = $data['on'];
		Virtual_Files::save( $input );

		return rest_ensure_response(
			array(
				'item'   => $this->files_data(),
				'notice' => array(
					'code'    => 'saved',
					'message' => __( 'Saved.', 'scriptdock' ),
				),
			)
		);
	}

	/**
	 * Saves one file from the Site files screen: its contents and mode with
	 * Save file, or its switch, which applies straight away. A file with
	 * nothing in it cannot be switched on.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function save_file( $request ) {
		$key     = (string) $request['key'];
		$changes = array();
		if ( null !== $request['content'] ) {
			$changes['content'] = (string) $request['content'];
		}
		if ( null !== $request['mode'] ) {
			$changes['mode'] = (string) $request['mode'];
		}
		if ( null !== $request['on'] ) {
			$changes['on'] = (bool) $request['on'];
		}
		$data    = Virtual_Files::get();
		$content = isset( $changes['content'] ) ? trim( $changes['content'] ) : trim( (string) $data[ $key ] );
		if ( ! empty( $changes['on'] ) && '' === $content ) {
			return new \WP_Error( 'scriptdock_file_empty', __( 'Write the file first, then turn it on.', 'scriptdock' ), array( 'status' => 400 ) );
		}
		Virtual_Files::save_file( $key, $changes );

		$item = $this->files_data();
		$file = null;
		foreach ( $item['files'] as $entry ) {
			if ( $key === $entry['key'] ) {
				$file = $entry;
			}
		}
		if ( ! array_key_exists( 'on', $changes ) ) {
			/* translators: %s: file name, for example "ads.txt". */
			$message = sprintf( __( '%s saved', 'scriptdock' ), $file['name'] );
		} elseif ( $changes['on'] ) {
			/* translators: 1: file name, 2: where it is served, for example "/ads.txt". */
			$message = sprintf( __( '%1$s is now live at %2$s', 'scriptdock' ), $file['name'], $file['path'] );
		} else {
			/* translators: %s: file name, for example "ads.txt". */
			$message = sprintf( __( '%s turned off. WordPress default is used.', 'scriptdock' ), $file['name'] );
		}

		return rest_ensure_response(
			array(
				'item'   => $item,
				'notice' => array(
					'code'    => 'saved',
					'message' => $message,
				),
			)
		);
	}

	/**
	 * Each file, robots.txt first: what it is for, where it is served, its
	 * switch, and whether a real file on the server is answering instead.
	 *
	 * @return array
	 */
	private function files_data() {
		$data  = Virtual_Files::get();
		$host  = (string) wp_parse_url( home_url(), PHP_URL_HOST );
		$about = array(
			'robots_txt'   => array(
				'robots.txt',
				__( 'Tells search engines which parts of the site to crawl.', 'scriptdock' ),
				"User-agent: GPTBot\nDisallow: /",
				'/robots.txt',
			),
			'ads_txt'      => array(
				'ads.txt',
				__( 'Lists who is allowed to sell ads on your site.', 'scriptdock' ),
				'google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0',
			),
			'app_ads_txt'  => array(
				'app-ads.txt',
				__( 'The same, for apps that point at this domain.', 'scriptdock' ),
				'google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0',
			),
			'security_txt' => array(
				'security.txt',
				__( 'How security researchers can reach you.', 'scriptdock' ),
				'Contact: mailto:security@' . $host . "\nExpires: " . gmdate( 'Y-m-d\TH:i:s\Z', time() + YEAR_IN_SECONDS ),
			),
			'llms_txt'     => array(
				'llms.txt',
				__( 'A plain summary of your site for AI assistants.', 'scriptdock' ),
				'# ' . get_bloginfo( 'name' ) . "\n\n> " . get_bloginfo( 'description' ) . "\n\n## Pages\n- " . home_url( '/' ),
			),
		);
		$paths = array_merge( array( 'robots_txt' => '/robots.txt' ), Virtual_Files::files() );

		$files = array();
		foreach ( $about as $key => $info ) {
			$path    = $paths[ $key ];
			$content = (string) $data[ $key ];
			$state   = 'off';
			if ( Virtual_Files::physical_exists( $path ) ) {
				$state = 'overridden';
			} elseif ( Virtual_Files::is_live( $key, $data ) ) {
				$state = 'live';
			}
			$file = array(
				'key'         => $key,
				'name'        => $info[0],
				'description' => $info[1],
				'path'        => $path,
				'url'         => Virtual_Files::url( $path ),
				// "lumen.coffee/ads.txt", for "Live at …".
				'address'     => $host . untrailingslashit( (string) wp_parse_url( home_url(), PHP_URL_PATH ) ) . $path,
				'content'     => $content,
				'example'     => $info[2],
				'on'          => ! empty( $data['on'][ $key ] ),
				'state'       => $state,
			);
			if ( 'robots_txt' === $key ) {
				$file['mode'] = $data['robots_mode'];
			}
			$files[] = $file;
		}

		return array(
			'files'       => $files,
			// A site at the root of its domain has no path at all.
			'subfolder'   => untrailingslashit( (string) wp_parse_url( home_url(), PHP_URL_PATH ) ),
			'blog_public' => (bool) get_option( 'blog_public' ),
		);
	}
}
