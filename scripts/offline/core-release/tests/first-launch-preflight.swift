import Foundation
import Darwin

@main
struct FirstLaunchPreflightTests {
    static func main() throws {
        let fs = FileManager.default
        let temporaryPath = fs.temporaryDirectory.path
        guard let canonical = temporaryPath.withCString({ realpath($0, nil) }) else {
            fatalError("Cannot canonicalize the fixture's temporary parent")
        }
        defer { free(canonical) }
        let root = URL(fileURLWithPath: String(cString: canonical), isDirectory: true)
            .appendingPathComponent("gp-first-launch-\(UUID())")
        try fs.createDirectory(at: root, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        defer { try? fs.removeItem(at: root) }
        let home = root.appendingPathComponent("home")
        let resources = root.appendingPathComponent("resources")
        func put(_ base: URL, _ path: String, mode: Int = 0o644) throws {
            let file = base.appendingPathComponent(path)
            try fs.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data("synthetic".utf8).write(to: file)
            try fs.setAttributes([.posixPermissions: mode], ofItemAtPath: file.path)
        }
        try fs.createDirectory(at: home, withIntermediateDirectories: false)
        func inspect(_ root: URL?, _ products: [String]? = ["toy"],
                     layout: String? = "flat") -> FirstLaunchPreflight.Report {
            FirstLaunchPreflight.inspect(home: home, resources: root, frontends: products, layout: layout)
        }
        let empty = inspect(resources)
        precondition(empty.existingHub == .absent, "An empty fixture home must have no known Hub markers")
        precondition(empty.missingPayload.count == 6 && empty.unreadablePayload.isEmpty,
                     "Absent fixture resources must be missing, not uninspectable")
        precondition(empty.message.contains("Other roots, users and active services were not checked"))
        precondition(inspect(nil).unreadablePayload.count == 6)

        try put(resources, "runtime/bin/node", mode: 0o755)
        try put(resources, "hub/artifacts/api-server/dist/index.mjs")
        try put(resources, "hub/lib/nucleus-sdk/dist/index.js")
        try put(resources, "hub/scripts/offline/mac-owner-access.mjs")
        try put(resources, "hub/scripts/offline/macOwnerProtocol.cjs")
        precondition(inspect(resources).missingPayload == ["Frontend toy"])
        let invalidLists: [[String]?] = [nil, [], ["../toy"], ["toy", "toy"], ["toy\n"]]
        for invalid in invalidLists {
            let result = inspect(resources, invalid)
            precondition(!result.frontendListAvailable && result.message.contains("frontend files were not checked"))
            precondition(!result.message.contains("Expected bundled files were found"))
        }
        try put(resources, "hub/artifacts/toy/dist/public/index.html")
        let complete = inspect(resources)
        precondition(complete.missingPayload.isEmpty && complete.unreadablePayload.isEmpty)
        precondition(complete.message.contains("Offline prerequisites remain unverified"))
        precondition(complete.message.contains("No setup was run"))
        for layout in [nil, "future-layout"] {
            let unverified = inspect(resources, layout: layout)
            precondition(!unverified.resourceLayoutAvailable)
            precondition(unverified.message.contains("layout-specific files were not checked"))
            precondition(!unverified.message.contains("Expected bundled files were found"))
        }
        precondition(inspect(resources, layout: "linked").missingPayload == ["Compiled API worker", "Node runtime license"])
        precondition(inspect(resources, layout: "isolated").missingPayload == [
            "Compiled API worker", "Node runtime license", "Hub package manifest", "Hub workspace manifest",
            "Hub root lockfile", "Installed pnpm lockfile"
        ])
        try put(resources, "hub/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs")
        try put(resources, "runtime/LICENSE")
        precondition(inspect(resources, layout: "linked").missingPayload.isEmpty)
        try put(resources, "hub/package.json")
        try put(resources, "hub/pnpm-workspace.yaml")
        try put(resources, "hub/pnpm-lock.yaml")
        try put(resources, "hub/node_modules/.pnpm/lock.yaml")
        precondition(inspect(resources, layout: "isolated").missingPayload.isEmpty)
        let installedLock = resources.appendingPathComponent("hub/node_modules/.pnpm/lock.yaml")
        try fs.removeItem(at: installedLock)
        try fs.createSymbolicLink(at: installedLock, withDestinationURL: resources.appendingPathComponent("hub/pnpm-lock.yaml"))
        precondition(inspect(resources, layout: "isolated").unreadablePayload == ["Installed pnpm lockfile"])
        let initialHomeEntries = try fs.contentsOfDirectory(atPath: home.path)
        precondition(initialHomeEntries.isEmpty)

        let marker = home.appendingPathComponent("GuardianPosseHub-fresh")
        try fs.createSymbolicLink(at: marker, withDestinationURL: root.appendingPathComponent("absent"))
        precondition(inspect(resources).existingHub == .unknown)
        try put(home, "Library/LaunchAgents/com.guardianposse.hub.plist")
        let present = inspect(resources)
        precondition(present.existingHub == .present && !present.message.contains(root.path))

        let node = resources.appendingPathComponent("runtime/bin/node")
        try fs.setAttributes([.posixPermissions: 0o644], ofItemAtPath: node.path)
        precondition(inspect(resources).missingPayload == ["Node executable"])
        try fs.removeItem(at: node)
        try fs.createSymbolicLink(at: node, withDestinationURL: marker)
        precondition(inspect(resources).unreadablePayload == ["Node executable"])
        let alias = root.appendingPathComponent("alias")
        try fs.createSymbolicLink(at: alias, withDestinationURL: resources)
        precondition(inspect(alias).unreadablePayload.count == 6)
        print("First-install metadata fixture checks passed.")
    }
}
