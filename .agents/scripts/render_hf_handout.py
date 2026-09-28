from pathlib import Path
import pymupdf

source = Path("attached_assets/HF_Incident_Handout_v2_1790617692994.pdf")
output = Path(".agents/outputs/hf-incident-handout-preview.png")
output.parent.mkdir(parents=True, exist_ok=True)
document = pymupdf.open(source)
document[0].get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5)).save(output)
print(f"{len(document)} page(s); preview: {output}")