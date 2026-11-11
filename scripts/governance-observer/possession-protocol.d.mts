import type { ObserverPossessionChallenge, ObserverPossessionProofInput } from "@workspace/api-zod";
export const POSSESSION_DOMAIN: string;
export function validatePossessionChallenge(value: unknown): ObserverPossessionChallenge;
export function possessionPreimage(value: unknown): Buffer;
export function possessionChallengeHash(value: unknown): string;
export function validatePossessionProof(value: unknown): ObserverPossessionProofInput;
export function verifyPossessionProof(challenge: unknown, proof: unknown): boolean;
export function assertLocalPossessionContext(challenge: unknown, pin: string, scopeDigest: string, now?: number): ObserverPossessionChallenge;
