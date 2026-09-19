export interface NucleusSequenceState {
    version: 1;
    nodeId: string;
    credentialId: string;
    heartbeatSequence: number;
    receiptSequence: number;
}
export interface CredentialBundle {
    credentialId: string;
    fingerprint: string;
    enrollmentPath: string;
    privateKeyPath: string;
    statePath: string;
}
export interface CredentialMaterial {
    credentialId: string;
    fingerprint: string;
    publicKeyPem: string;
    privateKeyPem: string;
}
/** Reject files which could be read by another POSIX user. */
export declare function assertOwnerOnlyFile(path: string): void;
/** Atomic replacement prevents a crash from leaving a partial secret/state file. */
export declare function writeOwnerOnlyAtomic(path: string, text: string): void;
export declare function readSequenceState(path: string, binding: Pick<NucleusSequenceState, "nodeId" | "credentialId">, minimum?: Partial<Pick<NucleusSequenceState, "heartbeatSequence" | "receiptSequence">>): NucleusSequenceState;
export declare function createFileSequenceStateStore(path: string, binding: Pick<NucleusSequenceState, "nodeId" | "credentialId">, minimum?: Partial<Pick<NucleusSequenceState, "heartbeatSequence" | "receiptSequence">>): {
    initialState: NucleusSequenceState;
    commit(state: NucleusSequenceState): void;
};
export declare function initializeCredentialBundle(options: {
    nodeId: string;
    nodeLabel: string;
    mode: "encoder" | "decoder";
    privateKeyPath: string;
    statePath: string;
    enrollmentPath: string;
}): CredentialBundle;
export declare function createCredentialMaterial(): CredentialMaterial;
export declare function writeInitialCredentialFiles(options: {
    nodeId: string;
    nodeLabel: string;
    mode: "encoder" | "decoder";
    statePath: string;
    enrollmentPath: string;
}, material: CredentialMaterial): void;
export declare function loadPrivateKeyFile(path: string): string;
//# sourceMappingURL=credentials.d.ts.map