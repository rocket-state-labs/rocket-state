// @vitest-environment jsdom
import { Component, Suspense, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { restorePods } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { useSuspended } from './suspense';
import { act, render } from './testing';

interface User {
  name: string;
}

/** A request the test settles by hand. */
function createUserRequest() {
  let resolve: (user: User) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const user$ = asyncPod(
    (_id: string) =>
      new Promise<User>((resolveRequest, rejectRequest) => {
        resolve = resolveRequest;
        reject = rejectRequest;
      }),
  );
  return { user$, resolve: (user: User) => resolve(user), reject: (error: Error) => reject(error) };
}

class ErrorBoundary extends Component<{ children: ReactNode }, { message: string | undefined }> {
  override state = { message: undefined as string | undefined };
  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }
  override render() {
    return this.state.message === undefined ? (
      this.props.children
    ) : (
      <p>Failed: {this.state.message}</p>
    );
  }
}

describe('Suspense for an async pod', () => {
  afterEach(() => {
    restorePods();
    document.body.innerHTML = '';
  });

  it('shows the fallback until the request answers, then the data', async () => {
    const { user$, resolve } = createUserRequest();
    function Profile() {
      return <p>Hello {useSuspended(user$).name}</p>;
    }
    void user$.fetch('1');
    const { container } = render(
      <Suspense fallback={<p>Loading</p>}>
        <Profile />
      </Suspense>,
    );
    expect(container.textContent).toBe('Loading');

    await act(async () => resolve({ name: 'Ada' }));

    expect(container.textContent).toBe('Hello Ada');
  });

  it('starts the request itself when none was made', async () => {
    let calls = 0;
    const greeting$ = asyncPod(async () => {
      calls += 1;
      return 'Go for launch';
    });
    function Banner() {
      return <p>{useSuspended(greeting$)}</p>;
    }

    const { container } = render(
      <Suspense fallback={<p>Loading</p>}>
        <Banner />
      </Suspense>,
    );
    await act(async () => {});

    expect(container.textContent).toBe('Go for launch');
    expect(calls).toBe(1);
  });

  it('hands a failed request to the error boundary', async () => {
    const { user$, reject } = createUserRequest();
    function Profile() {
      return <p>Hello {useSuspended(user$).name}</p>;
    }
    void user$.fetch('1');
    const { container } = render(
      <ErrorBoundary>
        <Suspense fallback={<p>Loading</p>}>
          <Profile />
        </Suspense>
      </ErrorBoundary>,
    );
    const consoleError = console.error;
    console.error = () => {};

    await act(async () => reject(new Error('no such user')));

    console.error = consoleError;
    expect(container.textContent).toBe('Failed: no such user');
  });

  it('keeps the data on screen while a later request runs', async () => {
    const { user$, resolve } = createUserRequest();
    function Profile() {
      return <p>Hello {useSuspended(user$).name}</p>;
    }
    void user$.fetch('1');
    const { container } = render(
      <Suspense fallback={<p>Loading</p>}>
        <Profile />
      </Suspense>,
    );
    await act(async () => resolve({ name: 'Ada' }));

    act(() => void user$.fetch('2'));
    expect(container.textContent).toBe('Hello Ada');

    await act(async () => resolve({ name: 'Grace' }));
    expect(container.textContent).toBe('Hello Grace');
  });
});
