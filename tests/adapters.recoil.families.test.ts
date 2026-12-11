import { describe, it, expect } from 'vitest';
import { describeRecoilNode } from '../src/adapters/recoil/recoilNodeDescription';

/**
 * What `identify` is told of a key. Recoil writes a family's member as the family's key,
 * `__`, and the parameter as `stableStringify` writes it (a `selectorFamily` adds its own
 * infix and a number): the keys below are the ones Recoil makes, from 0.0.11 to 0.7.7.
 */
describe('the description `identify` is given with a key', () => {
  it('names no family for an atom or a selector of its own', () => {
    expect(describeRecoilNode('count', 'atom')).toEqual({ type: 'atom', family: undefined });
    expect(describeRecoilNode('doubled', 'selector')).toEqual({
      type: 'selector',
      family: undefined,
    });
  });

  it('reads the family and the parameter of an atomFamily member', () => {
    expect(describeRecoilNode('todo__3', 'atom').family).toEqual({ key: 'todo', parameter: 3 });
    expect(describeRecoilNode('cell__{"column":2,"row":1}', 'atom').family).toEqual({
      key: 'cell',
      parameter: { column: 2, row: 1 },
    });
  });

  it('reads a parameter that is a string, even one with `__` in it', () => {
    expect(describeRecoilNode('user__"ada__lovelace"', 'atom').family).toEqual({
      key: 'user',
      parameter: 'ada__lovelace',
    });
  });

  it('reads a family whose own key has `__` in it', () => {
    expect(describeRecoilNode('editor__draft__[1,2]', 'atom').family).toEqual({
      key: 'editor__draft',
      parameter: [1, 2],
    });
  });

  it('reads a member made with no parameter, which Recoil writes as nothing', () => {
    expect(describeRecoilNode('settings__', 'atom').family).toEqual({
      key: 'settings',
      parameter: undefined,
    });
  });

  it('names no family for an atom whose key has `__` followed by what is not JSON', () => {
    expect(describeRecoilNode('cart__items', 'atom').family).toBeUndefined();
    expect(describeRecoilNode('__private', 'atom').family).toBeUndefined();
  });

  it('reads the family and the parameter of a selectorFamily member, without its number', () => {
    expect(describeRecoilNode('todoView__selectorFamily/{"n":3}/0', 'selector').family).toEqual({
      key: 'todoView',
      parameter: { n: 3 },
    });
    expect(describeRecoilNode('path__selectorFamily/"a/b/12"/4', 'selector').family).toEqual({
      key: 'path',
      parameter: 'a/b/12',
    });
  });

  it('gives the text Recoil wrote for a selectorFamily parameter that is not JSON', () => {
    expect(
      describeRecoilNode('run__selectorFamily/__FUNCTION(load)__/1', 'selector').family,
    ).toEqual({ key: 'run', parameter: '__FUNCTION(load)__' });
  });

  it('names no family for a selector without the infix or the number Recoil appends', () => {
    expect(describeRecoilNode('total__3', 'selector').family).toBeUndefined();
    expect(describeRecoilNode('view__selectorFamily/3', 'selector').family).toBeUndefined();
  });
});
