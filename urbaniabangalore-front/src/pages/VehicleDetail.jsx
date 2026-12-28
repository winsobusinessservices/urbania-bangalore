import { Link, useParams } from "react-router-dom";
import { Eyebrow } from "../components/ui/Eyebrow";
import { Wrap } from "../components/ui/Wrap";
import { useState } from "react";
import { useSiteData } from "../context/SiteDataContext";
import { phoneNumber } from "../data";
import { Lightbox } from "../components/ui/Lightbox";
import { SITE_NAME, SITE_URL, absUrl, useSeo } from "../lib/seo";

export function VehicleDetail() {
  const { id } = useParams();
  const { vehicles } = useSiteData();
  const v = vehicles.find((vehicle) => String(vehicle.id) === id) || vehicles[0];
  const images = v?.images || [];
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);

  // search engines: one clear page per vehicle. No price is shown publicly, so none is put in the data.
  const about = v ? String(v.description || "").replace(/\s+/g, " ").trim() : "";
  useSeo({
    title: v ? v.name + " on Rent in Bangalore" : undefined,
    description: v
      ? (v.seats ? v.seats + "-seater " : "") + v.name + " with a verified driver in Bangalore. " + (about ? about.slice(0, 90).replace(/\s\S*$/, "") + ". " : "") + "Check the estimated price and get a quotation online."
      : undefined,
    path: v ? "/fleet/" + v.id : undefined,
    image: images[0],
    jsonLd: v
      ? {
          "@context": "https://schema.org",
          "@type": "Product",
          name: v.name,
          description: about || v.name + " for rent in Bangalore",
          image: images.slice(0, 5).map(absUrl),
          url: SITE_URL + "/fleet/" + v.id,
          brand: { "@type": "Brand", name: SITE_NAME },
          category: "Vehicle rental",
        }
      : undefined,
  });

  if (!v) return null;

  return (
    <main className="py-[100px] bg-[#f4f1ea]">
      <Wrap>
        <div
          className="flex gap-[65px] items-center max-md:gap-[15px] lg:flex-row flex-col"
          // style={{ gridTemplateColumns: "1.1fr 0.9fr" }}
        >
          {/* Gallery */}
          <div>
            <button
              type="button"
              onClick={() => setZoom(true)}
              aria-label={"Open " + v.name + " photos in full size"}
              className="relative block w-full p-0 border-0 bg-transparent cursor-zoom-in"
            >
              <img
                className="block w-full object-cover h-[430px] max-md:h-[310px] max-sm:h-[260px]"
                src={images[Math.min(active, images.length - 1)]}
                alt={v.name}
              />
              {images.length > 0 && (
                <span className="absolute right-[10px] bottom-[10px] bg-black/65 text-white text-[11px] px-[10px] py-[6px]">
                  Click to enlarge{images.length > 1 ? " · " + images.length + " photos" : ""}
                </span>
              )}
            </button>
            <div className="flex flex-wrap gap-[9px] mt-[10px]">
              {images.map((image, i) => (
                <button
                  className={`p-0 border-2 bg-none w-[76px] h-[58px] cursor-pointer max-sm:w-[61px] max-sm:h-[48px] ${active === i ? "border-[#c9a469]" : "border-transparent"}`}
                  onClick={() => setActive(i)}
                  key={image}
                  aria-label={"View image " + (i + 1)}
                >
                  <img loading="lazy" decoding="async"
                    src={image}
                    alt={v.name + " view " + (i + 1)}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
            {zoom && images.length > 0 && <Lightbox images={images} index={Math.min(active, images.length - 1)} alt={v.name} onIndex={setActive} onClose={() => setZoom(false)} />}
          </div>
          {/* Info */}
          <div>
            <Eyebrow dark>{v.badge}</Eyebrow>
            <h1 className="mb-[16px]">{v.name}</h1>
            <p className="text-[#67716c] leading-[1.75] text-[14px]">
              {v.description}
            </p>
            <div className="grid grid-cols-2 gap-[22px] border-t border-[#d8d5cc] pt-[20px] mt-[25px] max-sm:grid-cols-1">
              <div>
                <b className="block text-[12px] mb-[11px]">Amenities</b>
                {[
                  "Air-conditioned cabin",
                  "Pushback seating",
                  "Charging points",
                ].map((a) => (
                  <span
                    key={a}
                    className="block text-[12px] text-[#67716c] leading-[1.9]"
                  >
                    {a}
                  </span>
                ))}
              </div>
              <div>
                <b className="block text-[12px] mb-[11px]">Ideal for</b>
                {[
                  "Corporate travel",
                  "Family journeys",
                  "Outstation tours",
                ].map((a) => (
                  <span
                    key={a}
                    className="block text-[12px] text-[#67716c] leading-[1.9]"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex gap-[13px] items-center flex-wrap mt-[28px]">
              <Link
                className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] border px-[18px] py-[14px] bg-[#c69a59] border-[#c69a59] text-[#10231e]"
                to={"/book?vehicle=" + v.id}
              >
                Check Estimate Price
              </Link>
              <a
                className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] border px-[18px] py-[14px] bg-[#209e5e] border-[#209e5e] text-white"
                href={"https://wa.me/" + phoneNumber.replace("+", "") + "?text=" + encodeURIComponent("Hi, I’m interested in " + v.name + ". I found it on your website and would like a quotation for this vehicle.")}
                target="_blank"
                rel="noreferrer"
              >
                Book on WhatsApp
              </a>
              <Link
                className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] border px-[18px] py-[14px] bg-transparent border-current text-[#10231e]"
                to="/fleet"
              >
                Back to Fleet
              </Link>
            </div>
          </div>
        </div>
      </Wrap>
    </main>
  );
}
