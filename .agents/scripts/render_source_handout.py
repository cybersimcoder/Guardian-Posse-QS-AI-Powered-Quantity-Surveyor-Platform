from pathlib import Path
import sys
import fitz

source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("attached_assets/Wastewater_OT_Defense_GP_&_BFS_1787846977846.pdf")
output = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(".agents/outputs/source-handout")
output.mkdir(parents=True, exist_ok=True)

doc = fitz.open(source)
print(f"pages={doc.page_count}")
print(f"metadata={doc.metadata}")
for index, page in enumerate(doc):
    pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
    path = output / f"page-{index + 1}.png"
    pixmap.save(path)
    images = page.get_images(full=True)
    print(f"page={index + 1} size={page.rect.width:.0f}x{page.rect.height:.0f} images={len(images)} path={path}")
    for image_index, image_info in enumerate(images):
        xref = image_info[0]
        asset = doc.extract_image(xref)
        asset_path = output / f"page-{index + 1}-image-{image_index + 1}.{asset['ext']}"
        asset_path.write_bytes(asset["image"])
        print(f"asset={asset_path} size={asset['width']}x{asset['height']}")