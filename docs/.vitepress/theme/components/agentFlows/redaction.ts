import type { AgentFlowScript } from './flowScript';

/**
 * `/agent/redaction`: a store that holds a password and a token. The value is written down in
 * the app, key by key, and a key `defaultRedactedKeys` names is written as the tag `Redacted`:
 * the server never holds the secret. `maxTokens` is no token (`/token$/`).
 */
export const redactionFlow: AgentFlowScript = {
  title: 'account.ts',
  description: 'A password and a token kept in the app as the tag Redacted, while maxTokens is sent',
  height: 226,
  code: [
    'rocketStateMcp.enable(); // redact: defaultRedactedKeys',
    "useAccount.setState({ password: 'hunter2', accessToken, maxTokens: 4 });",
    "get_state({ path: 'Account' })",
  ],
  headings: [
    { x: 12, y: 14, text: 'in the app' },
    { x: 262, y: 14, text: 'written down' },
    { x: 440, y: 14, text: 'what the server holds' },
  ],
  tiles: [
    { id: 'password', x: 12, y: 26, width: 196, label: 'Account.password' },
    { id: 'token', x: 12, y: 92, width: 196, label: 'Account.accessToken' },
    { id: 'max', x: 12, y: 158, width: 196, label: 'Account.maxTokens' },
    { id: 'sender', x: 262, y: 92, width: 124, label: 'by its key' },
    { id: 'serverPassword', x: 440, y: 26, width: 188, label: 'Account.password' },
    { id: 'serverToken', x: 440, y: 92, width: 188, label: 'Account.accessToken' },
    { id: 'serverMax', x: 440, y: 158, width: 188, label: 'Account.maxTokens' },
  ],
  wires: [
    { id: 'inPassword', d: 'M208 49 C236 49 236 106 262 106' },
    { id: 'inToken', d: 'M208 115 L262 115' },
    { id: 'inMax', d: 'M208 181 C236 181 236 124 262 124' },
    { id: 'outPassword', d: 'M386 106 C414 106 414 49 440 49' },
    { id: 'outToken', d: 'M386 115 L440 115' },
    { id: 'outMax', d: 'M386 124 C414 124 414 181 440 181' },
  ],
  frames: [
    {
      caption:
        'The app holds a password and a token, as apps do. The session is on, with the default list of keys to keep in the app.',
      line: 0,
      tiles: {
        password: { value: "'hunter2'", state: 'lit' },
        token: { value: "'eyJhbGciOi…'", state: 'lit' },
        max: { value: '4' },
        sender: { value: 'redact', state: 'idle' },
      },
      hidden: ['serverPassword', 'serverToken', 'serverMax'],
      cut: ['outPassword', 'outToken', 'outMax'],
      dim: ['inPassword', 'inToken', 'inMax'],
    },
    {
      caption:
        'The store reports. Its value is written down in the app, key by key, and a key the list names is written as a tag. The secret is never put in the report.',
      line: 1,
      tiles: {
        password: { value: "'hunter2'", state: 'flash' },
        token: { value: "'eyJhbGciOi…'", state: 'flash' },
        max: { value: '4', state: 'flash' },
        sender: { value: 'redact', state: 'lit' },
      },
      hidden: ['serverPassword', 'serverToken', 'serverMax'],
      cut: ['outPassword', 'outToken', 'outMax'],
      pulses: ['inPassword', 'inToken', 'inMax'],
    },
    {
      caption:
        'The server holds { "__type": "Redacted" } where the secrets were. maxTokens is sent as it is: /token$/ takes accessToken and leaves it alone.',
      line: 1,
      tiles: {
        password: { value: "'hunter2'" },
        token: { value: "'eyJhbGciOi…'" },
        max: { value: '4' },
        sender: { value: 'redact', state: 'lit' },
        serverPassword: { value: 'Redacted', state: 'flash' },
        serverToken: { value: 'Redacted', state: 'flash' },
        serverMax: { value: '4', state: 'flash', note: 'no secret', notePlace: 'below' },
      },
      pulses: ['outPassword', 'outToken', 'outMax'],
      dim: ['inPassword', 'inToken', 'inMax'],
    },
    {
      caption:
        'get_state shows the agent the tag. It knows a value is there and that the app kept it: no fault to chase, and nothing that could leak.',
      line: 2,
      tiles: {
        password: { value: "'hunter2'", state: 'dim' },
        token: { value: "'eyJhbGciOi…'", state: 'dim' },
        max: { value: '4', state: 'dim' },
        sender: { value: 'redact', state: 'dim' },
        serverPassword: { value: 'Redacted', state: 'lit' },
        serverToken: { value: 'Redacted', state: 'lit' },
        serverMax: { value: '4', state: 'lit' },
      },
      dim: ['inPassword', 'inToken', 'inMax', 'outPassword', 'outToken', 'outMax'],
    },
  ],
};
