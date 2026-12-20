import type { Photo } from "./storage";
import { clearPlaceholderPixels } from "./template-pixels";

export const templates = [
  { id: "merriest", name: "The Merriest", rows: [60, 431, 804, 1176], height: 326 },
  { id: "pink", name: "Merry Pink Christmas", rows: [67, 438, 811, 1183], height: 325 },
  { id: "green", name: "Holiday Green", rows: [67, 438, 811, 1183], height: 325 },
  { id: "winter", name: "Winterful Christmas", rows: [67, 438, 811, 1183], height: 325 }
] as const;

export type Template = typeof templates[number];

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load a photo or design."));
    image.src = url;
  });
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error("Could not create the photo strip.")),
    "image/jpeg",
    0.95
  ));
}

export async function makeStrip(template: Template, photos: Photo[]): Promise<Photo> {
  if (photos.length !== 4) throw new Error("Four photos are required for a strip.");
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 1800;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the photo strip.");

  for (const [index, photo] of photos.entries()) {
    const url = URL.createObjectURL(photo.image);
    try {
      const image = await loadImage(url);
      const slotWidth = 480, slotHeight = template.height;
      const scale = Math.max(slotWidth / image.naturalWidth, slotHeight / image.naturalHeight);
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
      context.save();
      context.beginPath();
      context.rect(60, template.rows[index], slotWidth, slotHeight);
      context.clip();
      context.drawImage(image, 60 + (slotWidth - width) / 2, template.rows[index] + (slotHeight - height) / 2, width, height);
      context.restore();
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const overlay = document.createElement("canvas");
  overlay.width = canvas.width;
  overlay.height = canvas.height;
  const overlayContext = overlay.getContext("2d");
  if (!overlayContext) throw new Error("Could not prepare the design.");
  const design = await loadImage(`${import.meta.env.BASE_URL}templates/${template.id}.png`);
  overlayContext.drawImage(design, 0, 0);
  for (const top of template.rows) {
    const pixels = overlayContext.getImageData(60, top, 480, template.height);
    clearPlaceholderPixels(pixels.data);
    overlayContext.putImageData(pixels, 60, top);
  }
  context.drawImage(overlay, 0, 0);
  return { id: crypto.randomUUID(), createdAt: Date.now(), image: await canvasBlob(canvas), width: canvas.width, height: canvas.height };
}
