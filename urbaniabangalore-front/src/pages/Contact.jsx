import { useState } from "react";
import { Eyebrow } from "../components/ui/Eyebrow";
import { FleetCards } from "../components/ui/FleetCards";
import { SavariBtn } from "../components/ui/SavariBtn";
import { Wrap } from "../components/ui/Wrap";
import { ChevronDown, Clock3, Mail, MapPin, Phone, Send } from "lucide-react";
import { phoneNumber } from "../data";
import { useSiteData } from "../context/SiteDataContext";

export function Contact() {
  const { vehicles, faqs: contactFaqs } = useSiteData();
  const [openFaq, setOpenFaq] = useState(null);

  const sendWhatsApp = (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const message = `Hello Savari Urbania,%0A%0AName: ${form.get("name")}%0APhone: ${form.get("phone")}%0AVehicle preference: ${form.get("vehicle")}%0ATravel date: ${form.get("date")}%0ATrip type: ${form.get("trip")}%0AAdditional details: ${form.get("details")}`;
    window.open(
      "https://wa.me/" + phoneNumber.replace("+", "") + "?text=" + message,
      "_blank",
      "noopener,noreferrer",
    );
  };

  return (
    <>
      {/* Contact Hero */}
      <section className="bg-[#e8e6de] py-[80px_0_70px] pt-[80px] pb-[70px] max-md:pt-[60px] max-md:pb-[60px]">
        <Wrap>
          <Eyebrow dark>CONTACT US</Eyebrow>
          <h1 className="mb-[14px]">
            Get in <em>Touch</em>
          </h1>
          <p className="max-w-[560px] text-[#67716c] leading-[1.7]">
            Ready to book your premium journey? Our team responds within 30
            minutes during office hours.
          </p>
        </Wrap>
      </section>

      {/* Contact Layout */}
      <main className="py-[100px] bg-[#f4f1ea]">
        <Wrap>
          <div className="grid gap-[50px] items-start grid-cols-[0.82fr_1.18fr] max-md:grid-cols-1 max-md:gap-[35px]">
            {/* Contact Methods */}
            <aside>
              <Eyebrow dark>HOW TO REACH US</Eyebrow>
              <h2 className="text-[39px] mb-[25px]">Contact Savari</h2>
              {[
                [
                  Phone,
                  "Phone — Fastest Way",
                  <a
                    href={"tel:" + phoneNumber}
                    className="font-['Playfair_Display',serif] font-medium text-[18px] text-[#10231e] no-underline block"
                  >
                    +91 97403 71016
                  </a>,
                  <span className="block text-[11px] text-[#67716c]">
                    Available 24/7 for bookings
                  </span>,
                ],
                [
                  Send,
                  "WhatsApp",
                  <a
                    href={"https://wa.me/" + phoneNumber.replace("+", "")}
                    className="font-['Playfair_Display',serif] font-medium text-[18px] text-[#10231e] no-underline block"
                  >
                    +91 97403 71016
                  </a>,
                  <span className="block text-[11px] text-[#67716c]">
                    Replies within 2–4 hours
                  </span>,
                ],
                [
                  Mail,
                  "Email",
                  <a
                    href="mailto:info@savariurbania.com"
                    className="font-['Playfair_Display',serif] font-medium text-[18px] text-[#10231e] no-underline block"
                  >
                    info@urbaniabangalore.com
                  </a>,
                  null,
                ],
                [
                  MapPin,
                  "Location",
                  <span className="block font-['Playfair_Display',serif] font-medium text-[18px] text-[#10231e]">
                    Bangalore, Karnataka, India
                  </span>,
                  <small className="block text-[11px] text-[#67716c]">
                    Pan-city coverage · Airport · Outstation
                  </small>,
                ],
                [
                  Clock3,
                  "Hours",
                  <span className="block font-['Playfair_Display',serif] font-medium text-[18px] text-[#10231e]">
                    Office: 9:00 AM – 8:00 PM
                  </span>,
                  <small className="block text-[11px] text-[#67716c]">
                    Operations: Round the clock
                  </small>,
                ],
              ].map(([Icon, label, main, sub]) => (
                <article
                  key={label}
                  className="flex gap-[14px] border-t border-[#d8d5cc] py-[18px] last:border-b last:border-b-[#d8d5cc]"
                >
                  <Icon className="text-[#c9a469] shrink-0 mt-[2px]" />
                  <div>
                    <b className="block text-[12px] mb-[5px]">{label}</b>
                    {main}
                    {sub}
                  </div>
                </article>
              ))}
            </aside>

            {/* Journey Form */}
            <form
              className="bg-[#e8e6de] p-[37px] max-sm:p-[24px_18px]"
              onSubmit={sendWhatsApp}
            >
              <Eyebrow dark>BOOK YOUR JOURNEY</Eyebrow>
              <h2 className="text-[39px] mb-[25px]">
                Tell us where
                <br />
                <em>you're going.</em>
              </h2>
              <p className="text-[13px] text-[#67716c] leading-[1.65] mb-[25px]">
                Fill in the details below — we'll open WhatsApp with your query
                pre-filled for an instant response.
              </p>
              {[
                ["Your Name *", "name", "text", "e.g. Rahul Sharma", true],
                ["Phone Number *", "phone", "tel", "+91 98765 43210", true],
              ].map(([lbl, name, type, ph, req]) => (
                <label
                  key={name}
                  className="block text-[11px] text-[#67716c] my-[15px]"
                >
                  {lbl}
                  <input
                    name={name}
                    type={type}
                    required={req}
                    placeholder={ph}
                    className="block w-full mt-[7px] border border-[#d8d5cc] bg-[#f8f7f2] px-[12px] py-[12px] font-['DM_Sans',sans-serif] text-[12px] text-[#10231e] outline-none"
                  />
                </label>
              ))}
              <div className="grid grid-cols-2 gap-[15px] max-sm:grid-cols-1">
                <label className="block text-[11px] text-[#67716c]">
                  Vehicle Preference
                  <select
                    name="vehicle"
                    defaultValue=""
                    className="block w-full mt-[7px] border border-[#d8d5cc] bg-[#f8f7f2] px-[12px] py-[12px] font-['DM_Sans',sans-serif] text-[12px] text-[#10231e] outline-none"
                  >
                    <option value="" disabled>
                      Select vehicle
                    </option>
                    {vehicles.map((v) => (
                      <option key={v.id}>{v.name}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] text-[#67716c]">
                  Travel Date
                  <input
                    name="date"
                    type="date"
                    className="block w-full mt-[7px] border border-[#d8d5cc] bg-[#f8f7f2] px-[12px] py-[12px] font-['DM_Sans',sans-serif] text-[12px] text-[#10231e] outline-none"
                  />
                </label>
              </div>
              <label className="block text-[11px] text-[#67716c] my-[15px]">
                Trip Type
                <select
                  name="trip"
                  defaultValue=""
                  className="block w-full mt-[7px] border border-[#d8d5cc] bg-[#f8f7f2] px-[12px] py-[12px] font-['DM_Sans',sans-serif] text-[12px] text-[#10231e] outline-none"
                >
                  <option value="" disabled>
                    Select type
                  </option>
                  <option>Airport Transfer</option>
                  <option>Corporate Travel</option>
                  <option>Wedding Transport</option>
                  <option>Outstation Tour</option>
                  <option>Local Travel</option>
                </select>
              </label>
              <label className="block text-[11px] text-[#67716c] my-[15px]">
                Additional Details
                <textarea
                  name="details"
                  placeholder="Pickup/drop locations, vehicle preference, any special requirements…"
                  className="block w-full mt-[7px] border border-[#d8d5cc] bg-[#f8f7f2] px-[12px] py-[12px] font-['DM_Sans',sans-serif] text-[12px] text-[#10231e] outline-none min-h-[105px] resize-y"
                />
              </label>
              <button
                className="inline-flex items-center gap-[8px] no-underline font-semibold text-[12px] cursor-pointer border px-[18px] py-[14px] bg-[#c69a59] border-[#c69a59] text-[#10231e]"
                type="submit"
              >
                Submit via WhatsApp <Send size={15} />
              </button>
              <small className="block text-[#67716c] text-[10px] mt-[12px]">
                Opens WhatsApp with your details pre-filled for instant
                confirmation.
              </small>
            </form>
          </div>
        </Wrap>
      </main>

      {/* FAQ */}
      <section className="bg-[#f0eee8] py-[100px] max-md:py-[70px]">
        <Wrap>
          <div className="text-center mb-[0px]">
            <Eyebrow dark>FAQ</Eyebrow>
            <h2 className="m-0">
              Frequently Asked <em>Questions</em>
            </h2>
            <p className="max-w-[510px] mx-auto text-[#67716c] text-[14px] leading-[1.7] mt-[17px]">
              Everything you need to know about booking, traveling, and
              experiencing Savari Urbania.
            </p>
          </div>
          <div className="max-w-[850px] mx-auto mt-[40px] border-t border-[#d8d5cc]">
            {contactFaqs.map(([q, a], i) => (
              <article key={q} className="border-b border-[#d8d5cc]">
                <button
                  className="w-full py-[20px] border-0 bg-none text-[#10231e] font-['DM_Sans',sans-serif] font-medium text-[15px] flex justify-between text-left cursor-pointer"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                >
                  <span>{q}</span>
                  <ChevronDown
                    size={19}
                    className={`text-[#94703e] transition-transform shrink-0 ${openFaq === i ? "rotate-180" : ""}`}
                  />
                </button>
                {openFaq === i && (
                  <p className="text-[13px] text-[#67716c] leading-[1.75] mb-[20px] mr-[35px]">
                    {a}
                  </p>
                )}
              </article>
            ))}
          </div>
        </Wrap>
      </section>
    </>
  );
}
