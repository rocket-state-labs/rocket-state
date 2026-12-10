import { origin } from 'rocket-state';
import { Satellite, usePod, useSatellite } from 'rocket-state/react';
import { add, type CrewMember } from '../state/crew';

/**
 * A form with state of its own: `usePod` is a pod that lives as long as the component.
 * Each control follows its own field, so a keystroke renders one <input> and the form
 * renders once.
 */
export function AddMember() {
  const draft$ = usePod<{ name: string; role: CrewMember['role'] }>({ name: '', role: 'engineer' });

  // A satellite for as long as the component is mounted: here, a draft kept across reloads
  useSatellite(() => {
    sessionStorage.setItem('new-member-draft', JSON.stringify(draft$.get()));
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // In a handler nothing needs to subscribe: `.peek()`
        const draft = draft$.peek();
        if (draft.name.trim() !== '') {
          add({ ...draft, onBoard: true }, origin('AddMember form'));
          draft$.reset();
        }
      }}
    >
      <Satellite>
        {() => (
          <input
            placeholder="Name"
            value={draft$.name.get()}
            onChange={(event) => draft$.name.set(event.target.value)}
          />
        )}
      </Satellite>
      <Satellite>
        {() => (
          <select
            value={draft$.role.get()}
            onChange={(event) => draft$.role.set(event.target.value as CrewMember['role'])}
          >
            <option value="pilot">pilot</option>
            <option value="engineer">engineer</option>
            <option value="scientist">scientist</option>
          </select>
        )}
      </Satellite>
      <button>Board</button>
    </form>
  );
}
