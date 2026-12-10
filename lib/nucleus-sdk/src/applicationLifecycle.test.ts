import assert from "node:assert/strict";
import test from "node:test";
import http from "node:http";
import { ApplicationLifecycle } from "./applicationLifecycle.js";

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};

test("shutdown quiesces synchronously, joins admitted work and finalizes once", async () => {
  const lifecycle = new ApplicationLifecycle();
  const work = deferred(), began = deferred();
  const events: string[] = [];
  lifecycle.quiesce(() => events.push("quiesce"));
  lifecycle.drain(async () => { events.push("listener"); });
  lifecycle.finalize(async () => { events.push("persistence"); });
  const active = lifecycle.run(async () => {
    began.resolve(); await work.promise; events.push("work");
  });
  await began.promise;
  const first = lifecycle.shutdown(), second = lifecycle.shutdown();
  assert.equal(first, second);
  assert.equal(lifecycle.draining, true);
  await lifecycle.run(() => assert.fail("late work admitted"));
  assert.deepEqual(events, ["quiesce", "listener"]);
  let lateStopped = false;
  lifecycle.quiesce(() => { lateStopped = true; });
  assert.equal(lateStopped, true);
  assert.throws(() => lifecycle.finalize(async () => {}), /ALREADY_DRAINING/);
  work.resolve();
  await active; await first;
  assert.deepEqual(events, ["quiesce", "listener", "work", "persistence"]);
});

test("failed active work prevents persistence teardown and remains failed on repeat", async () => {
  const lifecycle = new ApplicationLifecycle();
  const work = deferred(), began = deferred();
  const active = lifecycle.run(async () => {
    began.resolve(); await work.promise; throw Error("fixture persistence failure");
  });
  lifecycle.finalize(async () => assert.fail("must retain resources on failed drain"));
  await began.promise;
  const stopped = lifecycle.shutdown();
  work.resolve();
  await assert.rejects(active);
  await assert.rejects(stopped, /DRAIN_INCOMPLETE/);
  await assert.rejects(lifecycle.shutdown(), /DRAIN_INCOMPLETE/);
});

test("HTTP drain completes an active request before releasing persistence", async () => {
  const lifecycle = new ApplicationLifecycle();
  const work = deferred(), began = deferred();
  let persisted = false, released = false;
  const server = http.createServer((_req, res) => {
    began.resolve();
    void work.promise.then(() => { persisted = true; res.end("retained"); });
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  lifecycle.drain(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeIdleConnections();
  }));
  lifecycle.finalize(async () => { assert.equal(persisted, true); released = true; });
  const response = fetch(`http://127.0.0.1:${port}/`);
  await began.promise;
  const stopped = lifecycle.shutdown();
  assert.equal(released, false);
  work.resolve();
  assert.equal(await (await response).text(), "retained");
  await stopped;
  assert.equal(released, true);
});
