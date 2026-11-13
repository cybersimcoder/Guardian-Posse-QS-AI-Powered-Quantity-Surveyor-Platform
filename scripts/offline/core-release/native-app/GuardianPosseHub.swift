import Cocoa
import Darwin

@MainActor
final class HubDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private var window: NSWindow!
    private let api = NSTextField(string: "http://localhost:5173/api")
    private let ui = NSTextField(string: "http://localhost:5173/")
    private let status = NSTextField(wrappingLabelWithString:
        "Opens an existing, enrolled local Hub only. No installation, server startup or enrollment is performed.")
    private let button = NSButton(title: "Open enrolled Hub", target: nil, action: nil)
    private var child: Process?
    private var timer: Timer?
    private var timedOut = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 560, height: 460),
                          styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
        window.title = "Guardian Posse Hub"
        window.delegate = self
        let heading = NSTextField(labelWithString: "Existing Mac owner access")
        heading.font = .boldSystemFont(ofSize: 18)
        let introduction = NSTextField(wrappingLabelWithString:
            "Enter the actual API and UI addresses from your approved Hub configuration. Existing owner pin and Keychain consent are required. Missing or refused proof never opens a guest session.")
        let stack = NSStackView(views: [heading, introduction,
            NSTextField(labelWithString: "Local API address"), api,
            NSTextField(labelWithString: "Local UI address"), ui, button, status])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 10
        stack.translatesAutoresizingMaskIntoConstraints = false
        let content = window.contentView!
        content.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -20),
            stack.topAnchor.constraint(equalTo: content.topAnchor, constant: 20),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: content.bottomAnchor, constant: -20),
            introduction.widthAnchor.constraint(equalTo: stack.widthAnchor),
            api.widthAnchor.constraint(equalTo: stack.widthAnchor),
            ui.widthAnchor.constraint(equalTo: stack.widthAnchor),
            status.widthAnchor.constraint(equalTo: stack.widthAnchor)
        ])
        button.target = self
        button.action = #selector(openHub)
        api.setAccessibilityLabel("Local API address")
        ui.setAccessibilityLabel("Local UI address")
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func loopback(_ text: String, api: Bool) -> URLComponents? {
        guard let url = URLComponents(string: text),
              url.scheme == "http",
              ["localhost", "127.0.0.1", "::1", "[::1]"].contains(url.host ?? ""),
              let port = url.port, (1...65535).contains(port),
              url.user == nil, url.password == nil, url.query == nil, url.fragment == nil,
              (api ? ["/api", "/api/"].contains(url.path) : url.path == "/")
        else { return nil }
        return url
    }

    @objc private func openHub() {
        guard child == nil else { return }
        guard getuid() != 0,
              let apiURL = loopback(api.stringValue, api: true),
              let uiURL = loopback(ui.stringValue, api: false),
              apiURL.host == uiURL.host,
              let resources = Bundle.main.resourceURL
        else {
            status.stringValue = "Use explicit HTTP loopback API/UI addresses with the same hostname and a non-root Mac user."
            return
        }
        let process = Process()
        process.executableURL = resources.appendingPathComponent("runtime/bin/node")
        process.arguments = [resources.appendingPathComponent("hub/scripts/offline/mac-owner-access.mjs").path,
                             "open", "--api-url", apiURL.string!, "--ui-url", uiURL.string!]
        var environment = ["PATH": "/usr/bin:/bin:/usr/sbin:/sbin",
                           "HOME": FileManager.default.homeDirectoryForCurrentUser.path,
                           "LANG": "en_US.UTF-8"]
        for name in ["REPL_ID", "REPLIT_DEPLOYMENT", "REPLIT_DEV_DOMAIN"] {
            environment[name] = ProcessInfo.processInfo.environment[name]
        }
        process.environment = environment
        process.currentDirectoryURL = resources
        process.standardInput = FileHandle.nullDevice
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        process.terminationHandler = { [weak self] completed in
            DispatchQueue.main.async { self?.finished(completed) }
        }
        child = process
        timedOut = false
        button.isEnabled = false
        api.isEnabled = false
        ui.isEnabled = false
        status.stringValue = "Requesting existing owner proof. Review any native Keychain consent prompt."
        do {
            try process.run()
            timer = Timer.scheduledTimer(withTimeInterval: 75, repeats: false) { [weak self] _ in
                DispatchQueue.main.async {
                    guard let self = self, process.isRunning else { return }
                    self.timedOut = true
                    self.status.stringValue = "Owner access timed out. Waiting for helper termination; do not retry or change enrollment."
                    process.terminate()
                }
            }
        } catch {
            finished(nil)
        }
    }

    private func finished(_ process: Process?) {
        timer?.invalidate()
        timer = nil
        let success = process?.terminationReason == .exit && process?.terminationStatus == 0 && !timedOut
        child = nil
        button.isEnabled = true
        api.isEnabled = true
        ui.isEnabled = true
        status.stringValue = success
            ? "Owner browser handoff issued. This does not verify browser login, application rights or native release acceptance."
            : "Owner access NOT_READY. Preserve the existing account, pin and Keychain. No guest fallback or server was started."
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool { return child == nil }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        return child == nil ? .terminateNow : .terminateCancel
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { return true }
}

@main
struct CoreHubMain {
    @MainActor static func main() {
        let app = NSApplication.shared
        let delegate = HubDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }
}
