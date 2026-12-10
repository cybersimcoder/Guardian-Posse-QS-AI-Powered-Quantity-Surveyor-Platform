import { getGpSessionToken } from "./gp-auth";

export type CuiEnclaveStatus = {
  ok: true;
  enclave: true;
  policyVersion: string;
  crypto: {
    atRest: string;
    keyCustody: string;
    fipsRequired: boolean;
    fipsActive: boolean;
  };
  counts: {
    documents: number;
    active: number;
    transfers: number;
    receipts: number;
  };
  transport: {
    directMtlsConfigured: boolean;
    clientCertificateVerified: boolean;
    recipientEnvelopeEncryption: string;
  };
};

export type CuiDocument = {
  id: string;
  versionId: string;
  tenantId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  lifecycle: string;
  purpose: string;
  policyVersion: string;
  createdAt: string;
  updatedAt: string;
  sourceSha256: string;
  ciphertextSha256: string;
  classification: {
    label: "CUI";
    at: string;
    basis: string;
  } | null;
  analysisApprovedBy?: string | null;
  mapping?: {
    modelId: string;
    outputDigest: string;
    reviewState: "pending" | "accepted" | "rejected";
    promptInjectionSignal: boolean;
    nonCertifying: true;
  } | null;
  review?: {
    reviewId: string;
    reviewerEmail: string;
    decision: "accepted" | "rejected";
    createdAt: string;
    policyVersion: string;
  } | null;
  recipientId: string | null;
  transferId: string | null;
};

export type CuiRecipient = {
  id: string;
  tenantId: string;
  principalEmail: string;
  displayName: string;
  certificateFingerprint: string;
  encryptionKeyFingerprint: string;
  allowedPurposes: string[];
  active: boolean;
};

export type CuiTransfer = {
  id: string;
  documentId: string;
  tenantId: string;
  recipientId: string;
  purpose: string;
  lifecycle: string;
  envelopeDigest: string;
  expiresAt: string;
  createdAt: string;
  deliveredAt: string | null;
  revokedAt: string | null;
  transportCiphertextSha256: string;
  recipientKeyFingerprint: string;
  recipient?: {
    id: string;
    displayName: string;
    principalEmail: string;
  } | null;
};

export type CuiReceipt = {
  id: string;
  event: string;
  documentId?: string;
  transferId?: string;
  tenantId: string;
  policyVersion: string;
  at: string;
  hash: string;
  hmac: string;
};

type EnclaveErrorBody = {
  error?: string;
  code?: string;
  message?: string;
};

export class CuiEnclaveError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "CuiEnclaveError";
  }
}

export function getCuiEnclaveBase(): string | null {
  const configured = (import.meta.env.VITE_CUI_ENCLAVE_BASE_URL as string | undefined)?.trim();
  return configured ? configured.replace(/\/+$/, "") : null;
}

export function getGpToken(): string | null {
  return getGpSessionToken();
}

function encodeUtf8Base64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

async function enclaveRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const base = getCuiEnclaveBase();
  if (!base) {
    throw new CuiEnclaveError(
      "Secure Messaging Enclave endpoint is not configured.",
      503,
      "enclave_endpoint_not_configured",
    );
  }

  const token = getGpToken();
  if (!token) {
    throw new CuiEnclaveError(
      "An authenticated CRM session is required.",
      401,
      "authentication_required",
    );
  }

  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Accept", "application/json");
  if (options.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...options,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new CuiEnclaveError(
      "Secure Messaging Enclave is unreachable or rejected the browser's client certificate.",
      503,
      "enclave_unreachable",
    );
  }

  const body = await response.json().catch(() => ({} as EnclaveErrorBody));
  if (!response.ok) {
    const errorBody = body as EnclaveErrorBody;
    throw new CuiEnclaveError(
      errorBody.message ?? errorBody.error ?? errorBody.code ?? `Enclave request failed (${response.status}).`,
      response.status,
      errorBody.code ?? errorBody.error,
    );
  }
  return body as T;
}

export const cuiEnclave = {
  status: () => enclaveRequest<CuiEnclaveStatus>("/cui-exchange/status"),

  documents: () =>
    enclaveRequest<{ ok: true; documents: CuiDocument[]; policyVersion: string }>(
      "/cui-exchange/documents",
    ),

  recipients: () =>
    enclaveRequest<{ ok: true; recipients: CuiRecipient[] }>(
      "/cui-exchange/recipients",
    ),

  transfers: () =>
    enclaveRequest<{ ok: true; transfers: CuiTransfer[] }>(
      "/cui-exchange/transfers",
    ),

  storeText: (input: {
    filename: string;
    text: string;
    purpose: string;
    retentionUntil?: string;
  }) =>
    enclaveRequest<{
      ok: true;
      document: CuiDocument;
      receipt: CuiReceipt;
      plaintext: false;
    }>("/cui-exchange/documents", {
      method: "POST",
      body: JSON.stringify({
        filename: input.filename,
        mimeType: "text/plain",
        content: encodeUtf8Base64(input.text),
        purpose: input.purpose,
        ...(input.retentionUntil ? { retentionUntil: input.retentionUntil } : {}),
      }),
    }),

  queueTransfer: (input: {
    documentId: string;
    recipientId: string;
    purpose: string;
  }) =>
    enclaveRequest<{
      ok: true;
      transfer: CuiTransfer;
      document: CuiDocument;
      plaintext: false;
      transport: "mTLS-required";
    }>(`/cui-exchange/documents/${encodeURIComponent(input.documentId)}/transfer`, {
      method: "POST",
      body: JSON.stringify({
        recipientId: input.recipientId,
        purpose: input.purpose,
      }),
    }),

  approveAnalysis: (documentId: string) =>
    enclaveRequest<{ ok: true; document: CuiDocument; plaintext: false }>(
      `/cui-exchange/documents/${encodeURIComponent(documentId)}/approve-analysis`,
      { method: "POST" },
    ),

  mapDocument: (documentId: string) =>
    enclaveRequest<{
      ok: true;
      document: CuiDocument;
      plaintext: false;
      model: "local-only";
      hostedFallback: false;
    }>(`/cui-exchange/documents/${encodeURIComponent(documentId)}/map`, {
      method: "POST",
    }),

  reviewDocument: (input: {
    documentId: string;
    decision: "accepted" | "rejected";
    rationale: string;
  }) =>
    enclaveRequest<{ ok: true; document: CuiDocument; plaintext: false }>(
      `/cui-exchange/documents/${encodeURIComponent(input.documentId)}/review`,
      {
        method: "POST",
        body: JSON.stringify({
          decision: input.decision,
          rationale: input.rationale,
        }),
      },
    ),

  sealDocument: (documentId: string) =>
    enclaveRequest<{ ok: true; document: CuiDocument; plaintext: false }>(
      `/cui-exchange/documents/${encodeURIComponent(documentId)}/seal`,
      { method: "POST" },
    ),

  revokeTransfer: (transferId: string) =>
    enclaveRequest<{
      ok: true;
      transfer: CuiTransfer;
      document: CuiDocument;
      plaintext: false;
    }>(`/cui-exchange/transfers/${encodeURIComponent(transferId)}/revoke`, {
      method: "POST",
    }),
};