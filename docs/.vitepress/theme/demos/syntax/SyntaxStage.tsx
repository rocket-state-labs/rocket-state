import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { DemoProps } from '../mount';
import { resolveInstrumentationEvent } from '@rocket-internal/devtools/resolveEvent';
import { setInstrumentationListener } from '@rocket-internal/instrumentation';
import { CHAPTERS } from './chapters';
import type { Chapter, CodeLine, PanelControls } from './chapters';
import { listenForFlashes, stayQuiet } from './flash';
import { highlight } from './highlight';
import { createMission, MissionPanel } from './mission';
import type { Mission, ThrottleControl } from './mission';

/**
 * The live code section of the home page: chapters along the top, the code of
 * the chapter on one side, and on the other the mission panel, which is that
 * code running with the real library.
 *
 * A line with a run button is a statement. Running it (the page does, in turn,
 * until the reader takes over) executes it against the panel's state. Whatever
 * React then re-renders flashes, and a wire is drawn from the line to each piece
 * that flashed. The wires are not scripted: they join the line that ran to the
 * pieces `useRenderFlash` reported. A piece that left the panel instead (a row
 * removed from a list) is shown leaving, which is not scripted either: it is
 * whatever was on the panel before the line ran and is not after.
 */

interface Wire {
  id: number;
  path: string;
}

/** A piece of the panel and where it was, noted before a line runs. */
interface PieceBefore {
  element: HTMLElement;
  box: DOMRect;
}

interface Report {
  id: number;
  type: string;
  origin?: string;
  triggeredBy?: string;
}

/** A piece that re-renders this long after a line ran is taken to be that line's doing. */
const LINE_REACH_MILLISECONDS = 2600;
const WIRE_MILLISECONDS = 1400;
const REPORTS_SHOWN = 4;
/** With every line of a chapter run, the page waits this long before the next chapter. */
const CHAPTER_REST_MILLISECONDS = 3200;
const DEFAULT_WAIT_MILLISECONDS = 1700;
/** A line that has an undo shows it this long after it ran: once its wires are drawn. */
const UNDO_SHOWN_AFTER_MILLISECONDS = 1100;
const GHOST_MILLISECONDS = 700;

/** The statement a line shows, and runs, right now. */
function statementOf(line: CodeLine, isShowingUndo: boolean): { text: string; run?: CodeLine['run'] } {
  return isShowingUndo && line.undo !== undefined ? line.undo : line;
}

function describeAutoplay(chapter: Chapter): Array<{ line: number; wait: number }> {
  if (chapter.autoplay !== undefined) {
    return chapter.autoplay;
  }
  return chapter.lines.flatMap((line, index) =>
    line.run === undefined ? [] : [{ line: index, wait: DEFAULT_WAIT_MILLISECONDS }],
  );
}

/** The order in which the stage's three parts rise in with their section, after its heading. */
function riseOrder(order: number): React.CSSProperties {
  return { '--rs-rise-order': order } as React.CSSProperties;
}

interface SyntaxStageProps extends DemoProps {
  /** What the editor shows. The home page shows every chapter; a doc page can show one. */
  chapters?: Chapter[];
  /** One column, the code above the panel, for the width of a doc page. */
  isStacked?: boolean;
  /**
   * Another app than the mission panel for the code to run against (a doc page's own
   * example). Its pieces report their renders the same way, with `useRenderFlash`, and
   * the lines of its chapters run it through what they close over.
   */
  panel?: React.ReactNode;
  /** The file name in the editor's bar. */
  fileName?: string;
  /** Puts `panel` back to where a chapter starts, when the chapter is opened again. */
  prepare?(): void;
  /**
   * Handed every report of the library as it arrives (the stage is the one listener
   * the library has), for a panel that shows the reports itself. The strip of the
   * last few reports under the panel is then left out.
   */
  onReport?(event: StageReport): void;
}

/** One report of the library, as the DevTools bridge resolves it. */
export type StageReport = NonNullable<ReturnType<typeof resolveInstrumentationEvent>>;

export function SyntaxStage({
  whenArrived,
  chapters = CHAPTERS,
  isStacked = false,
  panel: customPanel,
  fileName = 'mission.tsx',
  prepare,
  onReport,
}: SyntaxStageProps) {
  const missionRef = useRef<Mission | null>(null);
  if (missionRef.current === null) {
    missionRef.current = createMission();
  }
  const mission = missionRef.current;

  const [chapterIndex, setChapterIndex] = useState(0);
  const [ranLine, setRanLine] = useState<{ line: number; run: number } | undefined>(undefined);
  const [wires, setWires] = useState<Wire[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isInView, setIsInView] = useState(false);
  // The section the stage is in has arrived: until then no line runs by itself
  const [hasArrived, setHasArrived] = useState(whenArrived === undefined);
  const [stepsDone, setStepsDone] = useState(0);
  // The lines that show their undo: they ran, and running them again takes it back
  const [linesShowingUndo, setLinesShowingUndo] = useState<ReadonlySet<number>>(new Set());

  const root = useRef<HTMLDivElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const ghostLayer = useRef<HTMLDivElement | null>(null);
  // A line that ran and has not turned into its undo yet, with the timer that will turn it
  const linesTurning = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const lineElements = useRef<Array<HTMLDivElement | null>>([]);
  const lastRun = useRef<{ element: HTMLElement; at: number; wired: Set<string> } | undefined>(undefined);
  const nextId = useRef(1);
  // Filled in by the component inside the panel that owns the throttle's React state
  const throttle = useRef<ThrottleControl>({ toggle: () => {} });

  const chapter = chapters[chapterIndex];

  // ------------------------------------------------------- what React rendered

  useEffect(() => {
    // The panel arriving, and its first telemetry reading with it, is not a change to show
    stayQuiet(1200);
    return listenForFlashes((partId, element) => {
      const run = lastRun.current;
      const stage = root.current;
      if (run === undefined || stage === null || run.wired.has(partId)) {
        return;
      }
      if (performance.now() - run.at > LINE_REACH_MILLISECONDS) {
        return;
      }
      run.wired.add(partId);
      const stageBox = stage.getBoundingClientRect();
      const lineBox = run.element.getBoundingClientRect();
      const partBox = element.getBoundingClientRect();
      // Side by side, the wire leaves the end of the line and enters the piece's near edge;
      // one above the other, it drops from under the line onto the top of the piece
      const isStacked = partBox.left < lineBox.right - 40;
      const startX = (isStacked ? lineBox.left + lineBox.width * 0.72 : lineBox.right) - stageBox.left;
      const startY = (isStacked ? lineBox.bottom : lineBox.top + lineBox.height / 2) - stageBox.top;
      const endX = (isStacked ? partBox.left + partBox.width / 2 : partBox.left - 3) - stageBox.left;
      const endY = (isStacked ? partBox.top - 3 : partBox.top + partBox.height / 2) - stageBox.top;
      const reach = isStacked ? Math.max(30, (endY - startY) * 0.5) : Math.max(40, (endX - startX) * 0.5);
      const path = isStacked
        ? `M${startX} ${startY}C${startX} ${startY + reach} ${endX} ${endY - reach} ${endX} ${endY}`
        : `M${startX} ${startY}C${startX + reach} ${startY} ${endX - reach} ${endY} ${endX} ${endY}`;
      const wire = { id: nextId.current, path };
      nextId.current += 1;
      setWires((current) => [...current, wire]);
      setTimeout(() => {
        setWires((current) => current.filter((other) => other.id !== wire.id));
      }, WIRE_MILLISECONDS);
    });
  }, []);

  // ------------------------------------------- what the library itself reports

  // (Read through a ref, so that a new function from the parent does not set the listener again)
  const onReportRef = useRef(onReport);
  onReportRef.current = onReport;

  useEffect(() => {
    let waiting: Report[] = [];
    setInstrumentationListener((...rawEvent) => {
      const event = resolveInstrumentationEvent(...rawEvent);
      if (event === undefined) {
        return;
      }
      onReportRef.current?.(event);
      waiting.push({
        id: nextId.current,
        type: `${event.source}/${event.identify}`,
        origin: event.origin,
        triggeredBy: event.triggeredBy?.join(', '),
      });
      nextId.current += 1;
      if (waiting.length > 1) {
        return;
      }
      // Reports can arrive while React is rendering; they are shown once it has finished
      queueMicrotask(() => {
        const arrived = waiting;
        waiting = [];
        setReports((current) => [...current, ...arrived].slice(-REPORTS_SHOWN));
      });
    });
    return () => {
      setInstrumentationListener(undefined);
      mission.dispose();
    };
  }, [mission]);

  // -------------------------------------------------------------- running lines

  const controls: PanelControls = {
    mission,
    toggleThrottle: () => throttle.current.toggle(),
  };

  function runLine(lineIndex: number): void {
    const line = chapter.lines[lineIndex];
    const element = lineElements.current[lineIndex];
    if (line === undefined || element === null || element === undefined) {
      return;
    }
    const statement = statementOf(line, linesShowingUndo.has(lineIndex));
    // A line about to turn into its undo is neither statement for a moment: it waits
    if (statement.run === undefined || linesTurning.current.has(lineIndex)) {
      return;
    }
    lastRun.current = { element, at: performance.now(), wired: new Set() };
    setRanLine({ line: lineIndex, run: nextId.current });
    nextId.current += 1;

    const piecesBefore = notePieces();
    const stageBefore = root.current?.getBoundingClientRect();
    statement.run(controls);
    // React has committed by the next frame; what is no longer on the panel then, left
    requestAnimationFrame(() => showWhatLeft(piecesBefore, stageBefore));

    if (line.undo !== undefined) {
      const timer = setTimeout(() => {
        linesTurning.current.delete(lineIndex);
        setLinesShowingUndo((current) => {
          const next = new Set(current);
          if (!next.delete(lineIndex)) {
            next.add(lineIndex);
          }
          return next;
        });
        setRanLine((current) => (current?.line === lineIndex ? undefined : current));
      }, UNDO_SHOWN_AFTER_MILLISECONDS);
      linesTurning.current.set(lineIndex, timer);
    }
  }

  function notePieces(): PieceBefore[] {
    const pieces = panel.current?.querySelectorAll<HTMLElement>('[data-part]') ?? [];
    return Array.from(pieces, (element) => ({ element, box: element.getBoundingClientRect() }));
  }

  /** A copy of each piece that left stays where the piece was, for as long as it takes to fade. */
  function showWhatLeft(piecesBefore: PieceBefore[], stageBefore: DOMRect | undefined): void {
    const layer = ghostLayer.current;
    if (layer === null || stageBefore === undefined) {
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const piecesGone = piecesBefore.filter((piece) => !piece.element.isConnected);
    for (const piece of piecesGone) {
      // A row takes its cells with it: only the outermost piece that left is shown
      const leftInsideAnother = piecesGone.some(
        (other) => other !== piece && other.element.contains(piece.element),
      );
      if (leftInsideAnother) {
        continue;
      }
      const ghost = piece.element.cloneNode(true) as HTMLElement;
      ghost.classList.remove('is-flashing', 'is-aside');
      ghost.classList.add('sx-ghost');
      // A copy is not a piece: nothing should find it by a piece's name
      ghost.removeAttribute('data-part');
      for (const inner of ghost.querySelectorAll('[data-part]')) {
        inner.removeAttribute('data-part');
        inner.classList.remove('is-flashing', 'is-aside');
      }
      ghost.style.left = `${piece.box.left - stageBefore.left}px`;
      ghost.style.top = `${piece.box.top - stageBefore.top}px`;
      ghost.style.width = `${piece.box.width}px`;
      ghost.style.height = `${piece.box.height}px`;
      layer.appendChild(ghost);
      setTimeout(() => ghost.remove(), GHOST_MILLISECONDS);
    }
  }

  const openChapter = useCallback(
    (index: number) => {
      mission.prepare(chapters[index].id);
      prepare?.();
      lastRun.current = undefined;
      for (const timer of linesTurning.current.values()) {
        clearTimeout(timer);
      }
      linesTurning.current.clear();
      setLinesShowingUndo(new Set());
      // A wire still fading belongs to the chapter that was left
      setWires([]);
      setRanLine(undefined);
      setStepsDone(0);
      setChapterIndex(index);
    },
    [mission, chapters, prepare],
  );

  // Nothing turns a line after the stage has gone
  useEffect(() => {
    const timers = linesTurning.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
    };
  }, []);

  // The pieces a chapter is about stand out; the rest step back. Done on the page
  // itself, not through React, so that it does not render (and flash) every piece.
  useEffect(() => {
    const pieces = panel.current?.querySelectorAll<HTMLElement>('[data-part]') ?? [];
    for (const piece of pieces) {
      const id = piece.dataset.part ?? '';
      const isAbout = chapter.parts.some((part) => id === part || id.startsWith(`${part}-`));
      piece.classList.toggle('is-aside', !isAbout);
    }
  }, [chapter]);

  // --------------------------------------------------------- playing by itself

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setIsPlaying(false);
    }
    const stage = root.current;
    if (stage === null || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => setIsInView(entries.some((entry) => entry.isIntersecting)),
      { threshold: 0.3 },
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let isMounted = true;
    void whenArrived?.then(() => {
      if (isMounted) {
        setHasArrived(true);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [whenArrived]);

  useEffect(() => {
    if (!isPlaying || !isInView || !hasArrived) {
      return undefined;
    }
    const steps = describeAutoplay(chapter);
    const step = steps[stepsDone];
    const timer = setTimeout(
      () => {
        if (step === undefined) {
          openChapter((chapterIndex + 1) % chapters.length);
          return;
        }
        runLine(step.line);
        setStepsDone((count) => count + 1);
      },
      step === undefined ? CHAPTER_REST_MILLISECONDS : step.wait,
    );
    return () => clearTimeout(timer);
    // `runLine` reads the chapter of this render, which is the one the step belongs to
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, isInView, hasArrived, chapterIndex, stepsDone, openChapter]);

  function takeOver(): void {
    setIsPlaying(false);
  }

  return (
    <div ref={root} className={`sx-stage ${isStacked ? 'is-stacked' : ''}`}>
      <div className="sx-rail rs-rise" style={riseOrder(2)}>
        <div className="sx-rail-tabs" role="tablist" aria-label="What the code shows">
          {chapters.map((other, index) => (
            <button
              key={other.id}
              type="button"
              role="tab"
              aria-selected={index === chapterIndex}
              className={`sx-rail-tab ${index === chapterIndex ? 'is-active' : ''}`}
              onClick={() => {
                takeOver();
                openChapter(index);
              }}
            >
              <i>{index + 1}</i>
              {other.title}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="sx-play"
          aria-label={isPlaying ? 'Stop running lines automatically' : 'Run the lines automatically'}
          onClick={() => setIsPlaying((current) => !current)}
        >
          {isPlaying ? (
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 2h2.2v8H3zM6.8 2H9v8H6.8z" />
            </svg>
          ) : (
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3.4 1.9v8.2L10 6Z" />
            </svg>
          )}
        </button>
      </div>

      <div className="sx-body">
        <div className="sx-editor rs-rise" role="tabpanel" style={riseOrder(3)}>
          <div className="sx-editor-bar">
            <span className="sx-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>{fileName}</span>
            <span className="sx-editor-hint">
              <b>▶</b> runs a line
            </span>
            <span className="sx-editor-apis" key={chapter.id}>
              {chapter.apis.map((api) => (
                <code key={api}>{api}</code>
              ))}
            </span>
          </div>
          <div className="sx-code" key={chapter.id}>
            {chapter.lines.map((line, index) => {
              const isShowingUndo = linesShowingUndo.has(index) && line.undo !== undefined;
              const statement = statementOf(line, isShowingUndo);
              return (
                <div
                  key={index}
                  ref={(element) => {
                    lineElements.current[index] = element;
                  }}
                  className={`sx-line ${statement.run === undefined ? '' : 'is-runnable'} ${
                    ranLine?.line === index ? 'has-run' : ''
                  }`}
                >
                  {statement.run === undefined ? (
                    <span className="sx-gutter">{index + 1}</span>
                  ) : (
                    <button
                      type="button"
                      className="sx-run"
                      aria-label={`Run: ${statement.text}`}
                      onClick={() => {
                        takeOver();
                        runLine(index);
                      }}
                    >
                      <svg viewBox="0 0 12 12" aria-hidden="true">
                        <path d="M3.6 2v8L10 6Z" />
                      </svg>
                    </button>
                  )}
                  {/* A line that turns into its undo is a new line of code: it arrives as one */}
                  <code key={statement.text} className={line.undo === undefined ? '' : 'sx-turns'}>
                    {highlight(statement.text).map((token, tokenIndex) => (
                      <span key={tokenIndex} className={`sx-${token.kind}`}>
                        {token.text}
                      </span>
                    ))}
                    {ranLine?.line === index && <i key={ranLine.run} className="sx-spark" />}
                  </code>
                </div>
              );
            })}
          </div>
          <div className="sx-point" key={`${chapter.id}-point`}>
            <p>{chapter.point}</p>
            {chapter.also !== undefined && <p className="sx-also">{chapter.also}</p>}
          </div>
        </div>

        <div ref={panel} className="sx-panel rs-rise" style={riseOrder(4)}>
          {customPanel ?? <MissionPanel mission={mission} throttle={throttle.current} />}
          {onReport === undefined && (
            <div className="sx-reports">
              <span className="sx-reports-label">Reported</span>
              <div className="sx-reports-list">
                {reports.length === 0 && <span className="sx-report is-empty">nothing yet</span>}
                {reports.map((report) => (
                  <span key={report.id} className="sx-report">
                    <b>{report.type}</b>
                    {report.origin !== undefined && (
                      <span>
                        <i>origin</i> {report.origin}
                      </span>
                    )}
                    {report.triggeredBy !== undefined && report.triggeredBy !== '' && (
                      <span>
                        <i>triggeredBy</i> {report.triggeredBy}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div ref={ghostLayer} className="sx-ghosts" aria-hidden="true" />

      <svg className="sx-wires" aria-hidden="true">
        {wires.map((wire) => (
          <g key={wire.id}>
            <path className="sx-wire" d={wire.path} pathLength={1} />
            <circle className="sx-wire-dot" r={4} style={{ offsetPath: `path("${wire.path}")` }} />
          </g>
        ))}
      </svg>
    </div>
  );
}
