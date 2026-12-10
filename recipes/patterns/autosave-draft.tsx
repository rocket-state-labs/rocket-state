/**
 * A draft that saves itself, and renders nothing as you type.
 *
 * The gap it fills: react-hook-form keeps its inputs uncontrolled, so typing renders
 * nothing, and `use-debounce` waits for a pause before it calls a save. Both keep the
 * latest callback in a `useRef` so that a timer set up earlier calls the newest one.
 *
 * What you get: the draft is a ref pod (`useRefPod`), so typing writes it and renders
 * nothing, and `persist` keeps it across a reload. `useAutosave(draft$, save)` hears
 * every change through `.onChange()`, waits for a pause, and saves with the `save` of
 * the latest render, kept in a ref pod of its own. The status is a plain pod, because it
 * is shown: only the `<Satellite>` around it renders when it changes.
 *
 * Left out: a save that fails is not tried again until the next change (wrap `save`
 * with `withRetry` from `polling-and-retry.ts`). With storage that answers later, such
 * as AsyncStorage, render the fields once `draft$.isHydrated` is true: a
 * `defaultValue` is read once.
 */
import { useEffect } from 'react';
import { persist, type ReadonlyPod, type RefPod } from 'rocket-state';
import { Satellite, usePod, useRefPod } from 'rocket-state/react';

// #region snippet
export type SaveStatus = 'saved' | 'unsaved' | 'saving';

/** Saves `draft$` once it has not changed for `waitMs`, with the `save` of the latest render. */
export function useAutosave<Draft>(
  draft$: RefPod<Draft>,
  save: (draft: Draft) => Promise<void>,
  waitMs = 800,
): ReadonlyPod<SaveStatus> {
  const save$ = useRefPod(save);
  const timer$ = useRefPod<ReturnType<typeof setTimeout> | undefined>(undefined);
  const status$ = usePod<SaveStatus>('saved');

  useEffect(() => {
    // A function given to .set() is an updater: return the callback from one to store it
    save$.set(() => save);
  });

  useEffect(() => {
    const saveNow = (): void => {
      status$.set('saving');
      void save$
        .peek()(draft$.peek())
        .then(
          () => {
            // Typing during the save left it 'unsaved': the next pause saves again
            if (status$.peek() === 'saving') {
              status$.set('saved');
            }
          },
          () => status$.set('unsaved'),
        );
    };
    const [stopListening] = draft$.onChange(() => {
      status$.set('unsaved');
      clearTimeout(timer$.peek());
      timer$.set(setTimeout(saveNow, waitMs));
    });
    return () => {
      stopListening();
      clearTimeout(timer$.peek());
    };
  }, [draft$, save$, timer$, status$, waitMs]);

  return status$.readonly();
}

export interface Note {
  title: string;
  body: string;
}

/** NoteEditor renders once. Typing renders nothing; the status renders when it changes. */
export function NoteEditor({ onSave }: { onSave: (note: Note) => Promise<void> }) {
  const note$ = useRefPod<Note>(
    { title: '', body: '' },
    { persist: persist('note-draft'), identify: 'NoteDraft' },
  );
  const status$ = useAutosave(note$, onSave);
  return (
    <form>
      <input
        defaultValue={note$.title.peek()}
        onChange={(event) => note$.title.set(event.target.value)}
      />
      <textarea
        defaultValue={note$.body.peek()}
        onChange={(event) => note$.body.set(event.target.value)}
      />
      <output>
        <Satellite>{status$}</Satellite>
      </output>
    </form>
  );
}
// #endregion snippet
