<?php
/**
 * REST: moving snippets in and out.
 *
 * @package ScriptDock
 */

namespace ScriptDock\Rest;

use ScriptDock\Capabilities;
use ScriptDock\Compiler;
use ScriptDock\Import_Export;
use ScriptDock\Migrator;
use ScriptDock\Post_Type;
use ScriptDock\Snippets;

defined( 'ABSPATH' ) || exit;

/**
 * /scriptdock/v1/tools: what can be imported from another plugin or a file,
 * and doing it.
 *
 * Exporting stays on the snippets route, which already builds the file.
 */
final class Tools_Controller extends \WP_REST_Controller {

	/**
	 * Largest import file accepted, in bytes.
	 */
	const MAX_BYTES = 5242880;

	/**
	 * Option set once snippets have been imported, for the Overview checklist.
	 */
	const IMPORTED_OPTION = 'scriptdock_imported';

	/**
	 * Tag on every snippet imported from this screen.
	 */
	const TAG = 'imported';

	/**
	 * Plugins ScriptDock can read, and the file each one runs from.
	 */
	const PLUGIN_FILES = array(
		'wpcode'        => array( 'insert-headers-and-footers/ihaf.php', 'wpcode-premium/wpcode.php' ),
		'wpcode_global' => array( 'insert-headers-and-footers/ihaf.php', 'wpcode-premium/wpcode.php' ),
		'code_snippets' => array( 'code-snippets/code-snippets.php', 'code-snippets-pro/code-snippets.php' ),
		'hfcm'          => array( 'header-footer-code-manager/99robots-header-footer-code-manager.php' ),
		'sccj'          => array( 'custom-css-js/custom-css-js.php' ),
	);

	/**
	 * Sets the route base.
	 */
	public function __construct() {
		$this->namespace = Rest::ROUTE_NAMESPACE;
		$this->rest_base = 'tools';
	}

	/**
	 * Registers the routes.
	 */
	public function register_routes() {
		$manage = array( Rest::class, 'can_manage' );

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base,
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_item' ),
				'permission_callback' => $manage,
			)
		);

		$what = array(
			'json'   => array(
				'description' => __( 'The contents of an export file.', 'scriptdock' ),
				'type'        => 'string',
			),
			'name'   => array(
				'description' => __( 'The file name, for the results list.', 'scriptdock' ),
				'type'        => 'string',
			),
			'source' => array(
				'description' => __( 'A plugin on this site to copy snippets from, instead of a file.', 'scriptdock' ),
				'type'        => 'string',
			),
			'sample' => array(
				'description' => __( 'Use the sample export that ships with ScriptDock.', 'scriptdock' ),
				'type'        => 'boolean',
				'default'     => false,
			),
			'extras' => array(
				'description' => __( 'Also apply the settings and Header & Footer code in the file.', 'scriptdock' ),
				'type'        => 'boolean',
				'default'     => false,
			),
		);

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/preview',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'preview' ),
				'permission_callback' => $manage,
				'args'                => $what,
			)
		);

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/import',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'import' ),
				'permission_callback' => $manage,
				'args'                => $what,
			)
		);

		// Copying from another plugin, as before 2.0: the same as import
		// with a source.
		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/migrate',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'import' ),
				'permission_callback' => $manage,
				'args'                => array_merge(
					$what,
					array(
						'source' => array(
							'description' => __( 'Which plugin to read.', 'scriptdock' ),
							'type'        => 'string',
							'required'    => true,
						),
					)
				),
			)
		);
	}

	/**
	 * What this site can import, and from where.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function get_item( $request ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found -- The screen takes no arguments.
		$sources = array();
		foreach ( Migrator::sources() as $key => $source ) {
			$sources[] = array(
				'key'    => $key,
				'label'  => $source[0],
				'count'  => (int) $source[1],
				'active' => $this->plugin_active( $key ),
			);
		}

		$snippets = array();
		foreach ( Snippets::query( array( 'orderby' => 'title' ) ) as $snippet ) {
			$snippets[] = array(
				'id'    => $snippet->id,
				'title' => '' !== $snippet->title ? $snippet->title : __( 'Untitled snippet', 'scriptdock' ),
				'type'  => $snippet->type,
			);
		}

		return rest_ensure_response(
			array(
				'snippets' => $snippets,
				'sources'  => $sources,
				'export'   => array(
					'cli'  => 'wp scriptdock export --file=snippets.json',
					'list' => Snippets::list_url(),
				),
				'max'      => self::MAX_BYTES,
			)
		);
	}

	/**
	 * Whether the plugin a source belongs to is still switched on.
	 *
	 * @param string $key Source key.
	 * @return bool
	 */
	private function plugin_active( $key ) {
		if ( ! function_exists( 'is_plugin_active' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		foreach ( isset( self::PLUGIN_FILES[ $key ] ) ? self::PLUGIN_FILES[ $key ] : array() as $file ) {
			if ( is_plugin_active( $file ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * What the request points at: a file, the sample, or another plugin.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return array|\WP_Error items, warnings, from (what the results say it
	 *                         came from), source (for the snippets' record).
	 */
	private function read( $request ) {
		$source = sanitize_key( (string) $request['source'] );
		if ( '' !== $source ) {
			$sources = Migrator::sources();
			if ( ! isset( $sources[ $source ] ) ) {
				return new \WP_Error( 'scriptdock_not_found', __( 'Nothing to import from that plugin.', 'scriptdock' ), array( 'status' => 404 ) );
			}
			$data = Migrator::read( $source );
			return array(
				'items'    => $data['items'],
				'warnings' => $data['warnings'],
				'from'     => $sources[ $source ][0],
				'source'   => 'migrate:' . $source,
				'settings' => null,
				'global'   => null,
			);
		}

		if ( $request['sample'] ) {
			$json = (string) file_get_contents( SCRIPTDOCK_DIR . 'library/sample-export.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local file bundled with the plugin.
			$name = 'sample-export.json';
		} else {
			$json = (string) $request['json'];
			$name = '' !== (string) $request['name'] ? sanitize_file_name( (string) $request['name'] ) : __( 'your file', 'scriptdock' );
		}
		if ( strlen( $json ) > self::MAX_BYTES ) {
			return new \WP_Error( 'scriptdock_too_big', __( 'That file is too large (5 MB is the limit).', 'scriptdock' ), array( 'status' => 413 ) );
		}
		$read = Import_Export::read_file( $json );
		if ( is_wp_error( $read ) ) {
			$read->add_data( array( 'status' => 400 ), $read->get_error_code() );
			return $read;
		}
		return array(
			'items'    => $read['items'],
			'warnings' => $read['warnings'],
			'from'     => $name,
			'source'   => 'import',
			'settings' => $read['settings'],
			'global'   => $read['global'],
		);
	}

	/**
	 * "Ready to import": what each snippet would do, nothing saved.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function preview( $request ) {
		$read = $this->read( $request );
		if ( is_wp_error( $read ) ) {
			return $read;
		}
		$rows   = Import_Export::preview( $read['items'] );
		$counts = array_count_values( wp_list_pluck( $rows, 'status' ) ) + array(
			'ready'  => 0,
			'review' => 0,
			'skip'   => 0,
		);
		return rest_ensure_response(
			array(
				'from'     => $read['from'],
				'rows'     => $rows,
				'counts'   => $counts,
				'warnings' => $read['warnings'],
				// Settings and Header & Footer areas the file could replace.
				'extras'   => Capabilities::can_manage_settings() ? array_values( Import_Export::extras( $read ) ) : array(),
			)
		);
	}

	/**
	 * Imports from a file, the sample or another plugin. From this screen
	 * snippets always arrive switched off and tagged "imported"; ones the
	 * site already has are left out, and code from an unknown domain waits
	 * for review.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function import( $request ) {
		$read = $this->read( $request );
		if ( is_wp_error( $read ) ) {
			return $read;
		}
		$results            = Import_Export::import(
			$read['items'],
			array(
				'source' => $read['source'],
				'screen' => true,
				'tag'    => self::TAG,
			)
		);
		$results['skipped'] = array_merge( $read['warnings'], $results['skipped'] );
		// Settings stay with administrators, whoever else may import snippets.
		$results['applied'] = $request['extras'] && Capabilities::can_manage_settings() ? Import_Export::apply_extras( $read ) : array();
		Compiler::rebuild();
		self::remember( $results );
		return rest_ensure_response( $this->results( $results, $read['from'] ) );
	}

	/**
	 * Ticks the Overview checklist's import step once anything came in.
	 *
	 * @param array $results Results from the importer.
	 */
	private static function remember( array $results ) {
		if ( ! empty( $results['imported'] ) ) {
			update_option( self::IMPORTED_OPTION, 1, false );
		}
	}

	/**
	 * What came of an import, in the shape the results modal draws.
	 *
	 * @param array  $results Results from the importer.
	 * @param string $from    Where they came from.
	 * @return array
	 */
	private function results( array $results, $from ) {
		$imported = (int) $results['imported'];
		$tag      = get_term_by( 'name', self::TAG, Post_Type::TAXONOMY );

		return array(
			'imported'   => $imported,
			'review'     => (int) $results['review'],
			'duplicates' => (int) $results['duplicates'],
			'ids'        => array_map( 'intval', $results['ids'] ),
			'warnings'   => array_values( (array) $results['skipped'] ),
			'from'       => $from,
			'applied'    => isset( $results['applied'] ) ? $results['applied'] : array(),
			// The Snippets list showing what came in.
			'list'       => $tag ? Snippets::list_url( array( 'tag' => (int) $tag->term_id ) ) : Snippets::list_url(),
			'notice'     => array(
				'code'    => $imported ? 'imported' : 'nothing',
				'message' => trim(
					( $imported
						? sprintf(
							/* translators: %d: number of snippets. */
							_n( '%d snippet imported, switched off', '%d snippets imported, all switched off', $imported, 'scriptdock' ),
							$imported
						)
						: __( 'Nothing was imported.', 'scriptdock' ) )
					. ( ! empty( $results['applied'] )
						/* translators: %s: what was replaced, for example "Settings, Header, Footer". */
						? ' · ' . sprintf( __( 'Replaced: %s', 'scriptdock' ), implode( ', ', $results['applied'] ) )
						: '' )
				),
			),
		);
	}

}
