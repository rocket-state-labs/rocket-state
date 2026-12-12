import { short } from '../../cover/random.ts';
import { beam, type Point } from '../../covers/orbit.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { browserWindow, escapeXml } from '../../covers/windows.ts';
import { EXPRESS_CHANGE, FIXED_TOTALS, STATE, TOTALS } from './story.ts';

/**
 * The cover of "Stop Making Your AI Coding Agent Guess": a guess becomes five checked steps, and
 * one number on a shop page goes from wrong to right. The order summary at the left, its total
 * wrong and a question mark over it; five satellites on an orbit at the right, `reproduce` to
 * `verify`. The question mark fades; each step lights in turn and sends a beam to the page
 * (a failing test, the event that set the box, three suspects of which one stays, the patch, a
 * passing test); then the total turns right. At rest: the right total, all five steps lit.
 */
const PREFIX = 'guess';
const palette = NIGHT_PALETTE;
const STEP_NAMES = ['reproduce', 'observe', 'hypothesize', 'patch', 'verify'];
const FIRST_STEP = 1.0;
const STEP_GAP = 0.85;
const stepAt = (index: number) => FIRST_STEP + index * STEP_GAP;
const FLIP = stepAt(4) + 0.6;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const glowId = `${PREFIX}-sat-glow`;

  // The order summary: two fuel cells, the express box ticked, and the total
  const shop = browserWindow(palette, { x: 56, y: 118, width: 430, height: 318 }, 'localhost/order', 'Order summary');
  const { page } = shop;
  const lines = [
    `<text x="${page.x}" y="${page.y + 58}" font-family="${SANS}" font-size="20" fill="${palette.textMuted}">Fuel cells x ${STATE['Order.quantity']}</text>`,
    `<rect x="${page.x}" y="${page.y + 82}" width="22" height="22" rx="5" fill="${palette.orange}"/>`,
    `<path d="M${page.x + 5} ${page.y + 93}l4.5 4.5l8 -9" fill="none" stroke="${palette.sky}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<text x="${page.x + 34}" y="${page.y + 100}" font-family="${SANS}" font-size="20" fill="${palette.text}">Express shipping</text>`,
    `<line x1="${page.x}" x2="${page.x + page.width}" y1="${page.y + 128}" y2="${page.y + 128}" stroke="${palette.panelBorder}"/>`,
  ];
  const totalY = page.y + 180;
  const wrong = move('total-wrong', [[FLIP - 0.1, 'opacity:1'], [FLIP + 0.2, 'opacity:0']]);
  const right = move('total-right', [[FLIP - 0.1, 'opacity:0'], [FLIP + 0.2, 'opacity:1']]);
  const wrongTint = move('tint', [[FLIP - 0.1, 'opacity:1'], [FLIP + 0.3, 'opacity:0']]);
  const totals = [
    `<rect class="${wrongTint.className}" style="${wrongTint.rest}" x="${page.x - 10}" y="${totalY - 40}" width="${page.width + 20}" height="56" rx="10" fill="${palette.orange}" fill-opacity="0.14"/>`,
    `<text class="${wrong.className}" style="${wrong.rest}" x="${page.x}" y="${totalY}" font-family="${SANS}" font-size="38" font-weight="700" fill="${palette.orangeLight}">${escapeXml(TOTALS.after)}</text>`,
    `<text class="${right.className}" style="${right.rest}" x="${page.x}" y="${totalY}" font-family="${SANS}" font-size="38" font-weight="700" fill="${palette.text}">${escapeXml(FIXED_TOTALS.after)}</text>`,
  ];
  const question = move('question', [
    [0, 'transform:translate(0px,0px);opacity:0.9'],
    [0.2, 'transform:translate(-3px,0px);opacity:0.9'],
    [0.4, 'transform:translate(3px,0px);opacity:0.9'],
    [0.6, 'transform:translate(-2px,0px);opacity:0.7'],
    [0.9, 'transform:translate(0px,0px);opacity:0'],
  ]);
  const questionMark = `<text class="${question.className}" style="${question.rest}" x="${page.x + 300}" y="${totalY - 6}" font-family="${SANS}" font-size="64" font-weight="700" fill="${palette.textMuted}">?</text>`;

  // The five steps on an orbit, lit one at a time
  const places: Point[] = STEP_NAMES.map((_, index) => {
    const t = index / (STEP_NAMES.length - 1);
    return { x: 600 + t * 520, y: 330 + Math.sin(t * Math.PI) * 46 };
  });
  const orbit = `<path d="M${560} ${318} Q${860} ${418} ${1160} ${318}" fill="none" stroke="${palette.textFaint}" stroke-opacity="0.6" stroke-width="1.5" stroke-dasharray="1.5 7" stroke-linecap="round"/>`;
  const target = { x: shop.page.x + shop.page.width + 8, y: totalY - 20 };
  const steps = STEP_NAMES.map((name, index) => {
    const at = places[index];
    const lit = move(`step-${index}`, [[stepAt(index) - 0.05, 'opacity:0'], [stepAt(index) + 0.2, 'opacity:1']]);
    const ray = beam(palette, at, target);
    const flash = move(`ray-${index}`, [
      [stepAt(index), 'stroke-dasharray:100 100;stroke-dashoffset:100;opacity:1'],
      [stepAt(index) + 0.35, 'stroke-dasharray:100 100;stroke-dashoffset:0;opacity:1'],
      [stepAt(index) + 0.8, 'stroke-dasharray:100 100;stroke-dashoffset:0;opacity:0'],
    ]);
    const rayMarkup = [ray.soft, ray.bright].map((line) => line.replace('<line ', `<line class="${flash.className}" style="${flash.rest}" `)).join('');
    return [
      rayMarkup,
      `<circle cx="${short(at.x)}" cy="${short(at.y)}" r="10" fill="${palette.panel}" stroke="${palette.textFaint}" stroke-width="2"/>`,
      `<g class="${lit.className}" style="${lit.rest}"><circle cx="${short(at.x)}" cy="${short(at.y)}" r="30" fill="url(#${glowId})"/><circle cx="${short(at.x)}" cy="${short(at.y)}" r="12" fill="${palette.orange}"/><circle cx="${short(at.x)}" cy="${short(at.y)}" r="4.5" fill="${palette.sky}"/></g>`,
      `<text x="${short(at.x)}" y="${short(at.y + 40)}" text-anchor="middle" font-family="${MONO}" font-size="17" fill="${palette.textMuted}">${name}</text>`,
    ].join('');
  });

  // What each step leaves above it
  const above = (index: number) => ({ x: places[index].x, y: places[index].y - 46 });
  const failedTest = move('failed', [[stepAt(0), 'opacity:0'], [stepAt(0) + 0.2, 'opacity:1'], [FLIP, 'opacity:1'], [FLIP + 0.3, 'opacity:0']]);
  const passedTest = move('passed', [[stepAt(4), 'opacity:0'], [stepAt(4) + 0.3, 'opacity:1']]);
  const observed = move('observed', [[stepAt(1), 'opacity:0'], [stepAt(1) + 0.3, 'opacity:1']]);
  const suspects = move('suspects', [[stepAt(2), 'opacity:0'], [stepAt(2) + 0.3, 'opacity:1']]);
  const patched = move('patched', [[stepAt(3), 'opacity:0'], [stepAt(3) + 0.3, 'opacity:1']]);
  const glyphs = [
    `<g class="${failedTest.className}" style="${failedTest.rest}"><circle cx="${above(0).x}" cy="${above(0).y}" r="14" fill="none" stroke="${palette.orangeLight}" stroke-width="2"/><path d="M${above(0).x - 5} ${above(0).y - 5}l10 10M${above(0).x + 5} ${above(0).y - 5}l-10 10" stroke="${palette.orangeLight}" stroke-width="2.2" stroke-linecap="round"/></g>`,
    `<g class="${passedTest.className}" style="${passedTest.rest}"><circle cx="${above(4).x}" cy="${above(4).y}" r="14" fill="none" stroke="#6fd39c" stroke-width="2"/><path d="M${above(4).x - 6} ${above(4).y}l4 4.5l8 -9" fill="none" stroke="#6fd39c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>`,
    // Behind the first step, after it: a passed test replaces the failed one at the end
    `<g class="${passedTest.className}" style="${passedTest.rest}"><circle cx="${above(0).x}" cy="${above(0).y}" r="14" fill="none" stroke="#6fd39c" stroke-width="2"/><path d="M${above(0).x - 6} ${above(0).y}l4 4.5l8 -9" fill="none" stroke="#6fd39c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>`,
    `<text class="${observed.className}" style="${observed.rest}" x="${above(1).x}" y="${above(1).y + 5}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${palette.text}">${escapeXml(`${EXPRESS_CHANGE.path.replace(/^Order\./, '')} ${String(EXPRESS_CHANGE.before)} → ${String(EXPRESS_CHANGE.after)}`)}</text>`,
    `<g class="${suspects.className}" style="${suspects.rest}">${[-18, 0, 18]
      .map((offset, index) => `<circle cx="${above(2).x + offset}" cy="${above(2).y}" r="6" fill="${index === 2 ? palette.orange : palette.panelBorder}"/>`)
      .join('')}</g>`,
    `<g class="${patched.className}" style="${patched.rest}"><rect x="${above(3).x - 38}" y="${above(3).y - 14}" width="76" height="28" rx="14" fill="${palette.panel}" stroke="${palette.panelBorder}"/><text x="${above(3).x}" y="${above(3).y + 5}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${palette.codeAccent}">+ 1 dep</text></g>`,
  ];

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 860, y: 520, radius: 520, strength: 0.3 },
    horizon: { x: 860, y: 1290, radius: 720, turn: 0.6 },
    defs: `<radialGradient id="${glowId}"><stop offset="0" stop-color="${palette.orange}" stop-opacity="0.5"/><stop offset="1" stop-color="${palette.orange}" stop-opacity="0"/></radialGradient>`,
    motions,
    layers: [orbit, shop.markup, ...lines, ...totals, questionMark, ...steps, ...glyphs],
  });
}
