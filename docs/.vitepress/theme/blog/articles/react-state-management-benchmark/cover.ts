import { short } from '../../cover/random.ts';
import { MONO, NIGHT_PALETTE, SANS } from '../../covers/palette.ts';
import { drawScene } from '../../covers/scene.ts';
import { storyMotion, type Motion } from '../../covers/timing.ts';
import { escapeXml, terminalWindow } from '../../covers/windows.ts';
import { ADDED, FACTS, labelOfApp, METRICS, ROCKET_APP, SPEED_AHEAD_OR_TIED, SPREADS, STRIP, STRIP_ROW } from './story.ts';

/**
 * The cover of "Benchmarking React State Management": a benchmark you can audit, the rows we lose
 * drawn too. A lane for each library, its samples of one row laid along one shared time axis
 * (Rocket State's orange), beside the bytes each library adds to the same app, where several are
 * smaller than ours; at the right, the command that makes the run. In about six seconds: the
 * samples fall into their lanes, the means mark them, the bytes column fills, and a stamp says
 * what this is. At rest: nine lanes, one orange, the bytes, the command and the stamp.
 */
const PREFIX = 'benchmark';
const palette = NIGHT_PALETTE;

const LANE_TOP = 118;
const LANE_HEIGHT = 46;
const DOTS = { left: 222, right: 590 };
const BYTES = { left: 636, right: 742 };
/** Every fifth sample, in the order measured: enough to show a lane's spread at this size. */
const SAMPLE_STEP = 5;

export function cover(): string {
  const motions: Motion[] = [];
  const move = (name: string, frames: Array<[number, string]>): Motion => {
    const motion = storyMotion(PREFIX, name, frames);
    motions.push(motion);
    return motion;
  };
  const apps = Object.keys(STRIP);
  const every = Object.values(STRIP).flat();
  const from = Math.floor(Math.min(...every) / 50) * 50;
  const to = Math.ceil(Math.max(...every) / 50) * 50;
  const xOf = (milliseconds: number) => DOTS.left + ((milliseconds - from) / (to - from)) * (DOTS.right - DOTS.left);
  const largestAdded = Math.max(...ADDED.filter((entry) => apps.includes(entry.app)).map((entry) => entry.gzipBytes));
  const layers: string[] = [];

  layers.push(`<text x="${DOTS.left}" y="${LANE_TOP - 22}" font-family="${MONO}" font-size="14" letter-spacing="1.4" fill="${palette.textFaint}">${escapeXml(`${METRICS.find((metric) => metric.id === STRIP_ROW)?.name ?? ''}, every sample`.toUpperCase())}</text>`);
  layers.push(`<text x="${BYTES.left}" y="${LANE_TOP - 22}" font-family="${MONO}" font-size="14" letter-spacing="1.4" fill="${palette.textFaint}">GZIP ADDED</text>`);

  // The shared time axis under the lanes
  const axisY = LANE_TOP + apps.length * LANE_HEIGHT + 22;
  for (let tick = Math.ceil(from / 100) * 100; tick <= to; tick += 100) {
    layers.push(`<text x="${short(xOf(tick))}" y="${axisY}" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${palette.textFaint}">${tick} ms</text>`);
  }

  apps.forEach((app, index) => {
    const isOurs = app === ROCKET_APP;
    const middle = LANE_TOP + index * LANE_HEIGHT + LANE_HEIGHT / 2;
    const colour = isOurs ? palette.orange : palette.textMuted;
    layers.push(`<line x1="${DOTS.left - 8}" x2="${BYTES.right}" y1="${short(middle + LANE_HEIGHT / 2 - 2)}" y2="${short(middle + LANE_HEIGHT / 2 - 2)}" stroke="${palette.textFaint}" stroke-opacity="0.28" stroke-width="1.2" stroke-dasharray="1.5 7" stroke-linecap="round"/>`);
    layers.push(`<text x="${DOTS.left - 20}" y="${short(middle + 6)}" text-anchor="end" font-family="${SANS}" font-size="17" font-weight="${isOurs ? 700 : 500}" fill="${isOurs ? palette.orangeLight : palette.textMuted}">${escapeXml(labelOfApp(app))}</text>`);

    // The lane's samples fall in, one lane after another
    const arrive = move(`lane-${index}`, [[0.3 + index * 0.17, 'opacity:0'], [0.8 + index * 0.17, 'opacity:1']]);
    const dots = STRIP[app]
      .filter((_sample, sampleIndex) => sampleIndex % SAMPLE_STEP === 0)
      .map((sample, sampleIndex) => {
        const spread = ((sampleIndex * 37) % 11) / 10 - 0.5;
        return `<circle cx="${short(xOf(sample))}" cy="${short(middle + spread * 18)}" r="2.3"/>`;
      })
      .join('');
    layers.push(`<g class="${arrive.className}" style="${arrive.rest}" fill="${colour}" fill-opacity="${isOurs ? 0.9 : 0.55}">${dots}</g>`);

    // Its mean
    const marked = move(`mean-${index}`, [[2.4 + index * 0.05, 'opacity:0'], [2.7 + index * 0.05, 'opacity:1']]);
    const meanX = short(xOf(SPREADS[STRIP_ROW][app].mean));
    layers.push(`<line class="${marked.className}" style="${marked.rest}" x1="${meanX}" x2="${meanX}" y1="${short(middle - 15)}" y2="${short(middle + 15)}" stroke="${isOurs ? palette.orangeLight : palette.text}" stroke-width="3" stroke-linecap="round"/>`);

    // The bytes it adds to the same app: here several lanes are shorter than ours
    const added = ADDED.find((entry) => entry.app === app)?.gzipBytes ?? 0;
    const width = Math.max(3, (added / largestAdded) * (BYTES.right - BYTES.left));
    const filled = move(`bytes-${index}`, [[3.7 + index * 0.08, 'opacity:0'], [4.1 + index * 0.08, 'opacity:1']]);
    layers.push(`<rect class="${filled.className}" style="${filled.rest}" x="${BYTES.left}" y="${short(middle - 7)}" width="${short(width)}" height="14" rx="3" fill="${isOurs ? palette.orange : palette.textMuted}" fill-opacity="${isOurs ? 0.95 : 0.5}"/>`);
  });

  // The command that makes the run, and what it says: the bytes row included
  const bytesRow = Object.values(METRICS.find((metric) => metric.id === '34_startup-totalbytes')?.libraries ?? {});
  const bytesBehind = bytesRow.filter((entry) => entry.result.verdict.startsWith('behind')).length;
  const terminalBox = { x: 800, y: 168, width: 352, height: 236 };
  layers.push(
    terminalWindow(palette, terminalBox, 'terminal', [
      `$ KRAUSEST_CPU_RUNS=${FACTS.speedRuns} \\`,
      '    pnpm bench:report',
      '',
      `${FACTS.metricCount} rows x ${FACTS.libraryCount} libraries`,
      `${FACTS.speedRuns} samples per speed row`,
      SPEED_AHEAD_OR_TIED ? 'speed: ahead or tied on every row' : 'speed: behind on a row',
      `bytes: behind ${bytesBehind} of ${bytesRow.length}`,
    ]),
  );
  const stamp = move('stamp', [[4.7, 'opacity:0'], [5.2, 'opacity:1']]);
  layers.push(
    `<g class="${stamp.className}" style="${stamp.rest}"><rect x="800" y="432" width="352" height="74" rx="10" fill="${palette.orange}" fill-opacity="0.1" stroke="${palette.orange}" stroke-opacity="0.6"/><text x="822" y="462" font-family="${SANS}" font-size="19" font-weight="700" fill="${palette.text}">Our own benchmark. Reproducible.</text><text x="822" y="488" font-family="${SANS}" font-size="19" font-weight="700" fill="${palette.orangeLight}">Every row published.</text></g>`,
  );

  return drawScene({
    prefix: PREFIX,
    palette,
    glow: { x: 420, y: 640, radius: 560, strength: 0.26 },
    motions,
    layers,
  });
}
