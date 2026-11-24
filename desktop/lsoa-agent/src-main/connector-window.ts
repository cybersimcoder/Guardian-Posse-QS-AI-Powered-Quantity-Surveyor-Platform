type Frame = { url: string; processId: number; routingId: number };
type Sender = { mainFrame: Frame };

/** Hash navigation changes the view, not the trusted packaged document. */
export function isConnectorWindow(
  sender: Sender, frame: Frame | null, expected: Sender | undefined, page: string,
) {
  if (!expected || sender !== expected || !frame) return false;
  const main = expected.mainFrame;
  if (!main || !Number.isInteger(frame.processId) || frame.processId < 0 ||
    !Number.isInteger(frame.routingId) || frame.routingId < 0 ||
    frame.processId !== main.processId || frame.routingId !== main.routingId) return false;
  try {
    const actual = new URL(frame.url);
    actual.hash = "";
    return actual.href === page;
  } catch { return false; }
}
