import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQS = [
  {
    q: "Is compaction lossless?",
    a: "Yes, bit-exact. The decompaction library on the headend reconstructs the exact original payload with zero degradation. It is safe for critical SCADA and protection data."
  },
  {
    q: "What's the CPU/RAM cost on the edge device?",
    a: "Minimal. Encode/decode takes ~1 ms on a standard Cortex-M-class MCU and requires only kilobytes of RAM. It was explicitly designed for constrained IoT hardware."
  },
  {
    q: "How is the codebook trained and updated?",
    a: "Codebooks are pre-trained offline on representative traffic from your devices, then signed, integrity-checked, and pushed Over-The-Air if payload structures change. The automated statistical-distribution retraining loop is covered by US 11,422,978 B2 — so retraining itself is a documented, prosecuted method, not a black-box service."
  },
  {
    q: "What happens to a payload the codebook has never seen?",
    a: "It is encoded with a mismatch codeword — a fallback path covered by US 11,687,241 B2 (mismatch probability estimation). The decoder always reconstructs the original bits exactly; there is no silent fallback to raw bytes, and never-seen patterns get prioritised in the next retraining pass."
  },
  {
    q: "How is this different from neural compression (VQ-VAE, video codecs)?",
    a: "Those are inside our newer NN compression family — US 12,199,643 B1 (VQ-VAE + LSTM, controllable lossy), US 12,375,101 B1 (distributed edge/cloud split), US 2025/0254024 A1 (adaptive video). For SCADA, AMI, and DER telemetry on constrained MCUs we run the lossless codebook stack. The lossy NN path is reserved for high-rate streams (substation video, vibration arrays) where bit-exact is not required."
  },
  {
    q: "How defensible is Guardian Posse's IP relative to competitors?",
    a: "Approximately 70 issued US patents and 110+ pending applications, spanning four families: core codebook (H03M7/4062, dictionary methods), asymmetric/security codebooks, neural network compression, and full-binary-tree codebook generation (US 2025/0291485 A1). Full prosecution histories are public on USPTO — see the Patents section above."
  },
  {
    q: "Does it replace TLS or IPsec?",
    a: "No—it complements them. Guardian Posse operates inside the payload. While the output is unintelligible without the codebook (adding defense-in-depth), it is designed to be layered on top of your existing transport security."
  },
  {
    q: "Is it deterministic and stateless?",
    a: "Yes. Compaction happens packet-by-packet with no cross-packet state. This means dropped packets do not corrupt subsequent packets, unlike traditional dictionary-based streaming compression."
  },
  {
    q: "What grid protocols are supported?",
    a: "Anything with a binary or text payload. DLMS/COSEM, DNP3, IEC 61850 MMS/GOOSE, MQTT, REST, and proprietary binary formats all work perfectly."
  },
  {
    q: "Where does decompaction happen?",
    a: "Wherever you want to terminate the compaction—typically in the cloud, at the utility headend, or at an edge gateway. It's a lightweight software library."
  },
  {
    q: "Is the chip available now?",
    a: "The Guardian Posse software SDK is GA today for immediate integration. The silicon IP is licensed for new embedded SoC designs, providing hardware-accelerated compaction at practically zero power cost."
  },
  {
    q: "What about cybersecurity audits?",
    a: "Codebooks are digitally signed and integrity-checked before use. The inherent obfuscation provides strong defense-in-depth against harvest-now-decrypt-later attacks."
  },
  {
    q: "What's the typical pilot scope?",
    a: "A typical pilot targets one specific device class (e.g., residential AMI meters) for a 30-day field trial. Guardian Posse delivery centers handle the integration, training, and deployment."
  }
];

export function Faq() {
  return (
    <section className="py-12 bg-card border-t border-border">
      <div className="container mx-auto px-6 max-w-4xl">
        <div className="mb-16 text-center">
          <h2 className="text-3xl md:text-5xl font-bold mb-4">Frequently Asked Questions</h2>
          <p className="text-muted-foreground text-lg">
            Technical answers for IT and procurement teams.
          </p>
        </div>

        <Accordion type="single" collapsible className="w-full">
          {FAQS.map((faq, i) => (
            <AccordionItem key={i} value={`item-${i}`} className="border-border">
              <AccordionTrigger className="text-left text-lg hover:text-primary transition-colors py-6">
                {faq.q}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground text-base leading-relaxed pb-6">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
