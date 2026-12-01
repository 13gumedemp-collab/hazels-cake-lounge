"use client";
import { useCallback, useEffect, useRef } from "react";

// Shows customer photos on the same page instead of a new browser tab.
// Close with the button, Escape or a click on the dark backdrop; move between
// photos with the arrow buttons or the left and right arrow keys.
export default function PhotoViewer({
  photos,
  index,
  onIndex,
  onClose,
  label = "Customer photo",
}: {
  photos: string[];
  index: number | null;
  onIndex: (next: number) => void;
  onClose: () => void;
  label?: string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const open = index !== null && index >= 0 && index < photos.length;
  const count = photos.length;

  const step = useCallback((delta: number) => {
    if (index === null || count < 2) return;
    onIndex((index + delta + count) % count);
  }, [index, count, onIndex]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight") step(1);
      else if (event.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previousFocus?.focus?.();
    };
  }, [open, onClose, step]);

  if (!open || index === null) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${label} ${index + 1} of ${count}`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photos[index]} alt={`${label} ${index + 1} of ${count}`} className="max-h-[85vh] max-w-full rounded-lg object-contain shadow-2xl" />
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-sm font-medium text-black"
      >
        Close
      </button>
      {count > 1 && (
        <>
          <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 px-3 py-2 text-lg text-black">‹</button>
          <button type="button" aria-label="Next photo" onClick={() => step(1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 px-3 py-2 text-lg text-black">›</button>
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white">{index + 1} of {count}</p>
        </>
      )}
    </div>
  );
}
