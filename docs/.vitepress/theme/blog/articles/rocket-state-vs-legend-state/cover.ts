import { offsetTo, orbitPath, pointOn, type Ellipse, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { COUNTED, HELD, LIBRARIES } from './story.ts';

/**
 * The cover of "Rocket State vs. Legend-State": two near-identical constellations, one per library,
 * and the same write lighting the same moon in both; the difference sits underneath. Each library
 * is a planet, its state, with moons for its keys (user, theme, todos), and a small page under it.
 * In about six seconds: a write, "rename user", splits to both, and in each only the user moon and
 * the name on the page light; a second write, "edit todo 3", lights the todos moon and one row in
 * each; then under each a caption says what the write did to a held object, from the capture. At
 * rest: one lit moon and one lit row on each side, and the two captions.
 */
const PREFIX = 'legend';
const palette = NIGHT_PALETTE;
const KEYS = ['user', 'theme', 'todos'];

interface Side {
  library: string;
  centre: Point;
  caption: string;
}

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const shown = (motion: Motion, markup: string) => `<g class="${motion.className}" style="${motion.rest}">${markup}</g>`;

  // The two writes the cover plays, as the capture names them, and whether they lit the same in both
  const legendLibrary = LIBRARIES.find((library) => library.startsWith('Legend-State 2')) ?? '';
  const rocketLibrary = LIBRARIES.find((library) => library.startsWith('Rocket State')) ?? '';
  const titleOf = (step: number) => COUNTED.find((row) => row.library === rocketLibrary && row.step === step)?.title ?? '';
  const legendHeld = HELD.find((entry) => entry.library === legendLibrary);
  const rocketHeld = HELD.find((entry) => entry.library === rocketLibrary);
  const sides: Side[] = [
    { library: legendLibrary, centre: { x: 300, y: 196 }, caption: legendHeld?.isSameRoot === true ? 'held object changes' : 'new object' },
    { library: rocketLibrary, centre: { x: 900, y: 196 }, caption: rocketHeld?.isSameSettings === true && rocketHeld.isSameRoot === false ? 'new object, rest shared' : 'held object changes' },
  ];

  const layers: string[] = [];
  const writeFrom: Point = { x: 600, y: 36 };
  sides.forEach((side, sideIndex) => {
    const orbit: Ellipse = { cx: side.centre.x, cy: side.centre.y, rx: 170, ry: 62 };
    const moons = KEYS.map((key, index) => ({ key, at: pointOn(orbit, Math.PI * (0.85 - index * 0.35)) }));
    layers.push(orbitPath(palette, orbit));
    // The planet: the state
    layers.push(
      `<circle cx="${side.centre.x}" cy="${side.centre.y}" r="34" fill="${palette.panelBar}" stroke="${palette.textFaint}" stroke-width="2"/><text x="${side.centre.x}" y="${side.centre.y + 5}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.text}">app$</text>`,
      `<text x="${side.centre.x}" y="${side.centre.y - 78}" text-anchor="middle" font-family="${SANS}" font-size="22" font-weight="700" fill="${palette.text}">${escapeXml(side.library.replace(/ [\d.]+[\w.-]*$/, ''))}</text>`,
    );
    for (const moon of moons) {
      layers.push(
        `<circle cx="${moon.at.x}" cy="${moon.at.y}" r="10" fill="${palette.panel}" stroke="${palette.textMuted}" stroke-width="2"/><text x="${moon.at.x}" y="${moon.at.y + (moon.at.y > side.centre.y ? 30 : -18)}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.textMuted}">${escapeXml(moon.key)}</text>`,
      );
    }
    const litMoon = (key: string, from: number, to: number | undefined, name: string) => {
      const moon = moons.find((candidate) => candidate.key === key);
      if (moon === undefined) return;
      const frames: Array<[number, string]> = to === undefined ? [[from, 'opacity:0'], [from + 0.25, 'opacity:1']] : [[from, 'opacity:0'], [from + 0.25, 'opacity:1'], [to, 'opacity:1'], [to + 0.3, 'opacity:0']];
      const motion = move(`${name}-${sideIndex}`, frames);
      layers.push(shown(motion, `<circle cx="${moon.at.x}" cy="${moon.at.y}" r="26" fill="${palette.orange}" fill-opacity="0.2"/><circle cx="${moon.at.x}" cy="${moon.at.y}" r="10" fill="${palette.orange}"/>`));
    };
    litMoon('user', 1.2, 2.6, 'moon-user');
    litMoon('todos', 3.1, undefined, 'moon-todos');

    // The page under the planet: a name, a badge, a few rows
    const page = browserWindow(palette, { x: side.centre.x - 170, y: 338, width: 340, height: 214 }, 'localhost/todos', '');
    layers.push(page.markup);
    const nameAt = { x: page.page.x, y: page.page.y + 4 };
    layers.push(`<text x="${nameAt.x}" y="${nameAt.y + 16}" font-family="${SANS}" font-size="17" font-weight="700" fill="${palette.text}">Hello, Grace</text>`);
    layers.push(`<rect x="${page.page.x + 190}" y="${page.page.y + 2}" width="70" height="22" rx="11" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/><text x="${page.page.x + 225}" y="${page.page.y + 17}" text-anchor="middle" font-family="${MONO}" font-size="12" fill="${palette.textMuted}">dark</text>`);
    const nameLit = move(`name-${sideIndex}`, [[1.3, 'opacity:0'], [1.5, 'opacity:1'], [2.6, 'opacity:1'], [2.9, 'opacity:0']]);
    layers.push(shown(nameLit, `<rect x="${nameAt.x + 54}" y="${nameAt.y - 2}" width="58" height="26" rx="6" fill="${palette.orange}" fill-opacity="0.25" stroke="${palette.orange}"/>`));
    [1, 2, 3, 4].forEach((row) => {
      const y = page.page.y + 34 + (row - 1) * 24;
      layers.push(`<rect x="${page.page.x}" y="${y}" width="300" height="18" rx="5" fill="${palette.panelBar}"/><rect x="${page.page.x + 10}" y="${y + 6}" width="${row === 3 ? 110 : 80}" height="6" rx="3" fill="${palette.textFaint}" fill-opacity="0.6"/>`);
    });
    const rowLit = move(`row-${sideIndex}`, [[3.2, 'opacity:0'], [3.45, 'opacity:1']]);
    layers.push(shown(rowLit, `<rect x="${page.page.x}" y="${page.page.y + 82}" width="300" height="18" rx="5" fill="${palette.orange}" fill-opacity="0.22" stroke="${palette.orange}"/><rect x="${page.page.x + 10}" y="${page.page.y + 88}" width="110" height="6" rx="3" fill="${palette.orange}"/>`));

    // The two writes travel from the top to the moon they change
    const pulse = (name: string, key: string, at: number) => {
      const moon = moons.find((candidate) => candidate.key === key);
      if (moon === undefined) return;
      const motion = move(`${name}-${sideIndex}`, [
        [at, `${offsetTo(writeFrom, writeFrom)};opacity:0`],
        [at + 0.1, `${offsetTo(writeFrom, writeFrom)};opacity:1`],
        [at + 0.7, `${offsetTo(writeFrom, moon.at)};opacity:1`],
        [at + 0.85, `${offsetTo(writeFrom, moon.at)};opacity:0`],
      ]);
      layers.push(shown(motion, `<circle cx="${writeFrom.x}" cy="${writeFrom.y}" r="6" fill="${palette.orange}"/>`));
    };
    pulse('pulse-user', 'user', 0.45);
    pulse('pulse-todos', 'todos', 2.35);

    // What the write did to the value held before it: the same planet, or a new one beside the old
    const held = move(`held-${sideIndex}`, [[4.4, 'opacity:0'], [4.9, 'opacity:1']]);
    const isNew = side.caption.startsWith('new');
    const before: Point = isNew ? { x: side.centre.x - 74, y: side.centre.y - 6 } : side.centre;
    layers.push(
      shown(
        held,
        [
          isNew ? `<circle cx="${before.x}" cy="${before.y}" r="30" fill="none" stroke="${palette.textFaint}" stroke-width="1.6" stroke-dasharray="4 5"/>` : '',
          `<text x="${before.x}" y="${before.y - (isNew ? 40 : 44)}" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">${isNew ? 'before' : 'before = after'}</text>`,
        ].join(''),
      ),
    );
    const caption = move(`caption-${sideIndex}`, [[4.4, 'opacity:0'], [4.9, 'opacity:1']]);
    layers.push(shown(caption, `<text x="${side.centre.x}" y="592" text-anchor="middle" font-family="${MONO}" font-size="18" fill="${sideIndex === 1 ? palette.orangeLight : palette.textMuted}">${escapeXml(side.caption)}</text>`));
  });

  const words = (text: string, at: number, until: number) => {
    const motion = move(`words-${at}`, [[at, 'opacity:0'], [at + 0.2, 'opacity:1'], [until, 'opacity:1'], [until + 0.3, 'opacity:0']]);
    return shown(motion, `<text x="${writeFrom.x}" y="${writeFrom.y + 6}" text-anchor="middle" font-family="${MONO}" font-size="16" fill="${palette.orangeLight}">${escapeXml(text)}</text>`);
  };

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 600, y: 300, radius: 640, strength: 0.22 },
    motions,
    layers: [...layers, words(titleOf(1), 0.2, 1.5), words(titleOf(3), 2.1, 3.4)],
  });
}
