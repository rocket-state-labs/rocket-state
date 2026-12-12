import capture from './captured/capture.json' with { type: 'json' };
import { callOf, eventsOf, inWords, type Capture, type CapturedEvent, type CapturedRun } from '../capture.ts';

/**
 * The story of "The Problem With AI Coding Isn't Just Intelligence. It's Visibility.", as its
 * capture tells it: one product list run with an empty server answer (`empty`), with an answer
 * whose field is spelled `in_stock` (`renamed`), and with the one-name fix (`fixed`); and a
 * promotion whose write is exact (`promo`). The cover, the visuals and the figures are read here.
 */
export const CAPTURE = capture as unknown as Capture;
export const EMPTY: CapturedRun = CAPTURE.runs.empty;
export const RENAMED: CapturedRun = CAPTURE.runs.renamed;
export const FIXED: CapturedRun = CAPTURE.runs.fixed;
export const PROMO: CapturedRun = CAPTURE.runs.promo;

export interface Product {
  id: string;
  name: string;
  in_stock: boolean;
}

/** A run's `fulfilled` event: what the server's answer did to the store. */
export function fulfilledOf(run: CapturedRun): CapturedEvent & { action: { type: string; payload: Product[] } } {
  const found = eventsOf(run).find((event) => event.action?.type === 'products/load/fulfilled');
  if (found === undefined) throw new Error(`The run "${run.name}" has no fulfilled event`);
  return found as CapturedEvent & { action: { type: string; payload: Product[] } };
}

/** What the screen printed, without the `screen: ` the demo puts before each line. */
export function screenOf(run: CapturedRun): string[] {
  return run.screen.map((line) => line.replace(/^screen: /, ''));
}

export const EMPTY_EVENT = fulfilledOf(EMPTY);
export const RENAMED_EVENT = fulfilledOf(RENAMED);
export const FIXED_EVENT = fulfilledOf(FIXED);

/** The promotion's one write: the cart's total before and after. */
export const PROMO_EVENT = eventsOf(PROMO)[0];
const PROMO_CHANGE = (PROMO_EVENT.changes ?? [])[0] as { path: string; before: number; after: number };
export { PROMO_CHANGE };

/**
 * What the written rule gives: 5 off first, then 10 percent (the comment above the reducer in
 * `promo-app.mjs`). The reducer takes 10 percent first; the event shows what it did.
 */
export const BY_THE_RULE = Math.round((PROMO_CHANGE.before - 5) * 0.9 * 100) / 100;

/** The paths the fix's `fulfilled` event added, in order. */
const ADDED = (FIXED_EVENT.changes ?? []).filter((change) => !('before' in change)).map((change) => change.path);

/** The release the capture was made with, as the site names a version (`0.1 alpha`). */
export function releaseLabel(version: string): string {
  const parts = /^(\d+)\.(\d+)\.\d+(?:-([0-9A-Za-z]+))?/.exec(version);
  if (parts === null) return version;
  const majorMinor = `${parts[1]}.${parts[2]}`;
  return parts[3] === undefined ? majorMinor : `${majorMinor} ${parts[3]}`;
}

/** The labels `status` lists for the product list. */
export const LABELS = (callOf(RENAMED, 'status').result as { labelledPods: string[] }).labelledPods;

/** The figures the article's sentences read (`<Fact name="vis.promoAfter" />`). */
export const FACTS: Record<string, string> = {
  fulfilledMs: inWords(RENAMED_EVENT.msSinceSessionStart),
  fixedFirst: ADDED[0] ?? '',
  fixedSecond: (ADDED[1] ?? '').replace(/^Shop\.products\./, ''),
  fixedScreen: screenOf(FIXED)[screenOf(FIXED).length - 1],
  promoBefore: inWords(PROMO_CHANGE.before),
  promoAfter: inWords(PROMO_CHANGE.after),
  promoByRule: inWords(BY_THE_RULE),
  toolkit: CAPTURE.capturedWith.libraries['@reduxjs/toolkit'],
  node: CAPTURE.capturedWith.node,
  release: releaseLabel(CAPTURE.capturedWith.release),
};
