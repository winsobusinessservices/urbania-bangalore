import { useEffect } from "react";
import { Loader2 } from "lucide-react";

// Shared look-and-feel and helpers for the admin booking screens.
export const card = "bg-white border border-[#e7e3d9] p-[18px]";
export const inputCls = "w-full border border-[#d8d5cc] bg-white px-[10px] py-[9px] text-[13px] outline-none focus:border-[#c9a469]";
export const btn = "inline-flex items-center justify-center gap-[7px] px-[18px] py-[12px] text-[13px] font-medium cursor-pointer border disabled:opacity-50 disabled:cursor-not-allowed";
export const btnPrimary = `${btn} bg-[#10231e] border-[#10231e] text-white`;
export const btnGold = `${btn} bg-[#c9a469] border-[#c9a469] text-[#10231e] font-semibold`;
export const btnLight = `${btn} bg-white border-[#d8d5cc] text-[#10231e]`;
export const btnDanger = `${btn} bg-[#b0382f] border-[#b0382f] text-white`;

// Customer-friendly names for the lines of a price (the exact formula is hidden in "How this price is calculated")
const FRIENDLY = { base: "Transfer fare", vehicle: "Vehicle charge", extra_km: "Extra distance", driver: "Driver allowance", night: "Night halt charge", waiting: "Waiting charge",
  extra_hours: "Extra hours", package: "Package price", tolls: "Toll charges", parking: "Parking charges" };
export const friendly = (l) => FRIENDLY[l.code] || l.label;
export const ENGINE_TEXT = {
  transfer: "Transfer: a fixed fare covers the first part of the trip. Distance beyond that is charged per km. There is no daily driver allowance or minimum km, because this is not a day rental.",
  outstation: "Day trip: the customer pays for whichever is higher — the real route km, or the minimum km per day × number of days — at the vehicle's price per km, plus the driver allowance for each day.",
  local: "Local rental: a fixed price for the package (hours and km included). Extra hours and extra km are charged at the package's extra rates.",
  tour_package: "Fixed package price for this vehicle.",
  custom_quote: "No approved price exists for this vehicle and service yet, so the price is set by you.",
};

export const waLink = (mobile, text) => {
  const d = String(mobile || "").replace(/\D/g, "");
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}?text=${encodeURIComponent(text)}`;
};

export function Toast({ msg, kind, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, kind === "error" ? 7000 : 4000); // an error stays a little longer so it can be read
    return () => clearTimeout(t);
  }, [onDone, kind]);
  return <div role={kind === "error" ? "alert" : "status"} className={`text-center fixed top-[16px] left-1/2 -translate-x-1/2 z-[300] w-max px-[18px] py-[11px] text-[13px] text-white shadow-lg max-w-[92vw] break-words ${kind === "error" ? "bg-[#b94c45]" : "bg-[#10231e]"}`}>{msg}</div>;
}

export function Section({ title, children, right, className = "" }) {
  return (
    <div className={`${card} mb-[14px] ${className}`}>
      <div className="flex items-center justify-between gap-[10px] mb-[12px]">
        <h3 className="!text-[14px] m-0">{title}</h3>
        {right}
      </div>
      {children}
    </div>
  );
}

export const Row = ({ k, children }) => (
  <div className="grid grid-cols-[120px_1fr] gap-[10px] py-[5px] text-[13px] max-sm:grid-cols-1 max-sm:gap-[0]">
    <span className="text-[#67716c]">{k}</span>
    <span>{children}</span>
  </div>
);

/** Confirmation popup. Used before every action that tells the customer something or cannot be undone. */
export function Dialog({ title, children, confirmLabel, danger, busy, disabled, onConfirm, onCancel, cancelLabel = "Go back", width = 480 }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [busy, onCancel]);
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-[12px] sm:p-[16px]">
      <div className="absolute inset-0 bg-black/45" onClick={busy ? undefined : onCancel} />
      <div role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }} className="relative bg-white w-full max-h-[calc(100dvh-24px)] overflow-y-auto overflow-x-hidden break-words p-[22px] max-sm:p-[16px]">
        <h3 className="!text-[17px] m-0 mb-[10px]">{title}</h3>
        <div className="text-[13px] leading-[1.6] text-[#33403b]">{children}</div>
        <div className="flex gap-[10px] justify-end mt-[18px] flex-wrap">
          <button type="button" className={btnLight} disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={danger ? btnDanger : btnPrimary} disabled={busy || disabled} onClick={onConfirm}>
            {busy && <Loader2 size={14} className="animate-spin" />} {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
