from pathlib import Path

import fitz

source = Path("attached_assets/nucleus-cmmc-mapping_1788500771512.pdf")
output = Path(".agents/outputs/nucleus-cmmc-mapping")
output.mkdir(parents=True, exist_ok=True)

document = fitz.open(source)
print(f"pages={document.page_count}")
for index, page in enumerate(document):
    target = output / f"page-{index + 1}.png"
    pixmap = page.get_pixmap(matrix=fitz.Matrix(1.5, 1.5), alpha=False)
    pixmap.save(target)
    print(target)