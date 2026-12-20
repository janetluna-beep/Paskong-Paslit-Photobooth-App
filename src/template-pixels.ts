export function clearPlaceholderPixels(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === 200 && data[i + 1] === 209 && data[i + 2] === 217) data[i + 3] = 0;
  }
}
