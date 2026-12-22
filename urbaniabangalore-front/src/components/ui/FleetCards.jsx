import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useSiteData } from "../../context/SiteDataContext";

export function FleetCards({ home = false }) {
  const { vehicles } = useSiteData();

  const vehi = home ? vehicles?.slice(0, 4) : vehicles;

  return (
    <div className="grid grid-cols-4 gap-[18px] max-md:grid-cols-2 max-sm:grid-cols-1">
      {vehi.map((v) => (
        <article className="bg-[#f8f7f3] group" key={v.id} id={String(v.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}>
          <div className="h-[212px] relative overflow-hidden">
            <img loading="lazy" decoding="async"
              src={v.images?.[0]}
              alt={v.name}
              className="w-full h-full object-cover transition-transform duration-400 group-hover:scale-[1.04]"
            />
            <span className="absolute top-[13px] left-[13px] bg-white px-[9px] py-[6px] font-['DM_Mono',monospace] text-[9px] text-[#705d3d]">
              {v.badge}
            </span>
          </div>
          <div className="p-[18px]">
            <h3 className="font-['Playfair_Display',serif] font-medium text-[20px] mb-[8px] text-[#10231e]">
              {v.name}
            </h3>
            <p className="text-[11px] leading-[1.65] text-[#67716c] min-h-[55px]">
              {v.description}
            </p>
            <Link
              to={"/fleet/" + v.id}
              className="font-['DM_Sans',sans-serif] font-semibold text-[11px] text-[#10231e] flex items-center gap-[6px] no-underline mt-[14px]"
            >
              View Details <ArrowRight size={15} />
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}

