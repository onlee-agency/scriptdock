<?php
/**
 * Built-in snippet library.
 *
 * @package ScriptDock
 */

namespace ScriptDock;

defined( 'ABSPATH' ) || exit;

/**
 * Ready-made snippets that ship with the plugin. Nothing is downloaded: the
 * templates live in library/templates.php and library/code/.
 *
 * Templates can ask for values (for example a GA4 measurement ID). Each value
 * must match a strict pattern before it is placed into the code, so a value
 * can never break out of the string it is inserted into; a field that takes
 * free text (a company name) is JSON-escaped instead.
 *
 * Placeholders read %%MEASUREMENT_ID%%: the field key in capitals.
 */
final class Library {

	/**
	 * Categories.
	 *
	 * @return array
	 */
	public static function categories() {
		return array(
			'tracking'    => __( 'Analytics & pixels', 'scriptdock' ),
			'seo'         => __( 'SEO', 'scriptdock' ),
			'performance' => __( 'Performance', 'scriptdock' ),
			'security'    => __( 'Security', 'scriptdock' ),
			'admin'       => __( 'Admin', 'scriptdock' ),
			'content'     => __( 'Content & design', 'scriptdock' ),
			'login'       => __( 'Login page', 'scriptdock' ),
			'woocommerce' => __( 'WooCommerce', 'scriptdock' ),
		);
	}

	/**
	 * All templates.
	 *
	 * @return array
	 */
	public static function templates() {
		$templates = require SCRIPTDOCK_DIR . 'library/templates.php';

		/**
		 * Filters the snippet library.
		 *
		 * @param array $templates Templates keyed by ID.
		 */
		return (array) apply_filters( 'scriptdock_library_templates', $templates );
	}

	/**
	 * One template.
	 *
	 * @param string $id Template ID.
	 * @return array|null
	 */
	public static function get( $id ) {
		$templates = self::templates();
		return isset( $templates[ $id ] ) ? $templates[ $id ] : null;
	}

	/**
	 * The snippets a template creates (most create one).
	 *
	 * @param array $template Template.
	 * @return array
	 */
	public static function parts( array $template ) {
		if ( ! empty( $template['snippets'] ) ) {
			return $template['snippets'];
		}
		return array( $template );
	}

	/**
	 * Code for a part, with its placeholders in capitals (%%CONTAINER_ID%%).
	 *
	 * @param array $part Template part.
	 * @return string
	 */
	public static function code( array $part ) {
		if ( isset( $part['code'] ) ) {
			$code = (string) $part['code'];
		} else {
			$path = SCRIPTDOCK_DIR . 'library/code/' . basename( (string) $part['file'] );
			$code = is_readable( $path ) ? (string) file_get_contents( $path ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Local file bundled with the plugin.
		}
		return (string) preg_replace_callback(
			'/%%([a-z0-9_]+)%%/i',
			static function ( $match ) {
				return '%%' . strtoupper( $match[1] ) . '%%';
			},
			$code
		);
	}

	/**
	 * The values to put into the code, checked against each field.
	 *
	 * @param array $template   Template.
	 * @param array $values     Values as typed.
	 * @param bool  $unfinished Leave out missing and invalid values instead
	 *                          of refusing; their placeholders stay.
	 * @return array|\WP_Error Field key => value ready for the code, or the
	 *                         first problem, naming its field.
	 */
	public static function values( array $template, array $values, $unfinished = false ) {
		$clean = array();
		foreach ( isset( $template['fields'] ) ? $template['fields'] : array() as $key => $field ) {
			$value = isset( $values[ $key ] ) && is_scalar( $values[ $key ] ) ? trim( (string) $values[ $key ] ) : '';
			if ( '' === $value && isset( $field['default'] ) ) {
				$value = (string) $field['default'];
			}
			// A field without its own pattern takes only letters, digits,
			// spaces and - _ .
			$pattern = ! empty( $field['pattern'] ) ? $field['pattern'] : '^[A-Za-z0-9 _.\-]*$';
			$ok      = '' !== $value && preg_match( '/' . str_replace( '/', '\/', $pattern ) . '/', $value );
			if ( ! $ok ) {
				if ( $unfinished ) {
					continue;
				}
				if ( ! empty( $field['error'] ) ) {
					$message = $field['error'];
				} elseif ( '' === $value ) {
					/* translators: %s: field name, for example "Measurement ID". */
					$message = sprintf( __( '%s is needed.', 'scriptdock' ), $field['label'] );
				} else {
					$message = sprintf(
						/* translators: 1: field name, 2: the format it needs, for example "G-XXXXXXXXXX". */
						__( 'Use the format %2$s for %1$s.', 'scriptdock' ),
						$field['label'],
						isset( $field['placeholder'] ) ? $field['placeholder'] : $pattern
					);
				}
				return new \WP_Error(
					'' === $value ? 'scriptdock_field_required' : 'scriptdock_field_format',
					$message,
					array(
						'status' => 400,
						'field'  => $key,
					)
				);
			}
			if ( ! empty( $field['untrailing'] ) ) {
				$value = untrailingslashit( $value );
			}
			if ( isset( $field['escape'] ) && 'json' === $field['escape'] ) {
				// Inside a JSON string in a <script>: quotes, backslashes and
				// angle brackets are escaped.
				$value = substr( (string) wp_json_encode( $value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP ), 1, -1 );
			}
			$clean[ $key ] = $value;
		}
		return $clean;
	}

	/**
	 * Creates snippets from a template.
	 *
	 * @param string $id       Template ID.
	 * @param array  $values   Field values.
	 * @param bool   $activate Whether to switch the snippets on.
	 * @param array  $setup    Choices from the setup modal, each optional:
	 *                         placements (one per part: location,
	 *                         location_args), conditions (shared by every
	 *                         part), consent (category or ''), unfinished
	 *                         (keep missing values as placeholders and add
	 *                         the snippets switched off, to finish in the
	 *                         editor).
	 * @return int[]|\WP_Error Created snippet IDs.
	 */
	public static function create( $id, array $values, $activate = false, array $setup = array() ) {
		$template = self::get( $id );
		if ( ! $template ) {
			return new \WP_Error( 'scriptdock_template', __( 'Template not found.', 'scriptdock' ), array( 'status' => 404 ) );
		}
		$parts      = array_values( self::parts( $template ) );
		$unfinished = ! empty( $setup['unfinished'] );
		$conditions = isset( $setup['conditions'] ) && is_array( $setup['conditions'] ) ? Conditions::sanitize( $setup['conditions'] ) : null;

		// Check every part before saving any, so a refusal leaves nothing half added.
		$placements = array();
		foreach ( $parts as $index => $part ) {
			$rules    = null !== $conditions ? $conditions : ( isset( $part['conditions'] ) ? $part['conditions'] : null );
			$uses_php = Registry::is_php_type( $part['type'] ) || ( $rules && Conditions::uses_php( $rules ) );
			if ( $uses_php && ! Capabilities::can_manage_php() ) {
				return new \WP_Error( 'scriptdock_forbidden', Capabilities::php_unavailable_reason(), array( 'status' => 403 ) );
			}
			$chosen = isset( $setup['placements'][ $index ] ) && is_array( $setup['placements'][ $index ] ) ? $setup['placements'][ $index ] : array();
			$place  = array(
				'location' => isset( $chosen['location'] ) ? sanitize_key( (string) $chosen['location'] ) : $part['location'],
				'args'     => isset( $chosen['location_args'] ) && is_array( $chosen['location_args'] ) ? $chosen['location_args'] : ( isset( $part['location_args'] ) ? $part['location_args'] : array() ),
			);
			if ( ! Registry::type_allowed_at( $part['type'], $place['location'] ) ) {
				return new \WP_Error( 'scriptdock_placement', __( 'This code type cannot go there. Choose another placement.', 'scriptdock' ), array( 'status' => 400 ) );
			}
			$placements[ $index ] = $place;
		}

		$clean = self::values( $template, $values, $unfinished );
		if ( is_wp_error( $clean ) ) {
			return $clean;
		}

		$consent = isset( $template['options']['consent'] ) ? $template['options']['consent'] : '';
		if ( isset( $setup['consent'] ) ) {
			$consent = in_array( $setup['consent'], Snippet::CONSENT_CATEGORIES, true ) ? $setup['consent'] : '';
		}

		// Parts of one template are linked, so the editor can move between them.
		$group = count( $parts ) > 1 ? array(
			'id'   => 'lib' . strtolower( wp_generate_password( 10, false, false ) ),
			'name' => $template['title'],
		) : null;

		$ids = array();
		foreach ( $parts as $index => $part ) {
			$is_php = Registry::is_php_type( $part['type'] );
			$code   = self::code( $part );
			foreach ( $clean as $key => $value ) {
				$code = str_replace( '%%' . strtoupper( $key ) . '%%', $value, $code );
			}
			$options = isset( $part['options'] ) ? array_merge( Snippet::default_options(), $part['options'] ) : Snippet::default_options();
			if ( ! $is_php ) {
				$options['consent'] = $consent;
			}

			$snippet = new Snippet();
			$snippet->fill(
				array(
					'title'         => isset( $part['title'] ) ? $part['title'] : $template['title'],
					'description'   => isset( $part['description'] ) ? $part['description'] : $template['description'],
					'type'          => $part['type'],
					'code'          => $code,
					'location'      => $placements[ $index ]['location'],
					'location_args' => $placements[ $index ]['args'],
					'priority'      => isset( $part['priority'] ) ? $part['priority'] : 10,
					'conditions'    => null !== $conditions ? $conditions : ( isset( $part['conditions'] ) ? $part['conditions'] : Conditions::empty_set() ),
					'options'       => $options,
					'tags'          => isset( $template['tags'] ) ? $template['tags'] : array(),
					'source'        => 'library:' . $id,
					'active'        => false,
				)
			);

			$saved = $snippet->save();
			if ( is_wp_error( $saved ) ) {
				return $saved;
			}
			if ( $group ) {
				update_post_meta( $snippet->id, Snippet::META_GROUP, $group );
			}
			if ( $activate && ! $unfinished && ! ( $is_php && $snippet->lint() ) ) {
				$snippet->active = true;
				$snippet->save();
			}
			$ids[] = $snippet->id;
		}

		Compiler::mark_dirty();
		return $ids;
	}
}
