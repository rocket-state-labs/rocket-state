import { anyStoreFlow } from './anyStore';
import { broadcastFlow } from './broadcast';
import { connectFlow } from './connect';
import { errorsFlow } from './errors';
import type { AgentFlowScript } from './flowScript';
import { loopFlow } from './loop';
import { missingFlow } from './missing';
import { productionFlow } from './production';
import { redactionFlow } from './redaction';
import { sessionFlow } from './session';

/** Every step drawing of the Agent pages, by the name a page gives `<AgentFlow flow="...">`. */
export const AGENT_FLOWS: Record<string, AgentFlowScript> = {
  connect: connectFlow,
  session: sessionFlow,
  loop: loopFlow,
  redaction: redactionFlow,
  errors: errorsFlow,
  broadcast: broadcastFlow,
  'any-store': anyStoreFlow,
  production: productionFlow,
  missing: missingFlow,
};
