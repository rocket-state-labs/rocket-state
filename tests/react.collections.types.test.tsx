import React, { type Key } from 'react';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { pod, type Pod, type ReadonlyPod } from '../src';
import { enableMapsAndSets } from '../src/collections/react';
import {
  Satellite,
  type MapEntryKey,
  type MapEntryPod,
  type SatelliteEachMapProps,
  type SatelliteEachProps,
  type SatelliteEachSetProps,
  type SetMember,
} from '../src/react';

enableMapsAndSets();

interface User {
  name: string;
}

/**
 * The types of `<Satellite.Each>` over a Map and a Set. The render functions below are
 * only type-checked: the elements are made, never rendered.
 */
describe('the types of <Satellite.Each> over a Map or a Set', () => {
  it('gives a Map’s rows the entry’s pod and the key', () => {
    const users$ = pod(new Map<string, User>([['u1', { name: 'Ada' }]]));
    const element = (
      <Satellite.Each pod={users$}>
        {(user$, id) => {
          expectTypeOf(user$).toEqualTypeOf<Pod<User>>();
          expectTypeOf(id).toEqualTypeOf<string>();
          return null;
        }}
      </Satellite.Each>
    );

    expect(React.isValidElement(element)).toBe(true);
  });

  it('gives the rows of a read-only Map, and of a Map that may be null, the pods they hold', () => {
    const users$ = pod(new Map<number, User>());
    const maybeUsers$ = pod<Map<number, User> | null>(null);

    expectTypeOf<MapEntryPod<ReadonlyPod<Map<number, User>>>>().toEqualTypeOf<ReadonlyPod<User>>();
    expectTypeOf<MapEntryPod<typeof maybeUsers$>>().toEqualTypeOf<Pod<User>>();
    expectTypeOf<MapEntryKey<typeof maybeUsers$>>().toEqualTypeOf<number>();
    const element = (
      <Satellite.Each pod={users$.readonly()}>
        {(user$, id) => {
          expectTypeOf(user$).toEqualTypeOf<ReadonlyPod<User>>();
          expectTypeOf(id).toEqualTypeOf<number>();
          return null;
        }}
      </Satellite.Each>
    );

    expect(React.isValidElement(element)).toBe(true);
  });

  it('gives a Set’s rows a read-only pod of the member and the member', () => {
    const tags$ = pod(new Set<'red' | 'blue'>(['red']));
    const element = (
      <Satellite.Each pod={tags$}>
        {(tag$, tag) => {
          expectTypeOf(tag$).toEqualTypeOf<ReadonlyPod<'red' | 'blue'>>();
          expectTypeOf(tag).toEqualTypeOf<'red' | 'blue'>();
          return null;
        }}
      </Satellite.Each>
    );

    expectTypeOf<SetMember<Pod<Set<number> | null>>>().toEqualTypeOf<number>();
    expect(React.isValidElement(element)).toBe(true);
  });

  it('offers no keyExtractor for a Map or a Set', () => {
    type UsersPod = Pod<Map<string, User>>;
    type TagsPod = Pod<Set<string>>;

    expectTypeOf<keyof SatelliteEachMapProps<UsersPod>>().toEqualTypeOf<'pod' | 'children'>();
    expectTypeOf<keyof SatelliteEachSetProps<TagsPod>>().toEqualTypeOf<'pod' | 'children'>();
  });

  it('gives the rows of a computed Map and of a computed Set read-only pods', () => {
    const users$ = pod(new Map<string, User>([['u1', { name: 'Ada' }]]));
    const active$ = pod(() => new Map(users$.get()));
    const names$ = pod(() => new Set([...users$.get().values()].map((user) => user.name)));
    const element = (
      <>
        <Satellite.Each pod={active$}>
          {(user$, id) => {
            expectTypeOf(user$).toEqualTypeOf<ReadonlyPod<User>>();
            expectTypeOf(id).toEqualTypeOf<string>();
            return null;
          }}
        </Satellite.Each>
        <Satellite.Each pod={names$}>
          {(name$, name) => {
            expectTypeOf(name$).toEqualTypeOf<ReadonlyPod<string>>();
            expectTypeOf(name).toEqualTypeOf<string>();
            return null;
          }}
        </Satellite.Each>
      </>
    );

    expect(React.isValidElement(element)).toBe(true);
  });

  it('leaves a list’s types as they were', () => {
    const users$ = pod<User[]>([{ name: 'Ada' }]);
    const element = (
      <Satellite.Each pod={users$} keyExtractor={(user) => user.name}>
        {(user$, index) => {
          expectTypeOf(user$).toEqualTypeOf<Pod<User>>();
          expectTypeOf(index).toEqualTypeOf<number>();
          return null;
        }}
      </Satellite.Each>
    );

    expectTypeOf<SatelliteEachProps<typeof users$>['keyExtractor']>().toEqualTypeOf<
      ((item: User, index: number) => Key) | undefined
    >();
    expect(React.isValidElement(element)).toBe(true);
  });
});
