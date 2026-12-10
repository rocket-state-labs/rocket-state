import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/**
 * How a section of the home page arrives. It comes in when the reader first
 * scrolls to it, and what moves inside it waits until it is there, so nothing
 * has played out before anyone could see it.
 *
 * A section arrives once per visit. The sections already seen are remembered
 * here, in the module, which lives as long as the page does: going to another
 * page of the site and coming back finds them as they were left, with no second
 * entrance. Loading the site again (a refresh, a link from outside) starts over.
 *
 * The styles are in `styles/landing.css` ("Sections arrive"): a section has the
 * class `rs-reveal`, the parts of it that rise in have `rs-rise`.
 */
const sectionsSeen = new Set<string>();

/** A section's parts take about this long to rise in; its own animations start after it. */
const ARRIVAL_MILLISECONDS = 950;

/** A section starts to arrive once its top edge is this far up from the bottom of the screen. */
const ARRIVAL_LINE = '0px 0px -18% 0px';

export interface Reveal {
  /** The section has begun to arrive (or was seen earlier in this visit). */
  isRevealed: Ref<boolean>;
  /** It is there: what moves inside it may start. */
  hasArrived: Ref<boolean>;
  /** It was seen earlier in this visit, so it is simply there: no entrance. */
  wasSeenBefore: boolean;
}

export function useReveal(
  sectionId: string,
  element: Ref<HTMLElement | undefined>,
  /** The section at the top of the page is on screen when the page is: it arrives at once. */
  { isAtTop = false } = {},
): Reveal {
  const wasSeenBefore = sectionsSeen.has(sectionId);
  const isRevealed = ref(wasSeenBefore || isAtTop);
  const hasArrived = ref(wasSeenBefore);
  let observer: IntersectionObserver | undefined;
  let arrivalTimer: ReturnType<typeof setTimeout> | undefined;

  function reveal(): void {
    observer?.disconnect();
    sectionsSeen.add(sectionId);
    isRevealed.value = true;
    // Readers who asked for less motion get no entrance, so there is nothing to wait for
    const hasNoEntrance = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    arrivalTimer = setTimeout(
      () => {
        hasArrived.value = true;
      },
      hasNoEntrance ? 0 : ARRIVAL_MILLISECONDS,
    );
  }

  onMounted(() => {
    if (wasSeenBefore) {
      return;
    }
    if (isAtTop || element.value === undefined || typeof IntersectionObserver === 'undefined') {
      reveal();
      return;
    }
    observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          reveal();
        }
      },
      { rootMargin: ARRIVAL_LINE },
    );
    observer.observe(element.value);
  });

  onBeforeUnmount(() => {
    observer?.disconnect();
    clearTimeout(arrivalTimer);
  });

  return { isRevealed, hasArrived, wasSeenBefore };
}
