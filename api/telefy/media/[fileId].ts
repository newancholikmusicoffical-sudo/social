import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleMediaRequest } from '../../_telefyHandlers.ts';

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[] | undefined> },
  res: ServerResponse
) {
  await handleMediaRequest(req, res);
}
