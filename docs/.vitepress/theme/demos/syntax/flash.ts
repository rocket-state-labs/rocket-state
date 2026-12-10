import { useEffect, useRef } from 'react';

/**
 * How the panel knows what React re-rendered. Every piece of the mission panel
 * calls `useRenderFlash` with its name; after each render that is not its first,
 * the piece flashes, its counter goes up, and whoever is listening (the wires
 * between the code and the panel) is told its name. Nothing here is scripted:
 * a piece flashes because React rendered it.
 */

type FlashListener = (partId: string, element: HTMLElement) => void;

let flashListener: FlashListener | undefined;
let quietUntil = 0;

export function listenForFlashes(listener: FlashListener): () => void {
  flashListener = listener;
  return () => {
    if (flashListener === listener) {
      flashListener = undefined;
    }
  };
}

/**
 * Renders in the next moment are not shown or counted: the panel is being put
 * back to where a chapter starts, which is housekeeping and not the lesson.
 */
export function stayQuiet(milliseconds = 120): void {
  quietUntil = performance.now() + milliseconds;
}

/**
 * `flashOnArrival` is for a piece that can appear later (a new row of a list):
 * its first render is news too.
 */
export function useRenderFlash(
  partId: string,
  flashOnArrival = false,
): {
  partRef: React.RefObject<HTMLDivElement | null>;
  countRef: React.RefObject<HTMLElement | null>;
} {
  const partRef = useRef<HTMLDivElement | null>(null);
  const countRef = useRef<HTMLElement | null>(null);
  const hasMounted = useRef(false);
  const renderCount = useRef(0);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      if (!flashOnArrival) {
        return;
      }
    }
    const element = partRef.current;
    if (element === null || performance.now() < quietUntil) {
      return;
    }
    renderCount.current += 1;
    if (countRef.current !== null) {
      countRef.current.textContent = String(renderCount.current);
      countRef.current.classList.add('has-rendered');
    }
    // Restarting the CSS animation: remove the class, force a reflow, add it again
    element.classList.remove('is-flashing');
    void element.offsetWidth;
    element.classList.add('is-flashing');
    flashListener?.(partId, element);
  });

  return { partRef, countRef };
}
