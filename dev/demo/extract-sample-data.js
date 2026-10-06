/**
 * DEV ONLY - never ships. Copies the Lumen Coffee sample data out of the
 * design prototype (design_handoff_scriptdock_v2/ScriptDock App.dc.html) into
 * sample-data.json, which seed.php reads. Run it again whenever the design's
 * sample data changes:
 *
 *   node dev/demo/extract-sample-data.js
 */
const fs = require( 'fs' );
const path = require( 'path' );
const vm = require( 'vm' );

const source = fs.readFileSync(
	path.join( __dirname, '../../design_handoff_scriptdock_v2/ScriptDock App.dc.html' ),
	'utf8'
);
// The data constants sit between the script's first line and its component.
const start = source.indexOf( "const S = '\\x3cscript'" );
const end = source.indexOf( 'class Component extends', start );
if ( start < 0 || end < 0 ) {
	throw new Error( 'Could not find the sample data in the prototype.' );
}

const context = {};
vm.runInNewContext(
	source.slice( start, end ) +
		'\nthis.out = { items: ITEMS, snippets: SEED, pageCode: PAGE_CODE, pagePosition: PAGE_CPOS, globals: HF, files: FILES };',
	context
);

fs.writeFileSync(
	path.join( __dirname, 'sample-data.json' ),
	JSON.stringify( context.out, null, '\t' ) + '\n'
);
console.log( `Wrote ${ context.out.snippets.length } snippets and ${ Object.keys( context.out.pageCode ).length } pages with page code.` );
