import { launchPods, origin, pod, type Origin } from 'rocket-state';

export interface CrewMember {
  id: number;
  name: string;
  role: 'pilot' | 'engineer' | 'scientist';
  onBoard: boolean;
}

// #region snippet
// One pod for the roster. Private to this module: the rest of the app gets read-only
// pods, and changes the crew through the functions below.
const roster$ = pod(
  {
    members: [
      { id: 1, name: 'Ada', role: 'engineer', onBoard: true },
      { id: 2, name: 'Grace', role: 'pilot', onBoard: false },
      { id: 3, name: 'Margaret', role: 'scientist', onBoard: true },
    ] as CrewMember[],
    captainId: 1,
  },
  { identify: 'Roster' },
);

export const members$ = roster$.members.readonly();
export const captainId$ = roster$.captainId.readonly();

// Derived, cached, and each field with its own readers: a component that shows
// `counts$.onBoard` does not render when someone is merely renamed.
export const counts$ = pod(
  () => {
    const members = roster$.members.get();
    const onBoard = members.filter((member) => member.onBoard).length;
    return { onBoard, ashore: members.length - onBoard };
  },
  { identify: 'Crew counts' },
);

// A derived list. <Satellite.Each> renders it row by row like any other list.
export const onBoard$ = pod(() =>
  roster$.members
    .get()
    .filter((member) => member.onBoard)
    .sort((first, second) => first.name.localeCompare(second.name)),
);
// #endregion snippet

const indexOf = (id: number): number =>
  roster$.members.peek().findIndex((member) => member.id === id);

/** Every write says where it came from: that is the `origin` DevTools and agents see. */
export function setOnBoard(
  id: number,
  onBoard: boolean,
  from: Origin = origin('crew.setOnBoard'),
): void {
  const index = indexOf(id);
  if (index >= 0) {
    roster$.members[index].onBoard.set(onBoard, from);
  }
}

export function rename(id: number, name: string, from: Origin = origin('crew.rename')): void {
  const index = indexOf(id);
  if (index >= 0) {
    roster$.members[index].name.set(name, from);
  }
}

export function add(member: Omit<CrewMember, 'id'>, from: Origin = origin('crew.add')): void {
  const nextId = Math.max(0, ...roster$.members.peek().map((existing) => existing.id)) + 1;
  roster$.members.push({ ...member, id: nextId }, from);
}

/** Two writes that belong together: one launch, so every reader reacts once. */
export function remove(id: number, from: Origin = origin('crew.remove')): void {
  launchPods(() => {
    roster$.members.remove((member) => member.id === id);
    if (roster$.captainId.peek() === id) {
      roster$.captainId.set(roster$.members.peek()[0]?.id ?? 0);
    }
  }, from);
}

export function appointCaptain(id: number, from: Origin = origin('crew.appointCaptain')): void {
  roster$.captainId.set(id, from);
}
