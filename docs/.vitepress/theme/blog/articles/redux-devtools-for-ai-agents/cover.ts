import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { BUG_WAIT, isHeartbeat, LISTS } from './story.ts';

/**
 * The cover of "What Redux DevTools Would Look Like If It Were Designed for AI Agents": one
 * store, two readers. The `Shop` store in the middle; at the left, a list made for a person,
 * filling with every action as it happens, the heartbeats grey and the cart's actions orange; at
 * the right, a terminal where a program asks for what is not a heartbeat and gets two events.
 * In about six seconds: the list fills; a cursor flag is planted at its top; the call is typed;
 * the two cards arrive, and the last, the total taken down a second time, turns orange. At rest:
 * the full list, the call, and the two cards, the last one orange.
 */
const PREFIX = 'reduxagent';
const palette = NIGHT_PALETTE;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };

  // The list for a person: every action after the cursor, a row each, filling in time order
  const list = { x: 40, y: 64, width: 380, height: 500 };
  const rowTop = list.y + 84;
  const rowStep = (list.height - 112) / LISTS.all.length;
  // A cart row's name sits beside it, pushed down so that two names never touch
  let lastNameY = 0;
  const rows = LISTS.all.map((event, index) => {
    const isCart = !isHeartbeat(event);
    const at = 0.3 + (index / LISTS.all.length) * 2.6;
    const motion = move(`row-${index}`, [[at, 'opacity:0'], [at + 0.15, 'opacity:1']]);
    const y = rowTop + index * rowStep;
    const bar = `<rect x="${list.x + 22}" y="${y}" width="150" height="${rowStep - 4}" rx="2.5" fill="${isCart ? palette.orange : palette.panelBorder}"/>`;
    const nameY = Math.max(y + rowStep - 4, lastNameY + 17);
    if (isCart) lastNameY = nameY;
    const name = isCart
      ? `<path d="M${list.x + 176} ${y + (rowStep - 4) / 2}L${list.x + 184} ${nameY - 4}" stroke="${palette.orange}" stroke-width="1.2"/><text x="${list.x + 190}" y="${nameY}" font-family="${MONO}" font-size="13" fill="${palette.orangeLight}">${escapeXml(event.action?.type ?? '')}</text>`
      : '';
    return `<g class="${motion.className}" style="${motion.rest}">${bar}${name}</g>`;
  });
  const flag = move('flag', [[3.1, 'opacity:0'], [3.4, 'opacity:1']]);

  // The store both read
  const planet = { x: 560, y: 330 };
  const pulse = move('planet', [[0.3, 'opacity:0.2'], [1.6, 'opacity:0.7'], [2.9, 'opacity:0.2']]);

  // The program's call, and the two events it returned
  const box = { x: 700, y: 120, width: 460, height: 380 };
  const call = move('call', [[3.6, 'clip-path:inset(0 100% 0 0)'], [4.3, 'clip-path:inset(0 0% 0 0)']]);
  const cards = BUG_WAIT.events.map((event, index) => {
    const motion = move(`card-${index}`, [[4.5 + index * 0.45, 'opacity:0'], [4.8 + index * 0.45, 'opacity:1']]);
    const total = event.changes?.find((change) => change.path.endsWith('.total'));
    const y = box.y + 150 + index * 96;
    const isLast = index === BUG_WAIT.events.length - 1;
    const lit = isLast ? move('last', [[5.5, 'opacity:0'], [5.9, 'opacity:1']]) : undefined;
    const card = (stroke: string, fill: string, text: string) =>
      `<rect x="${box.x + 22}" y="${y}" width="${box.width - 44}" height="78" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/><text x="${box.x + 42}" y="${y + 30}" font-family="${MONO}" font-size="16" fill="${text}">${escapeXml(event.action?.type ?? '')}</text><text x="${box.x + 42}" y="${y + 58}" font-family="${MONO}" font-size="17" font-weight="700" fill="${text}">${escapeXml(`total ${String(total?.before)} → ${String(total?.after)}`)}</text>`;
    const plain = card(palette.panelBorder, palette.panelBar, palette.text);
    const orange = lit === undefined ? '' : `<g class="${lit.className}" style="${lit.rest}">${card(palette.orange, '#3a2412', palette.orangeLight)}</g>`;
    return `<g class="${motion.className}" style="${motion.rest}">${plain}${orange}</g>`;
  });

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 560, y: 560, radius: 520, strength: 0.32 },
    motions,
    layers: [
      terminalWindow(palette, list, 'a list for a person', []),
      ...rows,
      `<g class="${flag.className}" style="${flag.rest}"><line x1="${list.x + 14}" x2="${list.x + 14}" y1="${rowTop - 6}" y2="${rowTop - 30}" stroke="${palette.text}" stroke-width="2"/><path d="M${list.x + 14} ${rowTop - 30}l16 5l-16 5z" fill="${palette.orange}"/><text x="${list.x + 36}" y="${rowTop - 18}" font-family="${MONO}" font-size="13" fill="${palette.textMuted}">cursor</text></g>`,
      `<circle class="${pulse.className}" style="${pulse.rest}" cx="${planet.x}" cy="${planet.y}" r="92" fill="${palette.orange}" fill-opacity="0.25"/>`,
      `<circle cx="${planet.x}" cy="${planet.y}" r="62" fill="${palette.panel}" stroke="${palette.orange}" stroke-width="2"/>`,
      `<text x="${planet.x}" y="${planet.y + 9}" text-anchor="middle" font-family="${SANS}" font-size="26" font-weight="700" fill="${palette.text}">Shop</text>`,
      `<path d="M${planet.x - 74} ${planet.y} h-70" stroke="${palette.textFaint}" stroke-width="1.4" stroke-dasharray="3 6"/>`,
      `<path d="M${planet.x + 74} ${planet.y} h56" stroke="${palette.textFaint}" stroke-width="1.4" stroke-dasharray="3 6"/>`,
      terminalWindow(palette, box, 'rocket-state mcp', []),
      `<text class="${call.className}" style="${call.rest}" x="${box.x + 22}" y="${box.y + 70}" font-family="${MONO}" font-size="16" fill="${palette.text}">$ wait_for_event</text>`,
      `<text class="${call.className}" style="${call.rest}" x="${box.x + 22}" y="${box.y + 100}" font-family="${MONO}" font-size="15" fill="${palette.codeAccent}">  except: { action: "heartbeat" }</text>`,
      ...cards,
    ],
  });
}
