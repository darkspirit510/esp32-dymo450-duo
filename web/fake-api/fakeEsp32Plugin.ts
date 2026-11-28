import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { FakeEsp32 } from './FakeEsp32.ts';

/**
 * Serves the fake ESP32 API from the Vite dev server: `/api/*` plus the `/__fake/*` script
 * endpoints. `POST /__fake/reset` starts a fresh fake (a new boot), so e2e tests don't share jobs.
 * While the fake is offline, API requests get their connection dropped, as an unreachable host would.
 */
export function fakeEsp32Plugin(): Plugin {
  return {
    name: 'dymo-fake-esp32',
    apply: 'serve',
    configureServer(server) {
      let fake = new FakeEsp32();
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (req.method === 'POST' && url === '/__fake/reset') {
          fake = new FakeEsp32();
          res.statusCode = 204;
          res.end();
          return;
        }
        if (!url.startsWith('/api/') && !url.startsWith('/__fake/')) {
          next();
          return;
        }
        answer(fake, req, res).catch((error: unknown) => {
          server.config.logger.error(`fake ESP32: ${String(error)}`);
          res.destroy();
        });
      });
    },
  };
}

async function answer(fake: FakeEsp32, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  const method = req.method ?? 'GET';
  const request = new Request(`http://${req.headers.host ?? 'localhost'}${req.url ?? '/'}`, {
    method,
    ...(method === 'GET' || method === 'HEAD' ? {} : { body: Buffer.concat(chunks) }),
  });
  let response: Response;
  try {
    response = await fake.handle(request);
  } catch (error) {
    if (error instanceof TypeError) {
      req.socket.destroy();
      return;
    }
    throw error;
  }
  res.statusCode = response.status;
  response.headers.forEach((value, name) => {
    res.setHeader(name, value);
  });
  res.end(Buffer.from(await response.arrayBuffer()));
}
