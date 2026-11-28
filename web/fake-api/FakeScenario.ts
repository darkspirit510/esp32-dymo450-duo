/**
 * What the fake's 450 Duo is doing. `ready`, `no-cassette`, `paper-out`, `busy` and `offline` are the
 * spec's scriptable states; `disconnected` (450 Duo unplugged) covers the `connected: false` case.
 */
export const FAKE_SCENARIOS = ['ready', 'no-cassette', 'paper-out', 'busy', 'offline', 'disconnected'] as const;

export type FakeScenario = (typeof FAKE_SCENARIOS)[number];
