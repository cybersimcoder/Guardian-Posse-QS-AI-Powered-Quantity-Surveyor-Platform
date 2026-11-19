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
        let empty = FirstLaunchPreflight.inspect(home: home, resources: resources)
        precondition(empty.existingHub == .absent, "An empty fixture home must have no known Hub markers")
        precondition(empty.missingPayload.count == 5 && empty.unreadablePayload.isEmpty,
                     "Absent fixture resources must be missing, not uninspectable")
        precondition(empty.message.contains("Other roots, users and active services were not checked"))
        precondition(FirstLaunchPreflight.inspect(home: home, resources: nil).unreadablePayload.count == 5)

        try put(resources, "runtime/bin/node", mode: 0o755)
        try put(resources, "hub/artifacts/api-server/dist/index.mjs")
        try put(resources, "hub/lib/nucleus-sdk/dist/index.js")
        try put(resources, "hub/scripts/offline/mac-owner-access.mjs")
        try put(resources, "hub/scripts/offline/macOwnerProtocol.cjs")
        let complete = FirstLaunchPreflight.inspect(home: home, resources: resources)
        precondition(complete.missingPayload.isEmpty && complete.unreadablePayload.isEmpty)
        precondition(complete.message.contains("Offline prerequisites remain unverified"))
        precondition(complete.message.contains("No setup was run"))
        let initialHomeEntries = try fs.contentsOfDirectory(atPath: home.path)
        precondition(initialHomeEntries.isEmpty)

        let marker = home.appendingPathComponent("GuardianPosseHub-fresh")
        try fs.createSymbolicLink(at: marker, withDestinationURL: root.appendingPathComponent("absent"))
        precondition(FirstLaunchPreflight.inspect(home: home, resources: resources).existingHub == .unknown)
        try put(home, "Library/LaunchAgents/com.guardianposse.hub.plist")
        let present = FirstLaunchPreflight.inspect(home: home, resources: resources)
        precondition(present.existingHub == .present && !present.message.contains(root.path))

        let node = resources.appendingPathComponent("runtime/bin/node")
        try fs.setAttributes([.posixPermissions: 0o644], ofItemAtPath: node.path)
        precondition(FirstLaunchPreflight.inspect(home: home, resources: resources).missingPayload == ["Node executable"])
        try fs.removeItem(at: node)
        try fs.createSymbolicLink(at: node, withDestinationURL: marker)
        precondition(FirstLaunchPreflight.inspect(home: home, resources: resources).unreadablePayload == ["Node executable"])
        let alias = root.appendingPathComponent("alias")
        try fs.createSymbolicLink(at: alias, withDestinationURL: resources)
        precondition(FirstLaunchPreflight.inspect(home: home, resources: alias).unreadablePayload.count == 5)
        print("First-install metadata fixture checks passed.")
    }
}
