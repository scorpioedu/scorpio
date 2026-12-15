import {
  LIGHT_THEME,
  exportFilename,
  exportSvg,
  rasterSize,
  svgDataUrl,
} from "@/lib/diagram/export";

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDiagramSvg(rawSvg: string, title: string): boolean {
  const exported = exportSvg(rawSvg, LIGHT_THEME);
  if (!exported) return false;
  const blob = new Blob([exported.svg], { type: "image/svg+xml;charset=utf-8" });
  triggerDownload(blob, exportFilename(title, "svg"));
  return true;
}

export async function downloadDiagramPng(rawSvg: string, title: string): Promise<boolean> {
  const exported = exportSvg(rawSvg, LIGHT_THEME);
  if (!exported) return false;

  const { width, height } = rasterSize(exported.width, exported.height);
  const img = new Image();
  img.decoding = "async";

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Could not load SVG for PNG export"));
    img.src = svgDataUrl(exported.svg);
  });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  ctx.fillStyle = LIGHT_THEME.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) return false;

  triggerDownload(blob, exportFilename(title, "png"));
  return true;
}
