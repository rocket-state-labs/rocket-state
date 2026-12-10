// One row of a race table: logo, name, bar, figure, and how it stands against Rocket State.
// Sizes are the site's (`landing/bench/BenchRace.vue`), in its CSS pixels.
import { drawLogo, LOGO_WIDTH_TO_HEIGHT } from './logo.mjs';
import { fitLogo, RACE_COLORS, readLogo } from './race-look.mjs';
import { formatValue } from './race-tables.mjs';
import { escapeXml } from './svg.mjs';

export const ROW_HEIGHT = 21;
export const ROCKET_ROW_HEIGHT = 27;
export const ROW_INSET = 4;
export const COLUMN_GAP = 8;
export const LOGO_BOX = 18;
export const VALUE_WIDTH = 42;
const ROW_RADIUS = 7;
const LOGO_SIZE = 16;
const MARK_WIDTH = 20;
const PILL_HEIGHT = 16;
const PILL_PADDING = 6;

/** Two logos are dark on a clear background: on the dark page they get an edge of light. */
const LOGOS_WITH_AN_EDGE = new Set(['zustand', 'valtio']);

/** Roughly how wide a text is: enough to size a column, never to place a glyph. */
export function guessTextWidth(text, fontSize, widthPerEm) {
  return text.length * fontSize * widthPerEm;
}

export function pillWidth(word) {
  return guessTextWidth(word, 9.5, 0.62) + PILL_PADDING * 2;
}

export function rowHeight(contender) {
  return contender.isRocket ? ROCKET_ROW_HEIGHT : ROW_HEIGHT;
}

/** The logo's place in the row; `logosUsed` collects the logos the picture must carry. */
async function drawLogoCell(row, left, middle, look) {
  const { contender } = row;
  if (contender.isRocket) {
    // As on the site, the mark is a little wider than its box and hangs over both sides
    const height = MARK_WIDTH / LOGO_WIDTH_TO_HEIGHT;
    return drawLogo({
      rocketColor: look.colors.text,
      idPrefix: row.markId,
      attributes: `x="${left - (MARK_WIDTH - LOGO_BOX) / 2}" y="${(middle - height / 2).toFixed(2)}" width="${MARK_WIDTH}" height="${height.toFixed(2)}"`,
    });
  }
  if (contender.logo === undefined) {
    return '';
  }
  const logo = readLogo(contender.logo);
  const { width, height } = fitLogo(logo.ratio, LOGO_SIZE);
  look.logosUsed.set(logo.id, { ...logo, width, height });
  const hasEdge = look.colors.isDark && LOGOS_WITH_AN_EDGE.has(contender.id);
  const x = left + (LOGO_BOX - width) / 2;
  return `<use href="#${logo.id}" x="${x.toFixed(2)}" y="${(middle - height / 2).toFixed(2)}"${hasEdge ? ' filter="url(#logo-edge)"' : ''}/>`;
}

/** The bar and its track. Rocket State's is thicker, in its colour, and glows. */
function drawBar(row, left, middle, width, colors) {
  const { contender, isTiedRow, share, timing } = row;
  const trackHeight = contender.isRocket ? 8 : 6;
  const shape = `x="${left.toFixed(2)}" y="${(middle - trackHeight / 2).toFixed(2)}" height="${trackHeight}" rx="${trackHeight / 2}"`;
  const barWidth = Math.max(3, share * width).toFixed(2);
  const style = `animation-delay:${timing.start}ms;animation-duration:${timing.duration.toFixed(0)}ms`;
  if (contender.isRocket) {
    const tone = isTiedRow ? 'green' : 'orange';
    const track = isTiedRow ? RACE_COLORS.greenTrack : RACE_COLORS.orangeTrack;
    return (
      `<rect ${shape} width="${width.toFixed(2)}" fill="${track}"/>` +
      `<g class="bar" style="${style}">` +
      `<rect ${shape} width="${barWidth}" fill="url(#bar-${tone})" filter="url(#glow-${tone})"/>` +
      `<rect ${shape} width="${barWidth}" fill="url(#bar-${tone})"/></g>`
    );
  }
  const fill = isTiedRow ? colors.green : colors['text-ghost'];
  const opacity = isTiedRow ? 0.6 : 0.55;
  return (
    `<rect ${shape} width="${width.toFixed(2)}" fill="${colors['paper-tint']}"/>` +
    `<rect class="bar" style="${style}" ${shape} width="${barWidth}" fill="${fill}" fill-opacity="${opacity}"/>`
  );
}

/** The last column: Rocket State's pill, "tie" in green, or how much more the library took. */
function drawExtra(row, right, middle, colors) {
  const { contender, label, isTiedRow, timing } = row;
  if (label === '') {
    return '';
  }
  const style = `animation-delay:${timing.finish.toFixed(0)}ms`;
  if (contender.isRocket) {
    const width = pillWidth(label);
    const fill = isTiedRow ? colors.green : colors.orange;
    return (
      `<g class="pill" style="${style}"><rect x="${(right - width).toFixed(2)}" y="${middle - PILL_HEIGHT / 2}" width="${width.toFixed(2)}" height="${PILL_HEIGHT}" rx="${PILL_HEIGHT / 2}" fill="${fill}"/>` +
      `<text x="${(right - width / 2).toFixed(2)}" y="${middle}">${escapeXml(label)}</text></g>`
    );
  }
  const tie = isTiedRow ? ' tie' : '';
  return `<text class="extra${tie}" style="${style}" x="${right.toFixed(2)}" y="${middle}">${escapeXml(label)}</text>`;
}

/** Rocket State's row lights up once, as its bar stops: a light crosses it and its edge glows. */
function drawFlare(row, left, top, width, height) {
  const tone = row.isTiedRow ? 'green' : 'orange';
  const ring = row.isTiedRow ? RACE_COLORS.greenFlareRing : RACE_COLORS.orangeFlareRing;
  const style = `animation-delay:${row.timing.finish.toFixed(0)}ms`;
  const clipId = `${row.markId}-flare`;
  return (
    `<clipPath id="${clipId}"><rect x="${left}" y="${top}" width="${width}" height="${height}" rx="${ROW_RADIUS}"/></clipPath>` +
    `<g class="flare" style="${style}" clip-path="url(#${clipId})">` +
    `<rect class="sweep" style="${style}" x="${left}" y="${top}" width="${(width * 0.34).toFixed(2)}" height="${height}" fill="url(#flare-${tone})"/>` +
    `<rect x="${left + 0.75}" y="${top + 0.75}" width="${width - 1.5}" height="${height - 1.5}" rx="${ROW_RADIUS - 0.75}" fill="none" stroke="${ring}" stroke-width="1.5"/></g>`
  );
}

/** Rocket State's row is lit; in a tie it and the tied rows are green. Other rows have no ground. */
function rowBackground(row, colors) {
  if (row.contender.isRocket && row.isTiedRow) {
    return { fill: colors['green-soft'], ring: RACE_COLORS.greenRing };
  }
  if (row.contender.isRocket) {
    return { fill: colors['orange-soft'], ring: RACE_COLORS.orangeRing };
  }
  if (row.isTiedRow) {
    return { fill: colors['green-faint'], ring: undefined };
  }
  return undefined;
}

/**
 * A row, its top left corner at `frame.left`, `frame.top`. `row` holds the contender, its share
 * of the longest bar, its last column's label, whether it is green, and its race timing.
 */
export async function drawRow(row, frame, look) {
  const { contender } = row;
  const { left, top, width, columns } = frame;
  const { colors } = look;
  const height = rowHeight(contender);
  const middle = top + height / 2;
  const background = rowBackground(row, colors);
  let markup = `<g${contender.isRocket ? ' class="ours"' : ''}>`;
  if (background !== undefined) {
    markup += `<rect x="${left}" y="${top}" width="${width}" height="${height}" rx="${ROW_RADIUS}" fill="${background.fill}"/>`;
  }
  if (background?.ring !== undefined) {
    markup += `<rect x="${left + 0.5}" y="${top + 0.5}" width="${width - 1}" height="${height - 1}" rx="${ROW_RADIUS - 0.5}" fill="none" stroke="${background.ring}"/>`;
  }
  const logoLeft = left + ROW_INSET;
  const nameLeft = logoLeft + LOGO_BOX + COLUMN_GAP;
  const trackLeft = nameLeft + columns.nameWidth + COLUMN_GAP;
  const valueRight = trackLeft + columns.trackWidth + COLUMN_GAP + VALUE_WIDTH;
  const extraRight = valueRight + COLUMN_GAP + columns.extraWidth;
  markup += await drawLogoCell(row, logoLeft, middle, look);
  markup += `<text class="name" x="${nameLeft}" y="${middle}">${escapeXml(contender.name)}</text>`;
  markup += drawBar(row, trackLeft, middle, columns.trackWidth, colors);
  markup += `<text class="value" x="${valueRight.toFixed(2)}" y="${middle}">${formatValue(contender.value)}</text>`;
  markup += drawExtra(row, extraRight, middle, colors);
  if (contender.isRocket) {
    markup += drawFlare(row, left, top, width, height);
  }
  return `${markup}</g>`;
}
