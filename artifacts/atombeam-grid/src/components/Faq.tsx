import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQS = [
  {
    q: "What is the VeriGate chain of custody and why does it matter?",
    a: "VeriGate is a cryptographic chain-of-custody system that makes digital evidence — drone footage, sensor telemetry, operator decisions — independently verifiable by any review authority without access to classified systems. Every link in the chain is provable: who captured it, who relayed it, who reviewed it, and whether any of it was modified. For DoD and law enforcement, this transforms ISR footage from 'we say it's authentic' to 'the math says it's authentic.'"
  },
  {
    q: "Is the compaction lossless?",
    a: "Yes, bit-exact. The decompaction library reconstructs the exact original payload with zero degradation on every deployment. This is safe for SCADA, protection relays, and any application where silent data corruption is unacceptable."
  },
  {
    q: "What happens if a drone is captured by adversary forces?",
    a: "The Tamper Evidence Receipt (TER) is designed for exactly this scenario. When the drone's secure enclave detects unauthorized physical access — voltage anomaly, enclave mesh breach, thermal event, or shock — it seals the chain with a TAMPER-DETECTED marker and destroys its own key material before any extraction is possible. The sealed chain is fully admissible: it proves everything up to the moment of capture and proves the capture itself happened. An adversary who extracts the storage has data they cannot forge into the chain — they have no key."
  },
  {
    q: "What happens during a complete communications blackout — no relay, no satellite, no comms at all?",
    a: "The Offline Swarm Segment (OSS) and Dark Mission Receipt (DMR) handle this case. The drone maintains a local chain continuously during any communications gap. When it is physically recovered, the chain head is bound at the moment of first physical contact via the Recovery Attestation. The chain is intact and verifiable even if the drone never transmitted a single byte during its entire mission."
  },
  {
    q: "Can a relay become a point of compromise?",
    a: "No — relay nodes never see the content they're relaying. The Review Chain Voucher (RCV) construction means every relay node receives only cryptographic hashes, not footage or sensor data. A compromised relay node cannot modify, read, or suppress what it relays without producing a detectable break in the chain. The VeriGate chain is integrity-preserving even across untrusted relays."
  },
  {
    q: "Can civilian vessels legally serve as relay nodes?",
    a: "Yes, via the Civilian Relay Authorization Receipt (CRAR). A maritime commander issues a time-limited, geo-bounded, mission-scoped authorization to any AIS-equipped vessel. The authorization is cryptographically signed and has a hard expiry enforced locally on the relay agent — no network required to enforce expiry. Relay agents on civilian vessels operate in hash-only mode: the crew never sees classified content. Instant revocation is available via the Civilian Relay Revocation Receipt (CRREV)."
  },
  {
    q: "What if the drone is re-routed mid-mission to a target that wasn't in the original plan?",
    a: "The Mission Amendment Receipt (MAR) pre-authorizes the re-route. The mission commander signs the MAR before (or simultaneously with) issuing the re-route instruction — before the drone enters any new coverage gap. At legal review, the MAR's signed timestamp proves the re-route was commanded before the gap was encountered, not invented to explain it post-hoc. The MAR's legal value is entirely in the timing: one second of pre-authorization is the difference between 'authorized re-route' and 'unexplained anomaly.'"
  },
  {
    q: "What happens if the recovery team wasn't pre-enrolled before the mission?",
    a: "The Emergency Recovery Receipt (ERR) handles unplanned recovery via a five-tier trust hierarchy: ENROLLED (pre-registered hardware key), ENROLLED-UNREGISTERED (valid DoD/NATO PKI, not pre-registered), ALLIED-PKI (allied nation key via MNRB framework), PROVISIONAL-BIOMETRIC (smartphone fingerprint + AIS identity), and CIVILIAN-UNAUTHENTICATED (GPS-anchored physical contact event, recovering party identity unknown). Every tier binds the OSS chain head at first physical contact. The chain doesn't break — its confidence is declared, not hidden."
  },
  {
    q: "How does the system handle allied nation vessels with different PKI systems?",
    a: "The Multinational Relay Bridge (MNRB) extends the maritime chain to allied nation vessels — Royal Navy, JMSDF, Marine Nationale — each running their own GNSS datum, PKI hierarchy, and time authority. The MNRB constructs a unified SCR Merkle root that covers all relay participants regardless of nationality. AIS MMSI is already globally standardized under ITU M.585; the actual interoperability gaps (GNSS datum, PKI hierarchy, time scale) are what MNRB addresses."
  },
  {
    q: "What's the hardware and CPU overhead of running the chain on an edge device?",
    a: "The codec encode/decode path targets under 2ms on a Cortex-M-class MCU with kilobytes of working RAM. The chain operations (hash computation, CRTA tag generation) are designed for constrained embedded hardware and run in the secure enclave — isolated from the main application processor. The tamper monitor thread runs at < 5% enclave CPU utilization in steady state."
  },
  {
    q: "How does this fit with existing transport security (TLS, IPsec, Link 16)?",
    a: "VeriGate operates inside the payload — it complements, not replaces, transport security. The chain works over any transport protocol: Link 16, JREAP-C, SATCOM, maritime HF, civilian LTE. Transport encryption protects data in transit; VeriGate proves authenticity and integrity end-to-end, including across segments where transport encryption ends (relay handoffs, storage at rest, legal review handoffs)."
  },
  {
    q: "What grid and industrial protocols are supported?",
    a: "Any protocol with a binary or structured payload: DNP3, IEC 61850 MMS/GOOSE, DLMS/COSEM, MQTT, REST, proprietary binary formats, and custom framing. The codec is payload-agnostic — it operates on the byte stream, not the protocol semantics."
  },
  {
    q: "Is the system deterministic and stateless per packet?",
    a: "Yes. Compaction is stateless per packet — a dropped packet does not corrupt any subsequent packet. This property is critical for lossy RF links (contested spectrum, satellite relay with packet loss) and for SCADA protection where a missed packet must never cause a false indication on the following measurement."
  },
  {
    q: "How large is the IP portfolio and what does it cover?",
    a: "Guardian Posse has filed over 300 innovations across codec compaction, neural compression, VeriGate chain of custody, PCM^bot cognitive persistence, and ISR/drone/maritime chain-of-custody constructions. The compaction family alone spans four sub-families: core codebook (dictionary methods), asymmetric/security codebooks, neural network compression, and full-binary-tree generation. Prosecution histories are public on USPTO."
  },
  {
    q: "What's a typical pilot scope?",
    a: "A pilot targets one specific device class or mission type for a 30–90 day evaluation. For ISR chain: a single drone platform with end-to-end chain validation against an existing review workflow. For grid telemetry: one device class (e.g., residential AMI meters) with a before/after bandwidth comparison. Guardian Posse provides integration support, tooling, and a chain verification report at pilot completion."
  }
];

export function Faq() {
  return (
    <section className="py-12 bg-card border-t border-border">
      <div className="container mx-auto px-6 max-w-4xl">
        <div className="mb-16 text-center">
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Frequently Asked Questions</h2>
          <p className="text-foreground text-lg">
            Capability answers for procurement, legal, and technical teams.
          </p>
        </div>

        <Accordion type="single" collapsible className="w-full">
          {FAQS.map((faq, i) => (
            <AccordionItem key={i} value={`item-${i}`} className="border-border">
              <AccordionTrigger className="text-left text-lg hover:text-primary transition-colors py-6 text-foreground">
                {faq.q}
              </AccordionTrigger>
              <AccordionContent className="text-foreground text-base leading-relaxed pb-6">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
