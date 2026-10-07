/**
 * A light highlighter for read-only code (Pages, the Library's setup modal):
 * comments, strings, tags and attribute names, and a few JavaScript and PHP
 * keywords. It only reads well, it does not parse.
 */

const PATTERN =
	/(<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(<\/?[a-zA-Z][\w:-]*|\/?>)|(\b(?:function|return|var|let|const|if|else|for|new|true|false|null|echo|add_action|add_filter)\b)|([a-zA-Z-]+(?==))/g;

const KINDS = [ 'comment', 'string', 'tag', 'keyword', 'attr' ];

/**
 * One line split into pieces with a kind each.
 *
 * @param {string} line Line of code.
 * @return {Array} { text, kind } pieces.
 */
export function tokens( line ) {
	const out = [];
	let last = 0;
	line.replace( PATTERN, ( match, ...groups ) => {
		const offset = groups[ groups.length - 2 ];
		if ( offset > last ) {
			out.push( { text: line.slice( last, offset ), kind: '' } );
		}
		const index = groups.slice( 0, 5 ).findIndex( Boolean );
		out.push( { text: match, kind: KINDS[ index ] || '' } );
		last = offset + match.length;
		return match;
	} );
	if ( last < line.length ) {
		out.push( { text: line.slice( last ), kind: '' } );
	}
	return out;
}
