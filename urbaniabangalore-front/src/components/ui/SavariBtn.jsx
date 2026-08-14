import { Link } from "react-router-dom";

export function SavariBtn({
  children,
  to,
  href,
  secondary = false,
  light = false,
  className = "",
}) {
  const base = `inline-flex items-center gap-[8px] no-underline font-['DM_Sans',sans-serif] font-semibold text-[12px] cursor-pointer border px-[18px] py-[14px] transition-opacity hover:opacity-90`;
  const variant = secondary
    ? "bg-transparent border-current text-inherit"
    : light
      ? "bg-[#d5ad6e] border-[#d5ad6e] text-[#10231e]"
      : "bg-[#c69a59] border-[#c69a59] text-[#10231e]";
  if (href)
    return (
      <a className={`${base} ${variant} ${className}`} href={href}>
        {children}
      </a>
    );
  return (
    <Link className={`${base} ${variant} ${className}`} to={to || "/contact"}>
      {children}
    </Link>
  );
}
