/**
 * The time limit on saves.
 */
import {
	LONG_LIMIT,
	SAVE_LIMIT,
	timeLimit,
	withTimeLimit,
} from '../time-limit';

// WordPress provides apiFetch on the page; the build does not install it.
jest.mock( '@wordpress/api-fetch', () => ( { use: jest.fn() } ), {
	virtual: true,
} );

/**
 * A next() that never answers until its signal aborts.
 *
 * @param {Object} options apiFetch options.
 * @return {Promise} Rejects with an AbortError when aborted.
 */
const stalled = ( options ) =>
	new Promise( ( resolve, reject ) => {
		options.signal.addEventListener( 'abort', () => {
			const error = new Error( 'aborted' );
			error.name = 'AbortError';
			reject( error );
		} );
	} );

describe( 'timeLimit', () => {
	it( 'leaves reads and WordPress requests alone', () => {
		expect( timeLimit( { path: '/scriptdock/v1/snippets' } ) ).toBe( 0 );
		expect( timeLimit( { path: '/wp/v2/posts/1', method: 'POST' } ) ).toBe(
			0
		);
	} );

	it( 'limits saves', () => {
		expect(
			timeLimit( {
				path: '/scriptdock/v1/settings/modules',
				method: 'POST',
			} )
		).toBe( SAVE_LIMIT );
		expect(
			timeLimit( { path: '/scriptdock/v1/snippets/5', method: 'put' } )
		).toBe( SAVE_LIMIT );
	} );

	it( 'gives imports and bulk actions longer', () => {
		expect(
			timeLimit( { path: '/scriptdock/v1/tools/import', method: 'POST' } )
		).toBe( LONG_LIMIT );
		expect(
			timeLimit( {
				path: '/scriptdock/v1/snippets/bulk',
				method: 'POST',
			} )
		).toBe( LONG_LIMIT );
	} );
} );

describe( 'withTimeLimit', () => {
	beforeEach( () => jest.useFakeTimers() );
	afterEach( () => jest.useRealTimers() );

	it( 'fails a stalled save with a timeout once the limit passes', async () => {
		const result = withTimeLimit(
			{ path: '/scriptdock/v1/settings/modules', method: 'POST' },
			stalled
		);
		jest.advanceTimersByTime( SAVE_LIMIT );
		await expect( result ).rejects.toMatchObject( {
			code: 'scriptdock_timeout',
		} );
	} );

	it( 'passes an answer through and clears the timer', async () => {
		const result = await withTimeLimit(
			{ path: '/scriptdock/v1/snippets/5', method: 'PUT' },
			() => Promise.resolve( { ok: true } )
		);
		expect( result ).toEqual( { ok: true } );
		expect( jest.getTimerCount() ).toBe( 0 );
	} );

	it( 'keeps the caller’s own cancel an AbortError', async () => {
		const outer = new window.AbortController();
		const result = withTimeLimit(
			{
				path: '/scriptdock/v1/snippets/5',
				method: 'PUT',
				signal: outer.signal,
			},
			stalled
		);
		outer.abort();
		await expect( result ).rejects.toMatchObject( { name: 'AbortError' } );
	} );

	it( 'does not touch reads', () => {
		const next = jest.fn( () => Promise.resolve() );
		const options = { path: '/scriptdock/v1/snippets' };
		withTimeLimit( options, next );
		expect( next ).toHaveBeenCalledWith( options );
	} );
} );
