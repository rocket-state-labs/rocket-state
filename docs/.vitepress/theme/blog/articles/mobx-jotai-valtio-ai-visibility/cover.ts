import { fuelCell } from '../../covers/glyphs.ts';
import { offsetTo, orbitPath, pointOn, type Ellipse, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { carriesSeen, LIBRARIES, NEXT, stepsOf } from './story.ts';

/**
 * The cover of "How to Give AI Visibility Into MobX, Jotai and Valtio Applications": three kinds
 * of store, one wishlist, and the one write that makes no sound. Three planets (an observable, an
 * atom, a proxy) over a shared orbit of event markers, and the wishlist in a terminal at the
 * right. In about six seconds: three user actions, each lighting a marker under every planet
 * (two under Jotai's, one per atom it changed), named by the action where the library names one;
 * then a `seen` mark drifts to each planet, and is held for the next event by the observable and
 * the proxy and drifts past the atom; a dim marker at the end says "no event". At rest: every
 * marker lit, the held marks, and the dim "no event".
 */
const PREFIX = 'wishlist';
const palette = NIGHT_PALETTE;

const ACTIONS = 3;
const steps = LIBRARIES.map((library) => stepsOf(library.run));
/** The wishlist's count after each action, as MobX's events reported it. */
const counts = steps[0].slice(0, ACTIONS).map((step) => step.events[0]?.changes?.find((change) => change.path.endsWith('.count'))?.after);

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const centred = 'transform-box:fill-box;transform-origin:center;';
  const at = (k: number) => 0.5 + k * 1.05;

  // The shared orbit the events sit on
  const shared: Ellipse = { cx: 520, cy: 250, rx: 500, ry: 200 };
  const onShared = (x: number): Point => {
    const angle = Math.acos(Math.max(-1, Math.min(1, (x - shared.cx) / shared.rx)));
    return pointOn(shared, angle);
  };

  const layers: string[] = [orbitPath(palette, shared, { nearHalfOnly: true })];

  LIBRARIES.forEach((library, index) => {
    const centre = { x: 200 + index * 270, y: 196 };
    // The planet, its ring and its satellite
    const flash = move(`planet-${library.id}`, [
      [at(0), 'opacity:0'], [at(0) + 0.12, 'opacity:0.8'], [at(0) + 0.6, 'opacity:0'],
      [at(1), 'opacity:0'], [at(1) + 0.12, 'opacity:0.8'], [at(1) + 0.6, 'opacity:0'],
      [at(2), 'opacity:0'], [at(2) + 0.12, 'opacity:0.8'], [at(2) + 0.6, 'opacity:0'],
    ]);
    layers.push(
      `<text x="${centre.x}" y="${centre.y - 82}" text-anchor="middle" font-family="${SANS}" font-size="22" font-weight="700" fill="${palette.text}">${escapeXml(library.name)}</text>`,
      `<circle cx="${centre.x}" cy="${centre.y}" r="50" fill="${palette.panel}" stroke="${palette.panelBorder}" stroke-width="1.5"/>`,
      `<circle class="${flash.className}" style="${flash.rest}" cx="${centre.x}" cy="${centre.y}" r="50" fill="${palette.orange}" fill-opacity="0.22" stroke="${palette.orange}" stroke-width="2"/>`,
      `<ellipse cx="${centre.x}" cy="${centre.y}" rx="84" ry="19" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.8" stroke-width="1.4" stroke-dasharray="2 6" stroke-linecap="round" transform="rotate(-14 ${centre.x} ${centre.y})"/>`,
      `<circle cx="${centre.x + 76}" cy="${centre.y - 26}" r="6" fill="${palette.textMuted}"/>`,
      `<text x="${centre.x}" y="${centre.y + 82}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.textFaint}">${escapeXml(library.unit)}</text>`,
    );

    // The markers each action left under it: one per event, named where the library names one
    for (let action = 0; action < ACTIONS; action += 1) {
      const events = steps[index][action].events;
      const place = onShared(centre.x + (action - 1) * 62);
      const lit = move(`marker-${library.id}-${action}`, [[at(action) + 0.15, 'opacity:0'], [at(action) + 0.4, 'opacity:1']]);
      const dots = events
        .map((_, order) => `<circle cx="${place.x}" cy="${place.y - order * 17}" r="7" fill="${palette.orange}"/><circle cx="${place.x}" cy="${place.y - order * 17}" r="2.8" fill="${palette.sky}"/>`)
        .join('');
      const name = events[0]?.action?.type;
      const label = name === undefined ? '' : `<text x="${place.x}" y="${place.y + 28}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${palette.orangeLight}">${escapeXml(name)}</text>`;
      layers.push(
        `<circle cx="${place.x}" cy="${place.y}" r="5" fill="${palette.panel}" stroke="${palette.textFaint}" stroke-width="1.5"/>`,
        `<g class="${lit.className}" style="${lit.rest}">${dots}${label}</g>`,
      );
    }

    // The `seen` mark: held for the next event by the libraries that carried it, past the other
    const isHeld = steps[index][NEXT].events.some(carriesSeen);
    const from = { x: 1010, y: 300 };
    const near = { x: centre.x - 92, y: centre.y + 4 };
    const drift = isHeld
      ? move(`seen-${library.id}`, [[3.7 + index * 0.25, `transform:translate(0px,0px);opacity:0`], [3.85 + index * 0.25, 'transform:translate(0px,0px);opacity:1'], [4.7 + index * 0.25, `${offsetTo(from, near)};opacity:1`]])
      : move(`seen-${library.id}`, [
          [3.7 + index * 0.25, 'transform:translate(0px,0px);opacity:0'],
          [3.85 + index * 0.25, 'transform:translate(0px,0px);opacity:1'],
          [4.7 + index * 0.25, `${offsetTo(from, near)};opacity:1`],
          [5.5 + index * 0.25, `${offsetTo(from, { x: near.x - 70, y: near.y + 30 })};opacity:0`],
        ]);
    const eye = `<ellipse cx="${from.x}" cy="${from.y}" rx="13" ry="8" fill="none" stroke="${palette.textMuted}" stroke-width="2"/><circle cx="${from.x}" cy="${from.y}" r="3.6" fill="${palette.textMuted}"/>`;
    layers.push(`<g class="${drift.className}" style="${drift.rest}">${eye}</g>`);
    if (isHeld) {
      const caught = move(`caught-${library.id}`, [[4.75 + index * 0.25, `${centred}transform:scale(0.5);opacity:0`], [5.1 + index * 0.25, `${centred}transform:scale(1);opacity:1`]]);
      layers.push(
        `<g class="${caught.className}" style="${caught.rest}"><circle cx="${near.x}" cy="${near.y}" r="20" fill="none" stroke="${palette.textMuted}" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="3 4"/></g>`,
        `<text class="${caught.className}" style="${caught.rest}" x="${near.x}" y="${near.y + 38}" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">seen, held</text>`,
      );
    }
  });

  // The end of the line: the quiet write, no event
  const end = onShared(1010);
  const quiet = move('no-event', [[5.3, 'opacity:0'], [5.8, 'opacity:1']]);
  layers.push(
    `<g class="${quiet.className}" style="${quiet.rest}"><circle cx="${end.x}" cy="${end.y}" r="8" fill="none" stroke="${palette.textFaint}" stroke-width="1.6" stroke-dasharray="3 3"/><text x="${end.x}" y="${end.y + 30}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textFaint}">no event</text></g>`,
  );

  // The wishlist, in a terminal at the right
  const box = { x: 920, y: 92, width: 250, height: 150 };
  layers.push(terminalWindow(palette, box, 'Orbit Supply', []));
  const heart = `<path d="M${box.x + 32} ${box.y + 86}c-9-7-14-11-14-17a7 7 0 0 1 14-3a7 7 0 0 1 14 3c0 6-5 10-14 17z" fill="${palette.orange}"/>`;
  layers.push(heart);
  const countText = (count: unknown, from: number, until?: number) => {
    const frames: Array<[number, string]> = [[from, 'opacity:0'], [from + 0.12, 'opacity:1']];
    if (until !== undefined) frames.push([until, 'opacity:1'], [until + 0.12, 'opacity:0']);
    const motion = move(`count-${from}`, frames);
    return `<text class="${motion.className}" style="${motion.rest}" x="${box.x + 58}" y="${box.y + 84}" font-family="${SANS}" font-size="22" font-weight="700" fill="${palette.text}">Wishlist (${escapeXml(String(count))})</text>`;
  };
  const empty = move('count-empty', [[at(0), 'opacity:1'], [at(0) + 0.12, 'opacity:0']]);
  layers.push(
    `<text class="${empty.className}" style="${empty.rest}" x="${box.x + 58}" y="${box.y + 84}" font-family="${SANS}" font-size="22" font-weight="700" fill="${palette.text}">Wishlist (0)</text>`,
    ...counts.map((count, action) => countText(count, at(action), action < ACTIONS - 1 ? at(action + 1) : undefined)),
  );
  const cellFrom = { x: 860, y: 40 };
  const cellTo = { x: box.x + 200, y: box.y + 76 };
  const cell = move('cell', [[0.1, 'transform:translate(0px,0px);opacity:0'], [0.2, 'transform:translate(0px,0px);opacity:1'], [at(0), `${offsetTo(cellFrom, cellTo)};opacity:1`], [at(0) + 0.3, `${offsetTo(cellFrom, cellTo)};opacity:0`]]);
  layers.push(`<g class="${cell.className}" style="${cell.rest}">${fuelCell(palette, { x: cellFrom.x, y: cellFrom.y, size: 1.1 })}</g>`);
  layers.push(`<text x="${box.x + 20}" y="${box.y + 122}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">${escapeXml(steps[0].slice(0, ACTIONS).map((step) => step.action.split(' ')[0]).join(' · '))}</text>`);

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 520, y: 640, radius: 560, strength: 0.34 },
    motions,
    layers,
  });
}
