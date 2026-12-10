import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { JSDOM } from '../../../../api-server/node_modules/jsdom/lib/api.js';
import { VideoRoom } from './video-room';

test('a camera permission result arriving after unmount stops tracks without signaling', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/' });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document,
    HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, IS_REACT_ACT_ENVIRONMENT: true });
  let resolveMedia!: (stream: unknown) => void;
  let stopped = 0, signals = 0;
  const pending = new Promise(resolve => { resolveMedia = resolve; });
  Object.defineProperty(globalThis, 'navigator', { configurable: true,
    value: { userAgent: dom.window.navigator.userAgent, mediaDevices: { getUserMedia: () => pending } } });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(dom.window.document.getElementById('root')!);
  await act(async () => root.render(createElement(VideoRoom, {
    message: { id: 'fixture', author: 'one@example.test', recipient: 'two@example.test', channel: 'video',
      subject: 'Fixture', body: 'Synthetic', status: 'active', digest: '', expiresAt: '2030-01-01', read: false },
    isAuthor: true, onSignal: async () => { signals++; return null; }, onEnd() {},
  })));
  await act(async () => {
    dom.window.document.querySelector('[data-testid="button-video-join"]')!.dispatchEvent(
      new dom.window.MouseEvent('click', { bubbles: true }));
  });
  await act(async () => root.unmount());
  await act(async () => { resolveMedia({ getTracks: () => [{ stop: () => stopped++ }] }); await pending; });
  assert.equal(stopped, 1);
  assert.equal(signals, 0);
  dom.window.close();
});
