import { useRoute } from 'vitepress';
import type { Ref } from 'vue';
import { useReveal, type Reveal } from '../landing/useReveal';

/**
 * The home page's arrival (`landing/useReveal.ts`) for a visual of a library's page: it
 * rises in the first time the reader scrolls to it, and what moves inside it waits until it
 * is there. The section is known by the page's path and the visual's name, so that two
 * visuals of one page arrive apart, and a page visited again finds them as it left them.
 */
export function useHubReveal(name: string, element: Ref<HTMLElement | undefined>): Reveal {
  const route = useRoute();
  return useReveal(`${route.path}#${name}`, element);
}
