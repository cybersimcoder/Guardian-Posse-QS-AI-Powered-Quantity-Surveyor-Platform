// Application-owned Vite entrypoint for the blocked Windows managed candidate.
// No global listener interception, signal forwarding, socket destruction or exit.
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ApplicationLifecycle, exposeApplicationShutdown } from "../../../lib/nucleus-sdk/dist/applicationLifecycle.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const qs = path.join(root, "artifacts/guardian-qs");

export async function loadFrontendFactory() {
  const require = createRequire(path.join(qs, "package.json"));
  return (await import(pathToFileURL(require.resolve("vite")).href)).createServer;
}

export async function startManagedFrontend({ createServer, onReady = () => {} } = {}) {
  const lifecycle = new ApplicationLifecycle();
  const sockets = new Set();
  const responses = new Set();
  let vite, startupError;
  lifecycle.quiesce(() => {
    // Let each admitted response finish, then close its HTTP connection rather
    // than waiting for a keep-alive timeout or accepting a pipelined request.
    for (const response of responses) {
      response.shouldKeepAlive = false;
      if (!response.headersSent) response.setHeader("Connection", "close");
    }
  });
  // Register before asynchronous module/config loading. Boot is admitted once;
  // a stop during creation joins it and never starts a listener afterward.
  const startup = lifecycle.run(async () => {
    try {
      const factory = createServer || await loadFrontendFactory();
      if (lifecycle.draining) return;
      vite = await factory({
        configFile: path.join(qs, "vite.config.ts"),
        server: { strictPort: true },
        plugins: [{
          name: "gp-managed-request-admission",
          enforce: "pre",
          configureServer(server) {
            server.middlewares.use((_req, res, next) => {
              if (lifecycle.draining) {
                res.writeHead(503, { Connection: "close", "Content-Type": "application/json" });
                res.end('{"status":"draining"}');
                return;
              }
              responses.add(res);
              const completed = () => responses.delete(res);
              res.once("finish", completed);
              res.once("close", completed);
              next();
            });
          },
        }],
      });
      const server = vite.httpServer;
      const hmr = vite.config.server.hmr;
      if (!server || (hmr && (hmr.server || (hmr.port && hmr.port !== vite.config.server.port))))
        throw Error("MANAGED_FRONTEND_REQUIRES_SINGLE_OWNED_LISTENER");
      server.on("connection", socket => {
        sockets.add(socket);
        socket.once("close", () => sockets.delete(socket));
      });
      if (lifecycle.draining) return;
      await vite.listen();
      if (!lifecycle.draining) await onReady(vite);
    } catch (error) { startupError = error; }
  });
  lifecycle.drain(async () => {
    await startup;
    if (!vite?.httpServer) return;
    process.stdout.write("MANAGED_FRONTEND_DRAINING\n");
    const server = vite.httpServer;
    if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
        server.closeIdleConnections();
      });
    }
    process.stdout.write("MANAGED_FRONTEND_HTTP_DRAINED\n");
    // HTTP close does not join upgraded connections. Keep them intact until
    // their clients disconnect; do not call WebSocket.close() with a kill timer.
    // Membership is removed by the actual close event. socket.closed may
    // become true before that event, so it is not a completed-drain witness.
    await Promise.all([...sockets].map(socket =>
      new Promise(resolve => socket.once("close", resolve))));
    process.stdout.write("MANAGED_FRONTEND_CONNECTIONS_DRAINED\n");
  });
  lifecycle.finalize(async () => {
    if (sockets.size || vite?.httpServer?.listening)
      throw Error("MANAGED_FRONTEND_CONNECTIONS_NOT_DRAINED");
    // Vite destroys sockets internally. It is safe to call only after there
    // are none left. Its watcher and transform/plugin cleanup runs last.
    await vite?.close();
    process.stdout.write("MANAGED_FRONTEND_CLOSED\n");
  });
  exposeApplicationShutdown(lifecycle);
  await startup;
  if (startupError) {
    await lifecycle.shutdown();
    throw startupError;
  }
  return { lifecycle, vite };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await startManagedFrontend({ onReady: vite => {
      process.stdout.write(`MANAGED_FRONTEND_LISTENING ${JSON.stringify(vite.httpServer.address())}\n`);
    } });
  } catch {
    process.stderr.write("MANAGED_FRONTEND_START_FAILED_REVIEW_BROKER_STATUS\n");
    process.exitCode = 1;
  }
}
