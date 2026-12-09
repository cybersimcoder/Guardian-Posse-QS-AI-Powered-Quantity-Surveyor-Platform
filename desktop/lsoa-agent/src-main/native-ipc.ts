import { isConnectorWindow } from "./connector-window";

type Frame = { url: string; processId: number; routingId: number };
type Sender = { mainFrame: Frame };

/** Every IPC channel is document-bound, including reads and management calls. */
export function assertNativeDocument(
  channel: string,
  event: { sender: Sender; senderFrame: Frame | null },
  main: Sender | undefined,
  mainPage: string,
  dashboard?: Sender,
  dashboardPage?: string,
) {
  if (isConnectorWindow(event.sender, event.senderFrame, main, mainPage)) return;
  if (channel === "agent:overwatch:spiderclaw-latest" && dashboardPage &&
    isConnectorWindow(event.sender, event.senderFrame, dashboard, dashboardPage)) return;
  throw new Error("Native operations require Jacob's exact packaged document and main frame.");
}
