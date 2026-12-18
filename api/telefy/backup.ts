import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleBackupRequest } from '../_telefyHandlers.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleBackupRequest(req, res);
}
