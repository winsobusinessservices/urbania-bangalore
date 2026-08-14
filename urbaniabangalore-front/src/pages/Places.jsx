import { ArrowRight, Navigation, Phone } from "lucide-react";
import { Eyebrow } from "../components/ui/Eyebrow";
import { Wrap } from "../components/ui/Wrap";
import { useSiteData } from "../context/SiteDataContext";

export function Places() {
  const { places } = useSiteData();
  return (
    <>
      <section className="bg-[#10231e] text-white pt-[80px] pb-[80px] max-sm:pt-[90px] max-sm:pb-[60px]">
        <Wrap>
          <Eyebrow>POPULAR DESTINATIONS</Eyebrow>
          <h1 className="text-white mb-[18px]">
            Explore South India's
            <br />
            <em style={{ color: "#c9a469" }}>finest getaways.</em>
          </h1>
          <p className="text-[16px] text-white/70 max-w-[520px] leading-[1.7]">
            From misty coffee estates to royal palaces — every destination is
            better with Savari Urbania as your travel partner.
          </p>
        </Wrap>
      </section>
      <main className="py-[100px] bg-[#f4f1ea]">
        <Wrap>
          <div className="grid grid-cols-3 gap-[32px] max-md:grid-cols-2 max-sm:grid-cols-1">
            {places.filter((place) => place.status?.toUpperCase() === "ACTIVE").map((place) => (
              <article
                className="bg-white border rounded border-[#d8d5cc] overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-[4px] hover:shadow-[0_12px_40px_rgba(16,35,30,0.10)] group"
                key={place.id}
              >
                <div
                  className="relative overflow-hidden"
                  style={{ aspectRatio: "16/10" }}
                >
                  <img
                    src={place.image}
                    alt={place.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="px-[22px] pt-[20px] pb-[22px] flex-1 flex flex-col">
                  <h3
                    className="font-['Playfair_Display',serif] font-medium text-[26px] mb-[6px]"
                    style={{ letterSpacing: "-0.4px" }}
                  >
                    {place.name}
                  </h3>
                  <div className="flex gap-[14px] mb-[10px]">
                    <span className="flex items-center gap-[5px] font-['DM_Mono',monospace] font-medium text-[11px] tracking-[0.5px] text-[#67716c]">
                      <Navigation size={12} /> {place.distance}
                    </span>
                  </div>
                  <p className="text-[13px] leading-[1.7] text-[#67716c] flex-1 mb-[18px]">
                    {place.highlights?.join(", ")}
                  </p>
                  <a
                    className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] border px-[18px] py-[14px] bg-[#c69a59] border-[#c69a59] text-[#10231e] self-start"
                    href={
                      "https://wa.me/919740371016?text=I'm interested in a trip to " +
                      place.name
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Book This Route <ArrowRight size={14} />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </Wrap>
      </main>
      {/* CTA */}
      <section
        className="py-[80px] text-white"
        style={{
          background:
            "linear-gradient(90deg,#10231ee8,#10231e87), url('https://images.unsplash.com/photo-1486911278844-a81c5267e227?auto=format&fit=crop&w=1600&q=85') center/cover",
        }}
      >
        <Wrap className="flex justify-between items-center max-md:block">
          <div>
            <Eyebrow>CUSTOM ITINERARY</Eyebrow>
            <h2 className="mb-[12px] text-white">
              Don't see your destination?
              <br />
              <em>We'll take you there.</em>
            </h2>
            <p className="text-[#dce5de] text-[14px]">
              Tell us where you want to go — we cover all of Karnataka and
              beyond.
            </p>
          </div>
          <div className="flex gap-[13px] items-center flex-wrap max-md:mt-[27px]">
            <a
              className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] border px-[18px] py-[14px] bg-[#c69a59] border-[#c69a59] text-[#10231e]"
              href="https://wa.me/919740371016"
            >
              Plan a Custom Trip
            </a>
            <a
              className="text-[#e6c674] no-underline font-semibold text-[12px] flex gap-[7px] items-center border border-[#d3aa6e] p-[12px] bg-[#05050533]"
              href="tel:+919740371016"
            >
              <Phone size={16} /> +91 97403 71016
            </a>
          </div>
        </Wrap>
      </section>
    </>
  );
}
