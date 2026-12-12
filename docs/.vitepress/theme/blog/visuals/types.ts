/**
 * The data each kind of article visual is drawn from. An article's module builds these from its
 * capture and the repository's data (`theme/blog/articles/<slug>/`), and its Markdown names one by
 * id: `<BlogVisual id="blind.timeline" />`. Every kind is a short sequence of captioned steps in
 * `StepFrame`; the Markdown copy of a page writes each as text (`visualMarkdown.ts`).
 */

/** What every visual has: the name on its frame, what it shows in words, and where it is read from. */
interface VisualBase {
  title: string;
  /** The whole drawing in one sentence, for a screen reader and the Markdown copy. */
  alt: string;
  /** Where its data come from, shown under it in small type. */
  source?: string;
}

// ------------------------------------------------------------------ a matrix

export interface MatrixCell {
  /** A tick or an empty mark; or a short text, where a part in backticks is set as code. */
  mark?: 'yes' | 'no';
  text?: string;
}

export interface MatrixRow {
  /** The row's name; a part in backticks is set as code: "`add` refused it". */
  label: string;
  cells: MatrixCell[];
}

export interface MatrixStep {
  caption: string;
  /** How many rows are shown, from the top. A row not yet shown keeps its place, faint. */
  rows: number;
  /** How many columns of the shown rows are filled, from the left. */
  columns: number;
  /** The rows drawn in orange: the one the story is about. */
  lit?: number[];
  /** Everything drawn quietly: the hand-off to what comes next. */
  isQuiet?: boolean;
}

export interface MatrixData extends VisualBase {
  kind: 'matrix';
  /** The heading of the first column, over the rows' labels. */
  corner: string;
  columns: string[];
  rows: MatrixRow[];
  steps: MatrixStep[];
}

// ---------------------------------------------------------------- a timeline

export interface TimelineEvent {
  at: number;
  label: string;
  /** What it changed, a short line each: `+ items[0] "fuel-cell"`; none for a write that changed nothing. */
  changes: string[];
  /** What the screen showed after it. */
  badge: string;
  /** The event the story is about: drawn orange once reached. */
  isCulprit?: boolean;
}

export interface TimelineRun {
  /** Its name, when several runs are stacked: `Replace`, `Merge`. */
  label?: string;
  events: TimelineEvent[];
}

export interface TimelineStep {
  caption: string;
  /** For each run, how many of its events the cursor has reached. */
  reached: number[];
  /** An event (by its place in each run) whose changes are drawn out: what differs between runs. */
  focus?: number;
}

export interface TimelineData extends VisualBase {
  kind: 'timeline';
  unit: string;
  from: number;
  to: number;
  /** A pale marker before the events: what set them going. */
  origin?: { at: number; text: string };
  /** A dashed arrow from one moment to another: something that took that long. */
  arrow?: { from: number; to: number; text: string };
  runs: TimelineRun[];
  steps: TimelineStep[];
}

// ---------------------------------------------------------- an agent console

export interface ConsoleEntry {
  tool: string;
  /** Its arguments as the call sent them. */
  args: string;
  /** What it returned, line by line, as the console shows it. */
  lines: string[];
  /** The lines (from 0, end not included) the story is about. */
  lit?: [number, number];
  /** The result is shortened: fields left out are named in `note`. */
  trimmed?: string;
}

export interface ConsoleStep {
  caption: string;
  /** How many calls are shown. 0 shows the prompt alone, or no call at all without one. */
  calls: number;
  isLit?: boolean;
}

export interface ConsoleData extends VisualBase {
  kind: 'console';
  /** What was typed at the prompt. Without one (no prompt was typed), the prompt row is not drawn. */
  prompt?: string;
  /** A note in the corner: who made the calls. */
  note: string;
  entries: ConsoleEntry[];
  steps: ConsoleStep[];
}

// ----------------------------------------------------- who talks to whom

/** One party: the agent's client, the app's store, the server, a browser tool. */
export interface FlowParty {
  id: string;
  label: string;
  /** A second line under the label: the library, the tool, the address. */
  detail?: string;
  /** Where it sits: in the app (left), between (middle), with the agent (right). */
  column: 0 | 1 | 2;
  /** Its row in that column, from the top. */
  row: number;
  isOurs?: boolean;
}

export interface FlowLink {
  from: string;
  to: string;
  label: string;
  /** A link that is not there: drawn dashed and struck, for what is not seen. */
  isAbsent?: boolean;
}

export interface FlowStep {
  caption: string;
  /** The links shown so far, in order; the last one is the one travelling now. */
  links: number;
}

export interface FlowData extends VisualBase {
  kind: 'flow';
  /** The headings of the three columns. */
  columns: [string, string, string];
  parties: FlowParty[];
  links: FlowLink[];
  steps: FlowStep[];
}

// ------------------------------------------------------- an article's own drawing

/**
 * A drawing no kind of the kit makes: a Vue component in the article's own folder
 * (`articles/<slug>/<Name>.vue`) that draws itself in `StepFrame` with these steps' captions.
 */
export interface DrawingData extends VisualBase {
  kind: 'drawing';
  /** The component's file name without `.vue`: `Handshake` for `articles/<slug>/Handshake.vue`. */
  component: string;
  /** What it shows, as Markdown, for the page's Markdown copy. */
  markdown: string;
  steps: Array<{ caption: string }>;
}

export type VisualData = MatrixData | TimelineData | ConsoleData | FlowData | DrawingData;
