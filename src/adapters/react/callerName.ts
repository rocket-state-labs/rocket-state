import * as React from 'react';
import { isSessionOn } from '../reportedState';
import { componentNameOf, frameName, isBuiltInFrame, readFrameLines } from './stackFrames';

/** React's `captureOwnerStack`, from 19.1 on, in development builds only. */
type CaptureOwnerStack = () => string | null;

/**
 * The component that made the call being made now, read from React's owner stack, for the
 * origin of the commit that follows: `undefined` while no session is on, where React has
 * no `captureOwnerStack` (before 19.1, and in every production build), and when the stack
 * names no such component. It costs a fraction of a microsecond.
 */
export function readCallerName(): string | undefined {
  // (Read as a property at the call, not imported by name: React before 19.1 has no such export)
  const captureOwnerStack = (React as { captureOwnerStack?: CaptureOwnerStack }).captureOwnerStack;
  if (typeof captureOwnerStack !== 'function' || !isSessionOn()) {
    return undefined;
  }
  try {
    return nameCaller(captureOwnerStack() ?? '');
  } catch {
    // A stack that cannot be read names no one
    return undefined;
  }
}

/**
 * The component an owner stack says made a call from a function an element was given (an
 * event handler, a ref callback). Measured on React 19.3: such a stack starts at the
 * element, a frame of React's with no place in a file (`at button (<anonymous>)`), then
 * the component whose render created the element (`at Child (src/Child.tsx:13:16)`), then
 * the one that created that component's element, and so on. A stack that does not start at
 * an element names no one: in an effect it starts at the component that rendered the
 * effect's component, which did not make the call; after an `await`, in a timer and in a
 * form's action there is none.
 *
 * Between the element and its component come the frames of what ran in that render to
 * create it, which are passed over: a built-in (`Array.map`), an anonymous function, a
 * helper whose name is not a component's (`renderRow`). A `render` method that names no
 * class (Firefox and Safari write `render@...`) ends the search, since the next frame is
 * another component's.
 */
export function nameCaller(ownerStack: string): string | undefined {
  const [elementLine, ...frameLines] = readFrameLines(ownerStack);
  // (An element's name is a tag's, `button`, `my-dialog`, `RCTView`: `Array.map` is built
  // in, but no element)
  if (
    elementLine === undefined ||
    !isBuiltInFrame(elementLine) ||
    !/^[\w-]+$/.test(frameName(elementLine))
  ) {
    return undefined;
  }
  for (const frameLine of frameLines) {
    const name = frameName(frameLine);
    if (name === 'render') {
      return undefined;
    }
    const componentName = isBuiltInFrame(frameLine) ? undefined : componentNameOf(name);
    if (componentName !== undefined) {
      return componentName;
    }
  }
  return undefined;
}
