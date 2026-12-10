import {
  emitInstrumentationEvent,
  type InstrumentationLabel,
  type ReactionCause,
} from './instrumentation';
import {
  beginLaunch,
  endLaunch,
  haveDependenciesChanged,
  launchPods,
  NO_DEPENDENCIES,
  queueSubscriber,
  runUntracked,
  runWithTracking,
  type QueuedSubscriber,
  type ReactiveSubscriber,
  type TrackableSource,
} from './tracking';
import type {
  LiftoffControls,
  LiftoffOptions,
  PodSource,
  SatelliteCleanup,
  SatelliteEffect,
  SatelliteControls,
  SatelliteOptions,
  Truthy,
} from './types';

/**
 * A reactive effect: runs once, remembers every pod it read, and re-runs after
 * any of them changes. All fields are assigned in the constructor, in the same
 * order, so every instance shares one hidden class.
 */
export class Satellite implements ReactiveSubscriber, QueuedSubscriber {
  dependencies: Map<TrackableSource, number>;
  isSubscribed: boolean;
  private readonly effect: SatelliteEffect;
  /** Read by the DevTools bridge too, to name this satellite as the origin of a write it makes. */
  readonly identify: InstrumentationLabel | undefined;
  /** The function returned by the latest run, waiting to be called before the next one. */
  cleanup: SatelliteCleanup | undefined;
  /** `true` while `run()` is calling the cleanup or the effect: a start must then wait. */
  isMidRun: boolean;
  /**
   * A start is owed: the next run is made as a first run. Started from inside its own
   * run, that run puts it in line for the flush when it is over.
   */
  isStartOwed: boolean;
  /**
   * `true` for the satellite of an `onChange` listener, whose effect reads its one pod
   * on every run: a run records into the map the run before filled (`runWithTracking`).
   */
  readonly readsAlike: boolean;

  constructor(
    effect: SatelliteEffect,
    identify: InstrumentationLabel | undefined,
    readsAlike = false,
  ) {
    this.dependencies = NO_DEPENDENCIES;
    this.isSubscribed = true;
    this.effect = effect;
    this.identify = identify;
    this.cleanup = undefined;
    this.isMidRun = false;
    // (A new satellite is owed its first run)
    this.isStartOwed = true;
    this.readsAlike = readsAlike;
  }

  /** A pod we read was updated: wait for the launch to close, then decide whether to re-run. */
  onDependencyChanged(): void {
    queueSubscriber(this);
  }

  /**
   * Runs the effect — always on the first run, afterwards only if a dependency
   * really holds a new value. A computed pod that was recalculated to an equal
   * result therefore does not wake its readers.
   *
   * A satellite never runs inside its own run. One that its cleanup or its effect
   * stops and starts again is started when the run in progress is over: started
   * inside it, its cleanup was overwritten by the cleanup of the run around it, and
   * whatever that cleanup was to close stayed open for good. The start is made
   * whatever the run did after asking for it, also when it threw: the error goes to
   * whoever the run's error belongs to, and the start is the next run in the flush
   * (so a satellite that restarts itself on every run meets the loop guard, not the
   * end of the stack).
   */
  run(): void {
    let isFailedStart = this.isStartOwed;
    if (!(isFailedStart || (this.isSubscribed && haveDependenciesChanged(this)))) {
      return;
    }
    this.isSubscribed = true;
    this.isStartOwed = false;
    this.isMidRun = true;
    try {
      runCleanup(this);
      // (Stopped by the cleanup, there is no run to make)
      if (this.isSubscribed) {
        if (this.identify !== undefined) {
          // Reported before the run, while `dependencies` still says what the last run read
          emitInstrumentationEvent('satellite', this.identify, this.dependencies);
        }
        const cleanup = runWithTracking(this, this.effect);
        this.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
        if (!this.isSubscribed) {
          // The effect stopped its own satellite. The cleanup it returned is for what
          // this very run set up, and no later run or stop will come to call it: it is
          // due now. What the run read after it stopped is let go of.
          this.dependencies.clear();
          runCleanup(this);
        }
      }
      isFailedStart = false;
    } finally {
      this.isMidRun = false;
      // A start asked for in this run is made, whatever the run did after asking. A
      // start that failed (and asked for none) is let go of, so a later start tries again.
      if (this.isStartOwed) {
        queueSubscriber(this);
      } else if (isFailedStart) {
        this.disconnectSubscriber();
      }
    }
  }

  disconnectSubscriber(): void {
    // A start that is owed, by the run in progress or to the flush, is taken back
    this.isStartOwed = false;
    if (!this.isSubscribed) {
      return;
    }
    this.isSubscribed = false;
    // Bidirectional cleanup: leave no reference to this satellite on any pod it read
    for (const source of this.dependencies.keys()) {
      source.removeSubscriber(this);
    }
    // Nothing that still holds the satellite (the function that starts it again)
    // holds on to the pods it read. A satellite that stops itself is still running,
    // and what it reads from here on is recorded in its map, so that one is emptied;
    // any other gets the shared empty map, which costs nothing (`clear()` allocates
    // a new table: a sixth of creating and stopping a satellite).
    if (this.isMidRun) {
      this.dependencies.clear();
    } else {
      this.dependencies = NO_DEPENDENCIES;
    }
    runCleanup(this);
  }
}

/** Calls a satellite's pending cleanup function (at most once), outside of any tracking. */
function runCleanup(instance: Satellite): void {
  const cleanup = instance.cleanup;
  if (cleanup !== undefined) {
    instance.cleanup = undefined;
    runUntracked(cleanup);
  }
}

/**
 * Runs `effect` immediately and again whenever a pod it read with `.get()` changes.
 * If `effect` returns a function, it runs before the next re-run and on disconnect.
 *
 * Returns the function that stops it and the one that starts it again.
 */
export function satellite(effect: SatelliteEffect, options?: SatelliteOptions): SatelliteControls {
  const instance = new Satellite(effect, options?.identify);
  runFirstTime(instance);
  return [() => instance.disconnectSubscriber(), () => connectAgain(instance)];
}

/**
 * Starts a satellite that was disconnected: it runs at once, as on its first run, and
 * follows what it reads from then on. One that is still connected is left alone.
 */
export function connectAgain(instance: Satellite): void {
  if (instance.isSubscribed) {
    return;
  }
  // Started from inside its own run, it is owed the start, which that run makes when
  // it is over. (Not through `runFirstTime`: whoever started it holds it, and a run
  // that threw after asking for another start must not have that start let go of.)
  instance.isStartOwed = true;
  if (!instance.isMidRun) {
    launchPods(() => instance.run());
  }
}

/**
 * The first run is a launch, as every later run is part of one: a pod the effect
 * writes wakes its readers when the effect has returned, never in the middle of it.
 * (An effect that writes a pod it read would otherwise be run a second time inside
 * its own first run, and the cleanup that second run returned would be lost.)
 *
 * A satellite whose first run fails lets go of itself (`run()`); one whose launch
 * fails otherwise, a reaction it woke that threw, is never handed back to the
 * caller either, so it is released here.
 */
export function runFirstTime(instance: Satellite): void {
  // `launchPods(() => instance.run())`, written out: a function made for every
  // satellite was a twentieth of creating one and stopping it
  const outerOrigin = beginLaunch(undefined);
  let isLaunchOpen = true;
  try {
    instance.run();
    isLaunchOpen = false;
    endLaunch(outerOrigin);
  } catch (error) {
    if (isLaunchOpen) {
      // The launch is closed all the same, and a reaction that throws as it closes
      // does not take the place of the error of the run
      try {
        endLaunch(outerOrigin);
      } catch {}
    }
    instance.disconnectSubscriber();
    throw error;
  }
}

/**
 * Waits until a pod or selector becomes truthy, then fires exactly once.
 * Without a callback it returns a Promise of the truthy value; with a callback
 * it returns the function that cancels the wait and `land`, which arms it again.
 */
export function liftoff<T>(
  source: PodSource<T>,
  options?: LiftoffOptions,
): Promise<Awaited<Truthy<T>>>;
export function liftoff<T>(
  source: PodSource<T>,
  onReady: (value: Truthy<T>) => void,
  options?: LiftoffOptions,
): LiftoffControls;
export function liftoff<T>(
  source: PodSource<T>,
  onReadyOrOptions?: ((value: Truthy<T>) => void) | LiftoffOptions,
  options?: LiftoffOptions,
): Promise<Awaited<Truthy<T>>> | LiftoffControls {
  if (typeof onReadyOrOptions !== 'function') {
    // (A promise that is resolved with a promise waits for that one: hence `Awaited`)
    return new Promise<Awaited<Truthy<T>>>((resolve) => {
      liftoff(source, resolve as (value: Truthy<T>) => void, onReadyOrOptions);
    });
  }

  const readSource = typeof source === 'function' ? source : () => source.get();
  /** What the previous, still-waiting run read: the report says which of it changed. */
  let dependenciesBeforeRun: ReactionCause | undefined;
  const watcher = new Satellite(() => {
    const value = readSource();
    if (!value) {
      dependenciesBeforeRun = watcher.dependencies;
      return;
    }
    if (options !== undefined) {
      // The options object is handed over as it is: reading `identify` is the bridge's job
      emitInstrumentationEvent('liftoff', options, dependenciesBeforeRun, value);
    }
    // Nothing of the wait is kept: whoever holds `land` holds no pod it read, and a
    // landing knows nothing of the wait before, so its report says "first run"
    dependenciesBeforeRun = undefined;
    watcher.disconnectSubscriber();
    // Past the check above this is always the callback, never the options
    runUntracked(() => onReadyOrOptions(value as Truthy<T>));
  }, undefined);
  runFirstTime(watcher);
  return [
    () => {
      dependenciesBeforeRun = undefined;
      watcher.disconnectSubscriber();
    },
    () => connectAgain(watcher),
  ];
}
