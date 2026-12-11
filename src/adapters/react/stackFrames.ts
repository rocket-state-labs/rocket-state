/**
 * Reading the stacks React writes as text: the owner stack of `captureOwnerStack()` and the
 * component stack an error callback of a root is handed. Each line is one frame:
 * `    at Child (http://localhost:5173/src/App.tsx:13:16)` in V8 and Hermes,
 * `Child@http://localhost:5173/src/App.tsx:13:16` in Firefox and Safari. A frame React
 * writes for an element or a component of its own has no place in a file:
 * `    at button (<anonymous>)`, `button@unknown:0:0`, or the name alone. A line of
 * another shape names nothing a caller looks for; nothing here throws on it.
 */

/** The lines of a stack that hold a frame each. */
export function readFrameLines(stack: string): string[] {
  return stack.split('\n').filter((line) => line.trim() !== '');
}

/** The name of a frame's function (`Child`, `Array.map`, `Board.render`), or a place. */
export function frameName(frameLine: string): string {
  return frameLine.trim().replace(/^at /, '').split(/[ @]/)[0];
}

/** `true` for a frame with no place in a file: React's own, or a built-in such as `Array.map`. */
export function isBuiltInFrame(frameLine: string): boolean {
  return /<anonymous>|unknown:0:0|\[native code\]/.test(frameLine) || !/[@(]/.test(frameLine);
}

/**
 * The component a frame's function names, or `undefined` when it names none: a component's
 * name begins with a capital letter, as JSX requires. A class component's frame is its
 * `render` method (`Board.render`), and a function's may carry its object (`Object.Board`).
 */
export function componentNameOf(functionName: string): string | undefined {
  const name = functionName
    .replace(/\.render$/, '')
    .split('.')
    .pop() as string;
  return /^[A-Z][\w$]*$/.test(name) ? name : undefined;
}
