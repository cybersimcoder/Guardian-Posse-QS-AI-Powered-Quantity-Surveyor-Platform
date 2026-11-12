/** Rasterize our self-contained chart locally; no upload or remote renderer. */
export async function airChartPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const image = new Image();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Chart image conversion timed out. Try the SVG download.")), 15_000);
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Chart image could not be rendered. Try the SVG download."));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth * 2;
    canvas.height = image.naturalHeight * 2;
    const context = canvas.getContext("2d");
    if (!context || !canvas.width || !canvas.height) throw new Error("PNG export is unavailable in this browser. Try the SVG download.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG creation failed. Try the SVG download.")), "image/png");
    });
  } finally {
    clearTimeout(timer);
    image.onload = null;
    image.onerror = null;
    URL.revokeObjectURL(url);
  }
}

export function downloadAirChartBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  try { anchor.click(); } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
