import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/** `true` while at least part of the element is on screen. Visuals only move while they are seen. */
export function useInView(element: Ref<HTMLElement | undefined>, threshold = 0.35): Ref<boolean> {
  const isInView = ref(false);
  let observer: IntersectionObserver | undefined;

  onMounted(() => {
    if (element.value === undefined || typeof IntersectionObserver === 'undefined') {
      isInView.value = true;
      return;
    }
    observer = new IntersectionObserver(
      (entries) => {
        isInView.value = entries.some((entry) => entry.isIntersecting);
      },
      { threshold },
    );
    observer.observe(element.value);
  });

  onBeforeUnmount(() => observer?.disconnect());
  return isInView;
}

/** `true` when the reader asked the system for less motion. Read once the page is in a browser. */
export function usePrefersReducedMotion(): Ref<boolean> {
  const prefersReducedMotion = ref(false);
  onMounted(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    prefersReducedMotion.value = query.matches;
    const onChange = (event: MediaQueryListEvent): void => {
      prefersReducedMotion.value = event.matches;
    };
    query.addEventListener('change', onChange);
    onBeforeUnmount(() => query.removeEventListener('change', onChange));
  });
  return prefersReducedMotion;
}
