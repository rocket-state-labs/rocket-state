import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { toRedactedKeyTest } from '../src/devtools/redaction';
import { toWireJson } from '../src/devtools/wireJson';

/**
 * The same objects as Node makes them: a server, a test or a script reports from Node,
 * which has a `FormData`, a `File` and a `URLSearchParams` of its own, and no DOM.
 */

function written(value: unknown): unknown {
  return JSON.parse(toWireJson(value, toRedactedKeyTest(undefined)));
}

describe('what Node makes', () => {
  it('writes a FormData as its fields, a secret’s field redacted', () => {
    const form = new FormData();
    form.append('user', 'ada');
    form.append('password', 'hunter2');
    form.append('avatar', new File(['xyz'], 'me.png', { type: 'image/png' }));

    expect(written(form)).toEqual({
      user: 'ada',
      password: { __type: 'Redacted' },
      avatar: { __type: 'File', value: { name: 'me.png', size: 3, type: 'image/png' } },
    });
  });

  it('writes a URLSearchParams as its text', () => {
    expect(written(new URLSearchParams('q=tea'))).toEqual({
      __type: 'URLSearchParams',
      value: 'q=tea',
    });
  });

  it('writes a URLSearchParams of another realm as its text', () => {
    const ofAnotherRealm = runInNewContext('new URLSearchParams("a=1")', { URLSearchParams });

    expect(written(ofAnotherRealm)).toEqual({ __type: 'URLSearchParams', value: 'a=1' });
  });

  it('writes an object with a numeric nodeType and a string nodeName as a DOM node', () => {
    class LikeANode {
      nodeType = 1;
      nodeName = 'CANVAS';
      id = 'chart';
      get [Symbol.toStringTag]() {
        return 'HTMLCanvasElement';
      }
    }

    expect(written(new LikeANode())).toEqual({ __type: 'DOMNode', value: 'CANVAS#chart' });
  });

  it('leaves a plain object with a nodeType and a nodeName as the object it is', () => {
    expect(written({ nodeType: 1, nodeName: 'DIV' })).toEqual({ nodeType: 1, nodeName: 'DIV' });
  });

  it('leaves an object of the app’s own with a getParts and no list of parts alone', () => {
    expect(written({ _parts: 'none', getParts: null })).toEqual({ _parts: 'none', getParts: null });
  });

  it('writes an object of a class that names itself as its fields, a __type among them as a tag', () => {
    class Order {
      __type = 'order';
      id = 7;
      get [Symbol.toStringTag]() {
        return 'Order';
      }
    }
    class Note {
      text = 'hi';
      get [Symbol.toStringTag]() {
        return 'Note';
      }
    }

    expect(written([new Order(), new Note()])).toEqual([
      { __type: 'Object', value: ['order', { id: 7 }] },
      { text: 'hi' },
    ]);
  });
});
