import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods } from 'rocket-state';
import { trackHistory } from './time-travel';

describe('undo, redo and jumping to an earlier state', () => {
  afterEach(() => {
    restorePods();
  });

  it('undoes and redoes changes made anywhere inside the pod', () => {
    const document$ = pod({ title: 'Draft', lines: ['one'] });
    const history = trackHistory(document$);

    document$.title.set('Launch plan');
    document$.lines.push('two');
    history.undo();
    expect(document$.get()).toEqual({ title: 'Launch plan', lines: ['one'] });

    history.undo();
    expect(document$.title.get()).toBe('Draft');
    history.redo();
    history.redo();
    expect(document$.get()).toEqual({ title: 'Launch plan', lines: ['one', 'two'] });
    history.stop();
  });

  it('counts a launch as one step', () => {
    const document$ = pod({ title: 'Draft', lines: ['one'] });
    const history = trackHistory(document$);

    launchPods(() => {
      document$.title.set('Plan');
      document$.lines.push('two');
    });

    expect(history.steps$.states.get()).toHaveLength(2);
    history.undo();
    expect(document$.get()).toEqual({ title: 'Draft', lines: ['one'] });
    history.stop();
  });

  it('drops the states ahead when a change is made after going back', () => {
    const count$ = pod(0);
    const history = trackHistory(count$);
    count$.set(1);
    count$.set(2);

    history.undo();
    count$.set(10);

    expect(history.steps$.get()).toEqual({
      states: [0, 1, 10],
      current: 2,
      canUndo: true,
      canRedo: false,
    });
    history.stop();
  });

  it('jumps to any step, and keeps the unchanged parts as the very same objects', () => {
    const document$ = pod({ author: { name: 'Ada' }, title: 'Draft' });
    const authorAtStart = document$.author.get();
    const history = trackHistory(document$);
    document$.title.set('One');
    document$.title.set('Two');

    history.jumpTo(0);

    expect(document$.title.get()).toBe('Draft');
    expect(document$.author.get()).toBe(authorAtStart);
    history.stop();
  });

  it('keeps no more states than its limit', () => {
    const count$ = pod(0);
    const history = trackHistory(count$, 3);

    for (let value = 1; value <= 5; value += 1) {
      count$.set(value);
    }

    expect(history.steps$.states.get()).toEqual([3, 4, 5]);
    history.stop();
  });
});
