import { origin } from 'rocket-state';
import { Satellite, useReducerPod } from 'rocket-state/react';
import { addFlight, changeGate, delay, removeFlight, setFilter, setStatus } from './actions';
import { audit$, board$, delayedCount$, shown$, type FlightStatus } from './flights';

const STATUSES: FlightStatus[] = ['scheduled', 'boarding', 'departed', 'cancelled'];

// #region snippet
/** Rows read fields of the reducer pod's state; each cell that can change is its own <Satellite>. */
function Flights() {
  return (
    <table>
      <tbody>
        <Satellite.Each pod={shown$} keyExtractor={(flight) => flight.id}>
          {(flight$) => (
            <tr>
              <td>{flight$.id.peek()}</td>
              <td>{flight$.destination.peek()}</td>
              <td>
                <Satellite>{flight$.gate}</Satellite>
              </td>
              <td>
                <Satellite>{flight$.status}</Satellite>
              </td>
              <td>
                <Satellite>
                  {() =>
                    flight$.delayMinutes.get() > 0
                      ? `+${flight$.delayMinutes.get()} min`
                      : 'on time'
                  }
                </Satellite>
              </td>
              <td>
                <button
                  onClick={() =>
                    delay(
                      flight$.id.peek(),
                      flight$.delayMinutes.peek() + 15,
                      origin('Delay button'),
                    )
                  }
                >
                  Delay 15
                </button>
                <button
                  onClick={() => setStatus(flight$.id.peek(), 'departed', origin('Depart button'))}
                >
                  Depart
                </button>
                <button onClick={() => changeGate(flight$.id.peek(), 'D9', origin('Gate button'))}>
                  Gate D9
                </button>
                <button onClick={() => removeFlight(flight$.id.peek(), origin('Remove button'))}>
                  Remove
                </button>
              </td>
            </tr>
          )}
        </Satellite.Each>
      </tbody>
    </table>
  );
}
// #endregion snippet

type FormField = 'id' | 'destination' | 'gate';
type FormAction = { type: 'typed'; field: FormField; value: string } | { type: 'cleared' };
const EMPTY_FORM = { id: '', destination: '', gate: '' };

/**
 * A reducer owned by one component: `useReducerPod` is `reducerPod` with the component's
 * lifetime. Each <input> follows its own field of the reducer's state, so a keystroke
 * dispatches an action and renders one input.
 */
function NewFlight() {
  const form$ = useReducerPod(
    (state: typeof EMPTY_FORM, action: FormAction) =>
      action.type === 'cleared' ? EMPTY_FORM : { ...state, [action.field]: action.value },
    EMPTY_FORM,
    { identify: 'New flight form' },
  );
  const field = (name: FormField) => (
    <Satellite>
      {() => (
        <input
          placeholder={name}
          value={form$[name].get()}
          onChange={(event) => {
            const value = event.target.value;
            form$.dispatch((type) => ({ type: type.typed, field: name, value }));
          }}
        />
      )}
    </Satellite>
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        addFlight(
          { ...form$.peek(), status: 'scheduled', delayMinutes: 0 },
          origin('New flight form'),
        );
        form$.dispatch((type) => ({ type: type.cleared }));
      }}
    >
      {field('id')} {field('destination')} {field('gate')} <button>Add flight</button>
    </form>
  );
}

/** Renders once: everything on the board that can change follows its own pod. */
export function Board() {
  return (
    <main>
      <h1>
        Flight board (<Satellite>{delayedCount$}</Satellite> delayed)
      </h1>
      <Satellite>
        {() => (
          <select
            value={board$.filter.get()}
            onChange={(event) =>
              setFilter(event.target.value as FlightStatus | 'all', origin('Filter'))
            }
          >
            {['all', ...STATUSES].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        )}
      </Satellite>
      <Flights />
      <NewFlight />
      <h2>Audit trail</h2>
      <ol>
        <Satellite.Each pod={audit$}>{(entry$) => <li>{entry$.get()}</li>}</Satellite.Each>
      </ol>
    </main>
  );
}
