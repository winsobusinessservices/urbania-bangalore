import {
  BadgeCheck,
  Building2,
  Clock3,
  Heart,
  Plane,
  Send,
  ShieldCheck,
  Route as RouteIcon,
} from "lucide-react";

export const phoneNumber = "+919740371016";

export const reviews = [
  [
    "AS",
    "Ananya Shah",
    "Weekend escape to Coorg",
    "They didn’t just get us to Coorg. They gave our family the rare luxury of actually enjoying the way there.",
  ],
  [
    "RK",
    "Rahul Khanna",
    "Corporate travel",
    "Impeccable service, a superbly maintained vehicle and wonderfully attentive chauffeur.",
  ],
  [
    "PM",
    "Priya Menon",
    "Wedding celebration",
    "Every guest spoke about how comfortable and seamless the travel experience was.",
  ],
];

export const features = [
  [
    ShieldCheck,
    "Professional Pilots",
    "Background-verified chauffeurs in formal uniform — polite, punctual, road-smart. Your safety is our priority.",
  ],
  [
    BadgeCheck,
    "Immaculate Vehicles",
    "Deep-cleaned before every trip. Captain seats, working AC, USB chargers — nothing overlooked.",
  ],
  [
    Clock3,
    "Always On Time",
    "We arrive 10 minutes before your scheduled pickup — because your time is the ultimate luxury.",
  ],
  [
    Send,
    "Fast Confirmation",
    "From enquiry to confirmed booking within 15 minutes. No back-and-forth delays.",
  ],
];

export const savariServices = [
  [
    Plane,
    "Airport Transfers",
    "Seamless KIA pickups & drops — real-time flight tracking, zero wait time.",
  ],
  [
    Building2,
    "Corporate Travel",
    "GST invoicing, dedicated manager, verified pilots for executive delegations.",
  ],
  [
    Heart,
    "Wedding Transport",
    "Elegant transport for bridal parties — decorated on request.",
  ],
  [
    RouteIcon,
    "Outstation Tours",
    "Coorg, Ooty, Mysore, Wayanad & beyond — highway experts.",
  ],
];

export const initialServices = savariServices.map(
  ([, title, description], index) => ({
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    title,
    description,
    icon: ["Plane", "Building2", "Heart", "Route"][index],
  }),
);

export const contactFaqs = [
  [
    "Do you provide vehicles with drivers only?",
    "Yes, we exclusively provide chauffeur-driven vehicles. All our pilots are professionally trained and background-verified to ensure safety and service standards.",
  ],
  [
    "Are GST invoices provided for corporate bookings?",
    "Absolutely. We provide proper GST-compliant invoices for all bookings. Corporate clients can also set up monthly credit accounts subject to approval.",
  ],
  [
    "How far in advance should I book?",
    "We recommend booking at least 48 hours in advance for regular trips and 1–2 weeks ahead for weddings or peak travel seasons.",
  ],
  [
    "Do you cover routes outside Bangalore?",
    "Yes — we cover all of Karnataka plus popular routes to Tamil Nadu, Kerala, Goa, and Andhra Pradesh.",
  ],
  [
    "What is the cancellation policy?",
    "Cancellations 48+ hours before the trip: full refund. Within 24–48 hours: 20% fee. Same-day cancellations: 50% fee. No-shows: 100% charged.",
  ],
  [
    "Are your drivers experienced?",
    "Every pilot undergoes background verification, holds a valid commercial license, has a minimum of 5 years of highway experience, and is trained in defensive driving and soft skills.",
  ],
  [
    "Are the vehicles air-conditioned?",
    "Yes, 100% of our fleet is fully air-conditioned with individual or roof-mounted vents for optimal cooling even in peak summer.",
  ],
];

export const initialVehicles = [
  {
    id: "VEH-001",
    name: "Tempo Traveller 9 Seater",
    type: "Luxury",
    seats: 9,
    phone: "+91 97403 71016",
    description: "Captain seats, panoramic windows, whisper-quiet cabin.",
    images: [
      "/9-seater-tt/1.jpeg",
      "/9-seater-tt/2.jpeg",
      "/9-seater-tt/3.jpeg",
      "/9-seater-tt/4.jpeg",
      "/9-seater-tt/5.jpeg",
      "/9-seater-tt/6.jpeg",
    ],
    services: ["Airport Transfer", "Corporate Travel", "Wedding Transport"],
    badge: "Most Popular",
  },
  {
    id: "VEH-002",
    name: "Force Urbania 10 Seater",
    type: "Premium",
    seats: 10,
    phone: "+91 97403 71016",
    description: "Custom interiors, glowing LED ambience, hotel-class comfort.",
    images: [
      "/10-seater-ub/1.jpeg",
      "/10-seater-ub/2.jpeg",
      "/10-seater-ub/3.jpeg",
      "/10-seater-ub/4.jpeg",
      "/10-seater-ub/5.jpeg",
      "/10-seater-ub/6.jpeg",
    ],
    services: ["Corporate Travel", "Outstation Tours", "Family Tours"],
    badge: "Business Class",
  },
  {
    id: "VEH-003",
    name: "Tempo Traveller 12 Seater",
    type: "Standard",
    seats: 12,
    phone: "+91 97403 71016",
    description: "Spacious captain seats, full AC, generous legroom.",
    images: [
      "/12-seater-tt/1.jpeg",
      "/12-seater-tt/2.jpeg",
      "/12-seater-tt/3.jpeg",
    ],
    services: ["Family Tours", "Pilgrimage", "Local Rental"],
    badge: "Family Favourite",
  },
  {
    id: "VEH-004",
    name: "Force Urbania 12 Seater",
    type: "Standard",
    seats: 12,
    phone: "+91 97403 71016",
    description:
      "Dark-edition Urbania — bold executive presence, tan leather seats.",
    images: [
      "/12-seater-ub/2.jpeg",
      "/12-seater-ub/3.jpeg",
      "/12-seater-ub/4.jpeg",
    ],
    services: ["Event Transportation", "Corporate Travel", "Wedding Transport"],
    badge: "Grand Group",
  },
  {
    id: "VEH-002",
    name: "Force Urbania 16 Seater",
    type: "Premium",
    seats: 16,
    phone: "+91 97403 71016",
    description: "Custom interiors, glowing LED ambience, hotel-class comfort.",
    images: [
      "/16-seater-ub/1.jpeg",
      "/16-seater-ub/2.jpeg",
      "/16-seater-ub/3.jpeg",
      "/16-seater-ub/4.jpeg",
    ],
    services: ["Corporate Travel", "Outstation Tours", "Family Tours"],
    badge: "Business Class",
  },
];

export const initialPlaces = [
  {
    id: "PLC-001",
    name: "Mysore",
    distance: "149 km · 3 hr 15 min",
    image:
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=800&q=85",
    description:
      "The heritage city of palaces, Chamundi Hills and the enchanting Brindavan Gardens — a quintessential Karnataka weekend.",
    highlights: ["Palace", "Chamundi Hills", "Brindavan Gardens"],
    status: "Active",
  },
  {
    id: "PLC-002",
    name: "Coorg",
    distance: "265 km · 6 hr 30 min",
    image:
      "https://images.unsplash.com/photo-1593693397690-362cb9666fc2?auto=format&fit=crop&w=800&q=85",
    description:
      "Misty coffee estates, cascading Abbey Falls and an elephant camp at Dubare — Coorg is nature at its most generous.",
    highlights: ["Abbey Falls", "Dubare", "Coffee Estates"],
    status: "Active",
  },
  {
    id: "PLC-003",
    name: "Ooty",
    distance: "274 km · 7 hr",
    image:
      "https://images.unsplash.com/photo-1586613849339-32cbed76f83d?auto=format&fit=crop&w=800&q=85",
    description:
      "The Queen of Hill Stations — lush botanical gardens, panoramic views from Doddabetta and a nostalgic toy train ride.",
    highlights: ["Botanical Garden", "Doddabetta", "Toy Train"],
    status: "Active",
  },
  {
    id: "PLC-004",
    name: "Chikmagalur",
    distance: "245 km · 5 hr 45 min",
    image:
      "https://images.unsplash.com/photo-1597074866923-dc0589150358?auto=format&fit=crop&w=800&q=85",
    description:
      "Scale Mullayanagiri, walk the coffee trails and feel the spray of Hebbe Falls — adventure and serenity in one.",
    highlights: ["Mullayanagiri", "Coffee Trails", "Hebbe Falls"],
    status: "Active",
  },
  {
    id: "PLC-005",
    name: "Wayanad",
    distance: "280 km · 6 hr 45 min",
    image:
      "https://images.unsplash.com/photo-1595815771614-ade9d652a65d?auto=format&fit=crop&w=800&q=85",
    description:
      "Ancient Edakkal Caves, the serene Banasura Dam and rich wildlife sanctuaries — Wayanad is Kerala's green jewel.",
    highlights: ["Edakkal Caves", "Banasura Dam", "Wildlife"],
    status: "Active",
  },
];

export const initialRides = [
  {
    id: "VAN-274619",
    guest: "Ananya Shah",
    route: "Bangalore to Coorg",
    vehicle: "Urbania Grande",
    date: "24 Jul 2026",
    status: "Confirmed",
  },
  {
    id: "VAN-274612",
    guest: "Pranav Nair",
    route: "Airport transfer",
    vehicle: "Urbania Elite",
    date: "22 Jul 2026",
    status: "Ongoing",
  },
  {
    id: "VAN-274603",
    guest: "Rhea Kapoor",
    route: "Bangalore to Mysore",
    vehicle: "Urbania Executive",
    date: "25 Jul 2026",
    status: "Pending",
  },
];
