// Draws race tables as SVG, in the look of the site's `landing/bench/BenchRace.vue`: a card per
// test, Rocket State's row in orange with its pill, tied rows in green, every other row with its
// logo, a small bar, its figure and how much more it took. Every size is the site's, in its CSS
// pixels; the whole picture is drawn `SCALE` times larger, because GitHub shows it in a column
// about as wide as the picture, and its text must read like the page around it.
//
// GitHub shows an SVG through an <img>: no script runs, nothing outside the file is loaded, and
// only system fonts are there. So the logos are inside the file, and the race is a CSS
// animation that grows each bar once. With less motion asked for, or where nothing animates,
// the picture is the finished table.
import { drawDefinitions, drawStyle } from './race-look.mjs';
import {
  COLUMN_GAP,
  drawRow,
  guessTextWidth,
  LOGO_BOX,
  pillWidth,
  ROW_INSET,
  rowHeight,
  VALUE_WIDTH,
} from './race-row.mjs';
import { extraLabel, unitCaption } from './race-tables.mjs';
import { escapeXml, svgDocument } from './svg.mjs';

/** Site pixels to picture pixels. */
const SCALE = 1.15;

const CARD_PADDING = { top: 12, side: 12, bottom: 10 };
const CARD_RADIUS = 14;
const TITLE_LINE = 15.5 * 1.25;
const HEAD_GAP = 9;
const HEAD_SPACE = 10;
const ROCKET_ROW_MARGIN = 3;
const ROW_GAP = 1;
const EXTRA_WIDTH = 54;
/** The name column of a card that shares its row, and of one alone (docs.css: `--rs-race-name`). */
const NAME_WIDTH = 96;
const NAME_WIDTH_ALONE = 132;
const CARD_GAP = 14;
const SHEET_MARGIN = { side: 8, top: 4, bottom: 22 };

// The race, from BenchRace.vue: the longest bar takes this long, and the tables go in turn
const RACE_MILLISECONDS = 1500;
const TURN_MILLISECONDS = 120;
/** A moment before the race, so that it is seen to start. */
const FIRST_DELAY_MILLISECONDS = 250;

/** A card's inner width, between its rows' insets. */
function innerWidth(cardWidth) {
  return cardWidth - 2 - CARD_PADDING.side * 2 - ROW_INSET * 2;
}

/**
 * The title in lines. On the site a title that does not fit beside its unit wraps; text cannot
 * be measured here, so the guess is generous and a title wraps a little early rather than late.
 */
function titleLines(table, cardWidth) {
  const room = innerWidth(cardWidth) - guessTextWidth(unitCaption(table), 10.5, 0.62) - HEAD_SPACE;
  const lines = [];
  for (const word of table.title.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && guessTextWidth(`${last} ${word}`, 15.5, 0.52) <= room) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  if (lines.length !== 2) {
    return lines;
  }
  // Two lines of about one length read better than a long line and a word left over
  const words = table.title.split(' ');
  const splits = words
    .slice(1)
    .map((_, index) => [words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')]);
  const widest = (pair) => Math.max(...pair.map((line) => guessTextWidth(line, 15.5, 0.52)));
  const fitting = splits.filter((pair) => widest(pair) <= room);
  return fitting.reduce((best, pair) => (widest(pair) < widest(best) ? pair : best), lines);
}

/** The widths of a card's columns; the name and last columns widen for longer words. */
function measureColumns(table, cardWidth, isAlone) {
  const names = table.contenders.map((contender) =>
    guessTextWidth(contender.name, 12.5, contender.isRocket ? 0.58 : 0.54),
  );
  const nameWidth = Math.max(isAlone ? NAME_WIDTH_ALONE : NAME_WIDTH, ...names);
  const extras = table.contenders.map((contender) => {
    const label = extraLabel(table, contender);
    return contender.isRocket ? pillWidth(label) : guessTextWidth(label, 10.5, 0.62);
  });
  const extraWidth = Math.max(EXTRA_WIDTH, ...extras);
  const fixed = LOGO_BOX + nameWidth + VALUE_WIDTH + extraWidth + COLUMN_GAP * 4;
  return { nameWidth, extraWidth, trackWidth: innerWidth(cardWidth) - fixed };
}

/** The height of a card, from border to border, with a head of `headLines` title lines. */
function cardHeight(table, headLines) {
  const rows = table.contenders.reduce(
    (total, contender) =>
      total + rowHeight(contender) + (contender.isRocket ? ROCKET_ROW_MARGIN : 0),
    ROW_GAP * (table.contenders.length - 1),
  );
  return 2 + CARD_PADDING.top + headLines * TITLE_LINE + HEAD_GAP + rows + CARD_PADDING.bottom;
}

/** When a row's race runs: its bar stops at its own length, at one speed for all. */
function raceTiming(share, turn) {
  const start = FIRST_DELAY_MILLISECONDS + turn * TURN_MILLISECONDS;
  const duration = RACE_MILLISECONDS * share;
  return { start, duration, finish: start + duration };
}

/**
 * One table as a card. `card` places it (`x`, `y`, `width`), says whether it is alone on its
 * row, its turn in the race and how many title lines its row of cards gives every head.
 */
async function drawCard(table, card, look) {
  const { x, y, width, headLines } = card;
  const { colors } = look;
  const height = cardHeight(table, headLines);
  const columns = measureColumns(table, width, card.isAlone);
  const contentLeft = x + 1 + CARD_PADDING.side;
  const contentRight = x + width - 1 - CARD_PADDING.side;
  const firstLine = y + 1 + CARD_PADDING.top + TITLE_LINE / 2;
  const title = titleLines(table, width)
    .map(
      (line, index) =>
        `<text class="title" x="${contentLeft + ROW_INSET}" y="${(firstLine + index * TITLE_LINE).toFixed(2)}">${escapeXml(line)}</text>`,
    )
    .join('');
  let markup =
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${CARD_RADIUS}" fill="${colors.paper}" filter="url(#card-shadow)"/>` +
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="${width - 1}" height="${height - 1}" rx="${CARD_RADIUS - 0.5}" fill="${colors.paper}" stroke="${colors.border}"/>` +
    title +
    `<text class="unit" text-anchor="end" x="${contentRight - ROW_INSET}" y="${firstLine.toFixed(2)}">${escapeXml(unitCaption(table))}</text>`;
  let top = y + 1 + CARD_PADDING.top + headLines * TITLE_LINE + HEAD_GAP;
  for (const contender of table.contenders) {
    const share = contender.value / table.longest;
    const row = {
      contender,
      share,
      label: extraLabel(table, contender),
      // In a table with a tie, Rocket State's row is one of the tied rows
      isTiedRow: contender.isTied || (contender.isRocket && table.hasTie),
      timing: raceTiming(share, card.turn),
      markId: `${table.id}-mark`,
    };
    const frame = { left: contentLeft, top, width: contentRight - contentLeft, columns };
    markup += await drawRow(row, frame, look);
    top += rowHeight(contender) + ROW_GAP + (contender.isRocket ? ROCKET_ROW_MARGIN : 0);
  }
  return markup;
}

/**
 * A picture of race tables, `columns` to a row, `width` picture pixels wide, in `colors` (from
 * `readColors`). A last row with fewer cards is centred. `undefined` when there is no table.
 */
export async function drawRaceSheet({ tables, columns, width, title, colors }) {
  if (tables.length === 0) {
    return undefined;
  }
  const sheetWidth = width / SCALE;
  const cardWidth = (sheetWidth - SHEET_MARGIN.side * 2 - CARD_GAP * (columns - 1)) / columns;
  const look = { colors, logosUsed: new Map() };
  let markup = '';
  let top = SHEET_MARGIN.top;
  for (let first = 0; first < tables.length; first += columns) {
    const rowOfCards = tables.slice(first, first + columns);
    // Every head of a row of cards is as tall as the tallest, so that their rows line up
    const headLines = Math.max(...rowOfCards.map((table) => titleLines(table, cardWidth).length));
    const rowWidth = rowOfCards.length * cardWidth + (rowOfCards.length - 1) * CARD_GAP;
    const rowLeft = (sheetWidth - rowWidth) / 2;
    for (const [index, table] of rowOfCards.entries()) {
      const card = {
        x: rowLeft + index * (cardWidth + CARD_GAP),
        y: top,
        width: cardWidth,
        isAlone: columns === 1,
        turn: first + index,
        headLines,
      };
      markup += await drawCard(table, card, look);
    }
    top += Math.max(...rowOfCards.map((table) => cardHeight(table, headLines))) + CARD_GAP;
  }
  const sheetHeight = top - CARD_GAP + SHEET_MARGIN.bottom;
  // The light that crosses Rocket State's row: from 60% of a row before it to 170% after, as on the site
  const travel = (cardWidth - 2 - CARD_PADDING.side * 2) * (1 - 0.34);
  const flareTravel = { from: -0.6 * travel, to: 1.7 * travel };
  return svgDocument({
    width,
    height: Math.ceil(sheetHeight * SCALE),
    title,
    style: drawStyle(colors, flareTravel),
    body: `${drawDefinitions(colors, [...look.logosUsed.values()])}<g transform="scale(${SCALE})">${markup}</g>`,
  });
}
