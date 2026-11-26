import { relay } from '#lib/server/relay/http.ts';
import type { RequestHandler } from './$types';

// The historical URL dispatches into the same writer during cached-client rollover.
export const trailingSlash = 'never';
export const GET: RequestHandler = event => relay(event, event.url.searchParams.get('action') ?? '');
export const POST: RequestHandler = GET;
