import type { NodeState } from '../visual/VisualNode.vue';

/**
 * A step drawing of the Agent pages, written as data: where its tiles and wires are, and what
 * each step changes. `AgentFlow.vue` draws any of them in `<StepFrame>`, so every drawing of the
 * arm has one look, the look of the other step drawings of the site.
 *
 * What a tile says is what the real server, sender or adapter does (`src/mcp/`,
 * `src/devtools/`, `src/adapters/`): an event type, a tool, a field. Keep it so.
 */

/** A tile, where it stands for the whole drawing. */
export interface FlowTile {
  id: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  label: string;
}

/** A wire, drawn in the direction things travel along it. */
export interface FlowWire {
  id: string;
  d: string;
}

/** What a tile shows in one step. A tile a step does not name is idle, with no value. */
export interface TileInStep {
  value?: string;
  state?: NodeState;
  note?: string;
  notePlace?: 'right' | 'left' | 'below';
  /** A label for this step only, in place of the tile's own. */
  label?: string;
  count?: number;
}

/** A word on the drawing: `quiet` for a name, otherwise orange, for what is happening. */
export interface FlowNote {
  x: number;
  y: number;
  text: string;
  anchor?: 'start' | 'middle' | 'end';
  isQuiet?: boolean;
}

export interface FlowFrame {
  caption: string;
  /** The line of the code that runs in this step, from 0. */
  line?: number;
  tiles: Record<string, TileInStep>;
  /** Tiles not drawn in this step. */
  hidden?: string[];
  /** Wires a signal runs down in this step; `lit` are orange without one. */
  pulses?: string[];
  lit?: string[];
  /** Wires that play no part in this step, drawn faint; `cut` are not drawn. */
  dim?: string[];
  cut?: string[];
  notes?: FlowNote[];
}

export interface AgentFlowScript {
  /** The file name in the editor's bar. */
  title: string;
  code: string[];
  /** What a screen reader is told the drawing shows. */
  description: string;
  /** Height of the drawing, which is always 640 wide. */
  height: number;
  tiles: FlowTile[];
  wires: FlowWire[];
  frames: FlowFrame[];
  /** Words that stay in every step: the names of the drawing's columns. */
  headings?: FlowNote[];
}
