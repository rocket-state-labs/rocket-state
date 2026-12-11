import { sentEvents, type SentRequest } from './mcpRequests';

/**
 * Every event the requests carried, as its label, with ` ended` after the label of an
 * event that told the server the label ended: `['Shop', 'Shop', 'Shop ended']`. It shows
 * in one list what was reported, that the ending was sent once, and that nothing followed.
 * (An ending carries no value: one that did would read `Shop ended with a value`)
 */
export function labelsAndEndings(requests: ReadonlyArray<SentRequest>): string[] {
  return sentEvents(requests).map((event) => {
    if (!('ended' in event)) {
      return event.identify;
    }
    return 'value' in event ? `${event.identify} ended with a value` : `${event.identify} ended`;
  });
}
