/** The fixed namespace prevents unrelated applications from finding Nucleus keys. */
export declare const NUCLEUS_KEY_SERVICE = "com.guardian-posse.nucleus-sdk";
export type PrivateKeyStorageKind = "auto" | "keychain" | "dpapi" | "secret-service" | "tpm2" | "file";
export type ResolvedPrivateKeyStorageKind = Exclude<PrivateKeyStorageKind, "auto">;
export interface ProcessResult {
    status: number | null;
    stdout?: string | Buffer;
    stderr?: string | Buffer;
    error?: Error;
}
/** Injectable so platform command construction can be tested without a host key store. */
export type ProcessRunner = (command: string, args: readonly string[], input?: string) => ProcessResult;
export interface PrivateKeyStorageOptions {
    credentialId: string;
    storage?: PrivateKeyStorageKind;
    /**
     * Required for DPAPI and file storage.  It is never used as an implicit
     * fallback: auto only writes here when allowFileFallback is explicitly true.
     */
    fallbackPath?: string;
    allowFileFallback?: boolean;
    platform?: NodeJS.Platform;
    run?: ProcessRunner;
}
export interface PrivateKeyStorage {
    readonly kind: ResolvedPrivateKeyStorageKind;
    readonly service: string;
    readonly account: string;
    save(privateKeyPem: string): void;
    load(): string;
    remove(): void;
}
/** Parses and verifies both the algorithm and private component before use. */
export declare function validateEd25519PrivateKey(value: string): string;
/** Selects a native store. File storage is available only through explicit configuration. */
export declare function createPrivateKeyStorage(options: PrivateKeyStorageOptions): PrivateKeyStorage;
//# sourceMappingURL=privateKeyStorage.d.ts.map