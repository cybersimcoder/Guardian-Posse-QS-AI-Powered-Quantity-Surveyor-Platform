/** Isolated integration-test child, not an installation or production launcher. */
import { createServer } from "node:https";
import { readFileSync } from "node:fs";
import { createPrivateKey, createPublicKey } from "node:crypto";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { retainNucleusEnrollment } from "../../src/services/verigateNucleusEnrollment.js";
import { createEnrolledNucleusReceiver } from "../../src/services/verigateNucleusOperational.js";
import { nucleusHttpsHandler } from "../../src/services/verigateNucleusHttp.js";

if (process.env.NODE_ENV !== "test" || process.env.GP_NUCLEUS_TEST_RECEIVER !== "1" ||
    process.env.REPLIT_DEPLOYMENT || !process.send) process.exit(2);
const [cert, key, directory, port] = process.argv.slice(2);
let receiver: ReturnType<typeof createEnrolledNucleusReceiver> | undefined;
let handler: ReturnType<typeof nucleusHttpsHandler> | undefined;
let dropNext = false;
const server = createServer({ cert: readFileSync(cert), key: readFileSync(key) }, (req, res) => {
  if (!handler) { res.writeHead(503); res.end(); return; }
  void handler(req, res);
});
server.requestTimeout = 5000; server.headersTimeout = 5000;
process.on("message", (message: any) => {
  if (message.type === "drop-next-reply") {
    dropNext = true; process.send!({ type: "armed" }); return;
  }
  if (message.type !== "initialize" || receiver) process.exit(2);
  try {
    const enrollment = retainNucleusEnrollment(path.join(directory, "trust"), message.record, {
      id: message.issuer.id, publicKey: createPublicKey(message.issuer.publicKey),
    });
    receiver = createEnrolledNucleusReceiver({
      directory, enrollment,
      signer: { id: message.signer.id, key: createPrivateKey(message.signer.privateKey) },
      sourceKeyId: message.sourceKeyId,
    });
    handler = nucleusHttpsHandler(enrollment.body.receiverEndpoint, async value => {
      const response = await receiver!.endpoint(value);
      if (dropNext) {
        dropNext = false;
        // Commit occurred, then lose the transport response.
        for (const socket of sockets) socket.destroy();
        throw Error("TEST reply lost");
      }
      return response;
    });
    process.send!({ type: "ready" });
  } catch { process.exit(2); }
});
const sockets = new Set<import("node:net").Socket>();
server.on("connection", socket => { sockets.add(socket); socket.once("close", () => sockets.delete(socket)); });
server.listen(Number(port), "127.0.0.1", () =>
  process.send!({ type: "listening", port: (server.address() as AddressInfo).port }));
process.on("SIGTERM", () => {
  server.closeAllConnections(); server.close(() => { receiver?.close(); process.exit(0); });
});
