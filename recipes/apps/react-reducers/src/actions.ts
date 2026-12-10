import { origin, type Origin } from 'rocket-state';
import { board$, type Flight, type FlightStatus, type FlightsState } from './flights';

// Action creators: one place that knows how each action is built. `dispatch` takes a
// function; `type.NAME` would be the string 'NAME', and since these types have a
// slash in them they are read with brackets: `type['flights/added']`.
//
// A payload that is one of several strings (`status`, `filter`) is given its type by
// the parameter, so no `as const` is needed here.

export function addFlight(flight: Flight, from: Origin = origin('actions.addFlight')): void {
  board$.dispatch((type) => ({ type: type['flights/added'], flight }), from);
}

export function setStatus(
  id: string,
  status: FlightStatus,
  from: Origin = origin('actions.setStatus'),
): void {
  board$.dispatch((type) => ({ type: type['flights/statusChanged'], id, status }), from);
}

export function delay(id: string, minutes: number, from: Origin = origin('actions.delay')): void {
  board$.dispatch((type) => ({ type: type['flights/delayed'], id, minutes }), from);
}

export function changeGate(
  id: string,
  gate: string,
  from: Origin = origin('actions.changeGate'),
): void {
  board$.dispatch((type) => ({ type: type['flights/gateChanged'], id, gate }), from);
}

export function removeFlight(id: string, from: Origin = origin('actions.removeFlight')): void {
  board$.dispatch((type) => ({ type: type['flights/removed'], id }), from);
}

export function setFilter(
  filter: FlightsState['filter'],
  from: Origin = origin('actions.setFilter'),
): void {
  board$.dispatch((type) => ({ type: type['filter/set'], filter }), from);
}
