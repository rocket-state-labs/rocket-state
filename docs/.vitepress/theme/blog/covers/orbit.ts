import { short } from '../cover/random.ts';
import { MONO, type Palette } from './palette.ts';
import { escapeXml } from './windows.ts';

/**
 * Orbits and what travels: an orbit drawn as the home page's dashed ellipse, events on it as
 * satellites (plain, or as a library's tile), a beam from one point to another that draws itself,
 * and a pulse that travels a straight line. A cover lights them with its motions.
 */
export interface Ellipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface Point {
  x: number;
  y: number;
}

/** The point at `angle` radians (0 is the right end, a quarter turn the near middle). */
export function pointOn(ellipse: Ellipse, angle: number): Point {
  return { x: ellipse.cx + ellipse.rx * Math.cos(angle), y: ellipse.cy + ellipse.ry * Math.sin(angle) };
}

/** The near half of the orbit (in front of the world) or all of it, dashed as the home page's. */
export function orbitPath(palette: Palette, ellipse: Ellipse, { nearHalfOnly = false } = {}): string {
  const { cx, cy, rx, ry } = ellipse;
  const d = nearHalfOnly
    ? `M${cx - rx} ${cy}A${rx} ${ry} 0 0 0 ${cx + rx} ${cy}`
    : `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}`;
  return `<path d="${d}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="1.5 7" stroke-linecap="round"/>`;
}

export interface SatelliteParts {
  /** The satellite's dot and its glow, for a motion to light. */
  dot: string;
  label: string;
}

/** An event on an orbit: a dot with a glow, and its name beside it in code type. */
export function satellite(palette: Palette, at: Point, name: string, { below = false, glowId = '' } = {}): SatelliteParts {
  const labelY = below ? at.y + 34 : at.y - 22;
  const glow = glowId === '' ? '' : `<circle cx="${short(at.x)}" cy="${short(at.y)}" r="30" fill="url(#${glowId})"/>`;
  return {
    dot: `${glow}<circle cx="${short(at.x)}" cy="${short(at.y)}" r="9" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/><circle cx="${short(at.x)}" cy="${short(at.y)}" r="4.5" fill="${palette.textMuted}"/>`,
    label: `<text x="${short(at.x)}" y="${short(labelY)}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.textMuted}">${escapeXml(name)}</text>`,
  };
}

/** A satellite as a library's tile: a rounded square with the library's initials. */
export function libraryTile(palette: Palette, at: Point, initials: string, size = 34): string {
  return [
    `<rect x="${short(at.x - size / 2)}" y="${short(at.y - size / 2)}" width="${size}" height="${size}" rx="${size * 0.26}" fill="${palette.panel}" stroke="${palette.panelBorder}"/>`,
    `<text x="${short(at.x)}" y="${short(at.y + size * 0.16)}" text-anchor="middle" font-family="${MONO}" font-size="${size * 0.4}" font-weight="700" fill="${palette.text}">${escapeXml(initials)}</text>`,
  ].join('');
}

/** A straight beam: a soft wide line under a bright thin one. `pathLength` 100, so a motion can draw it. */
export function beam(palette: Palette, from: Point, to: Point): { soft: string; bright: string } {
  const line = `x1="${short(from.x)}" y1="${short(from.y)}" x2="${short(to.x)}" y2="${short(to.y)}"`;
  return {
    soft: `<line ${line} stroke="${palette.orange}" stroke-opacity="0.18" stroke-width="9" stroke-linecap="round" pathLength="100"/>`,
    bright: `<line ${line} stroke="${palette.orangeLight}" stroke-width="2" stroke-linecap="round" pathLength="100"/>`,
  };
}

/** The `translate` that puts a pulse drawn at `origin` at `point`: the frames of a pulse that travels. */
export function offsetTo(origin: Point, point: Point): string {
  return `transform:translate(${short(point.x - origin.x)}px,${short(point.y - origin.y)}px)`;
}
