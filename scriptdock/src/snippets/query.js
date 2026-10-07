/**
 * The list's query: which snippets to show, and how it maps to the page URL
 * so a filtered view can be bookmarked and shared.
 */
import { addQueryArgs } from '@wordpress/url';

export const DEFAULT_QUERY = {
	view: 'all',
	search: '',
	type: '',
	tag: 0,
	module: '',
	orderby: 'modified',
	page: 1,
};

// The sort choices the list offers. Older links that ask for another (type,
// created) open on Last modified.
export const SORTS = [ 'modified', 'title', 'priority' ];

/**
 * The query the page opened with.
 *
 * @param {Object} from Query from the server, in REST terms.
 * @return {Object} Query.
 */
export function initialQuery( from = {} ) {
	const query = { ...DEFAULT_QUERY };
	[ 'view', 'search', 'module', 'orderby' ].forEach( ( key ) => {
		if ( from[ key ] ) {
			query[ key ] = String( from[ key ] );
		}
	} );
	if ( Array.isArray( from.type ) && from.type.length ) {
		query.type = String( from.type[ 0 ] );
	}
	if ( Array.isArray( from.tag ) && from.tag.length ) {
		query.tag = Number( from.tag[ 0 ] ) || 0;
	}
	if ( ! SORTS.includes( query.orderby ) ) {
		query.orderby = 'modified';
	}
	if ( from.page ) {
		query.page = Math.max( 1, Number( from.page ) || 1 );
	}
	return query;
}

/**
 * Whether a search, type, tag or module narrows the list.
 *
 * @param {Object} query Query.
 * @return {boolean} Whether it does.
 */
export function isNarrowed( query ) {
	return !! query.search || !! query.type || !! query.tag || !! query.module;
}

/**
 * The page URL for a query.
 *
 * @param {string} base  The Snippets screen URL.
 * @param {Object} query Query.
 * @return {string} URL.
 */
export function queryUrl( base, query ) {
	const args = {};
	if ( query.view !== 'all' ) {
		args.view = query.view;
	}
	if ( query.search ) {
		args.s = query.search;
	}
	if ( query.type ) {
		args.type = query.type;
	}
	if ( query.tag ) {
		args.tag = query.tag;
	}
	if ( query.module ) {
		args.module = query.module;
	}
	if ( query.orderby !== 'modified' ) {
		args.orderby = query.orderby;
	}
	if ( query.page > 1 ) {
		args.paged = query.page;
	}
	return addQueryArgs( base, args );
}
