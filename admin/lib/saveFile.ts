// Saves a file onto the device instead of opening it. Returns a message when
// something went wrong, or an empty string.
//
// A file sent as a PDF is opened by many phones even when it was asked to be
// downloaded, so it is always handed over as a plain file with its .pdf name.
// An iPhone never lets a website save silently: Safari asks once and keeps the
// page where it is, and an app on the home screen has only the share sheet.

const ready = new Map<string, File>();

function isApple() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function onHomeScreen() {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}
function press(href: string, name: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
}

async function share(url: string, file: File): Promise<string | null> {
  if (!navigator.canShare?.({ files: [file] })) return null;
  try {
    await navigator.share({ files: [file] });
    ready.delete(url);
    return "";
  } catch (cause) {
    const name = cause instanceof Error ? cause.name : "";
    if (name === "AbortError") { ready.delete(url); return ""; }
    // Too long has passed since the press. The file is kept, so the next press is instant.
    if (name === "NotAllowedError") { ready.set(url, file); return "Your invoice is ready. Press Download once more to save it."; }
    return null;
  }
}

export async function saveFile(url: string, fallbackName: string): Promise<string> {
  const kept = ready.get(url);
  if (kept) {
    const result = await share(url, kept);
    if (result !== null) return result;
  }
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      return result.error || "The invoice could not be downloaded. Please try again.";
    }
    const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
    const bytes = await response.arrayBuffer();
    if (isApple()) {
      if (onHomeScreen()) {
        const result = await share(url, new File([bytes], name, { type: "application/pdf" }));
        if (result !== null) return result;
      }
      press(url, name);
      return "";
    }
    const local = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
    press(local, name);
    window.setTimeout(() => URL.revokeObjectURL(local), 60_000);
    return "";
  } catch {
    return "The invoice could not be downloaded. Check your connection and try again.";
  }
}
