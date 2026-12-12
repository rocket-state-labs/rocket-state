import { DEEP_NIGHT, NIGHT, ORANGE, ORANGE_LIGHT, WHITE } from '../cover/world.ts';

/**
 * The colours of an article's cover, in the home page's two lights: the night of its hero and the
 * paper of its light sections. A cover is a picture file, where the site's CSS variables do not
 * reach, so its colours are these values.
 */
export interface Palette {
  name: 'night' | 'light';
  sky: string;
  deep: string;
  /** Windows: their body, their bar, their border. */
  panel: string;
  panelBar: string;
  panelBorder: string;
  text: string;
  textMuted: string;
  textFaint: string;
  orange: string;
  orangeLight: string;
  grid: string;
  star: string;
  /** Code: keywords and calls, strings and numbers, comments. */
  codeBright: string;
  codeAccent: string;
  codeComment: string;
}

export const NIGHT_PALETTE: Palette = {
  name: 'night',
  sky: NIGHT,
  deep: DEEP_NIGHT,
  panel: '#1b1e23',
  panelBar: '#202329',
  panelBorder: '#2c2f36',
  text: '#e7e9ec',
  textMuted: '#b9bec6',
  textFaint: '#7e848e',
  orange: ORANGE,
  orangeLight: ORANGE_LIGHT,
  grid: WHITE,
  star: WHITE,
  codeBright: WHITE,
  codeAccent: '#e3a857',
  codeComment: '#7e848e',
};

export const LIGHT_PALETTE: Palette = {
  name: 'light',
  sky: '#f7f7f6',
  deep: '#ecece9',
  panel: '#ffffff',
  panelBar: '#f3f3f1',
  panelBorder: '#d6d6d1',
  text: '#16181c',
  textMuted: '#5b5f66',
  textFaint: '#8a8f97',
  orange: ORANGE,
  orangeLight: '#c2570c',
  grid: '#16181c',
  star: '#c9cbce',
  codeBright: '#16181c',
  codeAccent: '#9a5b13',
  codeComment: '#8a8f97',
};

/** The type faces a picture file can count on: the reader's own, as no web font reaches it. */
export const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";
export const SANS = "system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
