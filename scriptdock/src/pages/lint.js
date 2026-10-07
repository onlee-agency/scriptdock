/**
 * Checks code the way the snippet editor does, without an editor: with
 * WordPress's own linters (HTMLHint, CSSLint, JSHint) and the rules it
 * configures for them. PHP is checked on the server.
 */

/**
 * The first error in some code.
 *
 * @param {string} code  Code.
 * @param {string} type  html, css, js (others are not checked here).
 * @param {Object} rules Linter rules per type, from the bootstrap.
 * @return {Object|null} { line, message }.
 */
export function lint( code, type, rules ) {
	if ( ! code || ! code.trim() || ! rules ) {
		return null;
	}
	try {
		if ( type === 'html' && window.HTMLHint && rules.html ) {
			const found = window.HTMLHint.HTMLHint
				? window.HTMLHint.HTMLHint.verify( code, rules.html )
				: window.HTMLHint.verify( code, rules.html );
			const error = found.find( ( item ) => item.type === 'error' );
			return error ? { line: error.line, message: error.message } : null;
		}
		if ( type === 'css' && window.CSSLint && rules.css ) {
			const result = window.CSSLint.verify( code, rules.css );
			const error = result.messages.find(
				( item ) => item.type === 'error'
			);
			return error ? { line: error.line, message: error.message } : null;
		}
		if ( type === 'js' && window.JSHINT && rules.js ) {
			window.JSHINT( code, rules.js, rules.js.globals || {} );
			const error = window.JSHINT.errors.find(
				( item ) => item && item.code && item.code.startsWith( 'E' )
			);
			return error ? { line: error.line, message: error.reason } : null;
		}
	} catch {
		return null;
	}
	return null;
}
