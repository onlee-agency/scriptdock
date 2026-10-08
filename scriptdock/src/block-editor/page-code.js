/**
 * Reading and writing page code in the block editor.
 *
 * Page code lives in one post meta entry, so the editor treats it like any
 * other part of the post: an edit marks the post dirty, undo works, and it is
 * written when the writer updates the page. Nothing here saves on its own —
 * that is what "Saved when you update the page" means.
 */
import { useCallback, useMemo } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as editorStore } from '@wordpress/editor';

/**
 * The four code slots, in page order.
 */
export const FIELDS = [ 'head', 'body', 'content', 'footer' ];

/**
 * An empty page code entry, matching what PHP stores.
 *
 * @return {Object} Empty data.
 */
function empty() {
	const data = {
		position: 'after',
		disable: [],
		disable_all: false,
		sig: '',
	};
	FIELDS.forEach( ( field ) => {
		data[ field ] = '';
	} );
	return data;
}

/**
 * Stored meta in the shape the panel works with. Anything missing — a page
 * that has never had code — comes back empty rather than undefined.
 *
 * @param {Object} stored Meta value.
 * @return {Object} Page data.
 */
function read( stored ) {
	const data = empty();
	if ( ! stored || typeof stored !== 'object' ) {
		return data;
	}
	FIELDS.forEach( ( field ) => {
		data[ field ] =
			typeof stored[ field ] === 'string' ? stored[ field ] : '';
	} );
	data.disable = Array.isArray( stored.disable )
		? stored.disable.map( Number ).filter( Boolean )
		: [];
	data.position = stored.position === 'before' ? 'before' : 'after';
	data.disable_all = !! stored.disable_all;
	data.sig = typeof stored.sig === 'string' ? stored.sig : '';
	return data;
}

/**
 * How many lines a field holds. Empty code is nought lines, not one.
 *
 * @param {string} code Code.
 * @return {number} Lines.
 */
export function lineCount( code ) {
	return code && code.trim() ? code.split( '\n' ).length : 0;
}

/**
 * How many slots (and the Content position) differ from what is saved:
 * the box's "N unsaved".
 *
 * @param {Object} data  Page data being edited.
 * @param {Object} saved Page data as saved.
 * @return {number} Changes.
 */
export function unsavedCount( data, saved ) {
	const slots = FIELDS.filter(
		( field ) => data[ field ] !== saved[ field ]
	).length;
	return slots + ( data.position !== saved.position ? 1 : 0 );
}

/**
 * The post's page code, and a way to change it.
 *
 * @param {string} metaKey Meta key page code is stored in.
 * @return {Object} { data, saved, update, title, saving }.
 */
export default function usePageCode( metaKey ) {
	const { meta, savedMeta, title, saving } = useSelect( ( select ) => {
		const editor = select( editorStore );
		return {
			meta: editor.getEditedPostAttribute( 'meta' ),
			savedMeta: editor.getCurrentPostAttribute( 'meta' ),
			title: editor.getEditedPostAttribute( 'title' ),
			saving: editor.isSavingPost() && ! editor.isAutosavingPost(),
		};
	}, [] );
	const { editPost } = useDispatch( editorStore );
	const data = useMemo(
		() => read( meta ? meta[ metaKey ] : null ),
		[ meta, metaKey ]
	);
	const saved = useMemo(
		() => read( savedMeta ? savedMeta[ metaKey ] : null ),
		[ savedMeta, metaKey ]
	);

	const update = useCallback(
		( changes ) => {
			// The signature is worked out on the server after every save, so
			// sending a stale one back would only be noise.
			const next = { ...data, ...changes, v: 2 };
			delete next.sig;
			editPost( { meta: { [ metaKey ]: next } } );
		},
		[ data, editPost, metaKey ]
	);

	return { data, saved, update, title, saving };
}
