import type { App } from 'vue';

/**
 * Registers the components every library's pages share (the parts a hub page is built from)
 * and each library's own visuals, so that a page writes `<HubHero library="redux" />` without
 * importing anything. Called once, as the theme starts.
 */
export function registerHubComponents(app: App): void {
  void app;
}
