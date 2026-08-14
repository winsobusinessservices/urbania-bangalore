export function Eyebrow({ children, dark = false }) {
  return (
    <div
      className={`font-['DM_Mono',monospace] font-medium text-[20px] tracking-[1.8px] mb-[19px] ${dark ? "text-[#9a7340]" : "text-[#c9a469]"}`}
    >
      {children}
    </div>
  );
}