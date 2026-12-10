import type { ReadonlyPod } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';
import {
  appointCaptain,
  captainId$,
  onBoard$,
  remove,
  rename,
  setOnBoard,
  type CrewMember,
} from '../state/crew';

// #region snippet
/** Renders when this member becomes or stops being captain, and for nothing else. */
function CaptainBadge({ member$ }: { member$: ReadonlyPod<CrewMember> }) {
  const isCaptain = usePodValue(() => captainId$.get() === member$.id.get());
  return isCaptain ? <strong> (captain)</strong> : null;
}

/**
 * One row per member on board. The row function itself reads nothing with `.get()`,
 * so a row is rendered once, when its member comes on board. What can change sits
 * in a <Satellite> of its own: typing a name renders that one <input>, appointing a
 * captain renders two badges, and no row and no list renders for either.
 */
export function Roster() {
  return (
    <ul>
      <Satellite.Each pod={onBoard$} keyExtractor={(member) => member.id}>
        {(member$) => {
          const id = member$.id.peek();
          return (
            <li>
              <Satellite>
                {() => (
                  <input
                    value={member$.name.get()}
                    onChange={(event) => rename(id, event.target.value)}
                  />
                )}
              </Satellite>{' '}
              <Satellite>{member$.role}</Satellite>
              <CaptainBadge member$={member$} />{' '}
              <button onClick={() => appointCaptain(id)}>Make captain</button>{' '}
              <button onClick={() => setOnBoard(id, false)}>Send ashore</button>{' '}
              <button onClick={() => remove(id)}>Remove</button>
            </li>
          );
        }}
      </Satellite.Each>
    </ul>
  );
}
// #endregion snippet

/** One piece of text that follows two pods; the component around it never renders again. */
export function CaptainName() {
  return (
    <p>
      Captain:{' '}
      <Satellite identify="Captain name">
        {() =>
          onBoard$.get().find((member) => member.id === captainId$.get())?.name ?? 'nobody on board'
        }
      </Satellite>
    </p>
  );
}
