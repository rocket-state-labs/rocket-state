import { short } from './random.ts';

/** A dot of a cover: a star, a dot of land, a node. */
export interface Dot {
  x: number;
  y: number;
}

/**
 * Many dots of one size and colour as one path: each dot is a line of no length with round ends,
 * which a browser draws as a disc as wide as the stroke. A sky of a hundred stars is then a few
 * short paths, not a hundred elements, so a page of covers stays light.
 */
export function drawDots(
  dots: Dot[],
  { diameter, color, opacity, className = '' }: DotStyle,
): string {
  if (dots.length === 0) {
    return '';
  }
  const moves = dots.map((dot) => `M${short(dot.x)} ${short(dot.y)}h0`).join('');
  const classAttribute = className === '' ? '' : ` class="${className}"`;
  const opacityText = String(Math.round(opacity * 100) / 100);
  return `<path${classAttribute} d="${moves}" stroke="${color}" stroke-opacity="${opacityText}" stroke-width="${short(diameter)}" stroke-linecap="round" fill="none"/>`;
}

export interface DotStyle {
  diameter: number;
  color: string;
  opacity: number;
  /** A class the page's styles can move (a star that twinkles); a picture file ignores it. */
  className?: string;
}
