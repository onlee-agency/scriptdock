/**
 * The code editor tells its screen about problems through onLint. Screens
 * keep those in state (Header & Footer, Pages, the Page code modal), and a
 * new state object re-renders the editor. That must not call onLint again
 * unless the problems changed, or the screen re-renders without end.
 */
// React comes with @wordpress/element; the test only needs its act().
// eslint-disable-next-line import/no-extraneous-dependencies
import { act } from 'react';
import { createRoot, useState } from '@wordpress/element';
import CodeEditor from '../code';

/**
 * A screen that stores every report, the way Header & Footer does.
 *
 * @param {Object} props       Props.
 * @param {Object} props.count Counts onLint calls.
 * @return {Element} The screen.
 */
function Screen( { count } ) {
	const [ , setProblems ] = useState( {} );
	return (
		<CodeEditor
			value="<p>Hello</p>"
			type="html"
			onLint={ ( found ) => {
				count.calls++;
				// Stop a loop here, so a regression fails the test instead
				// of hanging it.
				if ( count.calls > 50 ) {
					return;
				}
				setProblems( ( old ) => ( {
					...old,
					head: found[ 0 ] || null,
				} ) );
			} }
		/>
	);
}

describe( 'CodeEditor', () => {
	beforeAll( () => {
		global.IS_REACT_ACT_ENVIRONMENT = true;
	} );

	it( 'reports problems once, not on every render', async () => {
		const count = { calls: 0 };
		const container = document.createElement( 'div' );
		document.body.appendChild( container );
		const root = createRoot( container );

		await act( async () => {
			root.render( <Screen count={ count } /> );
		} );

		// One report on mount; a loop would run into the hundreds.
		expect( count.calls ).toBeLessThanOrEqual( 2 );

		await act( async () => root.unmount() );
		container.remove();
	} );
} );
