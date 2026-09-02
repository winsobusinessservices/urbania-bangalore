import { ArrowRight, Phone } from "lucide-react";
import { Eyebrow } from "../components/ui/Eyebrow";
import { Wrap } from "../components/ui/Wrap";
import { useSiteData } from "../context/SiteDataContext";

const stateWisePlaces = [
  {
    state: "Karnataka",
    desc: "From royal palaces to coffee-scented hills, Karnataka offers a diverse travel experience.",
    placeNames: ["Coorg", "Mysore", "Hampi", "Chikmagalur", "Gokarna", "Kabini"],
  },
  {
    state: "Tamil Nadu",
    desc: "A land of ancient temples, heritage sites, and serene hill stations.",
    placeNames: ["Ooty", "Kodaikanal", "Mahabalipuram", "Madurai", "Rameswaram", "Kanyakumari"],
  },
  {
    state: "Kerala",
    desc: "God's Own Country, known for its tranquil backwaters, tea gardens, and pristine nature.",
    placeNames: ["Munnar", "Alleppey", "Wayanad", "Kochi", "Thekkady", "Varkala"],
  },
  {
    state: "Andhra Pradesh",
    desc: "Home to spiritual centers, stunning valleys, and majestic coastal beauty.",
    placeNames: ["Tirupati", "Araku Valley", "Visakhapatnam", "Srisailam", "Gandikota", "Papikondalu"],
  },
  {
    state: "Goa",
    desc: "The ultimate beach destination blending Portuguese heritage with vibrant nightlife.",
    placeNames: ["North Goa Beaches", "South Goa Beaches", "Dudhsagar", "Old Goa", "Fort Aguada", "Spice Plantations"],
  },
];

export function Places() {
  const { places } = useSiteData();

  // Create destinations array matching stateWisePlaces with actual data from backend
  const destinations = stateWisePlaces.map(stateGroup => {
    return {
      state: stateGroup.state,
      desc: stateGroup.desc,
      places: stateGroup.placeNames.map(name => {
        return places.find(p => p.name === name);
      }).filter(Boolean) // Filter out any undefined places if backend doesn't have them yet
    }
  });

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
            From misty coffee estates to royal palaces â€” every destination is
            better with Savari Urbania as your travel partner.
          </p>
        </Wrap>
      </section>
      <main className="py-[100px] bg-[#f4f1ea]">
        <Wrap>
          <div className="flex flex-col gap-[80px]">
            {destinations.map((dest) => {
              // don't render state sections with 0 places
              if (!dest.places.length) return null;
              
              return (
              <div key={dest.state}>
                <div className="mb-[40px] max-w-[600px]">
                  <h2
                    className="font-['Playfair_Display',serif] text-[#10231e] text-[42px] leading-[1.1] mb-[12px] font-medium"
                    style={{ letterSpacing: "-0.5px" }}
                  >
                    {dest.state}
                  </h2>
                  <p className="text-[#67716c] text-[16px] leading-[1.6]">
                    {dest.desc}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-[32px] max-md:grid-cols-2 max-sm:grid-cols-1">
                  {dest.places.map((place) => (
                    <article
                      className="bg-white border rounded border-[#d8d5cc] overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-[4px] hover:shadow-[0_12px_40px_rgba(16,35,30,0.10)] group"
                      key={place.id || place.name}
                      id={place.id || place.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}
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
                        <p className="text-[13px] leading-[1.7] text-[#67716c] flex-1 mb-[18px]">
                          {place.description}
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
              </div>
            )})}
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
              Tell us where you want to go â€” we cover all of Karnataka and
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

