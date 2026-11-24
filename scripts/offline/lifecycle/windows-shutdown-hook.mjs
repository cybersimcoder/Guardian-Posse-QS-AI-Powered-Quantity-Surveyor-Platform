// Authenticated transport only. pnpm/tsx wrappers do not own application
// teardown and receive no synthetic signals. Applications explicitly register
// their resource-specific shutdown callback; an unregistered listener stays
// alive and the broker reports incomplete. Production admission remains gated.
import net from "node:net";
import { requestStop } from "./windows-session.mjs";

const pipe = process.env.GP_WINDOWS_CONTROL_PIPE;
const token = process.env.GP_WINDOWS_CONTROL_TOKEN;
if (pipe && token) {
  const socket = net.connect(pipe);
  socket.unref();
  let buffer = "", draining = false;
  socket.on("connect", () => socket.write(JSON.stringify({ action: "register", token, pid: process.pid }) + "\n"));
  socket.on("error", () => {}); // Broker loss is not permission to terminate.
  socket.on("data", chunk => {
    buffer += chunk;
    if (buffer.length > 4096) { socket.destroy(); return; }
    const end = buffer.indexOf("\n");
    if (end === -1) return;
    let message;
    try { message = JSON.parse(buffer.slice(0, end)); } catch { socket.destroy(); return; }
    buffer = buffer.slice(end + 1);
    if (message.action !== "drain" || message.token !== token || draining) return;
    draining = true;
    try { requestStop(process.env.GP_WINDOWS_STOP_FILE, token); }
    catch { socket.end(); return; }
    const shutdown = globalThis[Symbol.for("guardian-posse.application-shutdown.v1")];
    if (typeof shutdown !== "function") { socket.end(); return; } // Passive wrapper.
    // Keep a failed application visibly alive; do not turn a rejected cleanup
    // into a clean process exit and a false broker STOPPED result.
    socket.ref();
    Promise.resolve().then(() => shutdown()).then(() => socket.end(), () => {
      process.stderr.write("APPLICATION_SHUTDOWN_INCOMPLETE_NO_FORCE_USED\n");
      // Do not destroy the private channel on failure. Operator review required.
    });
  });
}
