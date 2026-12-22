import { useLocation } from "react-router-dom";
import { useSeo } from "../lib/seo";

const PAGES = {
  "/": {
    title: "Tempo Traveller, Force Urbania & Innova Rental in Bangalore",
    description: "Rent a Force Urbania, Tempo Traveller or Innova Crysta with a verified driver in Bangalore. Airport transfers, outstation tours, local rental, corporate and wedding travel. Get a quotation online.",
  },
  "/fleet": {
    title: "Our Fleet: Urbania, Tempo Traveller & Innova on Rent",
    description: "See our vehicles from 7 to 16 seats: Force Urbania, Tempo Traveller and Innova Crysta. Compare seats, luggage space and features, then check your estimated price.",
  },
  "/services": {
    title: "Airport Transfers, Outstation, Corporate & Wedding Travel",
    description: "Airport pickups and drops, outstation tours, local rental packages, corporate travel and wedding transport in Bangalore. Choose a service and get a quotation.",
  },
  "/places": {
    title: "Outstation Trips from Bangalore: Coorg, Ooty, Mysore & More",
    description: "Plan an outstation trip from Bangalore to Coorg, Ooty, Mysore, Wayanad, Hampi and other South India destinations with a comfortable vehicle and experienced driver.",
  },
  "/contact": {
    title: "Contact Us",
    description: "Call or WhatsApp Urbania Bangalore to plan your trip, ask about vehicles or get a quotation for airport, outstation, corporate or wedding travel.",
  },
  "/book": {
    title: "Get a Quotation: Estimate Your Trip Price",
    description: "Tell us your trip, see an estimated price for each vehicle and send a quotation request in minutes. Airport, outstation, local rental, corporate and wedding.",
  },
};
PAGES["/estimate"] = { ...PAGES["/book"], path: "/book" };

const PRIVATE = ["/admin", "/login", "/quote"];

/** Page title, description and search settings for every page that has fixed text. Vehicle pages set their own. */
export function RouteSeo() {
  const { pathname } = useLocation();
  const clean = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  const isPrivate = PRIVATE.some((p) => clean === p || clean.startsWith(p + "/"));
  const known = PAGES[clean];
  const isVehicle = clean.startsWith("/fleet/");
  useSeo(
    isVehicle
      ? { title: undefined, description: undefined, path: clean, skip: true }
      : isPrivate
        ? { title: "Private page", description: "", path: clean, noindex: true }
        : known
          ? { title: known.title, description: known.description, path: known.path || clean }
          : { title: "Page not found", description: "", path: clean, noindex: true },
  );
  return null;
}
