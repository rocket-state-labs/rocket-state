import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  launchPods,
  liftoff,
  pod,
  restorePods,
  satellite,
  type InstrumentationEvent,
  type Pod,
} from '../src';
import { getPodNode } from '../src/handle';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';

/** Number of subscribers currently attached to a pod (0 when none were ever attached). */
function countSubscribers(pod$: object): number {
  const subscribers = getPodNode(pod$).subscribers;
  if (subscribers === undefined) {
    return 0;
  }
  return subscribers instanceof Set ? subscribers.size : 1;
}

describe('stopping and starting again', () => {
  afterEach(() => {
    restorePods();
  });

  describe('satellite() returns [stop, start]', () => {
    it('does not run while stopped, and runs at once when started', () => {
      const fuel$ = pod(100);
      const seen: number[] = [];
      const [stop, start] = satellite(() => {
        seen.push(fuel$.get());
      });

      stop();
      fuel$.set(80);
      expect(seen).toEqual([100]);

      start();
      expect(seen).toEqual([100, 80]);
    });

    it('follows what it reads again after a start', () => {
      const fuel$ = pod(100);
      const seen: number[] = [];
      const [stop, start] = satellite(() => {
        seen.push(fuel$.get());
      });

      stop();
      start();
      fuel$.set(60);

      expect(seen).toEqual([100, 100, 60]);
    });

    it('does nothing when started while it is running', () => {
      const fuel$ = pod(100);
      const effect = vi.fn(() => void fuel$.get());
      const [, start] = satellite(effect);

      start();
      start();

      expect(effect).toHaveBeenCalledTimes(1);
      expect(countSubscribers(fuel$)).toBe(1);
    });

    it('does nothing when stopped twice in a row', () => {
      const fuel$ = pod(100);
      const cleanup = vi.fn();
      const [stop] = satellite(() => {
        fuel$.get();
        return cleanup;
      });

      stop();
      stop();

      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(countSubscribers(fuel$)).toBe(0);
    });

    it('runs once when started twice in a row', () => {
      const fuel$ = pod(100);
      const effect = vi.fn(() => void fuel$.get());
      const [stop, start] = satellite(effect);

      stop();
      start();
      start();

      expect(effect).toHaveBeenCalledTimes(2);
      expect(countSubscribers(fuel$)).toBe(1);
    });

    it('calls the cleanup of each run it started', () => {
      const fuel$ = pod(100);
      const cleanedUp: number[] = [];
      const [stop, start] = satellite(() => {
        const fuel = fuel$.get();
        return () => cleanedUp.push(fuel);
      });

      stop();
      fuel$.set(80);
      start();
      stop();

      expect(cleanedUp).toEqual([100, 80]);
    });

    it('reads what the effect reads now, not what it read before it was stopped', () => {
      const useReserve$ = pod(false);
      const main$ = pod(100);
      const reserve$ = pod(20);
      const seen: number[] = [];
      const [stop, start] = satellite(() => {
        seen.push(useReserve$.get() ? reserve$.get() : main$.get());
      });

      stop();
      useReserve$.set(true);
      start();
      main$.set(90);
      reserve$.set(10);

      expect(seen).toEqual([100, 20, 10]);
      expect(countSubscribers(main$)).toBe(0);
    });

    it('stays stopped when the effect throws as it is started', () => {
      const shouldFail$ = pod(false);
      const effect = vi.fn(() => {
        if (shouldFail$.get()) {
          throw new Error('no fuel');
        }
      });
      const [stop, start] = satellite(effect);

      stop();
      shouldFail$.set(true);

      expect(start).toThrow('no fuel');
      expect(countSubscribers(shouldFail$)).toBe(0);

      shouldFail$.set(false);
      start();
      expect(effect).toHaveBeenCalledTimes(3);
      expect(countSubscribers(shouldFail$)).toBe(1);
    });

    it('can be started inside a launch', () => {
      const fuel$ = pod(100);
      const seen: number[] = [];
      const [stop, start] = satellite(() => {
        seen.push(fuel$.get());
      });
      stop();

      launchPods(() => {
        fuel$.set(80);
        start();
        fuel$.set(60);
      });

      expect(seen).toEqual([100, 80, 60]);
    });
  });

  describe('a satellite stopped and started from inside its own run', () => {
    /** A satellite that opens a stream per run and closes it in its cleanup. */
    function followStream(restartFrom: 'effect' | 'cleanup') {
      const warehouse$ = pod('north');
      const openStreams = new Set<number>();
      let streamsOpened = 0;
      let hasRestarted = false;
      const controls = satellite(() => {
        const warehouse = warehouse$.get();
        const stream = ++streamsOpened;
        openStreams.add(stream);
        if (restartFrom === 'effect' && warehouse === 'south' && !hasRestarted) {
          hasRestarted = true;
          controls[0]();
          controls[1]();
        }
        return () => {
          openStreams.delete(stream);
          if (restartFrom === 'cleanup' && warehouse$.peek() === 'south' && !hasRestarted) {
            hasRestarted = true;
            controls[0]();
            controls[1]();
          }
        };
      });
      return { warehouse$, openStreams, controls };
    }

    it('has one stream open after its effect stopped and started it', () => {
      const { warehouse$, openStreams, controls } = followStream('effect');

      warehouse$.set('south');
      expect(openStreams.size).toBe(1);

      controls[0]();
      expect(openStreams.size).toBe(0);
    });

    it('has one stream open after its cleanup stopped and started it', () => {
      const { warehouse$, openStreams, controls } = followStream('cleanup');

      warehouse$.set('south');
      expect(openStreams.size).toBe(1);

      controls[0]();
      expect(openStreams.size).toBe(0);
    });

    it('runs again at once, after the run that stopped it, when started from its effect', () => {
      const fuel$ = pod(100);
      const runs: string[] = [];
      let hasRestarted = false;
      const controls = satellite(() => {
        const fuel = fuel$.get();
        if (fuel === 80 && !hasRestarted) {
          hasRestarted = true;
          controls[0]();
          controls[1]();
          runs.push('restarted');
          return;
        }
        runs.push(`run at ${fuel}`);
      });

      fuel$.set(80);

      expect(runs).toEqual(['run at 100', 'restarted', 'run at 80']);
    });

    it('follows what the restarted run read, and nothing the stopped run read', () => {
      const fuel$ = pod(100);
      const oxygen$ = pod(50);
      const effect = vi.fn();
      let hasRestarted = false;
      const controls = satellite(() => {
        effect(fuel$.get());
        if (fuel$.peek() === 80 && !hasRestarted) {
          hasRestarted = true;
          controls[0]();
          controls[1]();
          oxygen$.get();
        }
      });

      fuel$.set(80);
      oxygen$.set(40);

      expect(effect).toHaveBeenCalledTimes(3);
      expect(countSubscribers(oxygen$)).toBe(0);
      expect(countSubscribers(fuel$)).toBe(1);
    });

    it('stays stopped when its effect stops, starts and stops it again', () => {
      const fuel$ = pod(100);
      const effect = vi.fn();
      const cleanup = vi.fn();
      const controls = satellite(() => {
        effect();
        if (fuel$.get() === 80) {
          controls[0]();
          controls[1]();
          controls[0]();
        }
        return cleanup;
      });

      fuel$.set(80);
      fuel$.set(60);

      expect(effect).toHaveBeenCalledTimes(2);
      expect(cleanup).toHaveBeenCalledTimes(2);
      expect(countSubscribers(fuel$)).toBe(0);
    });

    it('meets the loop guard, not the end of the stack, when it restarts itself and throws on every run', () => {
      const fuel$ = pod(100);
      const effect = vi.fn();
      const controls = satellite(() => {
        effect();
        if (fuel$.get() === 80) {
          controls[0]();
          controls[1]();
          throw new Error('no fuel');
        }
      });

      expect(() => fuel$.set(80)).toThrow('no fuel');
      expect(effect.mock.calls.length).toBeLessThan(110);
      expect(countSubscribers(fuel$)).toBe(0);

      fuel$.set(60);
      controls[1]();
      expect(countSubscribers(fuel$)).toBe(1);
    });

    it('meets the loop guard, not the end of the stack, when it restarts itself on every run', () => {
      const fuel$ = pod(100);
      const controls = satellite(() => {
        if (fuel$.get() === 80) {
          controls[0]();
          controls[1]();
        }
      });

      expect(() => fuel$.set(80)).toThrow(
        'Rocket State: a satellite keeps updating a pod it reads',
      );
      controls[0]();
      expect(countSubscribers(fuel$)).toBe(0);
    });

    describe('when the run that asked for the start throws', () => {
      /** A stream per run, restarted once from `restartFrom`, which then throws. */
      function followStreamAndFail(restartFrom: 'effect' | 'cleanup') {
        const warehouse$ = pod('north');
        const openStreams = new Set<string>();
        const handoffError = new Error('the old stream failed');
        let hasRestarted = false;
        const restart = () => {
          hasRestarted = true;
          controls[0]();
          controls[1]();
          throw handoffError;
        };
        const controls = satellite(() => {
          const warehouse = warehouse$.get();
          if (restartFrom === 'effect' && warehouse === 'south' && !hasRestarted) {
            restart();
          }
          openStreams.add(warehouse);
          return () => {
            openStreams.delete(warehouse);
            if (restartFrom === 'cleanup' && warehouse$.peek() === 'south' && !hasRestarted) {
              restart();
            }
          };
        });
        return { warehouse$, openStreams, handoffError, controls };
      }

      it('throws its error to the write and is running again, when its effect threw', () => {
        const { warehouse$, openStreams, handoffError } = followStreamAndFail('effect');

        expect(() => warehouse$.set('south')).toThrow(handoffError);

        expect([...openStreams]).toEqual(['south']);
        warehouse$.set('east');
        expect([...openStreams]).toEqual(['east']);
      });

      it('throws its error to the write and is running again, when its cleanup threw', () => {
        const { warehouse$, openStreams, handoffError } = followStreamAndFail('cleanup');

        expect(() => warehouse$.set('south')).toThrow(handoffError);

        expect([...openStreams]).toEqual(['south']);
        warehouse$.set('east');
        expect([...openStreams]).toEqual(['east']);
      });

      it('throws the first error, and is stopped, when the restarted run throws too', () => {
        const fuel$ = pod(100);
        let runs = 0;
        const controls = satellite(() => {
          fuel$.get();
          runs += 1;
          if (runs === 2) {
            controls[0]();
            controls[1]();
            throw new Error('first failure');
          }
          if (runs === 3) {
            throw new Error('second failure');
          }
        });

        expect(() => fuel$.set(80)).toThrow('first failure');
        expect(runs).toBe(3);
        expect(countSubscribers(fuel$)).toBe(0);

        controls[1]();
        expect(countSubscribers(fuel$)).toBe(1);
      });

      it('is running again when the run of a start() asked for it and threw', () => {
        const fuel$ = pod(100);
        const seen: number[] = [];
        let shouldRestart = false;
        const controls = satellite(() => {
          const fuel = fuel$.get();
          if (shouldRestart) {
            shouldRestart = false;
            controls[0]();
            controls[1]();
            throw new Error('no fuel');
          }
          seen.push(fuel);
        });
        controls[0]();
        shouldRestart = true;

        expect(controls[1]).toThrow('no fuel');
        fuel$.set(80);

        expect(seen).toEqual([100, 100, 80]);
      });

      it('is running again when its cleanup starts it and throws as it is stopped from outside', () => {
        const fuel$ = pod(100);
        const seen: number[] = [];
        let shouldRestart = true;
        const controls = satellite(() => {
          seen.push(fuel$.get());
          return () => {
            if (shouldRestart) {
              shouldRestart = false;
              controls[1]();
              throw new Error('no fuel');
            }
          };
        });

        expect(controls[0]).toThrow('no fuel');
        fuel$.set(80);

        expect(seen).toEqual([100, 100, 80]);
      });

      it('keeps a listener that unsubscribes, subscribes and throws in its own call', () => {
        const count$ = pod(0);
        const heard: number[] = [];
        const controls = count$.onChange((count) => {
          heard.push(count);
          if (count === 1) {
            controls[0]();
            controls[1]();
            throw new Error('listener failed');
          }
        });

        expect(() => count$.set(1)).toThrow('listener failed');
        count$.set(2);

        expect(heard).toEqual([1, 2]);
        expect(countSubscribers(count$)).toBe(1);
      });

      it('waits again when a liftoff callback lands it and throws', () => {
        const ready$ = pod(false);
        const onReady = vi.fn();
        let hasLanded = false;
        const controls = liftoff(ready$, () => {
          onReady();
          if (!hasLanded) {
            hasLanded = true;
            ready$.set(false);
            controls[1]();
            throw new Error('not ready after all');
          }
        });

        expect(() => ready$.set(true)).toThrow('not ready after all');
        expect(countSubscribers(ready$)).toBe(1);
        ready$.set(true);

        expect(onReady).toHaveBeenCalledTimes(2);
        expect(countSubscribers(ready$)).toBe(0);
      });
    });

    it('stays started when a reaction that its start woke throws', () => {
      const fuel$ = pod(100);
      const gauge$ = pod(0);
      const failing = satellite(() => {
        if (gauge$.get() === 1) {
          throw new Error('gauge failed');
        }
      });
      const controls = satellite(() => {
        gauge$.set(fuel$.get() === 80 ? 1 : 0);
      });
      controls[0]();
      fuel$.set(80);

      expect(controls[1]).toThrow('gauge failed');
      expect(countSubscribers(fuel$)).toBe(1);
      failing[0]();
    });

    it('runs again when its cleanup starts it as it is stopped from outside', () => {
      const fuel$ = pod(100);
      const cleanup = vi.fn();
      let shouldRestart = true;
      const controls = satellite(() => {
        fuel$.get();
        return () => {
          cleanup();
          if (shouldRestart) {
            shouldRestart = false;
            controls[1]();
          }
        };
      });

      controls[0]();
      fuel$.set(80);
      controls[0]();

      expect(cleanup).toHaveBeenCalledTimes(3);
      expect(countSubscribers(fuel$)).toBe(0);
    });

    it('reports the restarted run to DevTools as a first run', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const fuel$ = pod(100, { identify: 'Fuel' });
      let hasRestarted = false;
      const controls = satellite(
        () => {
          if (fuel$.get() === 80 && !hasRestarted) {
            hasRestarted = true;
            controls[0]();
            controls[1]();
          }
        },
        { identify: 'Gauge' },
      );

      fuel$.set(80);
      setInstrumentationListener(undefined);

      const runs = events.filter((event) => event.source === 'satellite');
      expect(runs.map((event) => event.triggeredBy)).toEqual([[], ['Fuel'], []]);
    });
  });

  describe('.onChange() returns [unsubscribe, subscribe]', () => {
    it('hears nothing while unsubscribed and nothing at the moment it subscribes again', () => {
      const count$ = pod(0);
      const listener = vi.fn();
      const [unsubscribe, subscribe] = count$.onChange(listener);

      unsubscribe();
      count$.set(1);
      subscribe();

      expect(listener).not.toHaveBeenCalled();
    });

    it('gives the value at the moment it subscribed again as the previous value', () => {
      const count$ = pod(0);
      const calls: Array<[number, number]> = [];
      const [unsubscribe, subscribe] = count$.onChange((value, previousValue) => {
        calls.push([value, previousValue]);
      });

      count$.set(1);
      unsubscribe();
      count$.set(5);
      subscribe();
      count$.set(6);

      expect(calls).toEqual([
        [1, 0],
        [6, 5],
      ]);
    });

    it('does nothing when subscribed twice in a row', () => {
      const count$ = pod(0);
      const listener = vi.fn();
      const [unsubscribe, subscribe] = count$.onChange(listener);

      unsubscribe();
      subscribe();
      subscribe();
      count$.set(1);

      expect(listener).toHaveBeenCalledTimes(1);
      expect(countSubscribers(count$)).toBe(1);
    });

    it('does nothing when unsubscribed twice in a row', () => {
      const count$ = pod(0);
      const listener = vi.fn();
      const [unsubscribe] = count$.onChange(listener);

      unsubscribe();
      unsubscribe();
      count$.set(1);

      expect(listener).not.toHaveBeenCalled();
      expect(countSubscribers(count$)).toBe(0);
    });

    it('does nothing when subscribed while it is listening', () => {
      const count$ = pod(0);
      const calls: Array<[number, number]> = [];
      const [, subscribe] = count$.onChange((value, previousValue) => {
        calls.push([value, previousValue]);
      });

      count$.set(1);
      subscribe();
      count$.set(2);

      expect(calls).toEqual([
        [1, 0],
        [2, 1],
      ]);
    });

    it('hears the next change once after it unsubscribed and subscribed again in its own call', () => {
      const count$ = pod(0);
      const calls: Array<[number, number]> = [];
      const controls = count$.onChange((value, previousValue) => {
        calls.push([value, previousValue]);
        if (value === 1) {
          controls[0]();
          controls[1]();
        }
      });

      count$.set(1);
      count$.set(2);

      expect(calls).toEqual([
        [1, 0],
        [2, 1],
      ]);
      expect(countSubscribers(count$)).toBe(1);
    });

    it('works the same on a computed pod and on a read-only view', () => {
      const count$ = pod(1);
      const doubled$ = pod(() => count$.get() * 2);
      const onDoubled = vi.fn();
      const onView = vi.fn();
      const [stopDoubled, startDoubled] = doubled$.onChange(onDoubled);
      const [stopView, startView] = count$.readonly().onChange(onView);

      stopDoubled();
      stopView();
      count$.set(2);
      startDoubled();
      startView();
      count$.set(3);

      expect(onDoubled.mock.calls).toEqual([[6, 4]]);
      expect(onView.mock.calls).toEqual([[3, 2]]);
    });
  });

  describe('liftoff(source, onReady) returns [cancel, land]', () => {
    it('fires again for the next time the source becomes truthy after landing', () => {
      const isDocked$ = pod(false);
      const onDocked = vi.fn();
      const [, land] = liftoff(isDocked$, onDocked);

      isDocked$.set(true);
      isDocked$.set(false);
      land();
      expect(onDocked).toHaveBeenCalledTimes(1);

      isDocked$.set(true);
      expect(onDocked).toHaveBeenCalledTimes(2);
    });

    it('fires once per landing, however often the source turns truthy', () => {
      const isDocked$ = pod(false);
      const onDocked = vi.fn();
      const [, land] = liftoff(isDocked$, onDocked);

      isDocked$.set(true);
      isDocked$.set(false);
      land();
      isDocked$.set(true);
      isDocked$.set(false);
      isDocked$.set(true);

      expect(onDocked).toHaveBeenCalledTimes(2);
      expect(countSubscribers(isDocked$)).toBe(0);
    });

    it('fires at once when it lands while the source is truthy', () => {
      const token$ = pod('abc');
      const tokens: string[] = [];
      const [, land] = liftoff(token$, (token) => tokens.push(token));

      land();

      expect(tokens).toEqual(['abc', 'abc']);
    });

    it('does nothing when landing while it is still waiting', () => {
      const isDocked$ = pod(false);
      const onDocked = vi.fn();
      const [, land] = liftoff(isDocked$, onDocked);

      land();
      land();
      isDocked$.set(true);

      expect(onDocked).toHaveBeenCalledTimes(1);
    });

    it('waits again after a cancel when it lands', () => {
      const isDocked$ = pod(false);
      const onDocked = vi.fn();
      const [cancel, land] = liftoff(isDocked$, onDocked);

      cancel();
      cancel();
      isDocked$.set(true);
      expect(onDocked).not.toHaveBeenCalled();

      isDocked$.set(false);
      land();
      isDocked$.set(true);
      expect(onDocked).toHaveBeenCalledTimes(1);
    });

    it('can land from inside its own callback, for the next time', () => {
      const queue$ = pod<string[]>([]);
      const handled: string[] = [];
      const controls = liftoff(
        () => queue$.get()[0],
        (first) => {
          handled.push(first);
          queue$.set((queue) => queue.slice(1));
          controls[1]();
        },
      );

      queue$.set(['a', 'b']);
      queue$.push('c');

      expect(handled).toEqual(['a', 'b', 'c']);
    });

    it('holds on to no pod it waited for once it has fired, while its land function is kept', async () => {
      setFlagsFromString('--expose-gc');
      const collectGarbage = runInNewContext('gc') as () => void;
      /** Opens a workspace, waits for it to be ready, closes it and keeps only `land`. */
      function openWorkspace() {
        const active: { workspace$?: Pod<{ status: string }> } = {
          workspace$: pod({ status: 'opening' }),
        };
        const workspace = new WeakRef(active.workspace$!);
        const [, land] = liftoff(
          () => active.workspace$?.status.get() === 'ready',
          () => {},
        );
        active.workspace$!.status.set('ready');
        delete active.workspace$;
        return { workspace, land };
      }
      const { workspace, land } = openWorkspace();

      for (let attempt = 0; attempt < 10 && workspace.deref() !== undefined; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        collectGarbage();
      }

      expect(workspace.deref() === undefined).toBe(true);
      expect(land).toBeTypeOf('function');
    });
  });
});
