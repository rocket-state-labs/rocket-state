import type { WireEvent } from './wire';

/**
 * What the server keeps of each label the app reports state under, as its events
 * arrive: `status` lists them, so an agent sees what is connected, what is quiet, what
 * ended, and where two stores were given one label.
 */
export interface LabelRecord {
  /** The source of its latest report (`pod`, `redux`, `useState`). */
  source: string;
  /** Every source that has reported under the label: more than one overwrite each other. */
  sources: Set<string>;
  /** The id of its latest event. */
  lastEventId: number;
  /**
   * When its value last changed (or it ended), by this server's clock: the app's may be
   * another device's.
   */
  lastChangedAt: number;
  eventCount: number;
  /** The id of the event that ended it, while it is ended: a later report makes it live again. */
  endedAtEventId: number | undefined;
  /**
   * Reports since its value last changed that carried the same content again, and were
   * not stored as events (see `saysNothing` in `eventStore.ts`). Many of them are a value
   * made anew on every render: an unstable memo, a dependency that changes identity.
   */
  unchangedRepeats: number;
  /** When the latest of those arrived, by this server's clock. */
  lastRepeatReceivedAt: number | undefined;
}

/**
 * Notes an event that reports the state of its label, or ends it. `changedValue` says
 * whether its value is another than before, which starts the count of repeats again.
 */
export function noteLabelEvent(
  records: Map<string, LabelRecord>,
  event: WireEvent,
  id: number,
  receivedAt: number,
  changedValue: boolean,
): void {
  const record = records.get(event.identify) ?? {
    source: event.source,
    sources: new Set<string>(),
    lastEventId: id,
    lastChangedAt: receivedAt,
    eventCount: 0,
    endedAtEventId: undefined,
    unchangedRepeats: 0,
    lastRepeatReceivedAt: undefined,
  };
  record.source = event.source;
  record.sources.add(event.source);
  record.lastEventId = id;
  record.eventCount += 1;
  record.endedAtEventId = event.ended === true ? id : undefined;
  if (changedValue) {
    record.lastChangedAt = receivedAt;
    record.unchangedRepeats = 0;
    record.lastRepeatReceivedAt = undefined;
  }
  records.set(event.identify, record);
}

/** Notes a report of `label` that carried its content again, and was not stored. */
export function noteUnchangedRepeat(
  records: Map<string, LabelRecord>,
  label: string,
  receivedAt: number,
): void {
  // (Only a label with a record is ever left out: its first report made one)
  const record = records.get(label) as LabelRecord;
  record.unchangedRepeats += 1;
  record.lastRepeatReceivedAt = receivedAt;
}

/** Whether `label` was reported, and then ended. */
export function hasEnded(records: Map<string, LabelRecord>, label: string): boolean {
  return records.get(label)?.endedAtEventId !== undefined;
}
