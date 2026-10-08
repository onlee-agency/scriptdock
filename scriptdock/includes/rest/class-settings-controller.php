<?php
/**
 * REST: the Settings screen.
 *
 * @package ScriptDock
 */

namespace ScriptDock\Rest;

use ScriptDock\Capabilities;
use ScriptDock\Compiler;
use ScriptDock\Crash_Email;
use ScriptDock\Page_Scripts;
use ScriptDock\Safe_Mode;
use ScriptDock\Settings;
use ScriptDock\Signer;
use ScriptDock\Snippets;

defined( 'ABSPATH' ) || exit;

/**
 * /scriptdock/v1/settings: the stored settings, plus what the screen needs to
 * explain them — the safe mode link, how snippets are signed, and whether PHP
 * snippets are available here.
 */
final class Settings_Controller extends \WP_REST_Controller {

	/**
	 * Option set once page-script content types have been saved, for the
	 * Overview checklist.
	 */
	const PAGE_TYPES_OPTION = 'scriptdock_page_types_chosen';

	/**
	 * Sets the route base.
	 */
	public function __construct() {
		$this->namespace = Rest::ROUTE_NAMESPACE;
		$this->rest_base = 'settings';
	}

	/**
	 * Registers the routes.
	 */
	public function register_routes() {
		$manage = array( Rest::class, 'can_manage_settings' );

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base,
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_item' ),
					'permission_callback' => $manage,
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'save_item' ),
					'permission_callback' => $manage,
					'args'                => array(
						'values' => array(
							'description' => __( 'Settings to save.', 'scriptdock' ),
							'type'        => 'object',
						),
					),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/safe-link',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'new_safe_link' ),
				'permission_callback' => $manage,
			)
		);

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/safe-mode',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'switch_safe_mode' ),
				'permission_callback' => $manage,
				'args'                => array(
					'on' => array(
						'description' => __( 'Whether snippets stop for every visitor.', 'scriptdock' ),
						'type'        => 'boolean',
						'required'    => true,
					),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/test-email',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'test_email' ),
				'permission_callback' => $manage,
				'args'                => array(
					'to' => array(
						'description' => __( 'Address to send the test to; the saved one when empty.', 'scriptdock' ),
						'type'        => 'string',
					),
				),
			)
		);

		register_rest_route(
			$this->namespace,
			'/' . $this->rest_base . '/modules',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'switch_module' ),
				'permission_callback' => $manage,
				'args'                => array(
					'module' => array(
						'description' => __( 'Module to switch.', 'scriptdock' ),
						'type'        => 'string',
						'enum'        => Settings::MODULES,
						'required'    => true,
					),
					'on'     => array(
						'description' => __( 'Whether the module is on.', 'scriptdock' ),
						'type'        => 'boolean',
						'required'    => true,
					),
				),
			)
		);
	}

	/**
	 * Whether Settings can let a role in here: it exists, and its people can
	 * post unfiltered HTML (on a network only super admins can).
	 *
	 * @param string $role Role name.
	 * @return array exists, ok, reason.
	 */
	private static function role_access( $role ) {
		$object = get_role( $role );
		if ( ! $object ) {
			return array(
				'exists' => false,
				'ok'     => false,
				'reason' => '',
			);
		}
		$reason = '';
		if ( is_multisite() ) {
			$reason = __( 'On a network only super admins may post unfiltered HTML, so this role cannot be let in.', 'scriptdock' );
		} elseif ( ! $object->has_cap( 'unfiltered_html' ) ) {
			$reason = __( 'This role cannot post unfiltered HTML on this site, so it cannot be let in.', 'scriptdock' );
		}
		return array(
			'exists' => true,
			'ok'     => '' === $reason,
			'reason' => $reason,
		);
	}

	/**
	 * Turns safe mode for every visitor on or off, straight away, outside
	 * the rest of the settings.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function switch_safe_mode( $request ) {
		$on = (bool) $request['on'];
		Settings::update( array( 'safe_mode' => $on ) );
		Compiler::mark_dirty();
		return rest_ensure_response(
			array(
				'item'   => $this->data(),
				'notice' => array(
					'code'    => $on ? 'safe_on' : 'safe_off',
					'message' => $on
						? __( 'Safe mode is on. Snippets are stopped for every visitor.', 'scriptdock' )
						: __( 'Safe mode is off. Snippets are running again.', 'scriptdock' ),
				),
			)
		);
	}

	/**
	 * "Send a test": the error alert as it looks, about an example snippet.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function test_email( $request ) {
		$to = trim( (string) $request['to'] );
		if ( '' !== $to && ! is_email( $to ) ) {
			return new \WP_Error( 'scriptdock_email', __( 'That email address does not look right.', 'scriptdock' ), array( 'status' => 400 ) );
		}
		$sent = Crash_Email::send_test( $to );
		if ( '' === $sent ) {
			return new \WP_Error( 'scriptdock_email_failed', __( 'The test alert could not be sent. Check that this site can send email.', 'scriptdock' ), array( 'status' => 500 ) );
		}
		return rest_ensure_response(
			array(
				'notice' => array(
					'code'    => 'sent',
					/* translators: %s: email address. */
					'message' => sprintf( __( 'Test alert sent to %s', 'scriptdock' ), $sent ),
				),
			)
		);
	}

	/**
	 * Switches one addon module on or off, leaving the others and every
	 * other setting as they are. Rules a module set keep running either way;
	 * only its tab in the editor comes and goes.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function switch_module( $request ) {
		$modules                       = Settings::modules();
		$modules[ $request['module'] ] = (bool) $request['on'];
		Settings::update( array( 'modules' => $modules ) );
		return rest_ensure_response( array( 'modules' => Settings::modules() ) );
	}

	/**
	 * The settings and everything the screen says about them.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function get_item( $request ) { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.Found -- The screen takes no arguments.
		return rest_ensure_response( $this->data() );
	}

	/**
	 * Saves the settings. Anything left out keeps its current value.
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function save_item( $request ) {
		$values = (array) ( $request['values'] ? $request['values'] : array() );
		$merged = array_merge( Settings::all(), $values );
		update_option( Settings::OPTION, Settings::sanitize( $merged ) );
		Compiler::mark_dirty();
		if ( array_key_exists( 'page_post_types', $values ) ) {
			update_option( self::PAGE_TYPES_OPTION, 1, false );
		}

		return rest_ensure_response(
			array(
				'item'   => $this->data(),
				'notice' => array(
					'code'    => 'saved',
					'message' => __( 'Settings saved.', 'scriptdock' ),
				),
			)
		);
	}

	/**
	 * Makes a new safe mode link, which stops the old one working.
	 *
	 * @return \WP_REST_Response
	 */
	public function new_safe_link() {
		$settings                  = Settings::all();
		$settings['safe_mode_key'] = Settings::generate_key();
		update_option( Settings::OPTION, Settings::sanitize( $settings ) );

		return rest_ensure_response(
			array(
				'item'   => $this->data(),
				'notice' => array(
					'code'    => 'new_link',
					'message' => __( 'New link made. The old one no longer works.', 'scriptdock' ),
				),
			)
		);
	}

	/**
	 * Everything the screen draws.
	 *
	 * @return array
	 */
	private function data() {
		$settings = Settings::all();
		$user     = wp_get_current_user();
		$untrusted = Snippets::untrusted();

		$types = array();
		foreach ( get_post_types( array( 'public' => true ), 'objects' ) as $type ) {
			if ( 'attachment' === $type->name ) {
				continue;
			}
			$types[] = array(
				'value' => $type->name,
				'label' => $type->labels->name,
			);
		}

		$uploads = wp_get_upload_dir();

		return array(
			'values'  => array(
				'admin_bar'           => (bool) $settings['admin_bar'],
				'auto_disable'        => (bool) $settings['auto_disable'],
				'error_email'         => (bool) $settings['error_email'],
				'page_post_types'     => array_values( (array) $settings['page_post_types'] ),
				'asset_files'         => (bool) $settings['asset_files'],
				'minify_css'          => (bool) $settings['minify_css'],
				'editor_theme'        => (string) $settings['editor_theme'],
				'revisions'           => (int) $settings['revisions'],
				'delete_on_uninstall' => (bool) $settings['delete_on_uninstall'],
				'modules'             => Settings::modules(),
				'alert_email'         => (string) $settings['alert_email'],
				'test_mode_default'   => (bool) $settings['test_mode_default'],
				'line_wrap'           => (bool) $settings['line_wrap'],
				'code_size'           => (int) $settings['code_size'],
				'role_editor'         => (bool) $settings['role_editor'],
				'role_shop'           => (bool) $settings['role_shop'],
			),
			// Where alerts go while no address is set.
			'admin_email' => (string) get_option( 'admin_email' ),
			'roles'       => array(
				'editor' => self::role_access( 'editor' ),
				'shop'   => self::role_access( 'shop_manager' ),
			),
			'tour'        => \ScriptDock\Admin\Onboarding_Page::url(),
			'types'   => $types,
			'email'   => $user->user_email,
			'files'   => array(
				'path' => str_replace( ABSPATH, '', $uploads['basedir'] ) . '/scriptdock/',
			),
			'pages'   => array(
				'current' => Page_Scripts::post_types(),
			),
			'safe'    => array(
				'url'       => Safe_Mode::recovery_url(),
				'forced'    => Safe_Mode::is_forced(),
				'active'    => Safe_Mode::is_active(),
				// The Settings switch, which applies straight away.
				'site_wide' => Safe_Mode::is_site_wide(),
				'constant'  => "define( 'SCRIPTDOCK_SAFE_MODE', true );",
			),
			'tamper'  => array(
				'on'        => Signer::enabled(),
				'source'    => self::key_source_text(),
				'off_note'  => __( 'Switched off by SCRIPTDOCK_DISABLE_TAMPER_PROTECTION in wp-config.php.', 'scriptdock' ),
				'review'    => count( $untrusted ),
				'review_url' => Snippets::list_url( array( 'view' => 'review' ) ),
			),
			'php'     => array(
				'available' => Capabilities::can_manage_php(),
				'reason'    => Capabilities::php_unavailable_reason(),
				'constants' => array(
					"define( 'SCRIPTDOCK_DISABLE_PHP', true );",
					"define( 'SCRIPTDOCK_ALLOW_PHP_WITHOUT_FILE_EDIT', true );",
				),
			),
			'about'   => array(
				'version' => SCRIPTDOCK_VERSION,
				'badges'  => array(
					__( 'Free & open source', 'scriptdock' ),
					__( 'No tracking', 'scriptdock' ),
					__( 'No ads or upsells', 'scriptdock' ),
				),
			),
		);
	}

	/**
	 * Where the signing key comes from, in words.
	 *
	 * @return string
	 */
	private static function key_source_text() {
		switch ( Signer::key_source() ) {
			case 'constant':
				return __( 'Using the SCRIPTDOCK_SIGNING_KEY constant from wp-config.php.', 'scriptdock' );
			case 'config':
				return __( 'Using WordPress’s own security keys from wp-config.php. If those change, snippets need approving again.', 'scriptdock' );
			default:
				return __( 'wp-config.php has no security keys, so WordPress keeps its key in the database, which is where tampered code would be written. Add security keys to wp-config.php, or define SCRIPTDOCK_SIGNING_KEY there.', 'scriptdock' );
		}
	}
}
