// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods } from 'rocket-state';
import { Show, Switch } from './reactive-components';
import { act, render } from './testing';

describe('<Show> and <Switch>', () => {
  afterEach(() => {
    restorePods();
    document.body.innerHTML = '';
  });

  it('shows its content while the pod is truthy, and the fallback otherwise', () => {
    const user$ = pod<{ name: string } | null>(null);
    let parentRenders = 0;
    function Page() {
      parentRenders += 1;
      return (
        <Show when={user$} fallback={<p>Please sign in</p>}>
          {() => <p>Hello {user$.get()?.name}</p>}
        </Show>
      );
    }
    const { container } = render(<Page />);
    expect(container.textContent).toBe('Please sign in');

    act(() => user$.set({ name: 'Ada' }));

    expect(container.textContent).toBe('Hello Ada');
    expect(parentRenders).toBe(1);
  });

  it('does not render again while the condition stays what it was', () => {
    const count$ = pod(1);
    let contentRenders = 0;
    const { container } = render(
      <Show when={() => count$.get() > 0}>
        {() => {
          contentRenders += 1;
          return <p>positive</p>;
        }}
      </Show>,
    );

    act(() => count$.set(2));
    act(() => count$.set(3));

    expect(container.textContent).toBe('positive');
    expect(contentRenders).toBe(1);
  });

  it("renders the case for the pod's value, or the default", () => {
    const status$ = pod<'idle' | 'loading' | 'ready'>('idle');
    const { container } = render(
      <Switch value={status$}>
        {{
          loading: () => <p>Loading</p>,
          ready: () => <p>Ready</p>,
          default: () => <p>Nothing yet</p>,
        }}
      </Switch>,
    );
    expect(container.textContent).toBe('Nothing yet');

    act(() => status$.set('loading'));
    expect(container.textContent).toBe('Loading');
    act(() => status$.set('ready'));
    expect(container.textContent).toBe('Ready');
  });
});
