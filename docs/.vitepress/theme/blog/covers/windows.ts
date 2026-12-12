import { highlight, type Token } from '../../demos/syntax/highlight.ts';
import { MONO, SANS, type Palette } from './palette.ts';

/**
 * The windows of a cover, in the home page's stage: an editor whose lines can be lit, a browser
 * with a page in it, and a terminal. Each returns its markup and where its insides are, so a
 * cover can put a badge in the browser or light a block of the editor.
 */
export function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const BAR = 34;

/** A window's frame: its body, its bar with the three dots, and a title in the bar. */
function frame(palette: Palette, box: Box, title: string): string {
  const { x, y, width, height } = box;
  const dots = [0, 1, 2].map((index) => `<circle cx="${x + 18 + index * 14}" cy="${y + BAR / 2}" r="4.2" fill="${palette.panelBorder}"/>`).join('');
  return [
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="${palette.panel}" stroke="${palette.panelBorder}"/>`,
    `<path d="M${x + 12} ${y}h${width - 24}a12 12 0 0 1 12 12v${BAR - 12}h-${width}v-${BAR - 12}a12 12 0 0 1 12-12z" fill="${palette.panelBar}"/>`,
    `<line x1="${x}" x2="${x + width}" y1="${y + BAR}" y2="${y + BAR}" stroke="${palette.panelBorder}"/>`,
    dots,
    `<text x="${x + 66}" y="${y + BAR / 2 + 5}" font-family="${MONO}" font-size="13" letter-spacing="1.2" fill="${palette.textFaint}">${escapeXml(title.toUpperCase())}</text>`,
  ].join('');
}

function colourOf(palette: Palette, token: Token): string {
  if (token.kind === 'comment') return palette.codeComment;
  if (token.kind === 'string' || token.kind === 'number') return palette.codeAccent;
  if (token.kind === 'keyword' || token.kind === 'call') return palette.codeBright;
  return palette.textMuted;
}

export interface EditorWindow {
  markup: string;
  /** The top of a line's row, and the row's height: where a cover lights a block. */
  rowOf: (line: number) => { x: number; y: number; width: number; height: number };
}

export function editorWindow(palette: Palette, box: Box, title: string, lines: string[], lineHeight = 25): EditorWindow {
  const top = box.y + BAR + 16;
  const codeLeft = box.x + 50;
  const rows = lines.map((line, index) => {
    const baseline = top + index * lineHeight + lineHeight * 0.68;
    const spans = highlight(line)
      .map((token) => `<tspan fill="${colourOf(palette, token)}">${escapeXml(token.text)}</tspan>`)
      .join('');
    const number = `<text x="${box.x + 34}" y="${baseline}" text-anchor="end" font-family="${MONO}" font-size="12" fill="${palette.panelBorder}">${index + 1}</text>`;
    return `${number}<text x="${codeLeft}" y="${baseline}" font-family="${MONO}" font-size="15" xml:space="preserve">${spans}</text>`;
  });
  return {
    markup: frame(palette, box, title) + rows.join(''),
    rowOf: (line) => ({ x: box.x + 1, y: top + line * lineHeight, width: box.width - 2, height: lineHeight }),
  };
}

export interface BrowserWindow {
  markup: string;
  /** The page's area, under the address bar. */
  page: Box;
}

export function browserWindow(palette: Palette, box: Box, address: string, heading: string): BrowserWindow {
  const barY = box.y + BAR + 12;
  const page = { x: box.x + 20, y: barY + 44, width: box.width - 40, height: box.height - (barY + 44 - box.y) - 16 };
  const markup = [
    frame(palette, box, ''),
    `<rect x="${box.x + 16}" y="${barY}" width="${box.width - 32}" height="28" rx="14" fill="${palette.panelBar}" stroke="${palette.panelBorder}"/>`,
    `<text x="${box.x + 34}" y="${barY + 19}" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">${escapeXml(address)}</text>`,
    `<text x="${page.x}" y="${page.y + 18}" font-family="${SANS}" font-size="20" font-weight="700" fill="${palette.text}">${escapeXml(heading)}</text>`,
  ].join('');
  return { markup, page };
}

/** A terminal window: a prompt and the lines it printed. */
export function terminalWindow(palette: Palette, box: Box, title: string, lines: string[]): string {
  const rows = lines.map((line, index) => {
    const isPrompt = line.startsWith('$ ');
    const colour = isPrompt ? palette.text : palette.textMuted;
    return `<text x="${box.x + 20}" y="${box.y + BAR + 30 + index * 24}" font-family="${MONO}" font-size="15" fill="${colour}" xml:space="preserve">${escapeXml(line)}</text>`;
  });
  return frame(palette, box, title) + rows.join('');
}
