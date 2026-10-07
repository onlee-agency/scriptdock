<?php
/**
 * Which snippets carry rules an addon module edits.
 *
 * @package ScriptDock
 */

namespace ScriptDock;

defined( 'ABSPATH' ) || exit;

/**
 * An addon module only adds a tab to the editor; the rules it writes are
 * ordinary targeting rules and keep running when the module is off. The
 * Addon Modules screen says how many snippets that affects, and the
 * Snippets list can show just those.
 *
 * A snippet counts when its rules include the one the module's tab sets,
 * the same rules the editor looks for when it says rules from a module
 * that is off still apply.
 */
final class Module_Rules {

	/**
	 * The rule each module's tab sets, and the operator when it matters.
	 */
	const RULES = array(
		'audience' => array( 'logged_in', '' ),
		'devices'  => array( 'device', '' ),
		'schedule' => array( 'day_of_week', '' ),
		'url'      => array( 'url', 'starts_with' ),
	);

	/**
	 * The modules whose rules a snippet carries.
	 *
	 * @param Snippet $snippet Snippet.
	 * @return string[] Module keys.
	 */
	public static function in_snippet( Snippet $snippet ) {
		$conditions = $snippet->conditions;
		if ( empty( $conditions['enabled'] ) || empty( $conditions['groups'] ) || ! is_array( $conditions['groups'] ) ) {
			return array();
		}
		$found = array();
		foreach ( $conditions['groups'] as $group ) {
			foreach ( (array) $group as $rule ) {
				foreach ( self::RULES as $module => $match ) {
					if ( isset( $rule['rule'] ) && $match[0] === $rule['rule'] && ( '' === $match[1] || ( isset( $rule['operator'] ) && $match[1] === $rule['operator'] ) ) ) {
						$found[ $module ] = true;
					}
				}
			}
		}
		return array_keys( $found );
	}

	/**
	 * How many snippets, on or off but not in the trash, carry each
	 * module's rules.
	 *
	 * @return array<string, int> Module => count.
	 */
	public static function counts() {
		$counts = array_fill_keys( array_keys( self::RULES ), 0 );
		foreach ( Snippets::query() as $snippet ) {
			foreach ( self::in_snippet( $snippet ) as $module ) {
				++$counts[ $module ];
			}
		}
		return $counts;
	}
}
