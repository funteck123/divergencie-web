// The viewer downloads the whole file first and then shows it, so a page never waits on the network while it is being read. The last two files are kept
// while the app is open, so opening one again is instant. Nothing is written to the device here: shared phones keep nothing after the app closes.
const kept = new Map<string, Uint8Array<ArrayBuffer>>();
const KEEP = 2;

export async function fetchFile(url: string, onProgress: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  const have = kept.get(url);
  if (have) {
    onProgress(have.length, have.length);
    return have;
  }
  const res = await fetch(url, { credentials: "same-origin", signal });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const total = Number(res.headers.get("content-length")) || 0;
  const parts: Uint8Array[] = [];
  let loaded = 0;
  const reader = res.body?.getReader();
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      loaded += value.length;
      onProgress(loaded, total);
    }
  } else {
    const all = new Uint8Array(await res.arrayBuffer());
    parts.push(all);
    loaded = all.length;
  }
  const out = new Uint8Array(loaded);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  kept.set(url, out);
  while (kept.size > KEEP) kept.delete(kept.keys().next().value as string);
  return out;
}

/** Save the downloaded file to the device without leaving the app: the share sheet where the device offers it for files, else an ordinary download. */
export async function saveFile(bytes: Uint8Array<ArrayBuffer>, name: string): Promise<void> {
  const file = new File([bytes], name, { type: "application/pdf" });
  const touch = window.matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return; // the person closed the share sheet
    }
  }
  const href = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 30_000);
}
