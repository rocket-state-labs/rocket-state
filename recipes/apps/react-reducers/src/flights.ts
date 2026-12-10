import { pod } from 'rocket-state';
import { reducerPod, type ReducerMiddleware } from 'rocket-state/reducer';

export type FlightStatus = 'scheduled' | 'boarding' | 'departed' | 'cancelled';

export interface Flight {
  id: string;
  destination: string;
  gate: string;
  status: FlightStatus;
  delayMinutes: number;
}

export interface FlightsState {
  flights: Flight[];
  filter: FlightStatus | 'all';
  lastChange: string;
}

export type FlightsAction =
  | { type: 'flights/added'; flight: Flight }
  | { type: 'flights/statusChanged'; id: string; status: FlightStatus }
  | { type: 'flights/delayed'; id: string; minutes: number }
  | { type: 'flights/gateChanged'; id: string; gate: string }
  | { type: 'flights/removed'; id: string }
  | { type: 'filter/set'; filter: FlightsState['filter'] };

const INITIAL: FlightsState = {
  flights: [
    { id: 'RS101', destination: 'Low orbit', gate: 'A1', status: 'boarding', delayMinutes: 0 },
    { id: 'RS202', destination: 'The Moon', gate: 'B4', status: 'scheduled', delayMinutes: 15 },
    { id: 'RS303', destination: 'Mars', gate: 'C2', status: 'scheduled', delayMinutes: 0 },
  ],
  filter: 'all',
  lastChange: '',
};

// #region snippet
/** A plain reducer: every change to the board is one of these actions, and nothing else. */
function flightsReducer(state: FlightsState, action: FlightsAction): FlightsState {
  const change = (id: string, patch: Partial<Flight>): Flight[] =>
    state.flights.map((flight) => (flight.id === id ? { ...flight, ...patch } : flight));
  switch (action.type) {
    case 'flights/added':
      return { ...state, flights: [...state.flights, action.flight] };
    case 'flights/statusChanged':
      return { ...state, flights: change(action.id, { status: action.status }) };
    case 'flights/delayed':
      return { ...state, flights: change(action.id, { delayMinutes: action.minutes }) };
    case 'flights/gateChanged':
      return { ...state, flights: change(action.id, { gate: action.gate }) };
    case 'flights/removed':
      return { ...state, flights: state.flights.filter((flight) => flight.id !== action.id) };
    case 'filter/set':
      return { ...state, filter: action.filter };
  }
}

/** Middleware runs after each dispatch, with the action and the state before and after. */
const audit: ReducerMiddleware<FlightsState, FlightsAction> = (action, previous, next) => {
  audit$.push(`${action.type} (${previous.flights.length} -> ${next.flights.length} flights)`);
};
export const audit$ = pod<string[]>([], { identify: 'Audit trail' });

// The reducer returns a whole new state; the pod works out which leaves really
// changed and wakes only their readers. A delay to RS202 renders RS202's delay cell.
export const board$ = reducerPod(flightsReducer, INITIAL, {
  identify: 'Flights',
  middleware: [audit],
});
// #endregion snippet

// Derived state reads the reducer pod's fields like any pod's
export const shown$ = pod(() => {
  const filter = board$.filter.get();
  return board$.flights.get().filter((flight) => filter === 'all' || flight.status === filter);
});
export const delayedCount$ = pod(
  () => board$.flights.get().filter((flight) => flight.delayMinutes > 0).length,
  { identify: 'Delayed flights' },
);
