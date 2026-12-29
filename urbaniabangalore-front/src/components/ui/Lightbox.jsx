import { useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

/** Full-screen photo viewer: arrows or the keyboard to move, Esc or a click outside to close. */
export function Lightbox({ images, index, alt, onIndex, onClose }) {
  const count = images.length;
  const go = useCallback((d) => onIndex((index + d + count) % count), [index, count, onIndex]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // the page behind does not scroll
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [go, onClose]);

  const arrow = "absolute top-1/2 -translate-y-1/2 w-[46px] h-[46px] grid place-items-center rounded-full border-0 bg-white/15 text-white cursor-pointer hover:bg-white/30";
  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/90 flex flex-col h-dvh" role="dialog" aria-modal="true" aria-label={alt + " photos"}>
      <div className="flex items-center justify-between px-[20px] py-[14px] text-white text-[13px]">
        <span>{alt} · {index + 1} / {count}</span>
        <button type="button" onClick={onClose} aria-label="Close photos" className="border-0 bg-transparent text-white cursor-pointer p-[6px]"><X size={26} /></button>
      </div>
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-[64px] max-sm:px-[10px] overflow-hidden" onClick={onClose}>
        <img
          src={images[index]}
          alt={alt + " photo " + (index + 1)}
          // sized from the screen, so even a very large photo fits fully instead of overflowing
          style={{ maxWidth: "100%", maxHeight: "calc(100dvh - " + (count > 1 ? 190 : 110) + "px)", width: "auto", height: "auto" }}
          className="block object-contain"
          onClick={(e) => e.stopPropagation()}
        />
        {count > 1 && (
          <>
            <button type="button" aria-label="Previous photo" className={arrow + " left-[12px]"} onClick={(e) => { e.stopPropagation(); go(-1); }}><ChevronLeft size={26} /></button>
            <button type="button" aria-label="Next photo" className={arrow + " right-[12px]"} onClick={(e) => { e.stopPropagation(); go(1); }}><ChevronRight size={26} /></button>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="flex gap-[8px] justify-center px-[16px] py-[14px] overflow-x-auto">
          {images.map((src, i) => (
            <button type="button" key={src} onClick={() => onIndex(i)} aria-label={"Show photo " + (i + 1)}
              className={"shrink-0 p-0 w-[72px] h-[54px] bg-none cursor-pointer border-2 " + (i === index ? "border-[#c9a469]" : "border-transparent opacity-70 hover:opacity-100")}>
              <img src={src} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}
