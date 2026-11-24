// Imported ONLY by children of the managed Windows Hub. Cooperative shutdown:
// Synthetic listener-drain fixture only. Production admission remains blocked
// until applications implement qualified resource-specific cooperative teardown.
// No external OS signal, forced socket destruction, process.kill or process.exit.
import net from "node:net";
import { requestStop } from "./windows-session.mjs";

const pipe = process.env.GP_WINDOWS_CONTROL_PIPE;
const token = process.env.GP_WINDOWS_CONTROL_TOKEN;
if (pipe && token) {
  const servers = new Set();
  const original = net.Server.prototype.listen;
  net.Server.prototype.listen = function (...args) {
    servers.add(this);
    this.once("close", () => servers.delete(this));
    return original.apply(this, args);
  };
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
    // Only the private, token-bound session marker is exposed to the PS supervisor.
    try { requestStop(process.env.GP_WINDOWS_STOP_FILE, token); }
    catch { socket.end(); return; } // Changed marker is not permission to drain.
    // Server.close stops admission and drains existing sockets; active work may
    // keep the process alive, in which case the controller reports incomplete.
    for (const server of servers) {
      if (server.listening) {
        try { server.close(); server.closeIdleConnections?.(); } catch {}
      }
    }
    // Never emit a synthetic OS signal: pnpm/tsx wrappers may forward it to
    // children and invoke their own force-kill fallback. Referenced application
    // timers/resources may remain; that is incomplete, not permission to kill.
    process.exitCode = 0;
    process.stdin.unref?.();
    socket.end();
  });
}
