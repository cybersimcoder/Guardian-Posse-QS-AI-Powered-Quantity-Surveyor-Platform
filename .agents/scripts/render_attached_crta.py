from pathlib import Path
import fitz

source = Path("attached_assets/01-crta-drawings_1787647322543.pdf")
out_dir = Path(".agents/outputs/attached-crta")
out_dir.mkdir(parents=True, exist_ok=True)

doc = fitz.open(source)
print(f"pages={doc.page_count}")
for index, page in enumerate(doc):
    pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
    output = out_dir / f"page-{index + 1:02d}.png"
    pixmap.save(output)
    print(output)