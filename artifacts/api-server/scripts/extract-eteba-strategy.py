#!/usr/bin/env python3
"""Extract source proposals, not conversation facts or outreach completion.

Usage: python3 extract-eteba-strategy.py source.docx > /tmp/eteba-review.json
No identity matching, contact mutation, email sending or guessed addresses.
"""
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def text(element):
    return "".join(node.text or "" for node in element.iter(W + "t")).strip()


def extract(path):
    raw = Path(path).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    with zipfile.ZipFile(path) as archive:
        body = list(ET.fromstring(archive.read("word/document.xml")).find(W + "body"))
    tables = [
        [[text(cell) for cell in row.findall(W + "tc")] for row in block.findall(W + "tr")]
        for block in body if block.tag == W + "tbl"
    ]
    overview = next(table for table in tables if table[0] == ["#", "Tier", "Name", "Company"])
    excluded = next(table for table in tables if table[0] == ["Name", "Title", "Company", "Why excluded"])
    headings = {}
    for index, block in enumerate(body):
        if block.tag == W + "p" and re.match(r"^\d+\.\s", text(block)):
            rank = int(text(block).split(".", 1)[0])
            if rank in headings:
                raise ValueError("Duplicate source heading")
            paragraphs = []
            for following in body[index + 1:]:
                if following.tag != W + "p":
                    break  # The next table is the email draft: deliberately not imported.
                paragraphs.append(text(following))
            headings[rank] = (text(block), paragraphs)
    if len(overview) != 48 or len(excluded) != 18 or set(headings) != set(range(1, 48)):
        raise ValueError("Source structure/counts changed; review the extractor before preparing")
    warnings = []
    in_warnings = False
    for block in body:
        if text(block).startswith("Unreadable or Uncertain Fields"):
            in_warnings = True
        elif in_warnings and block.tag == W + "p" and text(block):
            warnings.append(text(block))
    source = f"ETEBA outreach strategy, Nov 2026; proposed assessment, not a conversation transcript. SHA-256 {digest}"
    general_flag = "Review the conversation-based priority, current fit, sender/branding and draft claims before outreach. Source drafts are not sent activity."
    entries = []
    for rank_text, tier, name, company in overview[1:]:
        rank = int(rank_text)
        if tier not in ("A", "B", "C"):
            raise ValueError("Unknown source tier")
        heading, paragraphs = headings[rank]
        field = lambda prefix: next((p[len(prefix):].strip() for p in paragraphs if p.startswith(prefix)), "")
        strategy = field("Strategy:")
        follow_up = field("Follow-up:")
        email_text = field("Contact email:")
        if not strategy or not follow_up:
            raise ValueError(f"Missing strategy for rank {rank}")
        # Accept only an entire clear email value. Never convert a guessed
        # address or "Printed as ... verify" text into an actionable address.
        email = email_text if re.fullmatch(r"[^\s@;]+@[^\s@;]+\.[^\s@;]+", email_text) else None
        flags = [general_flag]
        if email is None:
            flags.append(f"Email needs review. Source: {email_text or 'not listed'}")
        phone = field("Phone:")
        if any(word in phone.lower() for word in ("verify", "unreadable", "blurry", "low-res")):
            flags.append(f"Phone needs verification. Source: {phone}")
        short_name = name.split(",")[0]
        flags.extend(note for note in warnings if note.startswith(short_name + " ("))
        remainder = heading.removeprefix(f"{rank}. {name}").strip(", ")
        title = remainder.rsplit(", " + company, 1)[0]
        entries.append({
            "id": f"lead-{rank}", "rank": rank, "name": name, "company": company,
            "title": title, "email": email, "disposition": "included", "exclusionReason": "",
            "proposedStrategy": {
                "priority": tier, "priorityRationale": strategy,
                # Role needs operator interpretation; do not invent buying authority.
                "relationshipType": "unclassified", "engagementStrategy": strategy,
                "followUpPlan": f"Source sequence: Week { {'A': 1, 'B': 2, 'C': 3}[tier] } (not a scheduled due date). {follow_up}",
                "companyCoordinationNotes": "Source rule: approach the lead contact first; hold additional company contacts until a reply or two weeks pass. Apply company-specific directions in the strategy as well.",
                "verificationFlags": list(dict.fromkeys(flags)), "source": source,
            },
        })
    for index, (name, title, company, reason) in enumerate(excluded[1:], 1):
        entries.append({
            "id": f"excluded-{index}", "rank": None, "name": name, "company": company,
            "title": title, "email": None, "disposition": "excluded", "exclusionReason": reason,
            "proposedStrategy": {
                "priority": "unrated", "priorityRationale": reason, "relationshipType": "unclassified",
                "engagementStrategy": "Excluded from this source campaign only; retain existing contacts.",
                "followUpPlan": "", "companyCoordinationNotes": "",
                "verificationFlags": ["Campaign exclusion is not deletion, global suppression, or evidence of any completed contact."],
                "source": source,
            },
        })
    assert [sum(e["proposedStrategy"]["priority"] == t for e in entries) for t in ("A", "B", "C", "unrated")] == [6, 22, 19, 17]
    return {"sourceSha256": digest, "sourceName": "ETEBA Leads — GP Outreach Strategy and Emails (Nov 2026)", "entries": entries}


if __name__ == "__main__":
    print(json.dumps(extract(sys.argv[1]), ensure_ascii=False))
