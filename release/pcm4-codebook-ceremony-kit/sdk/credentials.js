import * as crypto from "node:crypto";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { validateEd25519PrivateKey } from "./privateKeyStorage.js";
function validSequence(value) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
/** Reject files which could be read by another POSIX user. */
export function assertOwnerOnlyFile(path) {
    if (process.platform !== "win32") {
        const mode = requireMode(path);
        if ((mode & 0o077) !== 0)
            throw new Error(`Refusing insecure credential file ${path}: expected owner-only permissions`);
    }
}
function requireMode(path) {
    return statSync(path).mode;
}
function harden(path) {
    if (process.platform !== "win32") {
        chmodSync(path, 0o600);
        assertOwnerOnlyFile(path);
        return;
    }
    const user = process.env.USERNAME;
    if (!user)
        throw new Error("Cannot harden credential file on Windows: USERNAME is unavailable");
    try {
        // Remove inherited grants, then grant only the current owner full control.
        execFileSync("icacls", [path, "/inheritance:r", "/grant:r", `${user}:F`], { stdio: "pipe" });
    }
    catch {
        throw new Error(`Cannot confirm owner-only ACL for credential file ${path}`);
    }
}
/** Atomic replacement prevents a crash from leaving a partial secret/state file. */
export function writeOwnerOnlyAtomic(path, text) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const tmp = `${path}.${process.pid}.${crypto.randomUUID()}.tmp`;
    let fd;
    try {
        fd = openSync(tmp, "wx", 0o600);
        writeFileSync(fd, text, "utf8");
        closeSync(fd);
        fd = undefined;
        harden(tmp);
        renameSync(tmp, path);
        harden(path);
    }
    catch (error) {
        if (fd !== undefined)
            closeSync(fd);
        try {
            if (existsSync(tmp))
                unlinkSync(tmp);
        }
        catch { /* preserve original error */ }
        throw error;
    }
}
export function readSequenceState(path, binding, minimum) {
    assertOwnerOnlyFile(path);
    let parsed;
    try {
        parsed = JSON.parse(readFileSync(path, "utf8"));
    }
    catch {
        throw new Error(`Malformed Nucleus credential state: ${path}`);
    }
    const state = parsed;
    if (state.version !== 1 || state.nodeId !== binding.nodeId || state.credentialId !== binding.credentialId ||
        !validSequence(state.heartbeatSequence) || !validSequence(state.receiptSequence)) {
        throw new Error("Nucleus credential state binding or format is invalid");
    }
    if ((minimum?.heartbeatSequence ?? 0) > state.heartbeatSequence || (minimum?.receiptSequence ?? 0) > state.receiptSequence) {
        throw new Error("Nucleus credential state rollback detected");
    }
    return state;
}
export function createFileSequenceStateStore(path, binding, minimum) {
    const initialState = readSequenceState(path, binding, minimum);
    return {
        initialState,
        commit(state) {
            if (state.nodeId !== binding.nodeId || state.credentialId !== binding.credentialId ||
                !validSequence(state.heartbeatSequence) || !validSequence(state.receiptSequence))
                throw new Error("Refusing invalid Nucleus sequence state");
            writeOwnerOnlyAtomic(path, `${JSON.stringify(state)}\n`);
        },
    };
}
export function initializeCredentialBundle(options) {
    if (existsSync(options.privateKeyPath) || existsSync(options.statePath) || existsSync(options.enrollmentPath)) {
        throw new Error("Refusing to overwrite an existing credential bundle file");
    }
    const material = createCredentialMaterial();
    writeOwnerOnlyAtomic(options.privateKeyPath, material.privateKeyPem);
    writeInitialCredentialFiles(options, material);
    return { credentialId: material.credentialId, fingerprint: material.fingerprint, enrollmentPath: options.enrollmentPath, privateKeyPath: options.privateKeyPath, statePath: options.statePath };
}
export function createCredentialMaterial() {
    const pair = crypto.generateKeyPairSync("ed25519");
    const credentialId = crypto.randomUUID();
    return {
        credentialId,
        publicKeyPem: pair.publicKey.export({ type: "spki", format: "pem" }).toString(),
        privateKeyPem: pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
        fingerprint: crypto.createHash("sha256").update(pair.publicKey.export({ type: "spki", format: "der" })).digest("hex"),
    };
}
export function writeInitialCredentialFiles(options, material) {
    if (existsSync(options.statePath) || existsSync(options.enrollmentPath)) {
        throw new Error("Refusing to overwrite an existing credential bundle file");
    }
    writeOwnerOnlyAtomic(options.statePath, `${JSON.stringify({ version: 1, nodeId: options.nodeId, credentialId: material.credentialId, heartbeatSequence: 0, receiptSequence: 0 })}\n`);
    // Enrollment is intentionally public material and must never be derived from private PEM.
    writeOwnerOnlyAtomic(options.enrollmentPath, `${JSON.stringify({ version: 1, credentialId: material.credentialId, nodeId: options.nodeId, nodeLabel: options.nodeLabel, mode: options.mode, publicKeyPem: material.publicKeyPem, fingerprint: material.fingerprint }, null, 2)}\n`);
}
export function loadPrivateKeyFile(path) {
    assertOwnerOnlyFile(path);
    const value = readFileSync(path, "utf8");
    try {
        return validateEd25519PrivateKey(value);
    }
    catch {
        throw new Error(`Invalid Ed25519 private key file: ${path}`);
    }
}
//# sourceMappingURL=credentials.js.map