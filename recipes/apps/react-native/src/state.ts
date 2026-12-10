import AsyncStorage from '@react-native-async-storage/async-storage';
import { launchPods, origin, persist, pod, type Origin } from 'rocket-state';
import { asyncPod, onCancel } from 'rocket-state/async';

export interface Step {
  id: number;
  title: string;
  done: boolean;
}

// Kept on the device. AsyncStorage answers later, so the pod starts with these steps
// and takes the stored ones when they arrive: `checklist$.isHydrated` says when.
export const checklist$ = pod(
  {
    steps: [
      { id: 1, title: 'Fuel pressure nominal', done: false },
      { id: 2, title: 'Crew strapped in', done: false },
      { id: 3, title: 'Tower clear', done: false },
    ] as Step[],
    filter: 'all' as 'all' | 'open',
  },
  { identify: 'Checklist', persist: persist({ key: 'checklist', storage: AsyncStorage }) },
);

export const shown$ = pod(() => {
  const showsOpenOnly = checklist$.filter.get() === 'open';
  return checklist$.steps.get().filter((step) => !showsOpenOnly || !step.done);
});

export const progress$ = pod(
  () => {
    const steps = checklist$.steps.get();
    const done = steps.filter((step) => step.done).length;
    return { done, total: steps.length, isGo: steps.length > 0 && done === steps.length };
  },
  { identify: 'Progress' },
);

export function toggle(id: number, from: Origin = origin('checklist.toggle')): void {
  const index = checklist$.steps.peek().findIndex((step) => step.id === id);
  if (index >= 0) {
    checklist$.steps[index].done.set((done) => !done, from);
  }
}

export function addStep(title: string, from: Origin = origin('checklist.addStep')): void {
  const nextId = Math.max(0, ...checklist$.steps.peek().map((step) => step.id)) + 1;
  checklist$.steps.push({ id: nextId, title, done: false }, from);
}

export function clearDone(from: Origin = origin('checklist.clearDone')): void {
  launchPods(() => {
    checklist$.steps.remove((step) => step.done);
    checklist$.filter.set('all');
  }, from);
}

/** A request with cancellation: a newer one, or the screen closing, stops the older. */
export const forecast$ = asyncPod(
  async (site: string) => {
    const controller = new AbortController();
    onCancel(() => controller.abort());
    const response = await fetch(`https://example.com/forecast?site=${encodeURIComponent(site)}`, {
      signal: controller.signal,
    });
    return (await response.json()) as { windKmh: number };
  },
  { identify: 'Forecast' },
);
