import React, { type ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { toRedactedKeyTest } from '../src/devtools/redaction';
import { toWireJson } from '../src/devtools/wireJson';
import { loadRecoilOnReact18 } from './adapters.recoil.react18';
import { cleanup, render } from './helpers/reactHarness';

/**
 * Objects JSON writes as `{}`, or as far too much, written as what they are. This file runs
 * in jsdom, which has a DOM, and the `FormData`, `File` and `URLSearchParams` of a browser.
 */

/** What the server is sent for `value`, with the default list of redacted keys. */
function written(value: unknown): unknown {
  return JSON.parse(toWireJson(value, toRedactedKeyTest(undefined)));
}

afterEach(() => {
  cleanup();
});

/** An element made while a component renders, so that development React gives it an owner. */
function elementMadeInRender(makeElement: () => ReactElement): ReactElement {
  let made: ReactElement | undefined;
  function Owner() {
    made = makeElement();
    return null;
  }
  render(<Owner />);
  return made as ReactElement;
}

describe('a React element', () => {
  it('is written by its tag name', () => {
    expect(written(<p className="note">Hello</p>)).toEqual({
      __type: 'ReactElement',
      value: '<p />',
    });
  });

  it('is written by its component’s name, and its key', () => {
    function Row() {
      return null;
    }

    expect(written(<Row key="3" />)).toEqual({ __type: 'ReactElement', value: '<Row key="3" />' });
  });

  it('is written by the displayName of its component, before its name', () => {
    function Row() {
      return null;
    }
    Row.displayName = 'Catalog.Row';

    expect(written(<Row />)).toEqual({ __type: 'ReactElement', value: '<Catalog.Row />' });
  });

  it('names a component that has no name Anonymous', () => {
    const element = React.createElement(React.memo(() => null));

    expect(written(element)).toEqual({ __type: 'ReactElement', value: '<Anonymous />' });
  });

  it('names a fragment by what React calls it', () => {
    expect(written(<React.Fragment key="group" />)).toEqual({
      __type: 'ReactElement',
      value: '<react.fragment key="group" />',
    });
  });

  it('never writes its props, a secret among them', () => {
    const json = toWireJson(<input defaultValue="hunter2" data-note="private" />);

    expect(json).not.toContain('hunter2');
    expect(json).not.toContain('private');
  });

  it('is written small when React gave it an owner, its component’s fiber', () => {
    const element = elementMadeInRender(() => <p>Hello</p>);

    expect(toWireJson({ shown: element })).toBe(
      '{"shown":{"__type":"ReactElement","value":"<p />"}}',
    );
  });

  it('is written small when React 18 made it, with an owner', async () => {
    const { React: React18, createRoot } = await loadRecoilOnReact18();
    let made: unknown;
    function Owner() {
      made = React18.createElement('li', { key: 'a', title: 'secret text' });
      return null;
    }
    const container = document.createElement('div');
    const root = createRoot(container);
    // (React 18 renders a root on its own, a moment later, outside `act`)
    root.render(React18.createElement(Owner));
    await new Promise((resolve) => setTimeout(resolve, 20));
    root.unmount();

    expect((made as { _owner: unknown })._owner).toBeTruthy();
    expect(toWireJson(made)).toBe('{"__type":"ReactElement","value":"<li key=\\"a\\" />"}');
  });

  it('is written as a tag where it is nested, and in a list', () => {
    expect(written({ modal: { content: <dialog /> }, rows: [<li key="1" />, 2] })).toEqual({
      modal: { content: { __type: 'ReactElement', value: '<dialog />' } },
      rows: [{ __type: 'ReactElement', value: '<li key="1" />' }, 2],
    });
  });

  it('leaves a component made by memo(), which is marked but has no props, as the object it is', () => {
    const MemoRow = React.memo(function Row() {
      return null;
    });

    expect(written({ MemoRow })).toMatchObject({
      MemoRow: { type: { __type: 'Function', value: 'Row' } },
    });
  });

  it('leaves an object that only says it is an element of no React alone', () => {
    const lookalike = { $$typeof: 'react.element', type: 'p' };

    expect(written(lookalike)).toEqual({ $$typeof: 'react.element', type: 'p' });
  });
});

describe('a DOM node', () => {
  it('is written by its name', () => {
    expect(written(document.createElement('div'))).toEqual({ __type: 'DOMNode', value: 'DIV' });
  });

  it('is written by its name and its id when it has one', () => {
    const portal = document.createElement('section');
    portal.id = 'modal-root';

    expect(written(portal)).toEqual({ __type: 'DOMNode', value: 'SECTION#modal-root' });
  });

  it('is written by its name when it is text, or the document', () => {
    expect(written([document.createTextNode('hi'), document])).toEqual([
      { __type: 'DOMNode', value: '#text' },
      { __type: 'DOMNode', value: '#document' },
    ]);
  });

  it('is written as a tag where it is nested', () => {
    expect(written({ target: { node: document.createElement('span') } })).toEqual({
      target: { node: { __type: 'DOMNode', value: 'SPAN' } },
    });
  });
});

describe('a FormData', () => {
  it('is written as its fields, a name sent more than once as the list of its values', () => {
    const form = new FormData();
    form.append('email', 'ada@example.com');
    form.append('tag', 'tea');
    form.append('tag', 'milk');
    form.append('tag', 'honey');

    expect(written(form)).toEqual({ email: 'ada@example.com', tag: ['tea', 'milk', 'honey'] });
  });

  it('writes a file in it as a tag of its name, size and type, never its content', () => {
    const form = new FormData();
    form.append('photo', new File(['abc'], 'cup.png', { type: 'image/png' }));

    expect(written(form)).toEqual({
      photo: { __type: 'File', value: { name: 'cup.png', size: 3, type: 'image/png' } },
    });
  });

  it('redacts a field whose name matches, a repeated one whole', () => {
    const form = new FormData();
    form.append('email', 'ada@example.com');
    form.append('password', 'hunter2');
    form.append('api_key', 'one');
    form.append('api_key', 'two');

    expect(written(form)).toEqual({
      email: 'ada@example.com',
      password: { __type: 'Redacted' },
      api_key: { __type: 'Redacted' },
    });
  });

  it('leaves out the fields React adds for a Server Function', () => {
    const form = new FormData();
    form.append('$ACTION_ID_abc123', '');
    form.append('$ACTION_KEY', 'k');
    form.append('name', 'Ada');

    expect(written(form)).toEqual({ name: 'Ada' });
  });

  it('writes a field named __type as an object of the app’s own is written', () => {
    const form = new FormData();
    form.append('__type', 'order');
    form.append('id', '7');

    expect(written(form)).toEqual({ __type: 'Object', value: ['order', { id: '7' }] });
  });

  it('is written as its fields where it is nested, and in a list', () => {
    const form = new FormData();
    form.append('q', 'tea');

    expect(written({ submitted: [form] })).toEqual({ submitted: [{ q: 'tea' }] });
  });

  it('is written as its fields when it is React Native’s, which keeps them as pairs', () => {
    // (React Native's `FormData`, as `Libraries/Network/FormData.js` has it)
    class NativeFormData {
      _parts: Array<[string, unknown]> = [];
      append(name: string, value: unknown) {
        this._parts.push([name, value]);
      }
      getParts() {
        return this._parts;
      }
    }
    const form = new NativeFormData();
    form.append('email', 'ada@example.com');
    form.append('password', 'hunter2');
    form.append('photo', { uri: 'file:///cup.png', name: 'cup.png', type: 'image/png' });

    expect(written(form)).toEqual({
      email: 'ada@example.com',
      password: { __type: 'Redacted' },
      photo: { uri: 'file:///cup.png', name: 'cup.png', type: 'image/png' },
    });
  });
});

describe('a URLSearchParams', () => {
  it('is written as its text', () => {
    expect(written(new URLSearchParams({ q: 'tea', page: '2' }))).toEqual({
      __type: 'URLSearchParams',
      value: 'q=tea&page=2',
    });
  });

  it('is written as its text where it is nested, and in a list', () => {
    expect(written({ location: { searchParams: [new URLSearchParams('a=1')] } })).toEqual({
      location: { searchParams: [{ __type: 'URLSearchParams', value: 'a=1' }] },
    });
  });
});

describe('a File or a Blob', () => {
  it('is a tag of its name, size and type when it is a File', () => {
    expect(written(new File(['hello'], 'note.txt', { type: 'text/plain' }))).toEqual({
      __type: 'File',
      value: { name: 'note.txt', size: 5, type: 'text/plain' },
    });
  });

  it('is a tag of its size and type when it is a Blob, which has no name', () => {
    expect(written({ upload: [new Blob(['ab'], { type: 'image/png' })] })).toEqual({
      upload: [{ __type: 'Blob', value: { size: 2, type: 'image/png' } }],
    });
  });
});
