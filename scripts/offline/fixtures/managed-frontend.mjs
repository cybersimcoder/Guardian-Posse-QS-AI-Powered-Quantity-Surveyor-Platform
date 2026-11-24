// Real Guardian QS Vite config, plus local-only synthetic held work.
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { startManagedFrontend, loadFrontendFactory } from "../lifecycle/managed-frontend.mjs";

const directory = process.argv[2], mode = process.argv[3];
const file = name => path.join(directory, name);
const mark = name => fs.writeFileSync(file(name), name);
const until = async name => {
  while (!fs.existsSync(file(name))) await new Promise(resolve => setTimeout(resolve, 20));
};
try {
  const runtime = await startManagedFrontend({
    createServer: async options => {
      const factory = await loadFrontendFactory();
      const reservation = net.createServer();
      await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
      const port = reservation.address().port;
      await new Promise(resolve => reservation.close(resolve));
      const vite = await factory({
        ...options, cacheDir: file("vite-cache"),
        server: { ...options.server, host: "127.0.0.1", port },
        plugins: [...options.plugins, {
          name: "disposable-shutdown-fixture",
          configureServer(server) {
            server.middlewares.use((req, res, next) => {
              if (req.url !== "/__fixture/held") return next();
              mark("work-started");
              void until("finish-work").then(() => {
                mark("work-retained"); res.end("synthetic work completed");
              });
            });
          },
          closeBundle() { mark("frontend-cleaned"); },
        }],
      });
      mark("frontend-created");
      if (mode === "hold-startup") await until("finish-startup");
      return vite;
    },
    onReady: vite => fs.writeFileSync(file("ready"), JSON.stringify({
      port: vite.httpServer.address().port,
    })),
  });
  const diagnostic = setTimeout(() => {
    runtime.vite.httpServer.getConnections((_error, count) => {
      process.stdout.write(`FIXTURE_DRAIN_STATE ${JSON.stringify({
        draining: runtime.lifecycle.draining, listening: runtime.vite.httpServer.listening,
        connections: count, upgraded: runtime.vite.ws.clients.size,
      })}\n`);
    });
  }, 10000);
  diagnostic.unref();
} catch (error) {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
}
