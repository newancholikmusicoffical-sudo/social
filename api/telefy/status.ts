import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleStatusRequest } from '../_telefyHandlers.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleStatusRequest(req, res);
}
