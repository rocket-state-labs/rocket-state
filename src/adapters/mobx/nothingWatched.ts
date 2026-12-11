/** `true` unless the build says it is a production build. */
function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    // (No `process` where nothing replaced it: a page loaded without a bundler)
    return true;
  }
}

/**
 * Says, in development, that what `reportMobxObservable()` was given holds no observable:
 * no change of it would ever be reported, and nothing else would say why.
 */
export function warnOfNothingWatched(identify: string): void {
  if (isDevelopment()) {
    console.warn(
      `Rocket State: no MobX observable in "${identify}", so no change of it is reported. ` +
        'Pass an observable, or an object whose members are observable stores.',
    );
  }
}
