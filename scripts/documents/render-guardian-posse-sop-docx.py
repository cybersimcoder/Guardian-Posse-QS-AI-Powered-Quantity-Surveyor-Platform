"""Render the maintained operating SOP as an editable Word document."""
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt

root = Path(__file__).resolve().parents[2]
document = Document()
section = document.sections[0]
section.top_margin = section.bottom_margin = Inches(0.65)
section.left_margin = section.right_margin = Inches(0.65)
document.styles["Normal"].font.name = "Calibri"
document.styles["Normal"].font.size = Pt(10)
document.core_properties.title = "How to Run Guardian Posse Software"
document.core_properties.author = "Guardian Posse"
code = False
for line in (root / "docs/sop/how-to-run-guardian-posse.md").read_text().splitlines():
    if line.startswith("```"):
        code = not code
    elif line == "---":
        document.add_page_break()
    elif line.startswith("# "):
        document.add_heading(line[2:], 1)
    elif line.startswith("## "):
        document.add_heading(line[3:], 2)
    elif line.strip():
        paragraph = document.add_paragraph(line[2:] if line.startswith("- ") else line)
        if line.startswith("- "):
            paragraph.style = "List Bullet"
        if code:
            for run in paragraph.runs:
                run.font.name = "Consolas"
                run.font.size = Pt(8)
            paragraph.paragraph_format.space_after = Pt(0)
footer = section.footer.paragraphs[0]
footer.text = "Guardian Posse | Installation and operating SOP | October 14, 2026"
output = root / "generated-artifacts/how-to-run-guardian-posse.docx"
output.parent.mkdir(parents=True, exist_ok=True)
document.save(output)
print(f"Created {output.relative_to(root)}")
