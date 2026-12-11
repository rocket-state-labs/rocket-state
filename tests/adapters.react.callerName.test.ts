import { describe, expect, it } from 'vitest';
import { nameCaller } from '../src/adapters/react/callerName';

/**
 * Which component an owner stack names as the one that made a call. The stacks are those
 * React 19.3 wrote, as `captureOwnerStack()` returned them in V8 (Node, Chrome), and as
 * Firefox and Safari write the same frames.
 */

describe('the component an owner stack names', () => {
  it('is the one that created the element whose handler made the call, in V8', () => {
    const ownerStack =
      '\n    at button (<anonymous>)' +
      '\n    at AddButton (http://localhost:5173/src/AddButton.tsx:4:10)' +
      '\n    at Cart (http://localhost:5173/src/Cart.tsx:12:7)';

    expect(nameCaller(ownerStack)).toBe('AddButton');
  });

  it('is the one that created the element, in Firefox and Safari', () => {
    const ownerStack =
      '\nbutton@unknown:0:0' +
      '\nAddButton@http://localhost:5173/src/AddButton.tsx:4:10' +
      '\nCart@http://localhost:5173/src/Cart.tsx:12:7';

    expect(nameCaller(ownerStack)).toBe('AddButton');
  });

  it('passes over the function that mapped a list to its elements', () => {
    const ownerStack =
      '\n    at li (<anonymous>)' +
      '\n    at http://localhost:5173/src/List.tsx:18:55' +
      '\n    at Array.map (<anonymous>)' +
      '\n    at List (http://localhost:5173/src/List.tsx:18:44)' +
      '\n    at App (http://localhost:5173/src/App.tsx:3:3)';

    expect(nameCaller(ownerStack)).toBe('List');
  });

  it('passes over the same in Firefox, whose anonymous function carries its parent’s name', () => {
    const ownerStack =
      '\nli@unknown:0:0' +
      '\nList/<@http://localhost:5173/src/List.tsx:18:55' +
      '\nmap@[native code]' +
      '\nList@http://localhost:5173/src/List.tsx:18:44';

    expect(nameCaller(ownerStack)).toBe('List');
  });

  it('passes over a helper whose name is not a component’s', () => {
    const ownerStack =
      '\n    at li (<anonymous>)' +
      '\n    at renderRow (http://localhost:5173/src/List.tsx:9:10)' +
      '\n    at List (http://localhost:5173/src/List.tsx:18:44)';

    expect(nameCaller(ownerStack)).toBe('List');
  });

  it('names a class component by its render method', () => {
    const ownerStack =
      '\n    at i (<anonymous>)' +
      '\n    at Board.render (http://localhost:5173/src/Board.tsx:17:10)' +
      '\n    at App (http://localhost:5173/src/App.tsx:3:3)';

    expect(nameCaller(ownerStack)).toBe('Board');
  });

  it('names no one for a render method that names no class, as Firefox writes it', () => {
    const ownerStack =
      '\ni@unknown:0:0' +
      '\nrender@http://localhost:5173/src/Board.tsx:17:10' +
      '\nApp@http://localhost:5173/src/App.tsx:3:3';

    expect(nameCaller(ownerStack)).toBeUndefined();
  });

  it('names an element React Native renders, whose name is a capital one', () => {
    const ownerStack = '\n    at RCTView (<anonymous>)\n    at Toolbar (App.js:12:5)';

    expect(nameCaller(ownerStack)).toBe('Toolbar');
  });

  it('names no one in an effect, where the stack starts at the component that rendered the effect’s', () => {
    const ownerStack =
      '\n    at Board.render (http://localhost:5173/src/Board.tsx:17:10)' +
      '\n    at App (http://localhost:5173/src/App.tsx:3:3)';

    expect(nameCaller(ownerStack)).toBeUndefined();
  });

  it('names no one in an effect of the root component, which React names with no place', () => {
    expect(nameCaller('\n    at App (<anonymous>)')).toBeUndefined();
  });

  it('names no one for a stack that starts at a built-in function that is no element', () => {
    const ownerStack = '\n    at Array.map (<anonymous>)\n    at List (src/List.tsx:18:44)';

    expect(nameCaller(ownerStack)).toBeUndefined();
  });

  it('names no one for an element whose creator names no component', () => {
    const ownerStack = '\n    at button (<anonymous>)\n    at default (src/index.tsx:4:10)';

    expect(nameCaller(ownerStack)).toBeUndefined();
  });

  it('names no one for an empty stack, or text that is no stack', () => {
    expect(nameCaller('')).toBeUndefined();
    expect(nameCaller('Something went wrong')).toBeUndefined();
    expect(nameCaller('\n\n   \n')).toBeUndefined();
  });
});
