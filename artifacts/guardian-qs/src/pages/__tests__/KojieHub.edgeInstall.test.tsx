import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MacMiniEdgeInstall, parseMacMiniHubUrl, shellQuoteArg } from "../KojieHub";

vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    userEmail: "kojie@guardianposse.com", isLoaded: true, isSignedIn: true,
    apiSessionStatus: "ready", getApiToken: async () => "browser-session",
  }),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Mac Mini Edge install command", () => {
  it("requires a remote HTTPS origin, not HTTP, localhost, credentials or paths", () => {
    expect(parseMacMiniHubUrl("")).toBeNull();
    expect(parseMacMiniHubUrl("http://10.0.0.1:8080")).toBeNull();
    expect(parseMacMiniHubUrl("https://localhost:8080")).toBeNull();
    expect(parseMacMiniHubUrl("https://user:password@hub.example.org")).toBeNull();
    expect(parseMacMiniHubUrl("https://hub.example.org/api")).toBeNull();
    // These are URL-valid hostnames; they must not reach the shell command.
    for (const hostile of [
      "https://evil$(id).example:8443",
      "https://evil`id`.example",
      "https://evil%24%28id%29.example",
      "https://%61.example",
      "https://evil\"name.example",
      "https://a\\b.example",
      "https://héllo.example",
      "https://xn--hllo-bpa.example",
      "https://bad-.example",
      "https://hub.example.org:99999",
      " https://hub.example.org",
    ]) expect(parseMacMiniHubUrl(hostile)).toBeNull();
    expect(parseMacMiniHubUrl("https://hub.example.org:8443")).toBe("https://hub.example.org:8443");
    expect(parseMacMiniHubUrl("https://10.0.0.1:8443")).toBe("https://10.0.0.1:8443");
    expect(shellQuoteArg("a'b$(id)`id`")).toBe("'a'\"'\"'b$(id)`id`'");
  });

  it("guards both Mac Mini displays and puts the explicitly supplied TLS origin in each signed command", async () => {
    const request = vi.fn(async () => ({
      ok: true,
      json: async () => ({ scriptUrl: "https://signed.example/edge-install.sh" }),
    }));
    vi.stubGlobal("fetch", request);
    render(<><MacMiniEdgeInstall /><MacMiniEdgeInstall /></>);
    const fields = screen.getAllByTestId("input-mac-mini-hub-url");
    expect(fields).toHaveLength(2);
    expect(screen.getAllByTestId("button-edge-command-requires-https")).toHaveLength(2);
    expect(request).not.toHaveBeenCalled();

    fireEvent.change(fields[0], { target: { value: "http://10.0.0.1:8080" } });
    expect(screen.getAllByTestId("button-edge-command-requires-https")[0]).toHaveProperty("disabled", true);
    expect(request).not.toHaveBeenCalled();

    for (const field of fields) fireEvent.change(field, { target: { value: "https://hub.example.org:8443" } });
    const buttons = screen.getAllByRole("button", { name: "Generate Install Command" });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) fireEvent.click(button);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(request).toHaveBeenCalledWith(expect.stringContaining("/api/kojie/pi/script/signed-url?target=mac-mini-edge"),
      expect.objectContaining({ headers: { Authorization: "Bearer browser-session" } }));
    const commands = await screen.findAllByText(/curl -fsSL 'https:\/\/signed.example\/edge-install.sh'/);
    expect(commands).toHaveLength(2);
    for (const command of commands) {
      expect(command.textContent).toBe("curl -fsSL 'https://signed.example/edge-install.sh' | HUB_URL='https://hub.example.org:8443' bash");
      expect(command.textContent).not.toContain("http://10.0.0.1:8080");
    }

    fireEvent.change(fields[0], { target: { value: "http://hub.example.org:8443" } });
    expect(screen.getAllByTestId("button-edge-command-requires-https")).toHaveLength(1);
    expect(within(fields[0].closest("div.space-y-2") as HTMLElement).queryByText(/curl -fsSL/)).toBeNull();
    fireEvent.change(fields[1], { target: { value: "https://evil$(id).example" } });
    expect(screen.getAllByTestId("button-edge-command-requires-https")).toHaveLength(2);
    expect(screen.queryByText(/curl -fsSL/)).toBeNull();
  });

  it("single-quotes a hostile signed script URL as well as the Edge Hub URL", async () => {
    const scriptUrl = "https://signed.example/install.sh?token=a'b$(id)`id`";
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({ scriptUrl }),
    })));
    render(<MacMiniEdgeInstall />);
    fireEvent.change(screen.getByTestId("input-mac-mini-hub-url"), { target: { value: "https://hub.example.org:8443" } });
    fireEvent.click(screen.getByRole("button", { name: "Generate Install Command" }));
    const command = await screen.findByText(/curl -fsSL/);
    expect(command.textContent).toBe(`curl -fsSL ${shellQuoteArg(scriptUrl)} | HUB_URL=${shellQuoteArg("https://hub.example.org:8443")} bash`);
  });
});