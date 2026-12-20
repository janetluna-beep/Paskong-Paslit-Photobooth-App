export type Layout = {
  width: number;
  height: number;
  positions: { x: number; y: number }[];
};

export function a4Layout(count: number, aspect: number): Layout {
  if (!Number.isInteger(count) || count < 1 || count > 16 || !Number.isFinite(aspect) || aspect <= 0) {
    throw new Error("Choose 1 to 16 copies and a valid photo.");
  }
  const pageWidth = 210, pageHeight = 297, margin = 10, gap = 3;
  let best: { columns: number; rows: number; width: number; height: number } | undefined;
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const maxWidth = (pageWidth - 2 * margin - (columns - 1) * gap) / columns;
    const maxHeight = (pageHeight - 2 * margin - (rows - 1) * gap) / rows;
    const width = Math.min(maxWidth, maxHeight * aspect);
    const height = width / aspect;
    if (!best || width * height > best.width * best.height) best = { columns, rows, width, height };
  }
  if (!best) throw new Error("Could not calculate the print layout.");
  const { columns, rows, width, height } = best;
  const top = (pageHeight - (rows * height + (rows - 1) * gap)) / 2;
  const positions = Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const rowCount = Math.min(columns, count - row * columns);
    const left = (pageWidth - (rowCount * width + (rowCount - 1) * gap)) / 2;
    return { x: left + (index % columns) * (width + gap), y: top + row * (height + gap) };
  });
  return { width, height, positions };
}
