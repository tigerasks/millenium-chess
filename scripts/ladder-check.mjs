// Runs scripts/ladder.ts through Vite's module loader, so it can import the app's TypeScript.
import { createServer } from 'vite';

const server = await createServer({
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false },
});
try {
  const { runLadder } = await server.ssrLoadModule('/scripts/ladder.ts');
  await runLadder(process.argv.slice(2));
} finally {
  await server.close();
}
