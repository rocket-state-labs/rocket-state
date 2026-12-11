// The app's window of the README's agent picture (build-readme-agent.mjs): a browser on
// localhost with the little shop the agent drives, the strip that says who is in control,
// the agent's pointer and Redux DevTools docked at the side, drawn after the home page's
// (docs/.vitepress/theme/landing/scene/AppBrowser.vue). What changes in it comes from the
// recorded scene; the shop's own words and its price are copied from that file.
import { escapeXml, MONO, SANS } from './svg.mjs';
import { drawBurst } from './readme-agent-console.mjs';
import { sansWidth, shownBetween } from './readme-agent-motion.mjs';

const BAR_HEIGHT = 40;
const CONTROL_HEIGHT = 28;
const DEVTOOLS_WIDTH = 204;
const DEVTOOLS_HEAD = 28;
const DEVTOOLS_ROW = 33;

/** From AppBrowser.vue: the one product, its price, and the shop's name. */
const SHOP_NAME = 'Orbit Supply';
const PRODUCT = 'Fuel cell';
const PRICE = '$40.00';
const NO_TOTAL = '$0.00';
const ADDRESS = 'localhost:8080';

const RED = '#d8392b';
const GREEN = '#2f9e62';

/** The pointer's name tag needs about this much room to its right before the page cuts it off. */
const NAME_TAG_ROOM = 84;

/**
 * Where the pointer goes for each target, worked out from the layout below as AppBrowser.vue
 * works it out, and whether its name tag has to hang to its left there.
 */
function placePointer(target, page, addButton) {
  const place = (x, y) => ({ x, y, isLabelOnLeft: x > page.x + page.width - NAME_TAG_ROOM });
  if (target === 'add') {
    // Low and to the right of the middle, so the pointer does not cover the words it clicks
    return place(addButton.x + addButton.width * 0.72, addButton.y + addButton.height * 0.68);
  }
  if (target === 'rest') {
    // The clear middle of the page, between the product and the cart
    return place(page.x + page.width * 0.42, page.y + page.height * 0.57);
  }
  throw new Error(`The picture has no place for the pointer target "${target}"`);
}

/** The value a field of the app holds after every patch up to `time`. */
function appStateAt(scene, time) {
  return scene.patches
    .filter((patch) => patch.at <= time)
    .reduce((state, patch) => ({ ...state, ...patch.patch }), { ...scene.initialApp });
}

/** The first moment a field of the app takes a value, or undefined if it never does. */
function whenApp(scene, key, value) {
  return scene.patches.find((patch) => patch.patch[key] === value)?.at;
}

function drawCartBadge({ motion, scene, palette, x, y }) {
  const pillWidth = 58;
  const middle = y + 13;
  const badgeX = x + pillWidth - 16;
  const staleAt = whenApp(scene, 'badgeStatus', 'stale');
  const fixedAt = whenApp(scene, 'badgeStatus', 'fixed');
  const cartIcon =
    `<path d="M${x + 9} ${middle - 6}h3l2.4 9.5h8.8l1.9-6.8H${x + 13.6}" fill="none" stroke="${palette['b-ink']}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="${x + 15.6}" cy="${middle + 6.6}" r="1.2" fill="${palette['b-ink']}"/><circle cx="${x + 22.4}" cy="${middle + 6.6}" r="1.2" fill="${palette['b-ink']}"/>`;
  const variant = (attributes, { border, ring, fill, ink, count, isBumped }) => {
    const bump = isBumped
      ? motion.track(
          [
            { at: 0, scale: 1 },
            { at: fixedAt, scale: 0.4 },
            { at: fixedAt + 0.02, scale: 1.25, over: 0.24 },
            { at: fixedAt + 0.26, scale: 1, over: 0.16 },
          ],
          { isScaledFromCentre: true },
        )
      : '';
    return (
      `<g${attributes}>` +
      (ring === undefined ? '' : `<rect x="${x - 3}" y="${y - 3}" width="${pillWidth + 6}" height="32" rx="16" fill="${ring}"/>`) +
      `<rect x="${x}" y="${y}" width="${pillWidth}" height="26" rx="13" fill="${palette['b-page']}" stroke="${border}"/>` +
      `<g${bump}><circle cx="${badgeX}" cy="${middle}" r="9.5" fill="${fill}"/>` +
      `<text x="${badgeX}" y="${middle + 4}" text-anchor="middle" font-family="${MONO}" font-size="11.5" font-weight="600" fill="${ink}">${count}</text></g></g>`
    );
  };
  const staleTag = motion.track(
    [
      { at: 0, opacity: 0, scale: 0.5 },
      { at: staleAt, opacity: 1, scale: 1, over: 0.35, ease: 'cubic-bezier(0.2,0.9,0.25,1.4)' },
      { at: fixedAt, opacity: 0, scale: 1, over: 0.25 },
    ],
    { isScaledFromCentre: true },
  );
  return (
    variant(shownBetween(motion.track, 0, staleAt, { over: 0, still: { opacity: 0 } }), {
      border: palette['b-line'],
      fill: palette['b-ink'],
      ink: palette['b-page'],
      count: scene.initialApp.badgeCount,
    }) +
    variant(shownBetween(motion.track, staleAt, fixedAt, { over: 0.3 }), {
      border: RED,
      ring: 'rgba(216,57,43,0.16)',
      fill: RED,
      ink: '#ffffff',
      count: appStateAt(scene, staleAt).badgeCount,
    }) +
    variant(shownBetween(motion.track, fixedAt, undefined, { over: 0.3 }), {
      border: GREEN,
      ring: 'rgba(47,158,98,0.16)',
      fill: GREEN,
      ink: '#ffffff',
      count: appStateAt(scene, fixedAt).badgeCount,
      isBumped: true,
    }) +
    `<g${staleTag}><rect x="${x - 52}" y="${middle - 9}" width="46" height="18" rx="5" fill="${RED}"/>` +
    `<text x="${x - 29}" y="${middle + 3.5}" text-anchor="middle" font-family="${MONO}" font-size="10" letter-spacing="0.5" fill="#ffffff">STALE</text></g>` +
    cartIcon
  );
}

function drawShop({ motion, scene, palette, page, addButton }) {
  const left = page.x + 16;
  const right = page.x + page.width - 16;
  const top = page.y;
  const bottom = page.y + page.height;
  const cartAt = whenApp(scene, 'hasCartLine', true);
  const pressedAt = whenApp(scene, 'pressedTarget', 'add');
  const releasedAt = scene.patches.find((patch) => patch.at > pressedAt && patch.patch.pressedTarget === '')?.at;
  const pressed = motion.track(
    [
      { at: 0, scale: 1 },
      { at: pressedAt, scale: 0.93, over: 0.1 },
      { at: releasedAt, scale: 1, over: 0.12 },
    ],
    { isScaledFromCentre: true },
  );
  const orbit = `<circle cx="${left + 8}" cy="${top + 26}" r="3.6" fill="none" stroke="${palette['b-ink']}" stroke-width="1.4"/><ellipse cx="${left + 8}" cy="${top + 26}" rx="7.5" ry="2.8" transform="rotate(-24 ${left + 8} ${top + 26})" fill="none" stroke="${palette['b-ink']}" stroke-width="1.4"/>`;
  const card = { x: left, y: top + 62, width: right - left, height: 60 };
  const thumb = `<rect x="${card.x + 10}" y="${card.y + 10}" width="40" height="40" rx="8" fill="${palette.orangeSoft}"/>` +
    `<g transform="translate(${card.x + 18} ${card.y + 18}) scale(1)" fill="none" stroke="${palette.orange}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="5" width="10" height="15" rx="2.4"/><path d="M10 3.2h4M12.8 9l-2.4 3.6h3.2L11.2 16"/></g>`;

  return (
    orbit +
    `<text x="${left + 22}" y="${top + 31}" font-family="${SANS}" font-size="14.5" font-weight="600" fill="${palette['b-ink']}">${SHOP_NAME}</text>` +
    drawCartBadge({ motion, scene, palette, x: right - 58, y: top + 13 }) +
    `<line x1="${left}" y1="${top + 49.5}" x2="${right}" y2="${top + 49.5}" stroke="${palette['b-line']}"/>` +
    `<rect x="${card.x + 0.5}" y="${card.y + 0.5}" width="${card.width - 1}" height="${card.height - 1}" rx="10" fill="none" stroke="${palette['b-line']}"/>` +
    thumb +
    `<text x="${card.x + 62}" y="${card.y + 27}" font-family="${SANS}" font-size="14" font-weight="600" fill="${palette['b-ink']}">${PRODUCT}</text>` +
    `<text x="${card.x + 62}" y="${card.y + 45}" font-family="${MONO}" font-size="12" fill="${palette['b-muted']}">${PRICE}</text>` +
    `<g${pressed}><rect x="${addButton.x}" y="${addButton.y}" width="${addButton.width}" height="${addButton.height}" rx="8" fill="${palette['b-ink']}"/>` +
    `<text x="${addButton.x + addButton.width / 2}" y="${addButton.y + 20}" text-anchor="middle" font-family="${SANS}" font-size="12.5" font-weight="600" fill="${palette['b-page']}">Add to cart</text></g>` +
    `<text${shownBetween(motion.track, 0, cartAt, { over: 0, still: { opacity: 0 } })} x="${left}" y="${bottom - 56}" font-family="${SANS}" font-size="13.5" fill="${palette['b-faint']}">Your cart is empty</text>` +
    `<g${shownBetween(motion.track, cartAt, undefined, { over: 0.3, rise: 6 })}>` +
    `<text x="${left}" y="${bottom - 56}" font-family="${SANS}" font-size="13.5" fill="${palette['b-ink']}">${PRODUCT} <tspan fill="${palette['b-faint']}">× 1</tspan></text>` +
    `<text x="${right}" y="${bottom - 56}" text-anchor="end" font-family="${MONO}" font-size="12.5" fill="${palette['b-ink']}">${PRICE}</text></g>` +
    `<line x1="${left}" y1="${bottom - 42.5}" x2="${right}" y2="${bottom - 42.5}" stroke="${palette['b-line']}"/>` +
    `<text x="${left}" y="${bottom - 18}" font-family="${SANS}" font-size="14" font-weight="600" fill="${palette['b-ink']}">Total</text>` +
    `<text${shownBetween(motion.track, 0, cartAt, { over: 0, still: { opacity: 0 } })} x="${right}" y="${bottom - 18}" text-anchor="end" font-family="${MONO}" font-size="14" font-weight="600" fill="${palette['b-ink']}">${NO_TOTAL}</text>` +
    `<text${shownBetween(motion.track, cartAt, undefined, { over: 0.45, rise: -5 })} x="${right}" y="${bottom - 18}" text-anchor="end" font-family="${MONO}" font-size="14" font-weight="600" fill="${palette['b-ink']}">${PRICE}</text>`
  );
}

function drawPointer({ motion, scene, palette, page, addButton }) {
  const places = scene.pointer.map((move) => ({ at: move.at, ...placePointer(move.target, page, addButton) }));
  const rest = placePointer('rest', page, addButton);
  const moving = motion.track([
    { at: 0, x: rest.x, y: rest.y },
    ...places.map((place) => ({ at: place.at, x: place.x, y: place.y, over: 0.78, ease: 'cubic-bezier(0.3,0.1,0.2,1)' })),
  ]);
  // The tag changes sides half way along a move that needs it to
  const tagOnLeft = motion.track([
    { at: 0, opacity: rest.isLabelOnLeft ? 1 : 0 },
    ...places.map((place) => ({ at: place.at + 0.3, opacity: place.isLabelOnLeft ? 1 : 0, over: 0.2 })),
  ]);
  const tagOnRight = motion.track([
    { at: 0, opacity: rest.isLabelOnLeft ? 0 : 1 },
    ...places.map((place) => ({ at: place.at + 0.3, opacity: place.isLabelOnLeft ? 0 : 1, over: 0.2 })),
  ]);
  const rings = scene.clicks
    .map((at) => {
      const ring = motion.track(
        [
          { at: 0, opacity: 0, scale: 0.25 },
          { at, opacity: 1, scale: 0.25 },
          { at: at + 0.01, opacity: 0, scale: 1.25, over: 0.55, ease: 'ease-out' },
        ],
        { isScaledFromCentre: true },
      );
      return `<circle${ring} cx="0" cy="0" r="14" fill="none" stroke="${palette.control}" stroke-width="2"/>`;
    })
    .join('');
  const nameWidth = sansWidth(scene.assistantName, 11.5, 600) + 16;
  // Below the tip, square at the corner nearest it
  const nameTag = (attributes, isOnLeft) => {
    const left = isOnLeft ? 14 - nameWidth : 13;
    const squareX = isOnLeft ? left + nameWidth - 8 : left;
    return (
      `<g${attributes}><rect x="${left}" y="16" width="${nameWidth}" height="19" rx="9.5" fill="${palette.control}"/>` +
      `<rect x="${squareX}" y="16" width="8" height="8" fill="${palette.control}"/>` +
    `<text x="${left + nameWidth / 2}" y="29.5" text-anchor="middle" font-family="${SANS}" font-size="11.5" font-weight="600" fill="#ffffff">${escapeXml(scene.assistantName)}</text></g>`
    );
  };
  return (
    `<g${moving}>${rings}` +
    `<path d="M0 0 14.5 8.6 7.8 10.2 4.6 16.7Z" fill="${palette.control}" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" filter="url(#pointer-shadow)"/>` +
    nameTag(tagOnRight, false) +
    nameTag(tagOnLeft, true) +
    `</g>`
  );
}

function drawDevtools({ motion, scene, palette, box, loopFade }) {
  const { x, y, width, height } = box;
  // As on the home page, the panel keeps the newest lines: the earlier ones that fit beside the session's
  const room = Math.floor((height - DEVTOOLS_HEAD) / DEVTOOLS_ROW) - scene.reports.length;
  const actions = [
    ...scene.initialActions.slice(-Math.max(0, room)).map((action) => ({ ...action, at: 0 })),
    ...scene.reports.map((report) => ({ ...report.action, at: report.at })),
  ];
  const counts = actions
    .map((action, index) => {
      const next = actions[index + 1];
      if (action.at === 0 && next !== undefined && next.at === 0) {
        return '';
      }
      const shown = shownBetween(motion.track, action.at, next?.at, { over: 0 });
      return `<text${shown} x="${x + width - 16}" y="${y + 18.5}" text-anchor="middle" font-family="${MONO}" font-size="11" fill="${palette['panel-text']}">${index + 1}</text>`;
    })
    .join('');
  const rows = actions
    .map((action, index) => {
      const top = y + DEVTOOLS_HEAD + index * DEVTOOLS_ROW;
      const isNew = !action.isEarlier;
      const arrival = isNew ? motion.track([{ at: 0, opacity: 0, x: 10 }, { at: action.at, opacity: 1, x: 0, over: 0.3 }]) : '';
      const flash = isNew
        ? `<rect${motion.track([{ at: 0, opacity: 0 }, { at: action.at, opacity: 1 }, { at: action.at + 0.02, opacity: 0, over: 1.6, ease: 'ease-out' }], { still: { opacity: 0 } })} x="${x}" y="${top}" width="${width}" height="${DEVTOOLS_ROW}" fill="rgba(246,130,31,0.34)"/>` +
          `<rect x="${x}" y="${top}" width="2" height="${DEVTOOLS_ROW}" fill="${palette.orange}"/>`
        : '';
      return (
        `<g${arrival}>${flash}` +
        `<text x="${x + 12}" y="${top + 15}" font-family="${MONO}" font-size="12" fill="${isNew ? palette['panel-bright'] : palette['panel-text']}"${isNew ? '' : ' opacity="0.8"'}>${escapeXml(action.type)}</text>` +
        `<text x="${x + 12}" y="${top + 28}" font-family="${MONO}" font-size="10.5" fill="${palette['panel-label']}">${escapeXml(action.note)}</text>` +
        `<line x1="${x}" y1="${top + DEVTOOLS_ROW - 0.5}" x2="${x + width}" y2="${top + DEVTOOLS_ROW - 0.5}" stroke="${palette['panel-border']}"/></g>`
      );
    })
    .join('');
  if (DEVTOOLS_HEAD + actions.length * DEVTOOLS_ROW > height) {
    throw new Error('The DevTools list of this scenario does not fit its panel');
  }
  return (
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${palette.panel}"/>` +
    `<line x1="${x + 0.5}" y1="${y}" x2="${x + 0.5}" y2="${y + height}" stroke="${palette['panel-border']}"/>` +
    `<text x="${x + 12}" y="${y + 18}" font-family="${MONO}" font-size="10.5" letter-spacing="0.6" fill="${palette['panel-label']}">${escapeXml(scene.panelTitle.toUpperCase())}</text>` +
    `<line x1="${x}" y1="${y + DEVTOOLS_HEAD - 0.5}" x2="${x + width}" y2="${y + DEVTOOLS_HEAD - 0.5}" stroke="${palette['panel-border']}"/>` +
    `<g${loopFade}><rect x="${x + width - 27}" y="${y + 6}" width="22" height="17" rx="4" fill="${palette['panel-soft']}"/>${counts}${rows}</g>`
  );
}

/** The whole browser window in `box`. `loopFade` fades what the session changed as the loop ends. */
export function drawBrowser({ motion, scene, palette, box, loopFade }) {
  const { x, y, width, height } = box;
  const splitY = y + BAR_HEIGHT + CONTROL_HEIGHT;
  const page = { x, y: splitY, width: width - DEVTOOLS_WIDTH, height: y + height - splitY };
  const buttonWidth = sansWidth('Add to cart', 12.5, 600) + 26;
  const addButton = { x: page.x + page.width - 26 - buttonWidth, y: splitY + 77, width: buttonWidth, height: 30 };
  const reloads = scene.reloads.map((at) => [
    { at, opacity: 0.25 },
    { at: at + 0.02, opacity: 1, over: 0.5, ease: 'ease' },
  ]);
  const reloaded = motion.track([{ at: 0, opacity: 1 }, ...reloads.flat()]);
  const glow = `<rect class="breathe" x="${page.x + 1}" y="${page.y + 0.5}" width="${page.width - 1.5}" height="${page.height - 2}" rx="1" fill="none" stroke="${palette.control}" stroke-width="1.6"/>`;
  const navIcon = (path, offset) =>
    `<path transform="translate(${x + 72 + offset} ${y + 14})" d="${path}" fill="none" stroke="${palette['b-faint']}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`;

  return (
    `<clipPath id="browser-clip"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="14"/></clipPath>` +
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="14" fill="${palette['b-page']}" filter="url(#window-shadow)"/>` +
    `<g clip-path="url(#browser-clip)">` +
    `<rect x="${x}" y="${y}" width="${width}" height="${BAR_HEIGHT}" fill="${palette['b-chrome']}"/>` +
    `<line x1="${x}" y1="${y + BAR_HEIGHT - 0.5}" x2="${x + width}" y2="${y + BAR_HEIGHT - 0.5}" stroke="${palette['b-chrome-line']}"/>` +
    [0, 1, 2].map((index) => `<circle cx="${x + 19 + index * 15}" cy="${y + 20}" r="4.5" fill="${palette['b-chrome-line']}"/>`).join('') +
    navIcon('M7.4 2.6 4 6l3.4 3.4', 0) +
    navIcon('M4.6 2.6 8 6 4.6 9.4', 16) +
    navIcon('M9.6 6a3.6 3.6 0 1 1-1.2-2.7M9.7 2.2v2.2H7.5', 32) +
    `<rect x="${x + 128}" y="${y + 8}" width="${width - 128 - 52}" height="24" rx="12" fill="${palette['b-page']}" stroke="${palette['b-chrome-line']}"/>` +
    `<circle cx="${x + 145}" cy="${y + 20}" r="4.8" fill="none" stroke="${palette['b-faint']}" stroke-width="1.2"/>` +
    `<text x="${x + 158}" y="${y + 24}" font-family="${MONO}" font-size="12" fill="${palette['b-muted']}">${ADDRESS}</text>` +
    `<rect x="${x + width - 40}" y="${y + 9}" width="24" height="22" rx="6" fill="${palette['b-page']}"/>` +
    `<rect x="${x + width - 34}" y="${y + 14}" width="12" height="11" rx="2" fill="none" stroke="${palette['b-ink']}" stroke-width="1.3"/><line x1="${x + width - 25.5}" y1="${y + 14}" x2="${x + width - 25.5}" y2="${y + 25}" stroke="${palette['b-ink']}" stroke-width="1.3"/>` +
    `<rect x="${x}" y="${y + BAR_HEIGHT}" width="${width}" height="${CONTROL_HEIGHT}" fill="${palette['b-control-soft']}"/>` +
    `<line x1="${x}" y1="${splitY - 0.5}" x2="${x + width}" y2="${splitY - 0.5}" stroke="${palette['b-chrome-line']}"/>` +
    drawBurst(x + 22, y + BAR_HEIGHT + 14, 14) +
    `<text x="${x + 35}" y="${y + BAR_HEIGHT + 18.5}" font-family="${SANS}" font-size="12.5" font-weight="500" fill="${palette['b-control-ink']}">${escapeXml(scene.assistantName)} is controlling this tab</text>` +
    `<circle class="live" cx="${x + width - 52}" cy="${y + BAR_HEIGHT + 14}" r="3.2" fill="${palette.control}"/>` +
    `<text x="${x + width - 16}" y="${y + BAR_HEIGHT + 18}" text-anchor="end" font-family="${MONO}" font-size="10.5" letter-spacing="0.8" fill="${palette['b-control-ink']}">LIVE</text>` +
    `<g${loopFade}><g${reloaded}>${drawShop({ motion, scene, palette, page, addButton })}</g></g>` +
    glow +
    drawPointer({ motion, scene, palette, page, addButton }) +
    drawDevtools({ motion, scene, palette, box: { x: page.x + page.width, y: splitY, width: DEVTOOLS_WIDTH, height: page.height }, loopFade }) +
    `</g>` +
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="${width - 1}" height="${height - 1}" rx="13.5" fill="none" stroke="${palette['b-chrome-line']}"/>`
  );
}
