/**
 * Data shared by every micro-benchmark, so that all three libraries always work on
 * exactly the same values. Labels are deterministic (no `Math.random`), so runs are
 * reproducible and no library gets a luckier data set.
 */

export interface Row {
  id: number;
  label: string;
}

export interface NestedRecord {
  id: number;
  user: {
    name: string;
    profile: {
      name: string;
      age: number;
    };
  };
  tags: string[];
}

export interface DeepRecord {
  a: { b: { c: { d: { e: number } } } };
}

const ADJECTIVES = [
  'pretty',
  'large',
  'big',
  'small',
  'tall',
  'short',
  'long',
  'handsome',
  'plain',
  'quaint',
];
const COLOURS = [
  'red',
  'yellow',
  'blue',
  'green',
  'pink',
  'brown',
  'purple',
  'white',
  'black',
  'orange',
];
const NOUNS = [
  'table',
  'chair',
  'house',
  'bbq',
  'desk',
  'car',
  'pony',
  'cookie',
  'sandwich',
  'burger',
];

let nextRowId = 1;

/** `count` rows with fresh, never reused ids (like krausest's `buildData`). */
export function buildRows(count: number): Row[] {
  const rows = new Array<Row>(count);
  for (let index = 0; index < count; index += 1) {
    const id = nextRowId;
    nextRowId += 1;
    rows[index] = {
      id,
      label: `${ADJECTIVES[id % ADJECTIVES.length]} ${COLOURS[(id >> 3) % COLOURS.length]} ${NOUNS[(id >> 6) % NOUNS.length]}`,
    };
  }
  return rows;
}

export function buildNestedRecord(index: number): NestedRecord {
  return {
    id: index,
    user: { name: `user ${index}`, profile: { name: `profile ${index}`, age: index % 100 } },
    tags: ['a', 'b'],
  };
}

export function buildNestedRecords(count: number): NestedRecord[] {
  const records = new Array<NestedRecord>(count);
  for (let index = 0; index < count; index += 1) {
    records[index] = buildNestedRecord(index);
  }
  return records;
}

export function buildDeepRecords(count: number): DeepRecord[] {
  const records = new Array<DeepRecord>(count);
  for (let index = 0; index < count; index += 1) {
    records[index] = { a: { b: { c: { d: { e: index } } } } };
  }
  return records;
}

/** `[0, 1, ..., count - 1]` */
export function buildNumbers(count: number): number[] {
  return Array.from({ length: count }, (_unused, index) => index);
}
