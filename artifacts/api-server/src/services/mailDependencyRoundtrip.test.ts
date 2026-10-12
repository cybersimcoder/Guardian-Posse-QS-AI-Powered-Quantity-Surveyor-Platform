import { describe, expect, it } from "vitest";
import nodemailer from "nodemailer";
import { simpleParser } from "mailparser";

describe("security-patched mail dependency compatibility", () => {
  it("composes and parses a message with quoted addresses and exact attachment bytes without SMTP", async () => {
    const transport = nodemailer.createTransport({ streamTransport: true, buffer: true });
    const bytes = Buffer.from("local fixture attachment\n");
    const info = await transport.sendMail({
      from: { name: "Fixture, Sender", address: "sender@example.test" },
      to: { name: "Fixture Recipient", address: "recipient@example.test" },
      subject: "Source-only security regression",
      text: "This message is composed locally; it is never dispatched.",
      attachments: [{ filename: "fixture.txt", content: bytes }],
    });
    const parsed = await simpleParser(info.message);
    expect(parsed.from?.value).toEqual([{ name: "Fixture, Sender", address: "sender@example.test" }]);
    expect(info.envelope.to).toEqual(["recipient@example.test"]);
    expect(parsed.subject).toBe("Source-only security regression");
    expect(parsed.text).toContain("never dispatched");
    expect(parsed.attachments).toHaveLength(1);
    expect(parsed.attachments[0].content.equals(bytes)).toBe(true);
    transport.close();
  });
});
