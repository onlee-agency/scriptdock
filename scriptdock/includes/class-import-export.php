<?php
/**
 * JSON import and export.
 *
 * @package ScriptDock
 */

namespace ScriptDock;

defined( 'ABSPATH' ) || exit;

/**
 * Exports snippets to JSON and imports ScriptDock or Code Snippets JSON files.
 */
final class Import_Export {

	/**
	 * Export format identifier.
	 */
	const FORMAT = 'scriptdock-export';

	/**
	 * Builds the export payload.
	 *
	 * @param int[] $ids           Snippet IDs; all snippets when empty.
	 * @param bool  $with_settings Also include the settings (never the safe
	 *                             mode key) and the Header & Footer code.
	 * @return array
	 */
	public static function export( array $ids = array(), $with_settings = false ) {
		if ( $ids ) {
			$snippets = array_filter( array_map( array( Snippet::class, 'get' ), array_map( 'absint', $ids ) ) );
		} else {
			$snippets = Snippets::query();
		}
		$payload = array(
			'format'    => self::FORMAT,
			'version'   => 1,
			'generator' => 'ScriptDock ' . SCRIPTDOCK_VERSION,
			'site'      => home_url( '/' ),
			'exported'  => gmdate( 'c' ),
			'snippets'  => array_values(
				array_map(
					static function ( Snippet $snippet ) {
						return $snippet->to_export();
					},
					$snippets
				)
			),
		);
		if ( $with_settings ) {
			$settings = Settings::all();
			unset( $settings['safe_mode_key'] );
			$global              = Global_Scripts::get();
			$payload['settings'] = $settings;
			$payload['global']   = array(
				'head'   => (string) $global['head'],
				'body'   => (string) $global['body'],
				'footer' => (string) $global['footer'],
			);
		}
		return $payload;
	}

	/**
	 * JSON for a payload.
	 *
	 * @param array $payload Export payload.
	 * @return string
	 */
	public static function to_json( array $payload ) {
		return (string) wp_json_encode( $payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE );
	}

	/**
	 * File name for an export: the snippet's title for one snippet, else
	 * scriptdock-snippets, plus the date.
	 *
	 * @param array $payload Export payload.
	 * @return string
	 */
	public static function filename( array $payload ) {
		$count = count( $payload['snippets'] );
		$name  = 1 === $count ? sanitize_file_name( $payload['snippets'][0]['title'] ) : 'scriptdock-snippets';
		return ( '' === $name ? 'scriptdock-snippet' : $name ) . '-' . gmdate( 'Y-m-d' ) . '.json';
	}

	/**
	 * Sends an export as a file download and exits.
	 *
	 * @param array $payload Export payload.
	 */
	public static function download( array $payload ) {
		$name = self::filename( $payload );

		nocache_headers();
		header( 'Content-Type: application/json; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="' . $name . '"' );
		echo self::to_json( $payload ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON file download.
		exit;
	}

	/**
	 * Whether an array is a plain list (array_is_list() needs PHP 8.1).
	 *
	 * @param array $data Array.
	 * @return bool
	 */
	private static function is_list( array $data ) {
		return ! $data || array_keys( $data ) === range( 0, count( $data ) - 1 );
	}

	/**
	 * The snippets in an export file, for code that only needs those.
	 *
	 * @param string $json File contents.
	 * @return array|\WP_Error Snippet data.
	 */
	public static function parse( $json ) {
		$read = self::read_file( $json );
		return is_wp_error( $read ) ? $read : $read['items'];
	}

	/**
	 * Reads an export file from ScriptDock, WPCode or Code Snippets.
	 *
	 * @param string $json File contents.
	 * @return array|\WP_Error items, warnings, format (scriptdock, wpcode or
	 *                         code-snippets).
	 */
	public static function read_file( $json ) {
		// A byte order mark (Windows editors) is not part of the JSON.
		$data = json_decode( preg_replace( '/^\xEF\xBB\xBF/', '', (string) $json ), true );
		if ( ! is_array( $data ) ) {
			return new \WP_Error( 'scriptdock_invalid_json', __( 'The file is not valid JSON.', 'scriptdock' ) );
		}

		// WPCode exports a plain list; each snippet names its code_type.
		if ( self::is_list( $data ) && $data && is_array( $data[0] ) && isset( $data[0]['code_type'] ) ) {
			$items    = array();
			$warnings = array();
			foreach ( $data as $raw ) {
				if ( ! is_array( $raw ) || empty( $raw['code_type'] ) || ! isset( $raw['code'] ) ) {
					continue;
				}
				$converted = Migrator::from_wpcode( $raw );
				$items[]   = $converted['item'];
				$warnings  = array_merge( $warnings, $converted['warnings'] );
			}
			if ( ! $items ) {
				return new \WP_Error( 'scriptdock_no_snippets', __( 'No snippets were found in the file.', 'scriptdock' ) );
			}
			return array(
				'items'    => $items,
				'warnings' => $warnings,
				'format'   => 'wpcode',
				'settings' => null,
				'global'   => null,
			);
		}
		if ( self::is_list( $data ) ) {
			$data = array( 'snippets' => $data );
		}

		// A single exported snippet object.
		if ( isset( $data['code'] ) && ( isset( $data['title'] ) || isset( $data['name'] ) ) ) {
			$data = array( 'snippets' => array( $data ) );
		}

		if ( empty( $data['snippets'] ) || ! is_array( $data['snippets'] ) ) {
			return new \WP_Error( 'scriptdock_no_snippets', __( 'No snippets were found in the file.', 'scriptdock' ) );
		}

		// Code Snippets leaves out every field at its default, the default
		// scope ("run everywhere") included, so its items are recognised by
		// the file, or by a name where ScriptDock would have a title.
		$code_snippets_file = isset( $data['generator'] ) && 0 === stripos( (string) $data['generator'], 'Code Snippets' );

		$items  = array();
		$format = 'scriptdock';
		foreach ( $data['snippets'] as $item ) {
			if ( ! is_array( $item ) || ! isset( $item['code'] ) ) {
				continue;
			}
			$from_code_snippets = ! isset( $item['type'] ) && ( $code_snippets_file || isset( $item['scope'] ) || ( isset( $item['name'] ) && ! isset( $item['title'] ) ) );
			if ( $from_code_snippets ) {
				$format = 'code-snippets';
			}
			$items[] = $from_code_snippets ? self::from_code_snippets( $item ) : $item;
		}

		if ( ! $items ) {
			return new \WP_Error( 'scriptdock_no_snippets', __( 'No snippets were found in the file.', 'scriptdock' ) );
		}
		return array(
			'items'    => $items,
			'warnings' => array(),
			'format'   => $format,
			// A ScriptDock export made with "Include settings and Header &
			// Footer code".
			'settings' => isset( $data['settings'] ) && is_array( $data['settings'] ) ? $data['settings'] : null,
			'global'   => isset( $data['global'] ) && is_array( $data['global'] ) ? $data['global'] : null,
		);
	}

	/**
	 * What a file would replace besides snippets: its settings, and each
	 * Header & Footer area it has code for. Areas it has no code for are
	 * left alone.
	 *
	 * @param array $read From read_file().
	 * @return array key (settings, head, body, footer) => label.
	 */
	public static function extras( array $read ) {
		$extras = array();
		if ( ! empty( $read['settings'] ) ) {
			$extras['settings'] = __( 'Settings', 'scriptdock' );
		}
		$labels = array(
			'head'   => __( 'Header', 'scriptdock' ),
			'body'   => __( 'Body opening', 'scriptdock' ),
			'footer' => __( 'Footer', 'scriptdock' ),
		);
		foreach ( $labels as $area => $label ) {
			if ( isset( $read['global'][ $area ] ) && is_string( $read['global'][ $area ] ) && '' !== trim( $read['global'][ $area ] ) ) {
				$extras[ $area ] = $label;
			}
		}
		return $extras;
	}

	/**
	 * Applies a file's settings and Header & Footer code. The safe mode key
	 * is never taken from a file, and the Header & Footer code it replaces is
	 * kept as a version that can be restored.
	 *
	 * @param array $read From read_file().
	 * @return string[] Labels of what was replaced.
	 */
	public static function apply_extras( array $read ) {
		$extras = self::extras( $read );
		if ( isset( $extras['settings'] ) ) {
			$incoming = $read['settings'];
			unset( $incoming['safe_mode_key'] );
			$current = Settings::all();
			$merged  = array_merge( $current, array_intersect_key( $incoming, Settings::defaults() ) );

			$merged['safe_mode_key'] = $current['safe_mode_key'];
			update_option( Settings::OPTION, Settings::sanitize( $merged ) );
			Settings::flush();
		}
		$areas = array_intersect_key( $extras, array_flip( Global_Scripts::AREAS ) );
		if ( $areas ) {
			Global_Scripts::keep_revision( 'import' );
			$code = Global_Scripts::get();
			foreach ( array_keys( $areas ) as $area ) {
				$code[ $area ] = (string) $read['global'][ $area ];
			}
			Global_Scripts::save( $code );
		}
		if ( $extras ) {
			Compiler::mark_dirty();
		}
		return array_values( $extras );
	}

	/**
	 * What an import would do with each snippet, before anything is saved:
	 * ready, needs review (it loads code from a domain ScriptDock does not
	 * know), or skipped (the site already has this snippet, same name and
	 * same code, or it is PHP the user may not add). A snippet with the name
	 * of one on the site but different code comes in as "Name (imported)".
	 *
	 * @param array $items Snippet data.
	 * @return array Rows: title (as it will be saved), type, status (ready,
	 *               review, skip), note.
	 */
	public static function preview( array $items ) {
		$have = self::existing();
		$rows = array();
		foreach ( $items as $item ) {
			$snippet = new Snippet();
			$snippet->fill( $item );
			$verdict = self::verdict( $snippet, $have );
			$rows[]  = array(
				'title'  => '' !== $snippet->title ? $snippet->title : __( 'Untitled snippet', 'scriptdock' ),
				'type'   => $snippet->type,
				'status' => $verdict['status'],
				'note'   => $verdict['note'],
			);
		}
		return $rows;
	}

	/**
	 * The snippets the site has (not in the trash): the code of each, by
	 * title as duplicates are compared.
	 *
	 * @return array Title key => list of code keys.
	 */
	private static function existing() {
		$have = array();
		foreach ( Snippets::query() as $snippet ) {
			$have[ self::title_key( $snippet->title ) ][] = self::code_key( $snippet->code );
		}
		return $have;
	}

	/**
	 * A title as duplicates are compared: case and spacing do not count.
	 *
	 * @param string $title Title.
	 * @return string
	 */
	private static function title_key( $title ) {
		$title = trim( (string) preg_replace( '/\s+/u', ' ', (string) $title ) );
		return function_exists( 'mb_strtolower' ) ? mb_strtolower( $title ) : strtolower( $title );
	}

	/**
	 * Code as duplicates are compared: line endings and the space around it
	 * do not count.
	 *
	 * @param string $code Code.
	 * @return string
	 */
	private static function code_key( $code ) {
		return trim( str_replace( array( "\r\n", "\r" ), "\n", (string) $code ) );
	}

	/**
	 * Ready, review or skip, with the note the results list shows. A snippet
	 * named like one on the site, but with other code, is renamed here
	 * ("Name (imported)") so the two can be told apart.
	 *
	 * @param Snippet $snippet Snippet, not saved; may be renamed.
	 * @param array   $have    What the site has, from existing().
	 * @return array status, note.
	 */
	private static function verdict( Snippet $snippet, array $have ) {
		$renamed = false;
		$key     = self::title_key( $snippet->title );
		if ( '' !== $key && isset( $have[ $key ] ) ) {
			if ( in_array( self::code_key( $snippet->code ), $have[ $key ], true ) ) {
				return array(
					'status' => 'skip',
					'note'   => __( 'Skipped: you already have this snippet', 'scriptdock' ),
				);
			}
			/* translators: %s: snippet name. */
			$snippet->title = sprintf( __( '%s (imported)', 'scriptdock' ), trim( $snippet->title ) );
			$renamed        = true;
		}
		if ( ( $snippet->is_php() || Conditions::uses_php( $snippet->conditions ) ) && ! Capabilities::can_manage_php() ) {
			return array(
				'status' => 'skip',
				'note'   => __( 'Skipped: you are not allowed to add PHP code', 'scriptdock' ),
			);
		}
		if ( self::unknown_hosts( $snippet->code ) ) {
			return array(
				'status' => 'review',
				'note'   => __( 'Needs review: loads code from an unknown domain', 'scriptdock' ),
			);
		}
		return array(
			'status' => 'ready',
			'note'   => $renamed ? __( 'Same name as an existing snippet · renamed', 'scriptdock' ) : __( 'Imported, switched off', 'scriptdock' ),
		);
	}

	/**
	 * Domains the code loads scripts or frames from that ScriptDock does not
	 * know: not this site, and not a service its library templates use.
	 *
	 * @param string $code Code.
	 * @return string[] Hosts.
	 */
	public static function unknown_hosts( $code ) {
		$patterns = array(
			// <script src="…">, <iframe src="…">.
			'/<(?:script|iframe)\b[^>]*\bsrc\s*=\s*["\']?(?:https?:)?\/\/([a-z0-9.-]+)/i',
			// A script address in a string: 'https://host/path/file.js'.
			'/["\'](?:https?:)?\/\/([a-z0-9.-]+)\/[^"\'\s]*\.js\b/i',
		);
		$hosts = array();
		foreach ( $patterns as $pattern ) {
			if ( preg_match_all( $pattern, (string) $code, $found ) ) {
				$hosts = array_merge( $hosts, array_map( 'strtolower', $found[1] ) );
			}
		}
		$known = self::known_hosts();
		return array_values(
			array_unique(
				array_filter(
					$hosts,
					static function ( $host ) use ( $known ) {
						$host = preg_replace( '/^www\./', '', $host );
						foreach ( $known as $root ) {
							if ( $host === $root || substr( $host, -strlen( '.' . $root ) ) === '.' . $root ) {
								return false;
							}
						}
						return true;
					}
				)
			)
		);
	}

	/**
	 * This site, and the services the library's templates load from.
	 *
	 * @return string[] Hosts, without www.
	 */
	private static function known_hosts() {
		static $known = null;
		if ( null !== $known ) {
			return $known;
		}
		$known = array();
		foreach ( array( home_url(), site_url() ) as $url ) {
			$known[] = (string) wp_parse_url( $url, PHP_URL_HOST );
		}
		foreach ( Library::templates() as $template ) {
			foreach ( Library::parts( $template ) as $part ) {
				if ( preg_match_all( '/(?:https?:)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/i', Library::code( $part ), $found ) ) {
					$known = array_merge( $known, array_map( 'strtolower', $found[1] ) );
				}
			}
		}
		$known = array_values( array_unique( array_filter( preg_replace( '/^www\./', '', $known ) ) ) );
		return $known;
	}

	/**
	 * Maps a Code Snippets export item to ScriptDock fields.
	 *
	 * @param array $item Code Snippets item.
	 * @return array
	 */
	public static function from_code_snippets( array $item ) {
		$scopes = array(
			'global'         => array( 'php', 'php_everywhere' ),
			'admin'          => array( 'php', 'php_admin' ),
			'front-end'      => array( 'php', 'php_frontend' ),
			'single-use'     => array( 'php', 'on_demand' ),
			'content'        => array( 'html', 'shortcode' ),
			'head-content'   => array( 'html', 'site_header' ),
			'body-content'   => array( 'html', 'site_body_open' ),
			'footer-content' => array( 'html', 'site_footer' ),
			'admin-css'      => array( 'css', 'admin_header' ),
			'site-css'       => array( 'css', 'site_header' ),
			'site-head-js'   => array( 'js', 'site_header' ),
			'site-footer-js' => array( 'js', 'site_footer' ),
		);
		$scope  = isset( $item['scope'], $scopes[ $item['scope'] ] ) ? $scopes[ $item['scope'] ] : array( 'php', 'php_everywhere' );

		return array(
			'title'       => isset( $item['name'] ) ? $item['name'] : '',
			'description' => isset( $item['desc'] ) ? wp_strip_all_tags( (string) $item['desc'] ) : '',
			'code'        => (string) $item['code'],
			'type'        => $scope[0],
			'location'    => $scope[1],
			'priority'    => isset( $item['priority'] ) ? (int) $item['priority'] : 10,
			'tags'        => isset( $item['tags'] ) ? (array) $item['tags'] : array(),
			'active'      => ! empty( $item['active'] ),
		);
	}

	/**
	 * Imports snippet data arrays.
	 *
	 * Snippets are imported inactive unless $args['activate'] is true and the
	 * file marks them active. PHP code is syntax-checked before activation.
	 *
	 * @param array $items Snippet data arrays.
	 * @param array $args  Options: activate (bool), source (string).
	 * @return array Results: imported, activated, skipped (list of messages).
	 */
	public static function import( array $items, array $args = array() ) {
		$args    = wp_parse_args(
			$args,
			array(
				'activate' => false,
				'source'   => 'import',
				// The Import & Export screen: leave out snippets the site
				// already has, keep code from unknown domains paused for
				// review, and tag what comes in.
				'screen'   => false,
				'tag'      => '',
			)
		);
		$have    = $args['screen'] ? self::existing() : array();
		$results = array(
			'imported'   => 0,
			'activated'  => 0,
			'review'     => 0,
			'duplicates' => 0,
			'ids'        => array(),
			'skipped'    => array(),
		);

		foreach ( $items as $item ) {
			$snippet = new Snippet();
			$snippet->fill( array_merge( $item, array( 'active' => false ) ) );
			$snippet->source = sanitize_text_field( (string) $args['source'] );
			$label           = '' !== $snippet->title ? $snippet->title : __( 'Untitled snippet', 'scriptdock' );

			$review = false;
			if ( $args['screen'] ) {
				$verdict = self::verdict( $snippet, $have );
				if ( 'skip' === $verdict['status'] ) {
					++$results['duplicates'];
					continue;
				}
				$review = 'review' === $verdict['status'];
			}
			if ( '' !== $args['tag'] && ! in_array( $args['tag'], $snippet->tags, true ) ) {
				$snippet->tags[] = $args['tag'];
			}

			if ( ( $snippet->is_php() || Conditions::uses_php( $snippet->conditions ) ) && ! Capabilities::can_manage_php() ) {
				/* translators: %s: snippet title */
				$results['skipped'][] = sprintf( __( '“%s” skipped: you are not allowed to add PHP code.', 'scriptdock' ), $label );
				continue;
			}

			// Code from an unknown domain is saved unsigned, so it stays
			// paused until someone looks at it and approves it.
			$saved = $snippet->save( ! $review );
			if ( is_wp_error( $saved ) ) {
				$results['skipped'][] = $label . ': ' . $saved->get_error_message();
				continue;
			}
			++$results['imported'];
			$results['ids'][] = $snippet->id;
			if ( $review ) {
				update_post_meta( $snippet->id, Snippet::META_IMPORT_REVIEW, array( 'domains' => self::unknown_hosts( $snippet->code ) ) );
				++$results['review'];
				continue;
			}

			if ( $args['activate'] && ! empty( $item['active'] ) ) {
				if ( $snippet->is_php() && $snippet->lint() ) {
					/* translators: %s: snippet title */
					$results['skipped'][] = sprintf( __( '“%s” was imported but left inactive because it has a syntax error.', 'scriptdock' ), $label );
					continue;
				}
				$snippet->active = true;
				$snippet->save();
				++$results['activated'];
			}
		}

		Compiler::mark_dirty();
		return $results;
	}
}
