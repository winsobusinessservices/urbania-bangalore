import { Eyebrow } from "../components/ui/Eyebrow";
import { FleetCards } from "../components/ui/FleetCards";
import { SavariBtn } from "../components/ui/SavariBtn";
import { Wrap } from "../components/ui/Wrap";
import { QuickFare } from "../components/QuickFare";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useState } from "react";
import {
  Phone,
  ArrowRight,
  ShieldCheck,
  Clock3,
  BadgeCheck,
  Send,
  Building2,
  Plane,
  Heart,
  Route as RouteIcon,
  Star,
  CircleCheck,
  ChevronDown,
  Mail,
  MapPin,
  Navigation,
  Clock,
} from "lucide-react";
import { features } from "../data";
import { useSiteData } from "../context/SiteDataContext";

const phone = "+919740371016";

export function Home() {
  const { vehicles, places, services, reviews } = useSiteData();
  // the featured block is about the Force Urbania 16-seater; find that vehicle so "View Details" opens the right page
  const featuredVehicle = vehicles.find((v) => /urbania/i.test(v.name) && Number(v.seats) === 16) || vehicles.find((v) => /urbania/i.test(v.name));
  const serviceIcons = { Plane, Building2, Heart, Route: RouteIcon };
  return (
    <main id="home" className="relative">
      {/* Hero */}
      <section
        className="min-h- text-white relative"
        // style={{
        //   background:
        //     "linear-gradient(90deg,#0c211dde 0%,#0c211d91 46%,#0c211d33 100%), url('https://images.unsplash.com/photo-1525609004556-c46c7d6cf023?auto=format&fit=crop&w=2000&q=90') center/cover",
        // }}
      >
        <video
          src="temp-video.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster="/featured/1.jpeg"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover z-0"
        />
        <div
          className="absolute inset-0 z-10 pointer-events-none"
          style={{
            background:
              "linear-gradient(90deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.5) 45%, rgba(0,0,0,0) 100%)",
          }}
        />
        <Wrap className="relative z-20 w-full h-full px-6">
          <div className="grid grid-cols-[minmax(0,1fr)_460px] xl:grid-cols-[minmax(0,1fr)_540px] gap-[48px] items-start max-lg:grid-cols-1 max-lg:gap-[8px]">
          <div>
          <div className="pt-[45px] max-w-[680px]">
            <Eyebrow>PREMIUM GROUP TRAVEL IN BANGALORE</Eyebrow>
            <h1
              className="text-[clamp(54px,7vw,92px)] m-0 mb-[18px] text-white"
              style={{ letterSpacing: "-1.7px", lineHeight: "1.04" }}
            >
              Every journey,
              <br />
              <em>made comfortable.</em>
            </h1>
            <h3 className="font-['DM_Sans',sans-serif] font-medium text-[20px] m-0 mb-[12px] text-white">
              Premium Force Urbania rentals for every occasion.
            </h3>
            <p className="max-w-[530px] leading-[1.75] text-[#eef2ed] text-[15px] m-0">
              From airport transfers to outstation adventures, Savari makes
              group travel effortless, safe and on time.
            </p>
            <div className="flex gap-[13px] items-center flex-wrap mt-[28px]">
              <a
                className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] cursor-pointer border px-[18px] py-[14px] bg-[#c69a59] border-[#c69a59] text-[#10231e]"
                href={"https://wa.me/" + phone}
              >
                Book on WhatsApp
              </a>
              <SavariBtn secondary to="/fleet">
                View Fleet
              </SavariBtn>
              <a
                className="text-white no-underline font-semibold text-[12px] flex gap-[7px] items-center p-[12px]"
                href={"tel:" + phone}
              >
                <Phone size={16} /> Call Now
              </a>
            </div>
          </div>
          {/* Stats */}
          <div className="grid grid-cols-4 pb-18 max-w-[700px] border-t border-[#ffffff45] pt-[21px] mt-[38px] max-md:grid-cols-2 max-md:gap-[17px]">
            {[
              ["200+", "Corporate Clients"],
              ["10K+", "Trips Completed"],
              ["4.9★", "Rating"],
              ["24/7", "Support"],
            ].map(([n, l]) => (
              <div
                key={l}
                className="border-r border-[#ffffff45] px-[19px] first:pl-0 last:border-0"
              >
                <b className="block font-['Playfair_Display',serif] font-medium text-[27px] text-[#e6bb79]">
                  {n}
                </b>
                <span className="block text-[10px] text-[#e5ece6] mt-[3px]">
                  {l}
                </span>
              </div>
            ))}
          </div>
          </div>
          <div className="pt-[45px] pb-[72px] lg:pr-[24px] xl:pr-[80px] max-lg:pt-0 max-lg:pb-[64px]">
            <QuickFare />
          </div>
          </div>
          <a
            className="text-white no-underline absolute bottom-[28px] font-['DM_Mono',monospace] text-[10px] tracking-[1px]"
            href="#why"
          >
            Scroll to explore{" "}
            <i className="not-italic text-[#d6a661] ml-[9px]">↓</i>
          </a>
        </Wrap>
      </section>

      {/* Why Savari */}
      <section id="why" className="py-[100px] bg-[#f4f1ea]">
        <Wrap>
          <div className="mb-[42px] flex flex-col items-center">
            <Eyebrow dark>WHY SAVARI</Eyebrow>
            <h2 className="m-0">
              Travel with confidence.
              <br />
              <em>Arrive with ease.</em>
            </h2>
            <p className="max-w-[450px] text-[#67716c] text-[14px] leading-[1.7] mt-[17px] mb-0">
              Thoughtful service and dependable vehicles for every trip, every
              day.
            </p>
          </div>
          <div className="grid grid-cols-4 border-t border-[#d8d5cc] max-md:grid-cols-2 max-sm:grid-cols-1">
            {features.map(([Icon, t, d], i) => (
              <article
                key={t}
                className={`px-[24px] py-[28px] border-r border-[#d8d5cc] first:pl-0 last:border-r-0 ${i === 1 ? "max-md:border-r-0" : ""} ${i >= 2 ? "max-md:border-t border-t-[#d8d5cc]" : ""} max-sm:border-r-0 max-sm:border-t max-sm:border-t-[#d8d5cc] max-sm:first:border-t-0 max-sm:pl-0`}
              >
                <Icon className="text-[#c9a469]" />
                <h3 className="font-['DM_Sans',sans-serif] font-semibold text-[15px] mt-[19px] mb-[9px]">
                  {t}
                </h3>
                <p className="text-[12px] leading-[1.7] text-[#67716c]">{d}</p>
              </article>
            ))}
          </div>
        </Wrap>
      </section>

      {/* Fleet */}
      <section id="fleet" className="py-[100px] bg-[#e8e6de]">
        <Wrap>
          <div className="mb-[42px] flex justify-between items-end max-md:block">
            <div>
              <Eyebrow dark>OUR FLEET</Eyebrow>
              <h2 className="m-0">
                Find the right ride
                <br />
                <em>for your group.</em>
              </h2>
            </div>
            <p className="max-w-[450px] text-[#67716c] text-[14px] leading-[1.7] m-0 max-md:mt-[15px]">
              Comfort-led vehicles for family getaways, corporate travel,
              celebrations and more.
            </p>
          </div>
          <FleetCards home={true} />
          <div className="text-center mt-[34px]">
            <SavariBtn secondary to="/fleet">
              Explore Full Fleet <ArrowRight size={15} />
            </SavariBtn>
          </div>
        </Wrap>
      </section>

      {/* Featured vehicle */}
      <section className="grid max-w-[1180px] mx-auto gap-[75px] items-center py-[85px] px-[24px] grid-cols-2 max-lg:grid-cols-1 max-lg:gap-[40px] max-md:py-[70px]">
        <div
          className="h-[470px] grid max-lg:h-[400px] max-sm:h-[290px] min-w-0"
          style={{ gridTemplateColumns: "1.4fr 0.8fr", gap: "10px" }}
        >
          <img loading="lazy" decoding="async"
            src="/featured/1.jpeg"
            alt="Force Urbania exterior"
            className="w-full h-full object-cover"
          />
          <div
            className="grid"
            style={{ gridTemplateRows: "1fr 1fr", gap: "10px" }}
          >
            <img loading="lazy" decoding="async"
              src="/featured/2.jpeg"
              alt="Urbania cabin"
              className="w-full h-full object-cover"
            />
            <img loading="lazy" decoding="async"
              src="/featured/3.jpeg"
              alt="Comfortable travel"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
        <div>
          <Eyebrow dark>FEATURED VEHICLE</Eyebrow>
          <h2 className="text-[48px] mb-[16px] max-sm:text-[39px]">
            Force Urbania
            <br />
            <em>16 Seater</em>
          </h2>
          <p className="text-[14px] leading-[1.75] text-[#67716c]">
            Our most-loved choice for journeys that need room, comfort and a
            calm ride.
          </p>
          <div className="grid grid-cols-2 gap-[22px] border-t border-[#d8d5cc] pt-[20px] mt-[25px] max-sm:grid-cols-1">
            <div>
              <b className="block text-[12px] mb-[11px]">Amenities</b>
              {[
                "AC cabin",
                "Reclining seats",
                "Charging points",
                "Music system",
              ].map((a) => (
                <span
                  key={a}
                  className="block text-[12px] text-[#67716c] leading-[1.9]"
                >
                  <CircleCheck className="inline text-[#b48648] w-[13px] mr-[5px] align-middle" />
                  {a}
                </span>
              ))}
            </div>
            <div>
              <b className="block text-[12px] mb-[11px]">Ideal for</b>
              {[
                "Corporate teams",
                "Family trips",
                "Airport groups",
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
              to={featuredVehicle ? "/fleet/" + featuredVehicle.id : "/fleet"}
            >
              View Details &amp; Book
            </Link>
            <SavariBtn secondary to="/fleet">
              View Full Fleet
            </SavariBtn>
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="py-[30px] bg-[#f4f1ea]">
        <Wrap>
          <div className="mb-[42px]">
            <Eyebrow dark>OUR SERVICES</Eyebrow>
            <h2 className="m-0">
              Travel made simple,
              <br />
              <em>for every occasion.</em>
            </h2>
          </div>
          <div className="grid grid-cols-4 gap-[1px] bg-[#ddd9cf] max-md:grid-cols-2 max-sm:grid-cols-1">
            {services.map((service) => {
              const Icon = serviceIcons[service.icon] || RouteIcon;
              return (
                <article
                  key={service.id}
                  className="p-[27px] bg-[#f4f1ea] min-h-[225px] flex flex-col"
                >
                  <Icon className="text-[#b48648]" />
                  <h3 className="font-['Playfair_Display',serif] font-medium text-[22px] mt-[25px] mb-[8px] text-[#10231e]">
                    {service.title}
                  </h3>
                  <p className="text-[12px] leading-[1.7] text-[#67716c] m-0">
                    {service.description}
                  </p>
                  <Link
                    to={"/book/?service=" + encodeURIComponent(service.title.toLowerCase().split(" ")[0])}
                    className="font-['DM_Sans',sans-serif] font-semibold text-[11px] text-[#10231e] flex items-center gap-[6px] no-underline mt-auto pt-[18px]"
                  >
                    Learn More <ArrowRight size={14} />
                  </Link>
                </article>
              );
            })}
          </div>
        </Wrap>
      </section>

      {/* Places section */}
      <section id="places" className="py-[80px] bg-[#f4f1ea]">
        <Wrap>
          <div className="mb-[42px] flex justify-between items-end max-md:block">
            <div>
              <Eyebrow dark>POPULAR DESTINATIONS</Eyebrow>
              <h2 className="m-0">
                Explore beyond
                <br />
                <em>Bangalore.</em>
              </h2>
            </div>
            <p className="max-w-[450px] text-[#67716c] text-[14px] leading-[1.7] m-0 max-md:mt-[15px]">
              Weekend escapes and outstation tours to South India's most beloved
              hill stations, heritage towns and scenic retreats.
            </p>
          </div>
          <div className="grid grid-cols-4 gap-[24px] max-md:grid-cols-2 max-sm:grid-cols-1">
            {places
              .filter((place) => place.status?.toUpperCase() === "ACTIVE")
              .slice(0, 4)
              .map((place) => (
                <article
                  className="bg-white border border-[#d8d5cc] overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-[4px] hover:shadow-[0_12px_40px_rgba(16,35,30,0.10)] group"
                  key={place.id}
                >
                  <div
                    className="relative overflow-hidden"
                    style={{ aspectRatio: "4/3" }}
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
                      className="font-['Playfair_Display',serif] font-medium text-[20px] mb-[6px]"
                      style={{ letterSpacing: "-0.4px" }}
                    >
                      {place.name}
                    </h3>
                    <div className="flex gap-[14px] mb-[10px]">
                      <span className="flex items-center gap-[5px] font-['DM_Mono',monospace] font-medium text-[11px] tracking-[0.5px] text-[#67716c]">
                        <Clock size={12} /> {place.distance}
                      </span>
                    </div>
                    <p className="text-[13px] leading-[1.7] text-[#67716c] flex-1 mb-[18px]">
                      {place.highlights?.join(", ")}
                    </p>
                    <Link
                      className="inline-flex items-center gap-[6px] font-['DM_Sans',sans-serif] font-semibold text-[12px] text-[#10231e] no-underline transition-all hover:text-[#c9a469]"
                      to={"/book?service=outstation&place=" + encodeURIComponent(place.name)}
                    >
                      Book This Route <ArrowRight size={13} />
                    </Link>
                  </div>
                </article>
              ))}
          </div>
          <div className="text-center mt-[40px]">
            <SavariBtn secondary to="/places">
              View All Places <ArrowRight size={15} />
            </SavariBtn>
          </div>
        </Wrap>
      </section>

      {/* Booking Process */}
      <section
        id="corporate"
        className="py-[94px] text-white"
        style={{ background: "#142722" }}
      >
        <Wrap>
          <Eyebrow>BOOKING PROCESS</Eyebrow>
          <h2 className="mb-[43px] text-white font-semibold">
            Ready when <em>you are.</em>
          </h2>
          <div className="grid grid-cols-3 gap-[25px] mb-[32px] max-md:gap-[14px] max-sm:grid-cols-1">
            {[
              [
                "01",
                "Tell us your plan",
                "Share your date, route and group size.",
              ],
              [
                "02",
                "Get your quote",
                "We'll recommend the right vehicle quickly.",
              ],
              [
                "03",
                "Travel with ease",
                "Confirm on WhatsApp and leave the rest to us.",
              ],
            ].map(([n, t, d]) => (
              <article
                key={n}
                className="border-t border-[#ffffff44] pt-[18px]"
              >
                <b className="font-['Playfair_Display',serif] font-medium text-[28px] text-[#d4a764]">
                  {n}
                </b>
                <h3 className="font-['DM_Sans',sans-serif] font-semibold text-[15px] mt-[16px] mb-[8px] text-white">
                  {t}
                </h3>
                <p className="text-[#bdc8c1] text-[12px] leading-[1.65]">{d}</p>
              </article>
            ))}
          </div>
          <a
            className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] border px-[18px] py-[14px] bg-[#d5ad6e] border-[#d5ad6e] text-[#10231e]"
            href={"/book"}
          >
            Get Instant Quote <ArrowRight size={15} />
          </a>
        </Wrap>
      </section>

      {/* Testimonials */}
      <section className="py-[100px] bg-[#f4f1ea]">
        <Wrap>
          <div className="mb-[42px] flex flex-col items-center">
            <Eyebrow dark>TESTIMONIALS</Eyebrow>
            <h2 className="m-0">
              Loved by groups
              <br />
              <em>on the move.</em>
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-[18px] max-md:grid-cols-1">
            {reviews.map((r) => (
              <article key={r[1]} className="bg-[#e8e6de] p-[27px]">
                <div className="flex text-[#b48648]">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Star key={i} size={14} fill="currentColor" />
                  ))}
                </div>
                <blockquote className="font-['Playfair_Display',serif] font-medium text-[20px] leading-[1.5] my-[20px] text-[#10231e]">
                  "{r[3]}"
                </blockquote>
                <b className="block text-[11px]">{r[1]}</b>
                <span className="block text-[11px] text-[#67716c] mt-[4px]">
                  {r[2]}
                </span>
              </article>
            ))}
          </div>
        </Wrap>
      </section>

      {/* CTA */}
      <section
        id="contact"
        className="py-[80px] text-white"
        style={{
          background:
            "linear-gradient(90deg,#10231ee8,#10231e87), url('https://images.unsplash.com/photo-1486911278844-a81c5267e227?auto=format&fit=crop&w=1600&q=85') center/cover",
        }}
      >
        <Wrap className="flex justify-between items-center max-md:block">
          <div>
            <Eyebrow>LET'S GET YOU MOVING</Eyebrow>
            <h2 className="mb-[12px] text-white">
              Planning a group trip?
              <br />
              <em>Talk to Savari.</em>
            </h2>
            <p className="text-[#dce5de] text-[14px]">
              We're here around the clock to help you plan the right ride.
            </p>
          </div>
          <div className="flex gap-[13px] items-center flex-wrap max-md:mt-[27px]">
            <Link
              className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] border px-[18px] py-[14px] bg-[#c69a59] border-[#c69a59] text-[#10231e]"
              to="/book"
            >
             Check Estimate
            </Link>
            <a
              className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] border px-[18px] py-[14px] bg-transparent border-[#e6c674] text-[#e6c674]"
              href={"https://wa.me/" + phone}
              target="_blank"
              rel="noreferrer"
            >
              Book on WhatsApp
            </a>
            <a
              className="text-[#e6c674] no-underline font-semibold text-[12px] flex gap-[7px] items-center border border-[#d3aa6e] p-[12px] bg-[#05050533]"
              href={"tel:" + phone}
            >
              <Phone size={16} /> +91 97403 71016
            </a>
          </div>
        </Wrap>
      </section>
    </main>
  );
}
