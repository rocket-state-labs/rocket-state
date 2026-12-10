// @vitest-environment jsdom
import { Profiler } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { restorePods } from 'rocket-state';
import { NoteEditor, type Note } from './autosave-draft';
import { act, render } from './testing';

/** Types into a field as a browser does: React hears the `input` event. */
function typeInto(field: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  const setValue = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set;
  act(() => {
    setValue?.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function wait(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

function fields(container: HTMLElement) {
  return {
    title: container.querySelector('input') as HTMLInputElement,
    body: container.querySelector('textarea') as HTMLTextAreaElement,
    status: container.querySelector('output') as HTMLOutputElement,
  };
}

describe('a draft that saves itself', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    restorePods();
    document.body.innerHTML = '';
  });

  it('renders nothing as you type, and saves once when typing pauses', async () => {
    const saved: Note[] = [];
    let commits = 0;
    const { container } = render(
      <Profiler id="editor" onRender={() => void (commits += 1)}>
        <NoteEditor onSave={async (note) => void saved.push(note)} />
      </Profiler>,
    );
    const { title, body, status } = fields(container);

    typeInto(title, 'L'); // the status turns 'unsaved': one commit, of the status alone
    const commitsAfterFirstKey = commits;
    typeInto(title, 'Launch');
    typeInto(body, 'T minus 10');
    await wait(500);
    typeInto(body, 'T minus 9');

    expect(commits).toBe(commitsAfterFirstKey);
    expect(saved).toEqual([]);
    expect(status.textContent).toBe('unsaved');

    await wait(800);

    expect(saved).toEqual([{ title: 'Launch', body: 'T minus 9' }]);
    expect(status.textContent).toBe('saved');
  });

  it('saves with the onSave of the latest render', async () => {
    const calls: string[] = [];
    const { container, rerender } = render(
      <NoteEditor onSave={async () => void calls.push('first')} />,
    );

    typeInto(fields(container).title, 'Launch');
    rerender(<NoteEditor onSave={async () => void calls.push('second')} />);
    await wait(800);

    expect(calls).toEqual(['second']);
  });

  it('shows saving until the save has finished', async () => {
    let finishSave: () => void = () => {};
    const { container } = render(
      <NoteEditor
        onSave={() =>
          new Promise<void>((resolve) => {
            finishSave = resolve;
          })
        }
      />,
    );
    const { title, status } = fields(container);

    typeInto(title, 'Launch');
    await wait(800);
    expect(status.textContent).toBe('saving');

    await act(async () => finishSave());
    expect(status.textContent).toBe('saved');
  });

  it('stays unsaved when typing goes on during a save, and saves again', async () => {
    const saved: string[] = [];
    let finishSave: () => void = () => {};
    const { container } = render(
      <NoteEditor
        onSave={(note) =>
          new Promise<void>((resolve) => {
            saved.push(note.title);
            finishSave = resolve;
          })
        }
      />,
    );
    const { title, status } = fields(container);

    typeInto(title, 'Launch');
    await wait(800);
    typeInto(title, 'Launch pad');
    await act(async () => finishSave());

    expect(status.textContent).toBe('unsaved');

    await wait(800);
    await act(async () => finishSave());

    expect(saved).toEqual(['Launch', 'Launch pad']);
    expect(status.textContent).toBe('saved');
  });

  it('keeps the draft across a reload', () => {
    const first = render(<NoteEditor onSave={async () => {}} />);
    typeInto(fields(first.container).body, 'T minus 10');
    first.unmount();

    const second = render(<NoteEditor onSave={async () => {}} />);

    expect(fields(second.container).body.value).toBe('T minus 10');
  });

  it('saves nothing after the editor has left the screen', async () => {
    const onSave = vi.fn(async (_note: Note) => {});
    const { container, unmount } = render(<NoteEditor onSave={onSave} />);

    typeInto(fields(container).title, 'Launch');
    unmount();
    await wait(800);

    expect(onSave).not.toHaveBeenCalled();
  });
});
