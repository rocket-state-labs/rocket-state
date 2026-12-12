/**
 * The natural size of each logo file in `docs/public/libraries/`, for the `width` and `height` of
 * its `<img>`: the page knows the picture's shape before the file arrives, so nothing moves when
 * it does. An SVG's size is its `viewBox`'s. The CSS of each place a logo is drawn still decides
 * how large it is drawn (`width: auto; height: auto` where a place sets neither).
 */
export const LOGO_SIZES: Record<string, [width: number, height: number]> = {
  '/libraries/jotai.png': [128, 116],
  '/libraries/legend-state.png': [127, 128],
  '/libraries/mobx.png': [128, 128],
  '/libraries/recoil.svg': [255, 624],
  '/libraries/redux.svg': [100, 100],
  '/libraries/tanstack-query.svg': [190, 190],
  '/libraries/valtio.png': [48, 48],
  '/libraries/xstate.svg': [273, 273],
  '/libraries/zustand.png': [128, 128],
};
