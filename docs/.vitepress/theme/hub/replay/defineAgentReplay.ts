import { defineComponent, h } from 'vue';
import HubAgentReplay from '../HubAgentReplay.vue';
import type { AgentReplayScript } from './replayScript';

/**
 * A library's agent replay, as a component a page names (`<ReduxAgentReplay />`): registered in
 * `hub/register.ts`, with the script the library's folder writes.
 */
export function defineAgentReplay(script: AgentReplayScript) {
  return defineComponent({
    name: 'AgentReplayOfLibrary',
    setup: () => () => h(HubAgentReplay, { script }),
  });
}
