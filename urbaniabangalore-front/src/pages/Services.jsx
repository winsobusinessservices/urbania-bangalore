import { ArrowRight, Building2, Heart, Plane, Route } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Wrap } from "../components/ui/Wrap";
import { Title } from "../components/ui/Title";
import { useSiteData } from "../context/SiteDataContext";

export function Services() {
  const { services } = useSiteData();
  const { hash } = useLocation();
  // arriving from "Learn More" on the home page: scroll to that service
  useEffect(() => {
    if (hash && services.length) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [hash, services.length]);
  const serviceIcons = { Plane, Building2, Heart, Route };
  return (
    <>
      <Title
        eyebrow="OUR SERVICES"
        title={
          <>
            Travel for every <em>occasion.</em>
          </>
        }
      />
      <main className="py-[30px] bg-[#f4f1ea] pb-[100px]">
        <Wrap>
          <div className="grid grid-cols-4 gap-[1px] bg-[#ddd9cf] max-md:grid-cols-2 max-sm:grid-cols-1">
            {services.map((service) => {
              const Icon = serviceIcons[service.icon] || Route;
              return (
              <article
                key={service.id}
                id={String(service.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}
                className="p-[27px] bg-[#f4f1ea] min-h-[225px] flex flex-col"
              >
                <Icon className="text-[#b48648]" />
                <h3 className="font-['Playfair_Display',serif] font-medium text-[22px] mt-[25px] mb-[8px] text-[#10231e]">
                  {service.title}
                </h3>
                <p className="text-[12px] leading-[1.7] text-[#67716c] m-0 flex-1">
                  {service.description}
                </p>
                <Link
                  to={"/book?service=" + service.code}
                  className="font-['DM_Sans',sans-serif] font-semibold text-[11px] text-[#10231e] flex items-center gap-[6px] no-underline mt-auto pt-[18px]"
                >
                  Get a Quote <ArrowRight size={14} />
                </Link>
              </article>
              );
            })}
          </div>
        </Wrap>
      </main>
    </>
  );
}

