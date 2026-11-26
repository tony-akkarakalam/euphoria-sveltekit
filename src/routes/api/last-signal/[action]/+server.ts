import { relay } from '#lib/server/relay/http.ts';
import type { RequestHandler } from './$types';

export const trailingSlash = 'never';
export const GET: RequestHandler = event => relay(event, event.params.action);
export const POST: RequestHandler = GET;
