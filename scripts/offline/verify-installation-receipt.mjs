#!/usr/bin/env node
// Stable customer-facing verifier name; the implementation lives beside the
// receipt contract so generation and verification cannot drift.
import { runReceiptCli } from "./installation-receipt.mjs";
runReceiptCli();