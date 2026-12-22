// Plain-English names for the booking steps, shared by the Overview and Bookings screens.
export const STATUS_INFO = {
  new: { label: "New Request", color: "bg-[#e8f0fe] text-[#2a56b8]", next: "A customer is asking for a price. Start by checking the vehicle is free." },
  pending_confirmation: { label: "Checking Availability", color: "bg-[#fdf1dc] text-[#9a6a14]", next: "Check the vehicle is free, then send the price to the customer." },
  quote_sent: { label: "Price Sent", color: "bg-[#efe7fb] text-[#6a3fb0]", next: "Waiting for the customer to accept the price." },
  confirmed: { label: "Confirmed", color: "bg-[#e1f3e8] text-[#23704a]", next: "The trip is booked. Mark it completed after the journey." },
  rejected: { label: "Rejected", color: "bg-[#fbe6e4] text-[#b0382f]", next: "This request was rejected." },
  cancelled: { label: "Cancelled", color: "bg-[#eee] text-[#555]", next: "This booking was cancelled." },
  completed: { label: "Trip Completed", color: "bg-[#d9eef0] text-[#1d6b73]", next: "This trip is finished." },
};
export const SERVICE_LABELS = {
  airport: "Airport Transfer",
  corporate: "Corporate Travel",
  wedding: "Wedding Transport",
  outstation: "Outstation Tour",
  local: "Local Rental",
  package: "Tour Package",
  custom_tour: "Custom Tour",
};

/** Cards only open the booking. The guided steps (check vehicle, set price, send, confirm) are on the booking page. */
export const nextActionLabel = () => "View details";
export const waitingNote = (b) => (b.status === "quote_sent" ? (b.customer_accepted_at ? "Customer accepted the price" : "Waiting for customer") : "");

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
export const fdate = (d) => (d ? new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fdt = (d) => (d ? new Date(String(d).replace(" ", "T")).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
export const mins = (m) => (m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`);
export const short = (s) => (s ? String(s).split(",")[0] : "");
