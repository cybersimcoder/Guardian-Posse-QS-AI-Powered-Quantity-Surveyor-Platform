import Foundation
import Darwin
#if !GP_PREFLIGHT_TEST
import Cocoa
#endif

enum FirstLaunchPreflight {
    private enum ResourceLayout: String {
        case flat, linked, isolated
    }

    enum Observation: Equatable {
        case present, absent, unknown
    }

    struct Report: Equatable {
        let existingHub: Observation
        let missingPayload: [String]
        let unreadablePayload: [String]
        let frontendListAvailable: Bool
        let resourceLayoutAvailable: Bool

        var message: String {
            let occupancy: String
            switch existingHub {
            case .present:
                occupancy = "An existing Hub location, service definition or custody marker was found. Preserve it and use the approved existing-Hub procedure."
            case .unknown:
                occupancy = "A known Hub location could not be inspected safely. Do not assume this Mac is clean."
            case .absent:
                occupancy = "No markers found at the checked locations for this user. Other roots, users and active services were not checked."
            }
            var lines = [occupancy]
            func summary(_ labels: [String]) -> String {
                labels.prefix(5).joined(separator: ", ") +
                    (labels.count > 5 ? " (and \(labels.count - 5) more)" : "")
            }
            if !missingPayload.isEmpty {
                lines.append("Missing or invalid bundled files: " + summary(missingPayload) + ".")
            }
            if !unreadablePayload.isEmpty {
                lines.append("Bundled files not safely inspectable: " + summary(unreadablePayload) + ".")
            }
            if !frontendListAvailable {
                lines.append("The bundled frontend checklist is missing or invalid; frontend files were not checked.")
            }
            if !resourceLayoutAvailable {
                lines.append("The bundled resource layout is missing or unknown; layout-specific files were not checked.")
            }
            if frontendListAvailable && resourceLayoutAvailable && missingPayload.isEmpty && unreadablePayload.isEmpty {
                lines.append("Expected bundled files were found. File presence does not verify signatures or runtime compatibility.")
            }
            lines.append("Offline prerequisites remain unverified: PostgreSQL, Ollama and model bytes, proof tooling, and the full runtime dependency closure. Ports, enrollment and recovery were not checked. No setup was run.")
            return lines.joined(separator: "\n\n")
        }
    }

    private static func observe(_ root: URL, _ relative: String, file: Bool = false,
                                executable: Bool = false) -> Observation {
        let parts = Array(root.pathComponents.dropFirst()) + relative.split(separator: "/").map(String.init)
        var current = URL(fileURLWithPath: "/", isDirectory: true)
        for (index, part) in parts.enumerated() {
            current.appendPathComponent(part)
            var metadata = stat()
            let failure = current.path.withCString { lstat($0, &metadata) == 0 ? 0 : errno }
            if failure != 0 { return failure == ENOENT ? .absent : .unknown }
            let mode = Int(metadata.st_mode)
            let type = mode & Int(S_IFMT)
            if type == Int(S_IFLNK) { return .unknown }
            if index != parts.count - 1 {
                if type != Int(S_IFDIR) { return .unknown }
            } else if file {
                if type != Int(S_IFREG) || metadata.st_size <= 0 ||
                    (executable && (mode & 0o111) == 0) { return .absent }
            }
        }
        return .present
    }

    static func inspect(home: URL, resources: URL?, frontends: [String]?, layout: String?) -> Report {
        let markers = [
            "GuardianPosseHub",
            "GuardianPosseHub-fresh",
            "Library/LaunchAgents/com.guardianposse.hub.plist",
            "Library/LaunchAgents/com.guardianposse.tray.plist",
            "Library/Application Support/Guardian Posse/hub-documents"
        ].map { observe(home, $0) }
        let occupancy: Observation = markers.contains(.present) ? .present
            : (markers.contains(.unknown) ? .unknown : .absent)
        var files = [
            ("Node executable", "runtime/bin/node", true),
            ("Compiled API", "hub/artifacts/api-server/dist/index.mjs", false),
            ("Compiled Nucleus SDK", "hub/lib/nucleus-sdk/dist/index.js", false),
            ("Owner helper", "hub/scripts/offline/mac-owner-access.mjs", false),
            ("Owner protocol", "hub/scripts/offline/macOwnerProtocol.cjs", false)
        ]
        let resourceLayout = layout.flatMap(ResourceLayout.init(rawValue:))
        if resourceLayout == .linked || resourceLayout == .isolated {
            files += [
                ("Compiled API worker", "hub/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs", false),
                ("Node runtime license", "runtime/LICENSE", false)
            ]
        }
        if resourceLayout == .isolated {
            files += [
                ("Hub package manifest", "hub/package.json", false),
                ("Hub workspace manifest", "hub/pnpm-workspace.yaml", false),
                ("Hub root lockfile", "hub/pnpm-lock.yaml", false),
                ("Installed pnpm lockfile", "hub/node_modules/.pnpm/lock.yaml", false)
            ]
        }
        let validFrontends: [String]? = frontends.flatMap { names in
            guard !names.isEmpty, names.count <= 32, Set(names).count == names.count,
                  names.allSatisfy({ name in
                      (1...64).contains(name.utf8.count) && name.utf8.allSatisfy {
                          (97...122).contains($0) || (48...57).contains($0) || $0 == 45
                      }
                  }) else { return nil }
            return names
        }
        if let validFrontends = validFrontends {
            files += validFrontends.map { ("Frontend \($0)", "hub/artifacts/\($0)/dist/public/index.html", false) }
        }
        var missing = [String]()
        var unknown = [String]()
        for (label, path, executable) in files {
            switch resources.map({ observe($0, path, file: true, executable: executable) }) ?? .unknown {
            case .present: break
            case .absent: missing.append(label)
            case .unknown: unknown.append(label)
            }
        }
        return Report(existingHub: occupancy, missingPayload: missing, unreadablePayload: unknown,
                      frontendListAvailable: validFrontends != nil, resourceLayoutAvailable: resourceLayout != nil)
    }
}

#if !GP_PREFLIGHT_TEST
@MainActor
final class HubDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate {
    private var window: NSWindow!
    private let api = NSTextField(string: "http://localhost:5173/api")
    private let ui = NSTextField(string: "http://localhost:5173/")
    private let status = NSTextField(wrappingLabelWithString:
        "Opens an existing, enrolled local Hub only. No installation, server startup or enrollment is performed.")
    private let button = NSButton(title: "Open enrolled Hub", target: nil, action: nil)
    private let preflight = NSButton(title: "Check first-install prerequisites…", target: nil, action: nil)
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
            NSTextField(labelWithString: "Local UI address"), ui, button, preflight, status])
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
        preflight.target = self
        preflight.action = #selector(checkFirstInstall)
        api.setAccessibilityLabel("Local API address")
        ui.setAccessibilityLabel("Local UI address")
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func checkFirstInstall() {
        guard child == nil, window.attachedSheet == nil else { return }
        let report = FirstLaunchPreflight.inspect(home: FileManager.default.homeDirectoryForCurrentUser,
                                                  resources: Bundle.main.resourceURL,
                                                  frontends: Bundle.main.object(forInfoDictionaryKey:
                                                      "GPFirstInstallFrontendProducts") as? [String],
                                                  layout: Bundle.main.object(forInfoDictionaryKey:
                                                      "GPFirstInstallResourceLayout") as? String)
        let alert = NSAlert()
        alert.messageText = "First-install preflight — setup not ready"
        alert.informativeText = report.message
        alert.addButton(withTitle: "Done")
        alert.beginSheetModal(for: window, completionHandler: nil)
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
        preflight.isEnabled = false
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
        preflight.isEnabled = true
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
#endif
