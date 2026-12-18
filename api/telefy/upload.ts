import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleUploadRequest } from '../_telefyHandlers.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleUploadRequest(req, res);
}
