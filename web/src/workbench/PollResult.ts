import type { Status } from '../api/Status.ts';

/** The latest status poll: none answered yet, an answer, or a failed poll (device offline). */
export type PollResult = { readonly kind: 'pending' } | { readonly kind: 'ok'; readonly status: Status } | { readonly kind: 'offline' };
