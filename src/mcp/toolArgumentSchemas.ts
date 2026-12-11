import { LARGEST_MOST_CHARACTERS } from './budget';
import { EVENT_SOURCES } from './eventFilters';

/**
 * The arguments several tools share, as their schemas describe them to the model.
 * The schemas are the list of what a tool takes: an argument not in them is refused.
 */

export interface ObjectSchema {
  type: 'object';
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
}

export function objectSchema(
  properties: Record<string, unknown>,
  required: string[] = [],
): ObjectSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}

export const SINCE = {
  type: 'string',
  description:
    'A cursor from an earlier result ("cursor" of status, get_state or a page of events). Only events after it are returned. A cursor of a session that is over returns everything of the new session.',
};

/** The name every result gives a cursor: taken as `since`, which means the same. */
export const CURSOR = { type: 'string', description: 'The same as "since".' };

export const MATCH = {
  type: 'string',
  description:
    'Part of an event type ("redux/Shop", "pod/Cart", "broadcast/checkout started") or of an origin ("AddButton"), in any case.',
};

/** A string, or a list of strings any one of which will do. */
function oneOrMore(item: Record<string, unknown>, description: string) {
  return { anyOf: [item, { type: 'array', items: item, minItems: 1 }], description };
}

const SOURCE = oneOrMore(
  { type: 'string', enum: EVENT_SOURCES },
  'Only events of this source ("redux", "zustand", "useState", "pod", "broadcast"), or of one of these.',
);

const LABEL = oneOrMore(
  { type: 'string' },
  'Only events of this label, exactly ("Shop", "Cart"), or of one of these.',
);

const PATH = oneOrMore(
  { type: 'string' },
  'Only events that changed something at, below or above this path, or were triggered there: "Cart.items" takes a change of "Cart.items[3].qty" and of the whole "Cart".',
);

const ACTION = oneOrMore(
  { type: 'string' },
  'Only events whose action type (or action, when it is a string) contains this, in any case: "fulfilled" waits for a request to finish.',
);

const ERROR = {
  type: 'boolean',
  enum: [true],
  description:
    "true: only events that carry an error (a store's action that threw, an uncaught error, a failed reaction).",
};

/** `source`, `label`, `path`, `action` and `error`: what an event must be. */
export const FILTERS = {
  source: SOURCE,
  label: LABEL,
  path: PATH,
  action: ACTION,
  error: ERROR,
  except: {
    type: 'object',
    properties: { source: SOURCE, label: LABEL, path: PATH, action: ACTION, error: ERROR },
    additionalProperties: false,
    description:
      'Leaves out events that meet any of these, as the filters of the same names read them: { "action": "tick" }, { "label": ["Clock", "Mouse"] }, { "error": true }.',
  },
};

export const DEPTH = {
  type: 'integer',
  minimum: 0,
  maximum: 12,
  description: 'How many levels of nested values to show (default 4). Deeper levels are summed up.',
};

export const MAX_CHARS = {
  type: 'integer',
  minimum: 2000,
  maximum: LARGEST_MOST_CHARACTERS,
  description: `The most characters the result may take (default 24000, at most ${LARGEST_MOST_CHARACTERS}). A larger result is shown less deep, and says so.`,
};

export const DETAIL = {
  type: 'string',
  enum: ['paths', 'changes'],
  description:
    '"paths" (the default) lists the paths each event changed; "changes" also gives each change\'s value before and after, so no get_event is needed.',
};
