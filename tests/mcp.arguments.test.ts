import { describe, it, expect } from 'vitest';
import { EventStore } from '../src/mcp/eventStore';
import { NOT_CONNECTED_HINT } from '../src/mcp/eventViews';
import type { ServerControl } from '../src/mcp/serverControl';
import { SERVER_INSTRUCTIONS, TOOL_DEFINITIONS } from '../src/mcp/toolDefinitions';
import { callTool, ToolInputError } from '../src/mcp/tools';

function createStore(): EventStore {
  const store = new EventStore(0);
  store.receive({
    session: { id: 'session-1', name: 'Shop', startedAt: 0 },
    first: 1,
    events: [
      { at: 0, source: 'zustand', identify: 'Cart', value: { items: 0 } },
      { at: 1, source: 'zustand', identify: 'Cart', value: { items: 1 } },
    ],
  });
  return store;
}

const control: ServerControl = {
  url: 'http://127.0.0.1:7717',
  start: async () => {},
  stop: async () => {},
};

describe('an argument a tool does not take', () => {
  for (const tool of TOOL_DEFINITIONS) {
    it(`is refused by ${tool.name}, which names it and lists the arguments it takes`, async () => {
      const call = callTool(createStore(), tool.name, { id: 1, colour: 'red' }, undefined, control);

      const valid = Object.keys(tool.inputSchema.properties).join(', ') || 'none';
      const unknown = tool.inputSchema.properties.id === undefined ? '"id", "colour"' : '"colour"';
      await expect(call).rejects.toThrow(
        new ToolInputError(`${tool.name} does not take ${unknown}. Its arguments: ${valid}`),
      );
    });
  }

  it('is refused inside "except" too', async () => {
    await expect(
      callTool(createStore(), 'list_events', { except: { type: 'tick' } }),
    ).rejects.toThrow('"except" does not take "type". Its arguments: source, label, path, action');
  });
});

describe('"cursor"', () => {
  it('is read as "since", the argument it is another name of', async () => {
    const store = createStore();

    const listed = await callTool(store, 'list_events', { cursor: '1-1' });

    expect((listed.events as Array<{ id: number }>).map((event) => event.id)).toEqual([2]);
  });

  it('may be given with "since" when the two say the same', async () => {
    const listed = await callTool(createStore(), 'list_events', { cursor: '1-1', since: '1-1' });

    expect(listed.events).toHaveLength(1);
  });

  it('is refused beside a "since" that says something else', async () => {
    await expect(
      callTool(createStore(), 'list_events', { cursor: '1-1', since: '1-0' }),
    ).rejects.toThrow('"cursor" is another name of "since": give one of them');
  });
});

describe('the wording the model reads', () => {
  it('keeps the instructions short enough that a client does not cut them', () => {
    expect(SERVER_INSTRUCTIONS.length).toBeLessThan(1800);
  });

  it('puts the loop in the instructions: status for the mark, act, wait_for_event', () => {
    expect(SERVER_INSTRUCTIONS).toContain(
      'The loop: status (its cursor marks now), act in the app, then wait_for_event with that cursor',
    );
  });

  it('does not say that every event names an origin and a trigger', () => {
    expect(SERVER_INSTRUCTIONS).not.toContain('each with its origin and with what triggered it');
    expect(SERVER_INSTRUCTIONS).toContain('its origin where the app gave one');
  });

  it('gives the rule about a missing event with its exceptions', () => {
    expect(SERVER_INSTRUCTIONS).toContain(
      'unless it changed the state in place, the field is not observed, or another instance of the store took it',
    );
  });

  it('says what a redacted value is, so that it is not taken for a fault', () => {
    expect(SERVER_INSTRUCTIONS).toContain(
      'A value shown as { "__type": "Redacted" } was kept in the app by the name of its key',
    );
  });

  it('does not speak of pods alone, anywhere', () => {
    const texts = [
      SERVER_INSTRUCTIONS,
      NOT_CONNECTED_HINT,
      ...TOOL_DEFINITIONS.map((tool) => tool.description),
    ];
    for (const text of texts) {
      expect(text).not.toMatch(/labelled pods|Only things created with|that pod is/i);
    }
  });

  it('gives both switches equal standing when no app has reported', () => {
    expect(NOT_CONNECTED_HINT).toContain(
      "The app turns reporting on with this server's port: rocketStateMcp.enable({ port }) of rocket-state/adapters when its state is in other libraries, or rocketStateReduxDevTools.enable({ mcp: { port } }) of rocket-state/devtools when it has Rocket State pods.",
    );
  });
});
