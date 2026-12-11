import { onReactionError } from 'mobx';
import { reportErrorEvent } from '../errorEvents';

/**
 * The name of a reaction as MobX writes it (`Reaction[updateLabel]`): its `name` option,
 * else the function given to `autorun`, else `Reaction@12`, `Autorun@12` or `When@12`.
 * Read from `toString()`, which every build of MobX keeps (a production build shortens
 * the field that holds it); what another derivation writes is taken as it is.
 */
function readReactionName(derivation: unknown): string {
  const text = String(derivation);
  return /^Reaction\[(.*)\]$/s.exec(text)?.[1] ?? text;
}

/**
 * MobX catches what a reaction throws (`reaction`, `autorun`, `when`) and only prints it,
 * so the app goes on as if nothing happened: the session is told, as the event
 * `error/mobx reaction`, with `{ reaction: <its name> }` as its action. (A reaction given
 * an `onError` option of its own handles its errors, and MobX tells no one else)
 */
function reportReactionError(error: unknown, derivation: unknown): void {
  reportErrorEvent('mobx reaction', error, { reaction: readReactionName(derivation) });
}

/** Listens to the errors of the app's reactions, and returns the function that stops it. */
export function listenToReactionErrors(): () => void {
  return onReactionError(reportReactionError);
}
