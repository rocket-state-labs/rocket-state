// The agent's window of the README's agent picture (build-readme-agent.mjs): who it is, what
// it was asked, the tools it calls and what it says, drawn after the home page's console
// (docs/.vitepress/theme/landing/scene/AgentConsole.vue). Everything it shows comes from the
// scene the build script recorded; the words of the window itself (the greeting, the
// composer's placeholder, the project and branch in its foot) are copied from that file.
import { escapeXml, MONO, SANS } from './svg.mjs';
import { monoWidth, sansWidth, shownBetween, wrapRichText } from './readme-agent-motion.mjs';

const BAR_HEIGHT = 42;
const FOOT_HEIGHT = 26;
const COMPOSER_HEIGHT = 44;
const PADDING = 16;
const ITEM_GAP = 9;

const SAY_SIZE = 14;
const SAY_LINE = 21;
const CODE_SIZE = 12.5;
const TOOL_SIZE = 13;
const CHIP_SIZE = 11.5;
const RESULT_SIZE = 12.5;
const RESULT_LINE = 18;
const BUBBLE_SIZE = 14;
const DIFF_SIZE = 12;
const DIFF_LINE = 19;
const ENGINE_SIZE = 10;
const THINKING_HEIGHT = 12;

/** A thinking pause shorter than this is not drawn: the dots would only flicker. */
const SHORTEST_THINKING = 0.5;

/** Angle and length of each ray of Claude's burst, from AssistantMark.vue. */
const BURST_RAYS = [
  [-90, 10.6],
  [-58, 8.4],
  [-27, 10.2],
  [6, 9.2],
  [38, 10.8],
  [70, 8.6],
  [100, 10.4],
  [133, 9],
  [165, 10.7],
  [198, 8.8],
  [230, 10.3],
  [261, 9.4],
];
const BURST_HUB = 2.2;
const CLAUDE_ORANGE = '#d97757';

/** Claude's mark, `size` pixels across, centred on (x, y). */
export function drawBurst(x, y, size) {
  const point = (angle, radius) => {
    const radians = (angle * Math.PI) / 180;
    return `${(radius * Math.cos(radians)).toFixed(2)} ${(radius * Math.sin(radians)).toFixed(2)}`;
  };
  const path = BURST_RAYS.map(([angle, length]) => `M${point(angle, BURST_HUB)}L${point(angle, length)}`).join('');
  return `<path transform="translate(${x} ${y}) scale(${size / 24})" d="${path}" fill="none" stroke="${CLAUDE_ORANGE}" stroke-width="2.7" stroke-linecap="round"/>`;
}

/** How tall each kind of line of the transcript is, for the layout. */
function measureItem(item, textWidth) {
  if (item.kind === 'user') {
    return 34;
  }
  if (item.kind === 'tool') {
    return 22;
  }
  if (item.kind === 'result') {
    return 18 + item.rows.length * 2 * RESULT_LINE + (item.rows.length - 1) * 6;
  }
  if (item.kind === 'diff') {
    return 12 + (item.edit.removed.length + item.edit.added.length) * DIFF_LINE;
  }
  item.lines = wrapRichText(item.parts, { maxWidth: textWidth, fontSize: SAY_SIZE, codeFontSize: CODE_SIZE });
  return item.lines.length * SAY_LINE - 4;
}

/** When the agent is between steps, three dots: after the prompt and after each step, until the next. */
function findThinkingPauses(scene) {
  const pauses = [];
  const ends = scene.items.map((item) => item.doneAt ?? item.at);
  scene.items.forEach((item, index) => {
    const next = scene.items[index + 1];
    const start = ends[index];
    const end = next === undefined ? scene.workingUntil : next.at;
    if (start < scene.workingUntil && end - start >= SHORTEST_THINKING) {
      pauses.push({ start, end, afterIndex: index });
    }
  });
  return pauses;
}

function drawItem(item, x, y, width, palette) {
  if (item.kind === 'user') {
    const bubbleWidth = sansWidth(item.text, BUBBLE_SIZE) + 28;
    const left = x + width - bubbleWidth;
    const right = x + width;
    // Rounded on three corners and tighter on the one that points at the sender
    const bubble = `M${left + 15} ${y}H${right - 15}a15 15 0 0 1 15 15v15a4 4 0 0 1-4 4H${left + 15}a15 15 0 0 1-15-15v-4a15 15 0 0 1 15-15Z`;
    return (
      `<path d="${bubble}" fill="${palette['k-raised']}"/>` +
      `<text x="${right - 14}" y="${y + 22}" text-anchor="end" font-family="${SANS}" font-size="${BUBBLE_SIZE}" fill="${palette['k-text']}">${escapeXml(item.text)}</text>`
    );
  }
  if (item.kind === 'tool') {
    return drawTool(item, x, y, palette);
  }
  if (item.kind === 'result') {
    return drawResult(item, x, y, width, palette);
  }
  if (item.kind === 'diff') {
    return drawDiff(item, x, y, width, palette);
  }
  const engineMark = item.isFromEngine ? drawEngineMarkAfterSaying(item, x, y, palette) : '';
  return engineMark + item.lines
    .map((line, index) => {
      const runs = line
        .map((run) => {
          if (!run.isCode) {
            return `<tspan>${escapeXml(run.text)}</tspan>`;
          }
          // A leading space belongs to the sentence, not to the name
          const space = run.text.startsWith(' ') ? '<tspan> </tspan>' : '';
          return `${space}<tspan font-family="${MONO}" font-size="${CODE_SIZE}" fill="${palette.code}">${escapeXml(run.text.trimStart())}</tspan>`;
        })
        .join('');
      return `<text x="${x}" y="${y + 15 + index * SAY_LINE}" font-family="${SANS}" font-size="${SAY_SIZE}" fill="${palette['k-text']}" xml:space="preserve">${runs}</text>`;
    })
    .join('');
}

function drawTool(item, x, y, palette) {
  const middle = y + 11;
  const isOurs = item.server === 'rocket-state';
  const chipWidth = monoWidth(item.server, CHIP_SIZE) + 12;
  const chipX = x + 20;
  const spinner =
    `<g${item.spinnerAttributes}><circle cx="${x + 6}" cy="${middle}" r="5.5" fill="none" stroke="${palette['k-line']}" stroke-width="1.6"/>` +
    `<circle class="spin" cx="${x + 6}" cy="${middle}" r="5.5" fill="none" stroke="${palette['k-accent']}" stroke-width="1.6" stroke-dasharray="8 30" stroke-linecap="round"/></g>`;
  const check = `<path${item.checkAttributes} d="M${x + 0.6} ${middle + 0.4}l2.9 2.9 5.4-6.2" fill="none" stroke="${palette['k-muted']}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  return (
    spinner +
    check +
    `<rect x="${chipX}" y="${middle - 9.5}" width="${chipWidth}" height="19" rx="5" fill="${isOurs ? 'rgba(246,130,31,0.2)' : palette['k-raised']}"/>` +
    `<text x="${chipX + 6}" y="${middle + 4}" font-family="${MONO}" font-size="${CHIP_SIZE}" fill="${isOurs ? palette.orangeLight : palette['k-muted']}">${escapeXml(item.server)}</text>` +
    `<text x="${chipX + chipWidth + 8}" y="${middle + 4.5}" font-family="${MONO}" font-size="${TOOL_SIZE}" fill="${palette['k-text']}" xml:space="preserve">${escapeXml(item.call)}<tspan fill="${palette['k-faint']}"> ${escapeXml(item.detail)}</tspan></text>`
  );
}

/** The quiet mark of what only the engine reports, as AgentConsole.vue draws it, its left at `x`. */
function drawEngineMark(x, middle, palette) {
  const width = monoWidth('engine', ENGINE_SIZE) + 19;
  return (
    `<rect x="${x}" y="${middle - 8}" width="${width}" height="16" rx="4" fill="none" stroke="rgba(246,130,31,0.4)"/>` +
    `<circle cx="${x + 7}" cy="${middle}" r="2.2" fill="${palette.orange}"/>` +
    `<text x="${x + 12.5}" y="${middle + 3.5}" font-family="${MONO}" font-size="${ENGINE_SIZE}" fill="${palette.orangeLight}">engine</text>`
  );
}

/** The engine's mark at the end of a sentence's last line. */
function drawEngineMarkAfterSaying(item, x, y, palette) {
  const lastIndex = item.lines.length - 1;
  const lastLineWidth = item.lines[lastIndex].reduce(
    (sum, run) => sum + (run.isCode ? monoWidth(run.text, CODE_SIZE) + 4 : sansWidth(run.text, SAY_SIZE)),
    0,
  );
  return drawEngineMark(x + lastLineWidth + 8, y + 10 + lastIndex * SAY_LINE, palette);
}

/** The lines an edit took out and put in, under its line. */
function drawDiff(item, x, y, width, palette) {
  const left = x + 20;
  const lines = [
    ...item.edit.removed.map((text) => ({ text, sign: '−', fill: '#f0a59d', band: 'rgba(229,83,75,0.14)' })),
    ...item.edit.added.map((text) => ({ text, sign: '+', fill: '#9fdcb4', band: 'rgba(63,185,110,0.14)' })),
  ];
  const height = measureItem(item);
  let body =
    `<clipPath id="diff-clip-${y}"><rect x="${left}" y="${y}" width="${width - 20}" height="${height}" rx="8"/></clipPath>` +
    `<rect x="${left}" y="${y}" width="${width - 20}" height="${height}" rx="8" fill="${palette['k-sunk']}" stroke="${palette['k-line']}"/>` +
    `<g clip-path="url(#diff-clip-${y})">`;
  lines.forEach((line, index) => {
    const top = y + 6 + index * DIFF_LINE;
    body +=
      `<rect x="${left}" y="${top}" width="${width - 20}" height="${DIFF_LINE}" fill="${line.band}"/>` +
      `<text x="${left + 10}" y="${top + 13.5}" font-family="${MONO}" font-size="${DIFF_SIZE}" fill="${line.fill}" xml:space="preserve">${line.sign}  ${escapeXml(line.text)}</text>`;
  });
  return `${body}</g>`;
}

function drawResult(item, x, y, width, palette) {
  const left = x + 20;
  const height = measureItem(item);
  let body =
    `<rect x="${left}" y="${y}" width="${width - 20}" height="${height}" rx="6" fill="${palette['k-sunk']}" stroke="${palette['k-line']}"/>` +
    `<rect x="${left}" y="${y}" width="2.5" height="${height}" fill="${palette.orange}"/>`;
  item.rows.forEach((row, index) => {
    const top = y + 9 + index * (2 * RESULT_LINE + 6);
    const fields = row.fields
      .map(
        (field, fieldIndex) =>
          `<tspan fill="${palette['k-faint']}">${fieldIndex > 0 ? '  ' : ''}${escapeXml(field.key)} </tspan><tspan fill="${palette['k-muted']}">${escapeXml(field.value)}</tspan>`,
      )
      .join('');
    // A value read with get_state has no id: its path takes the id's place
    const textX = row.tag === '' ? left + 12 : left + 62;
    const engineMark = row.isEngine
      ? drawEngineMark(textX + monoWidth(row.type, RESULT_SIZE) + 10, top + 9, palette)
      : '';
    body +=
      `<text x="${left + 12}" y="${top + 13}" font-family="${MONO}" font-size="${RESULT_SIZE}" fill="${palette['k-faint']}">${escapeXml(row.tag)}</text>` +
      `<text x="${textX}" y="${top + 13}" font-family="${MONO}" font-size="${RESULT_SIZE}" font-weight="600" fill="${palette['k-text']}">${escapeXml(row.type)}</text>` +
      engineMark +
      `<text x="${textX}" y="${top + 13 + RESULT_LINE}" font-family="${MONO}" font-size="${RESULT_SIZE}" xml:space="preserve">${fields}</text>`;
  });
  return body;
}

/** The transcript: lines that arrive at the bottom and push the older ones up, under a fade. */
function drawTranscript({ motion, scene, palette, body, loopFade }) {
  const x = body.x + PADDING;
  const width = body.width - 2 * PADDING;
  const bottomLine = body.y + body.height - 10;

  let contentHeight = 0;
  for (const item of scene.items) {
    item.top = contentHeight;
    item.height = measureItem(item, width - 6);
    contentHeight += item.height + ITEM_GAP;
  }
  const pauses = findThinkingPauses(scene);

  // Where the bottom of what is shown is at a moment: the last line that has arrived,
  // or the dots under it while the agent thinks
  const contentBottomAt = (time) => {
    const shown = scene.items.filter((item) => item.at <= time);
    if (shown.length === 0) {
      return 0;
    }
    const last = shown[shown.length - 1];
    const isThinking = pauses.some((pause) => pause.start <= time && time < pause.end);
    return last.top + last.height + (isThinking ? ITEM_GAP + THINKING_HEIGHT : 0);
  };
  const moments = [
    ...scene.items.map((item) => item.at),
    ...pauses.flatMap((pause) => [pause.start, pause.end]),
  ]
    .filter((time, index, all) => all.indexOf(time) === index)
    .sort((first, second) => first - second);
  const scroll = motion.track([
    { at: 0, y: 0 },
    ...moments.map((time) => ({ at: time, y: bottomLine - contentBottomAt(time), over: 0.32 })),
  ]);

  const lines = scene.items
    .map((item) => {
      if (item.kind === 'tool') {
        item.spinnerAttributes = shownBetween(motion.track, item.at, item.doneAt, { over: 0.15 });
        item.checkAttributes = shownBetween(motion.track, item.doneAt, undefined, { over: 0.2 });
      }
      const arrival = shownBetween(motion.track, item.at, undefined, { over: 0.32, rise: 10 });
      return `<g${arrival}>${drawItem(item, x, item.top, width, palette)}</g>`;
    })
    .join('\n');

  const dots = pauses
    .map((pause) => {
      const item = scene.items[pause.afterIndex];
      const y = item.top + item.height + ITEM_GAP + THINKING_HEIGHT / 2;
      // Gone at once when the next line arrives, which takes their place
      const shown = shownBetween(motion.track, pause.start, pause.end, { over: 0.2, leave: 0 });
      const dot = (index) =>
        `<circle class="think think${index}" cx="${x + 4 + index * 8}" cy="${y}" r="2.2" fill="${palette['k-muted']}"/>`;
      return `<g${shown}>${dot(0)}${dot(1)}${dot(2)}</g>`;
    })
    .join('');

  return `<g mask="url(#console-fade)"><g${loopFade}><g${scroll}>\n${lines}\n${dots}</g></g></g>`;
}

function drawComposer({ motion, scene, palette, box }) {
  const x = box.x + 12;
  const y = box.y + box.height - FOOT_HEIGHT - COMPOSER_HEIGHT;
  const width = box.width - 24;
  const textX = x + 14;
  const baseline = y + COMPOSER_HEIGHT / 2 + 5;
  const { prompt } = scene;
  const promptWidth = sansWidth(prompt.text, SAY_SIZE);
  const typing = prompt.typedAt - prompt.typingStart;

  const placeholder = motion.track([
    { at: 0, opacity: 1 },
    { at: prompt.typingStart, opacity: 0 },
    { at: scene.workingUntil, opacity: 1, over: 0.25 },
  ]);
  const working = motion.track([
    { at: 0, opacity: 0 },
    { at: prompt.sentAt, opacity: 1, over: 0.2 },
    { at: scene.workingUntil, opacity: 0 },
  ]);
  const typed = motion.track(
    [
      { at: 0, opacity: 0 },
      { at: prompt.typingStart, opacity: 1 },
      { at: prompt.sentAt, opacity: 0 },
    ],
    { still: { opacity: 0 } },
  );
  // The prompt is uncovered from the left as it is typed, with the caret at the edge
  const wipe = motion.track([
    { at: 0, x: 0 },
    { at: prompt.typingStart, x: 0 },
    { at: prompt.typingStart + 0.02, x: promptWidth, over: typing, ease: 'linear' },
  ]);
  const sendButton = (attributes, fill, icon) =>
    `<g${attributes}><rect x="${x + width - 34}" y="${y + 8}" width="28" height="28" rx="9" fill="${fill}"/>${icon}</g>`;
  const buttonX = x + width - 20;
  const buttonY = y + 22;
  const arrow = (color) =>
    `<path d="M${buttonX} ${buttonY + 6}V${buttonY - 6}M${buttonX - 5} ${buttonY - 1}l5-5 5 5" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`;
  const stop = `<rect x="${buttonX - 5}" y="${buttonY - 5}" width="10" height="10" rx="2" fill="${palette['k-accent-ink']}"/>`;

  return (
    `<rect x="${x}" y="${y}" width="${width}" height="${COMPOSER_HEIGHT}" rx="13" fill="${palette['k-raised']}" stroke="${palette['k-line']}"/>` +
    `<text${placeholder} x="${textX}" y="${baseline}" font-family="${SANS}" font-size="${SAY_SIZE}" fill="${palette['k-faint']}">Reply to ${escapeXml(scene.assistantName)}</text>` +
    `<text${working} x="${textX}" y="${baseline}" font-family="${SANS}" font-size="${SAY_SIZE}" fill="${palette['k-faint']}">Working…</text>` +
    `<g${typed} clip-path="url(#composer-clip)">` +
    `<text x="${textX}" y="${baseline}" font-family="${SANS}" font-size="${SAY_SIZE}" fill="${palette['k-text']}">${escapeXml(prompt.text)}</text>` +
    `<g${wipe}><rect x="${textX}" y="${y + 6}" width="${width - 60}" height="${COMPOSER_HEIGHT - 12}" fill="${palette['k-raised']}"/>` +
    `<rect class="blink" x="${textX + 1}" y="${baseline - 13}" width="1.6" height="17" fill="${palette['k-accent']}"/></g></g>` +
    `<clipPath id="composer-clip"><rect x="${x + 2}" y="${y + 2}" width="${width - 44}" height="${COMPOSER_HEIGHT - 4}"/></clipPath>` +
    sendButton(
      motion.track([
        { at: 0, opacity: 1 },
        { at: prompt.typingStart, opacity: 0, over: 0.2 },
        { at: scene.workingUntil, opacity: 1, over: 0.25 },
      ]),
      palette['k-line'],
      arrow(palette['k-faint']),
    ) +
    sendButton(
      motion.track([
        { at: 0, opacity: 0 },
        { at: prompt.typingStart, opacity: 1, over: 0.2 },
        { at: prompt.sentAt, opacity: 0, over: 0.15 },
      ]),
      palette['k-accent'],
      arrow(palette['k-accent-ink']),
    ) +
    sendButton(
      motion.track([
        { at: 0, opacity: 0 },
        { at: prompt.sentAt, opacity: 1, over: 0.15 },
        { at: scene.workingUntil, opacity: 0, over: 0.25 },
      ]),
      palette['k-accent'],
      stop,
    )
  );
}

/** The whole console window in `box`. `loopFade` fades the transcript out as the loop ends. */
export function drawConsole({ motion, scene, palette, box, loopFade }) {
  const { x, y, width, height } = box;
  const body = { x, y: y + BAR_HEIGHT, width, height: height - BAR_HEIGHT - FOOT_HEIGHT - COMPOSER_HEIGHT - 4 };
  const titleX = x + 70;
  const nameWidth = sansWidth(scene.assistantName, 14.5, 600);
  const serverLabel = 'rocket-state';
  const serverWidth = monoWidth(serverLabel, 11.5) + 30;
  const greeting = motion.track([
    { at: 0, opacity: 0 },
    { at: 0, opacity: 1, over: 0.3 },
    { at: scene.prompt.sentAt, opacity: 0, over: 0.12 },
  ]);

  return (
    `<clipPath id="console-clip"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="14"/></clipPath>` +
    `<mask id="console-fade" maskUnits="userSpaceOnUse" x="${x}" y="${body.y}" width="${width}" height="${body.height}">` +
    `<rect x="${x}" y="${body.y}" width="${width}" height="${body.height}" fill="url(#console-fade-gradient)"/></mask>` +
    `<linearGradient id="console-fade-gradient" x1="0" y1="${body.y}" x2="0" y2="${body.y + 30}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="14" fill="${palette['k-bg']}" filter="url(#window-shadow)"/>` +
    `<g clip-path="url(#console-clip)">` +
    `<rect x="${x}" y="${y}" width="${width}" height="${BAR_HEIGHT}" fill="${palette['k-bar']}"/>` +
    `<line x1="${x}" y1="${y + BAR_HEIGHT - 0.5}" x2="${x + width}" y2="${y + BAR_HEIGHT - 0.5}" stroke="${palette['k-line']}"/>` +
    [0, 1, 2].map((index) => `<circle cx="${x + 19 + index * 15}" cy="${y + 21}" r="4.5" fill="${palette['k-line']}"/>`).join('') +
    drawBurst(titleX + 8, y + 21, 17) +
    `<text x="${titleX + 23}" y="${y + 26}" font-family="${SANS}" font-size="14.5" font-weight="600" fill="${palette['k-text']}">${escapeXml(scene.assistantName)}</text>` +
    `<line x1="${titleX + 32 + nameWidth}" y1="${y + 13}" x2="${titleX + 32 + nameWidth}" y2="${y + 29}" stroke="${palette['k-line']}"/>` +
    `<text x="${titleX + 41 + nameWidth}" y="${y + 26}" font-family="${SANS}" font-size="14" fill="${palette['k-muted']}">${escapeXml(scene.taskName)}</text>` +
    `<rect x="${x + width - 12 - serverWidth}" y="${y + 9}" width="${serverWidth}" height="24" rx="12" fill="none" stroke="${palette['k-line']}"/>` +
    `<circle cx="${x + width - serverWidth + 1}" cy="${y + 21}" r="6" fill="rgba(246,130,31,0.22)"/>` +
    `<circle cx="${x + width - serverWidth + 1}" cy="${y + 21}" r="3.2" fill="${palette.orange}"/>` +
    `<text x="${x + width - serverWidth + 11}" y="${y + 25}" font-family="${MONO}" font-size="11.5" fill="${palette['k-muted']}">${serverLabel}</text>` +
    `<g${greeting}>${drawBurst(x + width / 2, body.y + body.height / 2 - 14, 30)}` +
    `<text x="${x + width / 2}" y="${body.y + body.height / 2 + 24}" text-anchor="middle" font-family="${SANS}" font-size="15.5" fill="${palette['k-muted']}">What are we working on?</text></g>` +
    drawTranscript({ motion, scene, palette, body, loopFade }) +
    drawComposer({ motion, scene, palette, box }) +
    `<text x="${x + width - 16}" y="${y + height - 9}" text-anchor="end" font-family="${MONO}" font-size="11" fill="${palette['k-faint']}" xml:space="preserve">orbit-supply   ○ main</text>` +
    `</g>` +
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="${width - 1}" height="${height - 1}" rx="13.5" fill="none" stroke="${palette['k-line']}"/>`
  );
}
