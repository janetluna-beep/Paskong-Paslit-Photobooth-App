export function waitSecond(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Countdown cancelled", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, 1000);
    function cancel() {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      reject(new DOMException("Countdown cancelled", "AbortError"));
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export async function countdown(signal: AbortSignal, show: (seconds: number) => void): Promise<void> {
  for (let seconds = 3; seconds > 0; seconds--) {
    if (signal.aborted) throw new DOMException("Countdown cancelled", "AbortError");
    show(seconds);
    await waitSecond(signal);
  }
}
