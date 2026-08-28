#!/usr/bin/env python3
"""Generate the Patent 34 attorney-review package and preliminary search logs."""

from pathlib import Path
from datetime import date
import re

import fitz
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "patent-filing" / "applications"
LOGS = ROOT / "patent-filing" / "prior-art-search-logs"
TODAY = date(2026, 8, 28)

TITLE = (
    "COMPUTER-IMPLEMENTED BINARY-LATTICE CODEBOOK TRAINING, DEPLOYMENT, "
    "AND ATTESTATION FOR PHASE-CHANGE-MEMORY CODEC PIPELINES"
)

INVENTORS = [
    ("Travis Adrian Taylor", "1259 County Line Rd., Vilonia, AR 72173, United States"),
    ("James Michael Collins", "3509 E. 4th St., Russellville, AR 72802, United States"),
]

SECTIONS = [
    ("CROSS-REFERENCE TO RELATED APPLICATIONS", [
        "No priority claim is asserted in this attorney-review draft because no confirmed provisional or nonprovisional application number and filing date were supplied for insertion. Before filing, counsel or the applicants should insert any valid domestic-benefit claim in the Application Data Sheet and in this section using the official filing receipt. The project record states that related subject matter was submitted on July 7, 2026, but the application number remains unconfirmed.",
        "The disclosure may relate to separately claimed subject matter concerning quaternion-manifold vector quantization, phase-change-memory wear rotation, geometric-state-bound chain attestation, temporally gated residual coding, and perceptual-quality attestation. Those mechanisms are described below as optional environments or interfaces and are not represented here as a single inseparable invention."
    ]),
    ("STATEMENT REGARDING FEDERALLY SPONSORED RESEARCH OR DEVELOPMENT", [
        "No federally sponsored research or development is presently identified for the subject matter claimed in this draft. Confirm with counsel before filing."
    ]),
    ("THE NAMES OF THE PARTIES TO A JOINT RESEARCH AGREEMENT", [
        "Not applicable based on the information supplied. Confirm before filing."
    ]),
    ("INCORPORATION-BY-REFERENCE OF MATERIAL SUBMITTED ELECTRONICALLY", [
        "Not applicable."
    ]),
    ("FIELD OF THE DISCLOSURE", [
        "The disclosure relates to computer-implemented vector-quantization codebook training and controlled deployment for binary-alphabet data, including binary source blocks used by a phase-change-memory codec pipeline. More particularly, the disclosure concerns an iterative assignment-and-update process that keeps every representative vector on a binary lattice, versions a deterministically serialized trained codebook, and binds the version to codec output and verification records."
    ]),
    ("BACKGROUND", [
        "Vector quantization commonly represents an input vector by an index or codeword associated with a representative vector in a codebook. Linde-Buzo-Gray and k-means-style procedures alternately assign samples to representatives and update the representatives. Arithmetic-mean updates are natural in Euclidean spaces. For binary vectors evaluated by Hamming distance, however, an arithmetic mean generally lies in a continuous cube rather than in the binary alphabet required by a deployed codebook.",
        "A system may round an off-lattice mean, use a medoid, or apply another heuristic. Such approaches can introduce implementation-dependent behavior, fail to specify deterministic tie treatment, or disconnect the trained codebook from the version actually used by an encoder or decoder. In a mutable or distributed codec deployment, a training result can therefore be correct in memory yet be serialized differently, activated on only some nodes, or used after a later update without a verifiable indication of the change.",
        "Phase-change memory and other finite-endurance nonvolatile memories add operational constraints. Codebook updates, remappings, and telemetry shifts can affect write patterns and can create reasons to retrain or redeploy a codebook. These constraints do not change the mathematical definition of a binary cluster representative, but they motivate a system that couples training, deterministic serialization, activation, validation, and version-bound evidence."
    ]),
    ("SUMMARY", [
        "In one aspect, a computer-implemented trainer receives a corpus of n-bit vectors and initializes K representative vectors in the binary lattice {0,1}^n. For each iteration, an assignment module assigns each vector to a representative according to Hamming distance. An update module determines each representative bit independently from a count or weighted count of cluster members and applies a predetermined tie rule. The resulting representative therefore remains in {0,1}^n without an arithmetic-mean rounding stage.",
        "The trainer records an objective value, assignment state, iteration count, and termination reason. Empty clusters are handled by a disclosed deterministic policy, such as retaining the prior representative or selecting a farthest training vector under a stable ordering. Training terminates when assignments are unchanged, representatives are unchanged, objective improvement is below a threshold, or an iteration limit is reached.",
        "A canonical serializer orders representatives and their bits according to a declared schema. A version generator computes a cryptographic digest over the canonical serialization together with training and tie-policy identifiers. An activation controller stages the codebook, validates the staged bytes and version, atomically selects the staged codebook for encoding or decoding, and can retain a prior version for rollback.",
        "A codec produces an output record containing or associated with a codebook identifier and version. A verifier compares the indicated version with an approved registry entry and may verify a keyed chain tag that also covers a compressed-payload digest, sequence value, and previous tag. A mismatch, stale version, sequence discontinuity, or failed staged-byte validation produces an explicit failure or caveated result rather than an implied successful activation.",
        "Optional embodiments accept rotation-bearing telemetry through a source adapter that converts or indexes data before binary-lattice training; use phase-change-memory wear information as a retraining or deployment input; bind orientation state into a downstream chain record; encode temporally gated residual data; or attach integer-encoded quality metrics to a downstream record. These optional modules may be practiced separately and are not required by every claim."
    ]),
    ("INTEGRATED INVENTION DEVELOPMENT DISCLOSURE — GOVERNED ADAPTIVE TELEMETRY CODEC", [
        "Attorney-review status and inventive center. This section describes a system presently being developed under the working name Governed Adaptive Telemetry Codec. Its proposed technical center is not the mere presence of Inventions 34–40 in one product. The proposed combination is an ordered, version-bound codec and evidence pipeline in which each admitted stage supplies fields or state required by the next stage: manifold-aware orientation adaptation supplies a canonical rotor and discrete source symbols; binary-lattice training supplies the active codebook artifact; logical wear rotation supplies a mapping epoch; temporal admission supplies residual and gate state; and quality/rate modules convert the resulting reference, reconstruction, and byte counts into integer commitments carried through a continuous keyed chain.",
        "Minimum technically interdependent combination. The minimum integrated embodiment requires (i) a binary-lattice codebook produced and versioned under the Patent 34 process; (ii) an encoder output associated with that exact version; (iii) a temporal admission record identifying whether a residual path, bounded-loss path, or scene-reset path was used; and (iv) a keyed evidence record that commits the codebook version, prior tag, temporal parameters, reconstruction-quality integers, byte counts, and rate integer. Quaternion adaptation, physical-memory mapping, and orientation binding become required only for a claim directed to rotation-bearing telemetry deployed on a finite-endurance target. They remain optional adapters for a general binary telemetry claim.",
        "Ordered block-level pipeline. Stage 1 (#35) normalizes rotation-bearing source samples to unit quaternions, resolves the antipodal representation, performs geodesic assignment against an S3 codebook, and exposes a quantized rotor, codebook index, geodesic-distance integer, and entropy integer. Stage 2 (#34) converts admitted source symbols or residual blocks to fixed-length binary vectors, trains on-lattice representatives by Hamming assignment and bitwise update, canonically serializes the representatives and policies, and produces a codebook identifier and digest. Stage 3 (#36) maps logical codebook entries to target locations under an automorphism-preserving swap epoch without changing the logical codebook digest. Stage 4 (#37) serializes a non-null canonical rotor as four little-endian float32 values and binds that rotor, source hash, sequence, and preceding tag. Stage 5 (#38) computes the KWW coherence value and L-infinity residual norm, selecting scene reset, zero-residual, bounded residual, or rejection. Stages 6 and 7 (#39–40) compute fixed-scale PSNR, SSIM, ratio, and threshold integers and bind the measured values, raw and compressed byte counts, sequence, and prior tag into quality and rate-quality records.",
        "Required data contract. An integrated run header contains protocolIdentifier, runIdentifier, sourceSchemaIdentifier, sourceFixtureDigest or approved corpus reference, sequence, and precedingTag. The adaptation record contains qvqProtocol, normalizedRotorBytes, quaternionCodebookIdentifier, quaternionCodebookVersion, quaternionIndex, geodesicDistanceMicroradians, and entropyMicronats. The binary-codebook record contains binaryCodebookIdentifier, binaryCodebookVersion, vectorLength, representativeCount, assignmentTiePolicy, updateTiePolicy, emptyClusterPolicy, trainingAlgorithmVersion, iterationCount, terminationReason, and canonicalBytesDigest. The wear record contains logicalMappingVersion, mappingEpoch, swapScheduleDigest, targetIdentifier when available, and a targetEvidenceStatus. The temporal record contains tauInteger, betaInteger, thetaInteger, elapsedTimeInteger, phiInteger, residualMode, residualLInfinity, epsilon, sceneCut, patternIndex, and reconstructionDigest. The quality/rate record contains psnrInt, ssimInt, thresholdVersion, rawBytes, compressedBytes, ratioInt, qualityVerdict, rateQualityVerdict, and tag.",
        "Canonical serialization and chain continuity. Integer fields use declared scales and ranges. Byte strings use lowercase hexadecimal. Maps use lexicographically ordered keys, arrays preserve declared order, and absent optional values are distinguished from zero. Quaternion bytes use the identified f32le protocol after normalization and sign canonicalization. The run header distinguishes the original UTF-8 byte length and digest from the padded metric-plane byte length, padding-algorithm version, and padded digest. The binary codebook version hashes a canonical manifest containing the ordered representatives, vector length, representative count, metric, assignment and update tie policies, empty-cluster policy, training algorithm and version, seed, iteration ceiling, observed iteration count, and convergence result. Each stage record includes the version identifiers on which its interpretation depends. A final integrated tag covers the protocol identifier, original and padded fixture identity, binary codebook version, rotor tag, temporal verdict and parameters, quality tag, rate-quality tag, sequence, and preceding integrated tag. A digest is identified as a content identifier, not a signature. A demonstration HMAC using a public test key proves deterministic field binding only; it does not prove actor identity or production key custody.",
        "State transitions. A run begins in PROPOSED and enters ADAPTED only after source-schema and quaternion checks pass or the declared non-rotor adapter is selected. It enters TRAINED after codebook convergence or an explicitly accepted iteration ceiling, then STAGED after canonical-byte and version checks. It enters MAPPED when a logical wear map is selected; lack of target evidence marks this state ADVISORY rather than hardware-validated. It enters ADMITTED only after the temporal gate selects a declared coding path. It enters MEASURED after reconstruction, PSNR/SSIM, and byte-count calculations complete. It enters SEALED after prior-tag continuity and all required fixed-scale fields are bound. Activation for operational use is a separate transition requiring the deployment controller and target policy; successful browser execution does not constitute target activation.",
        "Failure behavior. A malformed quaternion, null rotor in a rotor-required stream, incompatible source schema, empty training corpus, codebook-version mismatch, staged-byte mismatch, unsupported mapping version, sequence discontinuity, prior-tag mismatch, KWW scene reset, residual bound failure, reconstruction failure, metric range error, ratio range error, or keyed-tag mismatch produces an explicit rejected, caveated, advisory, or unavailable result. No stage silently substitutes a prior successful result. A downstream stage may execute for diagnostic measurement after an upstream caveat only when the receipt retains the caveat and identifies that the output is not activation evidence.",
        "Concrete software embodiment. A browser-safe engineering implementation uses the existing quaternion codebook to fit and quantize deterministic unit-quaternion fixtures; an explicit adapter forms each 16-bit binary vector from the resulting quaternion-codebook index and a source byte from the same sample; the existing binary GCQ implementation trains four representatives on those adapted vectors; the existing APWR table calculates and applies a logical subtree-swap schedule to a physical-codebook view while retaining the logical codebook version; the existing Rotor CRTA implementation serializes and verifies orientation-bound chain material; the existing temporal-residual implementation admits the GCQ reconstruction against the adapted reference; and the existing PQA and RQA implementations measure that admitted pair and produce integer metrics and verdicts. Every displayed stage record, including the mapping digest and temporal parameters, is then bound to the preceding stage tag and recomputed to check predecessor continuity. The implementation reports LIVE for directly executed software, ADVISORY for a logical wear schedule lacking physical-target measurements, and UNAVAILABLE for target PCM evidence. These labels are part of the technical result, not marketing qualifiers applied afterward.",
        "Finite-endurance target embodiment. A target controller may stage the canonical binary codebook, associate each logical representative with a physical PCM location, apply the APWR swap schedule to the location map, and report observed writes and wear counters. To move this embodiment from advisory to live target evidence, the controller must identify the memory technology and geometry, preserve the logical codebook digest across remapping, authenticate its receipt under an enrolled target key, and demonstrate that the activated mapping corresponds to the delivered bytes. Simulation, source hashes, or installer completion alone are insufficient.",
        "Rotation-bearing telemetry embodiment. An inertial or platform-orientation source supplies normalized quaternion samples and a binary payload or residual plane. The quantized rotor is not treated as the binary GCQ representative; instead, the adapter's discrete index and rotor bytes are carried beside the binary block stream. Rotor CRTA binds the orientation state to the same sequence and source digest used by the binary-codebook record. This interface preserves the distinct mathematical domains while making a replay at a substituted orientation detectable under the keyed-chain assumptions.",
        "Temporal quality-rate embodiment. A reference frame and reconstructed frame are passed through the temporal residual gate. The selected residual mode, KWW parameters, elapsed time, L-infinity norm, and epsilon are committed before PQA computes PSNR and simplified block SSIM. RQA then consumes the same PSNR/SSIM integers plus rawBytes and compressedBytes. A rate-quality admission therefore cannot be interpreted without the exact reconstruction and threshold version identified by the preceding records. Results apply only to the measured pair and do not establish universal compression or production losslessness.",
        "Claim-separation strategy for counsel. One independent family may remain directed to Patent 34's binary-lattice training, canonical serialization, and validated activation without requiring quaternion, wear, temporal, or metric limitations. A second candidate family may claim the integrated ordered telemetry pipeline, emphasizing the cross-stage data dependencies, shared sequence, version continuity, and terminal integer commitments. Separate dependent claims may add the #35 orientation adapter, #36 target mapping, #37 rotor-bound chain, #38 temporal gate, #39 quality integers, or #40 rate-quality integers. Counsel should decide whether these constitute one inventive concept, require restriction/election, belong in continuation or divisional practice, create written-description or enablement issues, or overlap earlier claims in a manner relevant to double patenting. Their coexistence in this disclosure is not a conclusion that the combination is novel, nonobvious, unified, or patentable.",
        "Enablement and measurement checklist. Before filing or asserting an on-target embodiment, identify representative source types and dimensions; quaternion sampling rates and sign-canonicalization edge cases; QVQ codebook size, kappa, entropy weight, iteration range, and training-corpus provenance; binary vector length, representative count, seeds, tie policies, empty-cluster policy, and termination thresholds; PCM technology, bank/tree geometry, endurance model, counter accuracy, swap threshold, mapping persistence, power-loss behavior, and measured wear distribution; HMAC algorithm, key enrollment, rotation, custody, verifier trust, and replay-window policy; KWW tau, beta, theta, elapsed-time units, epsilon range, frame layout, scene-cut fixtures, and reconstruction procedure; PSNR/SSIM plane and block definitions, integer rounding, threshold versions, ratio accounting rules, headers and padding treatment, and accepted verdict transitions.",
        "Open attorney and engineering questions. Confirm inventorship for each cross-stage dependency rather than relying on module authorship; determine whether the July 7, 2026 internal status entries correspond to official filing receipts; identify any domestic-benefit claims from official records; commission claim-chart and classification searching for the integrated ordering; decide whether to include implementation listings or additional flow drawings; select claim terminology that does not collapse quaternion and binary codebooks into one object; determine the support needed for target-controller, distributed-node, and hardware claims; and decide whether unsuccessful or advisory states should appear in independent claims or only in the detailed description.",
        "Express legal and evidence limitation. This integrated section is an inventor-side engineering disclosure prepared for attorney review. It is not a patentability, novelty, nonobviousness, validity, infringement, freedom-to-operate, ownership, inventorship, unity, restriction, double-patenting, written-description, or enablement opinion. It is not an application number, filing receipt, attorney approval, or proof of patent-pending status. Source-level proof artifacts are not described as independently kernel-checked unless that execution is separately evidenced. Browser or simulator results are not physical PCM validation, tenant-data training, production losslessness, or operational activation evidence."
    ]),
    ("BRIEF DESCRIPTION OF THE DRAWINGS", [
        "FIG. 1 is a block diagram of a binary-lattice codebook training, canonical serialization, staged activation, codec, and verification system.",
        "FIG. 2 is a schematic example of binary vectors, Hamming-distance assignments, and an on-lattice bitwise-majority representative.",
        "FIG. 3 is a flow diagram for deterministic representative updating, including tie and empty-cluster handling.",
        "FIG. 4 is a flow diagram for canonical serialization, version generation, staged-byte validation, activation, and rollback.",
        "FIG. 5 is a block diagram of an optional phase-change-memory deployment and retraining controller using mismatch and wear signals.",
        "FIG. 6 is a block diagram showing optional source-space and downstream modules related to rotation telemetry, temporal residual coding, orientation-state binding, and quality-metric attestation."
    ]),
    ("DETAILED DESCRIPTION", [
        "Definitions. A binary vector is an ordered sequence of n values, each value belonging to {0,1}. A representative, centroid, prototype, or codebook vector is on-lattice when each coordinate belongs to the same binary alphabet. Hamming distance d_H(x,c) is the number of positions at which x and c differ. A codeword may be an index or shorter symbol that identifies a representative under a particular codebook version.",
        "Training corpus and preprocessing. The corpus T may include fixed-length source blocks, sensor states, residual symbols, or binary embeddings. A preprocessing record identifies vector length, sample ordering, source identifier, sampling window, optional sample weights, and normalization or embedding operations. Samples that do not satisfy the declared schema are rejected or routed to a separate preprocessing path.",
        "Initialization. K initial representatives may be sampled from T, selected by a deterministic farthest-first procedure, supplied from a prior approved codebook, or generated from a seeded procedure. The initialization method and seed, if any, are included in training metadata so another implementation can reproduce the same initial state.",
        "Assignment. For each x in T, the system computes d_H(x,c_k) for each current representative c_k and assigns x to a minimum-distance representative. If multiple representatives have equal minimum distance, the trainer applies a stable tie rule, such as selecting the representative with the lowest canonical identifier. Assignment records need not expose source data but may retain counts, objective contributions, or content-addressed references.",
        "Unweighted update. For a nonempty cluster C_k and coordinate j, the system counts a_j ones among |C_k| members. The updated bit is one when a_j is greater than |C_k|/2 and zero when a_j is less than |C_k|/2. On equality, the system applies a declared rule, for example retaining the prior bit or selecting zero. Because Hamming distance is a sum of independent per-coordinate disagreements, a majority-valued coordinate minimizes the number of disagreements at that coordinate. The combination of coordinate choices minimizes the cluster's total Hamming distance among binary candidate representatives. This mathematical observation is not claimed in isolation.",
        "Weighted update. When sample i has positive weight w_i, the trainer compares the sum of weights for members having bit one with the sum of weights for members having bit zero. The higher-weight value is selected, subject to the declared tie rule. This produces a weighted binary representative and supports nonuniform source populations without leaving the binary lattice.",
        "Empty clusters. If no sample is assigned to a representative, the trainer may retain the prior representative, remove the representative, or replace it with a selected corpus vector. In a reproducible embodiment, replacement uses the vector with maximum distance from its assigned representative, ties are resolved by stable corpus order, and the event is recorded in the training metadata.",
        "Objective and termination. The objective D is the sum, or weighted sum, of Hamming distances between samples and assigned representatives. The trainer records D before and after an update. A majority update cannot increase the within-cluster Hamming objective for a fixed assignment. Reassignment to nearest representatives likewise cannot increase that objective. A finite state space and deterministic tie rules support termination at a fixed point, but the system does not claim a global optimum. An implementation may terminate on unchanged assignments, unchanged representatives, objective improvement below epsilon, or a configured iteration ceiling.",
        "Canonical serialization. Before versioning, the codebook is serialized under a schema that fixes codebook entry order, bit order, vector length, K, tie-policy identifier, empty-cluster-policy identifier, training-algorithm version, and optional weighting metadata. The serializer prevents two logically equivalent in-memory representations from being assigned different versions merely because of map order, host endianness, or text formatting.",
        "Version generation. A digest such as SHA-256, SHA-384, or another configured hash is computed over the canonical bytes. The resulting value is a content identifier for the declared codebook artifact; it is not described as a digital signature. If authenticity is required, the digest or manifest may additionally be signed or incorporated into a keyed message-authentication-code record.",
        "Staging and activation. A deployment controller writes the canonical bytes and manifest to a staging area, recomputes the digest from staged bytes, checks schema compatibility, and optionally runs round-trip vectors. Only after those checks pass does the controller atomically change an active-version pointer. A prior approved codebook may remain available for rollback. Setup completion alone is not treated as proof that all codec nodes activated the same bytes.",
        "Codec integration. An encoder maps an admitted source block to a codeword or index under the active codebook and emits a record identifying the codebook and version. A decoder uses the same identifier and version to recover the representative or to reject an unknown version. The compression ratio, reconstruction quality, and workload-specific benefit depend on the corpus and codec design; no universal percentage is asserted.",
        "Version-bound evidence. A record may include HMAC(key, protocol identifier, previous tag, codebook identifier, codebook version, compressed-payload digest, sequence). The HMAC embodiment authenticates the covered fields for parties that possess or trust the relevant key. A bare digest alone does not authenticate an actor. The verifier checks the expected prior tag, sequence, registered codebook version, and recomputed tag before issuing a verified, caveated, or rejected result.",
        "Retraining triggers. Retraining may be requested when a mismatch-codeword rate exceeds a threshold, the input distribution changes beyond a configured measure, a quality floor is missed, an operator approves a new corpus, or a memory-management controller reports a wear condition. Triggering retraining does not itself activate a new codebook; the resulting artifact passes through canonical serialization and staged activation.",
        "Phase-change-memory embodiment. Codebook bytes, indices, or mappings may be stored in phase-change memory. A wear monitor can influence where a staged version is written, whether an unchanged active version should remain in place, or when a retraining proposal should be evaluated. A separate wear-rotation controller may remap physical storage while preserving a logical codebook identity. Such remapping is optional and does not alter the binary-majority training rule.",
        "Rotation-bearing data embodiment. An optional source adapter may receive unit-quaternion or other rotation-bearing telemetry and produce binary symbols or select a modality-specific quantizer before data reaches the binary-lattice trainer. A geodesic quaternion VQ-VAE with Fréchet-mean updates is distinct optional subject matter; the present trainer operates on binary vectors after the adapter unless expressly stated otherwise.",
        "Orientation-bound evidence embodiment. A downstream record may include a canonically normalized and serialized orientation state as an additional keyed-tag input. This can distinguish streams that share codec bytes but correspond to different platform orientations. Orientation binding is optional and not required for binary-lattice codebook training.",
        "Temporal-video embodiment. Binary blocks may represent temporally predicted residual data. A separate gate may route a frame to inter-frame or intra-frame coding according to coherence and residual bounds. The active binary codebook version can be bound to each resulting record. The temporal gate and its mathematical quality bound are optional downstream subject matter.",
        "Quality-attestation embodiment. A downstream verifier may compute PSNR, structural-similarity data, or other quality measurements, encode selected metrics using fixed integer scales, and include those integers and threshold-version information in a keyed record. The metrics describe a particular reference/reconstruction pair; they do not establish that all inputs achieve the same compression or quality.",
        "Formal-analysis boundary. Source-level mechanized proofs may support the majority-update and nonincrease properties. Unless independently executed and checked in the intended proof kernel, those sources are not represented as independently machine-certified. Cryptographic detection statements likewise assume correct algorithms, key custody, canonical encoding, and verifier operation.",
        "Example. A trainer receives 10,000 eight-bit sensor blocks and K=64. It uses stable farthest-first initialization, Hamming assignment, a retain-prior-bit tie rule, and a retain-prior-representative empty-cluster rule. On unchanged assignments, it serializes the 64 representatives in identifier order, computes a digest, stages the exact bytes, verifies test vectors, and atomically activates the digest. These values are illustrative and do not limit the claims.",
        "Alternative embodiments. Vector length, K, hash algorithm, keyed-record protocol, storage medium, training trigger, weighting scheme, and deployment topology may vary. Modules described as software may be implemented in programmable logic, a memory controller, a general-purpose processor, or combinations thereof. Steps may be reordered when dependencies are preserved."
    ]),
]

CLAIMS = [
    "A computer-implemented system for producing and deploying a codebook for binary-alphabet compression, the system comprising: one or more processors; memory storing a corpus of binary vectors having a common vector length; an assignment module configured to assign each binary vector to one of a plurality of binary representative vectors according to Hamming distance and a predetermined assignment tie rule; an update module configured, for each nonempty assigned cluster, to determine each bit of an updated representative vector from a comparison of cluster-member values at a corresponding bit position and to apply a predetermined update tie rule, such that the updated representative vector remains in a binary lattice without rounding an arithmetic-mean vector; a canonical serializer configured to serialize the updated representative vectors and identifiers under a declared ordering and bit-order schema; a version generator configured to compute a cryptographic digest over at least the canonically serialized representative vectors and identifiers; and an activation controller configured to validate staged codebook bytes against the cryptographic digest before selecting the staged codebook for use by an encoder or decoder.",
    "The system of claim 1, wherein the comparison selects a strict bitwise majority value at each bit position.",
    "The system of claim 1, wherein the comparison uses positive sample weights and selects a value having a greater aggregate weight at each bit position.",
    "The system of claim 1, wherein the predetermined update tie rule retains a corresponding bit of a preceding representative vector.",
    "The system of claim 1, wherein the assignment tie rule selects a lowest canonical representative identifier among representatives at equal minimum Hamming distance.",
    "The system of claim 1, wherein an empty-cluster policy retains a preceding representative or selects a corpus vector having a greatest Hamming distance from its assigned representative under a stable corpus ordering.",
    "The system of claim 1, wherein the update module and assignment module iterate until at least one of: assignments are unchanged, representatives are unchanged, an objective improvement is below a threshold, or an iteration limit is reached.",
    "The system of claim 1, wherein the canonical serializer further covers a vector length, representative count, training-algorithm version, tie-policy identifier, and empty-cluster-policy identifier.",
    "The system of claim 1, further comprising a codec configured to associate the cryptographic digest with compressed output produced using the staged codebook.",
    "The system of claim 9, further comprising a verifier configured to compare the cryptographic digest associated with the compressed output with an approved registry entry and to reject or caveat output associated with an absent, stale, or mismatched entry.",
    "The system of claim 9, further comprising a chain-tag module configured to calculate a keyed message-authentication code over inputs comprising a codebook identifier, the cryptographic digest, a compressed-payload digest, a sequence value, and a preceding chain tag.",
    "The system of claim 1, wherein the activation controller retains a preceding approved codebook and atomically changes an active-version pointer after validation, thereby permitting rollback without treating staging completion as activation evidence.",
    "The system of claim 1, further comprising a retraining controller configured to initiate a proposed retraining operation in response to at least one of a codeword mismatch rate, an input-distribution change, a quality-floor failure, an operator approval, or a nonvolatile-memory wear signal, while requiring the proposed codebook to pass the staged-byte validation before activation.",
    "The system of claim 13, wherein the nonvolatile memory comprises phase-change memory and a wear monitor influences a physical location used to stage the codebook without changing the logical cryptographic digest of unchanged canonical codebook bytes.",
    "The system of claim 9, wherein the binary vectors comprise symbols derived from temporally predicted video residual data and a record for a resulting frame identifies the active codebook digest.",
    "The system of claim 9, wherein a downstream evidence module binds at least one fixed-scale integer quality metric and a threshold-version identifier to a keyed record associated with the compressed output.",
    "A computer-implemented method comprising: receiving a corpus of binary vectors; initializing binary representative vectors; repeatedly assigning each binary vector to a representative according to Hamming distance and updating each representative bit according to a majority or weighted-majority comparison with deterministic tie handling; terminating according to a recorded termination criterion; canonically serializing the resulting representatives and training-policy identifiers; computing a cryptographic digest over the canonical serialization; staging the canonical serialization for a codec node; recomputing the cryptographic digest from staged bytes; and activating the staged bytes only when the recomputed digest and a compatibility validation satisfy an activation policy.",
    "The method of claim 17, further comprising recording, for each iteration, at least an objective value, assignment-change indication, representative-change indication, and empty-cluster event.",
    "The method of claim 17, further comprising emitting with a compressed payload a version-bound record and preventing decoding or producing a caveated result when a receiving node lacks an approved codebook having the indicated cryptographic digest.",
    "A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform the method of claim 17."
]

ABSTRACT = (
    "A computer-implemented system trains and deploys a codebook for binary-alphabet "
    "compression. Binary vectors are assigned to binary representatives by Hamming "
    "distance. Each representative is updated bit-by-bit using a majority or "
    "weighted-majority comparison and deterministic tie handling, keeping the "
    "representative on the binary lattice without rounding an arithmetic mean. The "
    "trained representatives and policy identifiers are canonically serialized and "
    "cryptographically digested. A deployment controller validates staged bytes against "
    "the digest before atomic activation by an encoder or decoder. Codec output identifies "
    "the active version, and a verifier may compare that version with an approved registry "
    "and verify a keyed chain record covering payload, sequence, version, and prior-tag "
    "data. Retraining can be proposed from mismatch, distribution, quality, operator, or "
    "memory-wear signals but does not bypass staged validation."
)

SEARCH_LOGS = {
    "34-gcq-binary-lattice-codebook": {
        "title": "Binary-Lattice Hamming-Distance Codebook Training and Deployment",
        "overview": "This search focused on the core Patent 34 combination: vector-quantizer codebook generation, Hamming-distance assignment for binary vectors, binary representative updates, deterministic codebook versioning, and controlled deployment. Vector quantization, LBG-style iteration, Hamming distance, and codebook hashing are individually established concepts. The narrower question for counsel is whether the claimed combination and ordered deployment controls are novel and nonobvious over the closest codebook-generation and binary-clustering art.",
        "queries": ["binary vector quantization Hamming patent", "LBG binary centroid Hamming", "majority vote centroid codebook patent", "vector quantization codebook generation canonical hash"],
        "refs": [
            ("US4558350A", "Vector quantizer", "General vector-quantizer architecture; relevant baseline, not found in this preliminary review to disclose the complete binary-majority/versioned-activation combination."),
            ("US5534930A", "Method for constructing a quantization pattern codebook", "Cluster-based codebook construction; potentially relevant to representative formation and cluster merging."),
            ("US5966471A", "Method of codebook generation for an amplitude-adaptive vector quantization system", "Adaptive codebook generation; relevant to retraining and adaptation concepts."),
            ("EP0992981A3", "Vector quantization codebook generation method", "Codebook-generation procedures; review claims and family members for assignment/update overlap."),
            ("US6836225B2", "Fast search method for nearest neighbor vector quantization", "Nearest-neighbor VQ searching; relevant to assignment acceleration, not identified as the claimed update/deployment sequence."),
            ("Linde, Buzo & Gray (1980)", "An Algorithm for Vector Quantizer Design", "Foundational LBG reference; confirms that LBG itself cannot be claimed broadly.")
        ],
    },
    "35-qvq-quaternion-vqvae": {
        "title": "Quaternion-Manifold Quantization and VQ-VAE Source Adapters",
        "overview": "This search addressed optional rotation-bearing source processing described in the Patent 34 package and the separately tracked Patent 35 topic. Quaternion arithmetic, quaternion signal processing, vector quantization, and neural-network quantization are established. Counsel should treat geodesic assignment, Fréchet-mean updating, vMF regularization, and tangent-space gradient transport as a separate novelty inquiry rather than assuming those elements strengthen the binary-lattice invention.",
        "queries": ["quaternion vector quantization patent", "quaternion VQ VAE patent", "geodesic quaternion codebook", "Fréchet mean quaternion quantization"],
        "refs": [
            ("WO2018222904A1", "Tensor-based computing system for quaternion operations", "Quaternion computation baseline."),
            ("US10037592B2", "Digital quaternion logarithm signal processing system and method for images and other data types", "Quaternion-domain signal processing baseline."),
            ("US20220284260A1", "Variable quantization for neural networks", "Neural-network quantization baseline."),
            ("US11494657B2", "Quantizing neural networks using approximate quantization function", "Differentiable or approximate quantization baseline."),
            ("van den Oord et al. (2017)", "Neural Discrete Representation Learning", "Foundational VQ-VAE publication; non-patent literature requiring claim-chart review.")
        ],
    },
    "36-apwr-pcm-wear": {
        "title": "Phase-Change-Memory Wear Leveling and Codebook Deployment",
        "overview": "This search addressed the Patent 36 wear-management material used only as an optional deployment context in the Patent 34 draft. Wear counters, remapping, bad-block handling, and write redistribution are established for finite-endurance memory. The preliminary distinction to investigate is not wear leveling in general, but any specifically claimed tree-automorphism remapping while preserving logical codebook identity and version-bound evidence.",
        "queries": ["phase change memory wear leveling patent", "PCM codebook wear patent", "tree subtree swap wear leveling", "3DXP codeword error leveling"],
        "refs": [
            ("US9846641B2", "Variability aware wear leveling", "Wear-aware remapping baseline."),
            ("US8255613B2", "Wear-leveling and bad block management of limited lifetime memory devices", "Finite-lifetime memory management baseline."),
            ("US9857986B2", "Wear leveling of a memory array", "Memory-array wear-leveling baseline."),
            ("US9811456B2", "Reliable wear-leveling for non-volatile memory and method therefor", "Nonvolatile-memory reliability baseline."),
            ("US11720273B2", "Codeword error leveling for 3DXP memory devices", "Especially relevant to codeword-level behavior in phase-change/3DXP memory."),
            ("US7631162B2", "Non-volatile memory with adaptive handling of data writes", "Adaptive-write baseline.")
        ],
    },
    "37-rotor-crta": {
        "title": "Orientation-State-Bound Hash and HMAC Chains",
        "overview": "This search addressed the optional orientation-state binding interface and separately tracked Patent 37 subject matter. Hash chains, HMAC packet authentication, signed sensor records, and IMU orientation processing are individually established. The preliminary search did not establish novelty for the precise field combination; counsel should compare claims that canonically serialize quaternion orientation into each codec chain link against both secure-telemetry and media-provenance art.",
        "queries": ["patent HMAC chain sensor telemetry", "patent quaternion orientation cryptographic attestation", "patent hash chain sensor state"],
        "refs": [
            ("US11949774B2", "Securing hash chains via hybrid consensus", "Hash-chain security baseline."),
            ("US20200084222A1", "Data Packet Security with Expiring Time-Based HMACs", "HMAC-protected packet baseline."),
            ("US11057187B2", "Blockchain-assisted hash-based data signature system and method", "Hash-linked signature baseline."),
            ("US12351207B2", "IMU sensor data output aggregation", "IMU data processing baseline."),
            ("US20140236531A1", "Synchronizing accelerometer data and dynamically compensating for orientation", "Orientation-aware sensor processing baseline."),
            ("EP4164230A1", "Signed video data with linked hashes", "Linked-hash media record; relevant to frame-chain implementations.")
        ],
    },
    "38-trp-temporal-residual": {
        "title": "Temporally Gated Residual Video Coding and Quality Bounds",
        "overview": "This search addressed the optional temporal-video embodiment and Patent 38 topic. Inter-frame prediction, residual coding, scene-change detection, rate-distortion control, and quality metrics are mature fields with dense patent literature. The Patent 34 draft therefore uses temporal residuals only as a possible source of binary blocks; separate claims to a KWW gate or a formal residual-derived PSNR floor require a dedicated search and claim chart.",
        "queries": ["temporal residual video compression patent", "scene cut residual gate patent", "PSNR lower bound residual codec", "phase coherence video coding"],
        "refs": [
            ("US20140161188A1", "Advanced residual prediction in scalable and multi-view video coding", "Residual-prediction baseline."),
            ("US12192440B2", "Neural network based residual coding and prediction for predictive coding", "Learned residual coding baseline."),
            ("WO2022197772A1", "Temporal structure-based conditional convolutional neural networks for video compression", "Temporal-structure coding baseline."),
            ("US20250056036A1", "Temporal attention-based neural networks for video compression", "Later temporal-compression publication; relevant to continuing search, with effective-date analysis required."),
            ("US20230388511A1", "Perceptually-aware online per-title encoding for live video streaming", "Perceptual rate/quality control baseline.")
        ],
    },
    "39-pqa-quality-attestation": {
        "title": "Perceptual Quality Metrics Bound to Media Authenticity Records",
        "overview": "This search addressed the optional quality-record embodiment and Patent 39 topic. PSNR, SSIM, objective perceptual assessment, media hashes, signed-video chains, and provenance metadata are individually established. The narrower inquiry is whether fixed-scale quality metrics, versioned thresholds, and a chained keyed record at the codec boundary are disclosed together. A novelty conclusion cannot be drawn from this preliminary keyword review.",
        "queries": ["patent PSNR SSIM cryptographic", "patent video quality attestation hash", "patent perceptual metric signed video"],
        "refs": [
            ("WO2015031982A1", "Method and system for objective perceptual video quality assessment", "Objective perceptual-quality baseline."),
            ("US11870945B2", "Comparing video encoders/decoders using shot-based encoding and a perceptual visual quality metric", "Metric-driven encoder comparison baseline."),
            ("US20240089467A1", "Systems for reducing media data size while maintaining perceptual quality", "Perceptual-quality preservation baseline."),
            ("EP4164230A1", "Signed video data with linked hashes", "Signed frame/hash-chain baseline."),
            ("WO2019236470A1", "Blockchain-embedded secure digital camera system to verify audiovisual authenticity", "Authenticated media provenance baseline."),
            ("US11163855B1", "Authenticating media data based on steganographic and blockchain techniques", "Media-authentication baseline.")
        ],
    },
}


def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def configure(doc):
    sec = doc.sections[0]
    sec.top_margin = Inches(1)
    sec.bottom_margin = Inches(1)
    sec.left_margin = Inches(1.25)
    sec.right_margin = Inches(1)
    styles = doc.styles
    styles["Normal"].font.name = "Times New Roman"
    styles["Normal"].font.size = Pt(12)
    styles["Normal"].paragraph_format.space_after = Pt(6)
    styles["Normal"].paragraph_format.line_spacing = 1.15
    for name in ["Title", "Heading 1", "Heading 2"]:
        styles[name].font.name = "Arial"
    styles["Title"].font.size = Pt(16)
    styles["Heading 1"].font.size = Pt(13)
    styles["Heading 2"].font.size = Pt(12)


def add_footer(doc, text):
    for sec in doc.sections:
        p = sec.footer.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(text)
        r.font.name = "Arial"
        r.font.size = Pt(8)


def save_docx_pdf(doc, docx_path, pdf_path=None):
    doc.save(docx_path)
    if pdf_path:
        paragraphs = []
        for p in doc.paragraphs:
            paragraphs.append((p.style.name, p.text))
        pdf = fitz.open()
        page = pdf.new_page(width=612, height=792)
        y = 64
        for style, text in paragraphs:
            if not text:
                y += 7
                continue
            size = 12
            font = "Times-Roman"
            if style == "Title":
                size, font = 15, "Helvetica-Bold"
            elif style.startswith("Heading"):
                size, font = 12, "Helvetica-Bold"
            width = 468
            words = text.split()
            lines, line = [], ""
            for word in words:
                trial = (line + " " + word).strip()
                try:
                    trial_width = fitz.get_text_length(
                        trial, fontname=font, fontsize=size
                    )
                except Exception:
                    trial_width = len(trial) * size * 0.53
                if line and trial_width > width:
                    lines.append(line)
                    line = word
                else:
                    line = trial
            if line:
                lines.append(line)
            needed = len(lines) * (size * 1.35) + 8
            if y + needed > 735:
                page = pdf.new_page(width=612, height=792)
                y = 64
            for line in lines:
                page.insert_text((72, y), line, fontsize=size, fontname=font)
                y += size * 1.35
            y += 6
        pdf.set_metadata({"title": TITLE, "author": "; ".join(n for n, _ in INVENTORS)})
        pdf.save(pdf_path)


def application_doc():
    doc = Document()
    configure(doc)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run("IN THE UNITED STATES PATENT AND TRADEMARK OFFICE").bold = True
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("PRELIMINARY ATTORNEY-REVIEW DRAFT — NOT A FILING RECEIPT")
    r.bold = True
    p = doc.add_paragraph(style="Title")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run(TITLE)
    doc.add_paragraph("Application type: Nonprovisional Utility Patent Application (AIA)")
    doc.add_paragraph("Internal docket: GP-NP-34")
    for i, (name, address) in enumerate(INVENTORS, 1):
        doc.add_paragraph(f"Inventor {i}: {name}")
        doc.add_paragraph(f"Mailing address: {address}")
        doc.add_paragraph("Citizenship: [CONFIRM BEFORE FILING]")
    doc.add_paragraph("Applicant/assignee: Guardian Posse, LLC is identified in the internal source disclosure; confirm ownership, assignment, and applicant status before filing.")
    doc.add_paragraph("Correspondence address: [CONFIRM BEFORE FILING]")
    doc.add_paragraph("Domestic benefit/priority claim: [NO CONFIRMED APPLICATION NUMBER SUPPLIED — COMPLETE FROM OFFICIAL RECEIPT]")
    doc.add_paragraph("Entity status: [CONFIRM BEFORE FEE PAYMENT]")
    doc.add_paragraph("This document contains the specification, claims, and abstract together. Patent Center may require the application data, drawings, declarations, and other papers as separate filing components.")
    doc.add_page_break()
    doc.add_heading("TITLE OF THE INVENTION", 1)
    doc.add_paragraph(TITLE)
    for heading, paragraphs in SECTIONS:
        doc.add_heading(heading, 1)
        for text in paragraphs:
            doc.add_paragraph(text)
    doc.add_heading("CLAIMS", 1)
    for idx, claim in enumerate(CLAIMS, 1):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.25)
        p.paragraph_format.first_line_indent = Inches(-0.25)
        p.add_run(f"{idx}. ").bold = True
        p.add_run(claim)
    doc.add_heading("ABSTRACT OF THE DISCLOSURE", 1)
    doc.add_paragraph(ABSTRACT)
    doc.add_heading("ATTORNEY-REVIEW COMPLETION ITEMS", 1)
    for item in [
        "Insert any valid priority claim from an official filing receipt; do not rely only on the internal July 7, 2026 status entry.",
        "Confirm both inventors' citizenship and the inventorship contribution to each claimed feature.",
        "Confirm whether Guardian Posse, LLC is applicant, assignee, or neither at filing and complete any assignment separately.",
        "Reconcile overlap, unity, restriction, continuation/divisional, and double-patenting strategy for separately tracked inventions 35–40 and the integrated ordered combination.",
        "Decide whether the integrated combination has adequate written-description and enablement support for each required cross-stage dependency, especially physical PCM mapping and target-key custody.",
        "Confirm that any filing-status statements are sourced from official receipts; this draft does not itself establish patent-pending status.",
        "Perform professional classification, assignee, family, citation, and prosecution-history searching before a patentability opinion or IDS decision.",
        "Review the combined specification for written-description and enablement support and revise claim scope accordingly."
    ]:
        doc.add_paragraph(item, style="List Bullet")
    add_footer(doc, "GP-NP-34 · PRELIMINARY ATTORNEY-REVIEW DRAFT · 2026-08-28")
    return doc


def search_doc(slug, data):
    doc = Document()
    configure(doc)
    p = doc.add_paragraph(style="Title")
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run("PRELIMINARY PRIOR-ART SEARCH LOG")
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run(data["title"]).bold = True
    doc.add_paragraph(f"Search date: {TODAY.isoformat()}")
    doc.add_paragraph("Related internal subject: Patent 34 package" + ("" if slug.startswith("34-") else f"; optional material associated with Patent {slug[:2]}"))
    doc.add_paragraph("Purpose and limitation: This is a documented inventor-side keyword search, not a patentability opinion, freedom-to-operate opinion, clearance search, invalidity search, or representation that every relevant reference was found. Search results must be independently reviewed in the official record and by qualified patent counsel.")
    doc.add_heading("GENERAL OVERVIEW", 1)
    doc.add_paragraph(data["overview"])
    doc.add_paragraph("The search was designed to identify crowded building blocks and possible combinations that could narrow or defeat claims. Dates shown by aggregators and legal-status labels were not treated as legal conclusions. Effective prior-art dates, priority chains, claim scope, translations, continuations, and prosecution histories require separate verification.")
    doc.add_heading("DATABASES AND METHODS", 1)
    doc.add_paragraph("Sources consulted: USPTO filing guidance and Patent Center resources; public patent-search results indexed through Google Patents; and, where listed, foundational non-patent literature. The search was English-language and keyword driven. No CPC/IPC classification sweep, backward/forward citation graph, assignee portfolio review, or claim-by-claim professional search was completed.")
    doc.add_heading("SEARCH QUERIES", 1)
    for q in data["queries"]:
        doc.add_paragraph(q, style="List Bullet")
    doc.add_heading("REFERENCES IDENTIFIED FOR FURTHER REVIEW", 1)
    table = doc.add_table(rows=1, cols=3)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    hdr = table.rows[0]
    set_repeat_table_header(hdr)
    for i, text in enumerate(["Publication / source", "Title", "Preliminary relevance note"]):
        hdr.cells[i].text = text
        shade(hdr.cells[i], "D9E2F3")
        hdr.cells[i].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    for number, title, note in data["refs"]:
        cells = table.add_row().cells
        for i, text in enumerate([number, title, note]):
            cells[i].text = text
            cells[i].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
    doc.add_heading("PRELIMINARY DIFFERENTIATION QUESTIONS FOR COUNSEL", 1)
    for item in [
        "Does any single reference disclose every element and the same ordered relationship of the proposed independent claim?",
        "Would a skilled person have had a documented reason to combine the closest references with a reasonable expectation of success?",
        "Which limitations are functional results, and which recite concrete data structures, transformations, or activation gates?",
        "Are any cited publications later than the claimed effective filing date, and if so, are they useful only as search leads rather than prior art?",
        "Do family members, continuations, foreign-language documents, cited references, or prosecution statements disclose the missing limitations?",
        "Should any reference be disclosed in an IDS after counsel verifies materiality and bibliographic data?"
    ]:
        doc.add_paragraph(item, style="List Bullet")
    doc.add_heading("USPTO GUIDANCE CONSULTED", 1)
    for label, url in [
        ("Nonprovisional (Utility) Patent Application Filing Guide", "https://www.uspto.gov/patents/basics/apply/utility-patent"),
        ("File patent application documents in DOCX", "https://www.uspto.gov/patents/docx"),
        ("Patent Center PDF Guidelines", "https://www.uspto.gov/patents/apply/applying-online/patent-center/pdf-guidelines"),
    ]:
        doc.add_paragraph(f"{label}: {url}")
    add_footer(doc, f"{slug} · PRELIMINARY SEARCH LOG · 2026-08-28")
    return doc


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    LOGS.mkdir(parents=True, exist_ok=True)
    app_docx = OUT / "34-gcq-expanded-nonprovisional-attorney-review.docx"
    app_pdf = OUT / "34-gcq-expanded-nonprovisional-attorney-review.pdf"
    save_docx_pdf(application_doc(), app_docx, app_pdf)
    for slug, data in SEARCH_LOGS.items():
        save_docx_pdf(search_doc(slug, data), LOGS / f"{slug}-preliminary-search-log.docx")
    print(app_docx.relative_to(ROOT))
    print(app_pdf.relative_to(ROOT))
    for path in sorted(LOGS.glob("*-preliminary-search-log.docx")):
        print(path.relative_to(ROOT))


if __name__ == "__main__":
    main()