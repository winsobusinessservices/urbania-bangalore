import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useSiteData } from "../context/SiteDataContext";

const initialRides = [
  {
    id: "VAN-274619",
    guest: "Ananya Shah",
    route: "Bangalore → Coorg",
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
    route: "Bangalore → Mysore",
    vehicle: "Urbania Executive",
    date: "25 Jul 2026",
    status: "Pending",
  },
  {
    id: "VAN-274596",
    guest: "Aarav Mehta",
    route: "Bangalore → Ooty",
    vehicle: "Urbania Grande",
    date: "27 Jul 2026",
    status: "Completed",
  },
];
const statuses = ["Pending", "Confirmed", "Ongoing", "Completed", "Cancelled"];

export function AdminRides() {
  const { rides, setRides, vehicles } = useSiteData();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const visible = useMemo(
    () =>
      rides.filter((r) =>
        (r.guest + r.id + r.route).toLowerCase().includes(query.toLowerCase()),
      ),
    [rides, query],
  );
  const save = (event) => {
    event.preventDefault();
    const d = new FormData(event.currentTarget);
    const next = {
      id: editing?.id || "VAN-" + Math.floor(100000 + Math.random() * 899999),
      guest: d.get("guest"),
      route: d.get("route"),
      vehicle: d.get("vehicle"),
      date: d.get("date"),
      status: d.get("status"),
    };
    setRides((old) =>
      editing
        ? old.map((r) => (r.id === editing.id ? next : r))
        : [next, ...old],
    );
    setEditing(null);
  };
  const remove = (id) => {
    if (window.confirm("Delete this ride? This cannot be undone."))
      setRides((old) => old.filter((r) => r.id !== id));
  };
  return (
    <section className="p-0">
      <div className="flex justify-between items-end mb-[30px] max-md:flex-col max-md:items-start max-md:gap-[15px]">
        <div>
          <h1 className="text-[24px] mb-[5px]">Ride management</h1>
          <p className="m-0 text-[#67716c] text-[13px]">
            Create rides, adjust their status, and keep every journey on track.
          </p>
        </div>
        <button
          className="bg-[#10231e] border border-[#10231e] text-white px-[18px] py-[14px] inline-flex items-center gap-[10px] text-[13px] font-['DM_Sans',sans-serif] font-medium cursor-pointer max-md:whitespace-nowrap"
          onClick={() => setEditing({})}
        >
          <Plus size={16} /> Add ride
        </button>
      </div>
      <div className="flex gap-[12px] mb-[28px] -mt-[10px] max-sm:flex-col">
        <span className="bg-white px-[18px] py-[12px] text-[12px] text-[#67716c]">
          <b className="text-[#17352d] font-semibold text-[20px] mr-[6px]">
            {rides.length}
          </b>{" "}
          total rides
        </span>
        <span className="bg-white px-[18px] py-[12px] text-[12px] text-[#67716c]">
          <b className="text-[#17352d] font-semibold text-[20px] mr-[6px]">
            {rides.filter((r) => r.status === "Ongoing").length}
          </b>{" "}
          on the road
        </span>
        <span className="bg-white px-[18px] py-[12px] text-[12px] text-[#67716c]">
          <b className="text-[#17352d] font-semibold text-[20px] mr-[6px]">
            {rides.filter((r) => r.status === "Pending").length}
          </b>{" "}
          awaiting confirmation
        </span>
      </div>
      <div className="bg-white p-[23px] overflow-auto max-md:p-[16px]">
        <div className="flex justify-between mb-[22px]">
          <label className="flex items-center border border-[#d8d5cc] p-[7px] gap-[5px]">
            <Search size={16} />
            <input
              className="border-0 outline-none font-['DM_Sans',sans-serif] text-[12px]"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by guest or route, e.g. Rohan"
            />
          </label>
          <button
            className="border border-[#d8d5cc] bg-white font-['DM_Sans',sans-serif] text-[12px] px-[14px] py-[7px]"
            onClick={() => setQuery("")}
          >
            Clear filters
          </button>
        </div>
        <table className="w-full border-collapse text-left max-md:min-w-[600px]">
          <thead>
            <tr>
              <th className="font-['DM_Mono',monospace] text-[10px] tracking-[1px] text-[#919991] py-[15px] border-b border-[#d8d5cc]">
                RIDE
              </th>
              <th className="font-['DM_Mono',monospace] text-[10px] tracking-[1px] text-[#919991] py-[15px] border-b border-[#d8d5cc]">
                GUEST / ROUTE
              </th>
              <th className="font-['DM_Mono',monospace] text-[10px] tracking-[1px] text-[#919991] py-[15px] border-b border-[#d8d5cc]">
                VEHICLE
              </th>
              <th className="font-['DM_Mono',monospace] text-[10px] tracking-[1px] text-[#919991] py-[15px] border-b border-[#d8d5cc]">
                DATE
              </th>
              <th className="font-['DM_Mono',monospace] text-[10px] tracking-[1px] text-[#919991] py-[15px] border-b border-[#d8d5cc]">
                STATUS
              </th>
              <th className="font-['DM_Mono',monospace] text-[10px] tracking-[1px] text-[#919991] py-[15px] border-b border-[#d8d5cc]">
                ACTIONS
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((ride) => (
              <tr key={ride.id}>
                <td className="text-[12px] py-[16px] border-b border-[#eee]">
                  <b>#{ride.id}</b>
                </td>
                <td className="text-[12px] py-[16px] border-b border-[#eee]">
                  <b>{ride.guest}</b>
                  <small className="block text-[11px] text-[#67716c] mt-[3px]">
                    {ride.route}
                  </small>
                </td>
                <td className="text-[12px] py-[16px] border-b border-[#eee]">
                  {ride.vehicle}
                </td>
                <td className="text-[12px] py-[16px] border-b border-[#eee]">
                  {ride.date}
                </td>
                <td className="text-[12px] py-[16px] border-b border-[#eee]">
                  <select
                    className={`font-['DM_Sans',sans-serif] text-[11px] border-0 rounded-[14px] px-[8px] py-[6px] ${ride.status === "Pending" ? "bg-[#f5ead6] text-[#9c6b25]" : ride.status === "Cancelled" ? "bg-[#f3dddd] text-[#9e3f3f]" : "bg-[#e4f1e8] text-[#318154]"}`}
                    value={ride.status}
                    onChange={(e) =>
                      setRides((old) =>
                        old.map((r) =>
                          r.id === ride.id
                            ? { ...r, status: e.target.value }
                            : r,
                        ),
                      )
                    }
                  >
                    {statuses.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </td>
                <td className="text-[12px] py-[16px] border-b border-[#eee]">
                  <div className="flex gap-[8px]">
                    <button
                      className="bg-none border-0 text-[#58645e] cursor-pointer last:text-[#b94c45]"
                      title="Edit ride"
                      onClick={() => setEditing(ride)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      className="bg-none border-0 text-[#58645e] cursor-pointer last:text-[#b94c45]"
                      title="Delete ride"
                      onClick={() => remove(ride.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && (
          <div className="text-center py-[40px] text-[#67716c] text-[13px]">
            No rides match this search.
          </div>
        )}
      </div>
      {editing && (
        <div className="fixed inset-0 bg-[#0e241dcc] z-[10] flex overflow-y-auto p-[12px] sm:p-[18px]">
          <form
            className="relative m-auto bg-[#f8f6f0] w-[min(500px,100%)] p-[34px] max-sm:p-[20px]"
            onSubmit={save}
          >
            <button
              type="button"
              className="absolute right-[18px] top-[18px] border-0 bg-none text-[#17352d] cursor-pointer"
              onClick={() => setEditing(null)}
            >
              <X />
            </button>
            <div className="font-['DM_Mono',monospace] font-medium text-[11px] tracking-[1.8px] text-[#9a7340] mb-[19px]">
              {editing.id ? "EDIT RIDE" : "NEW RIDE"}
            </div>
            <h2 className="text-[22px] mb-[22px]">
              {editing.id ? "Update journey" : "Create a ride"}
            </h2>
            <label className="text-[12px] text-[#67716c] block mb-[14px]">
              Guest name
              <input
                className="block w-full border-0 border-b border-[#d8d5cc] bg-transparent py-[9px] mt-[5px] outline-none font-['DM_Sans',sans-serif] text-[13px]"
                name="guest"
                required
                defaultValue={editing.guest}
                placeholder="e.g. Rohan Mehta"
              />
            </label>
            <label className="text-[12px] text-[#67716c] block mb-[14px]">
              Journey / route
              <input
                className="block w-full border-0 border-b border-[#d8d5cc] bg-transparent py-[9px] mt-[5px] outline-none font-['DM_Sans',sans-serif] text-[13px]"
                name="route"
                required
                defaultValue={editing.route}
                placeholder="e.g. Bangalore Airport → Coorg"
              />
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">Where the trip starts and ends.</span>
            </label>
            <label className="text-[12px] text-[#67716c] block mb-[14px]">
              Vehicle
              <select
                className="block w-full border-0 border-b border-[#d8d5cc] bg-transparent py-[9px] mt-[5px] outline-none font-['DM_Sans',sans-serif] text-[13px]"
                name="vehicle"
                defaultValue={editing.vehicle || "Urbania Executive"}
              >
                {vehicles.map((vehicle) => (
                  <option key={vehicle.id}>{vehicle.name}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-[15px] max-sm:grid-cols-1">
              <label className="text-[12px] text-[#67716c] block mb-[14px]">
                Travel date
                <input
                  className="block w-full border-0 border-b border-[#d8d5cc] bg-transparent py-[9px] mt-[5px] outline-none font-['DM_Sans',sans-serif] text-[13px]"
                  name="date"
                  required
                  defaultValue={editing.date}
                  placeholder="e.g. 24 Jul 2026"
                />
              </label>
              <label className="text-[12px] text-[#67716c] block mb-[14px]">
                Status
                <select
                  className="block w-full border-0 border-b border-[#d8d5cc] bg-transparent py-[9px] mt-[5px] outline-none font-['DM_Sans',sans-serif] text-[13px]"
                  name="status"
                  defaultValue={editing.status || "Pending"}
                >
                  {statuses.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </div>
            <button className="bg-[#10231e] border border-[#10231e] text-white px-[18px] py-[14px] inline-flex items-center gap-[10px] text-[13px] font-['DM_Sans',sans-serif] font-medium cursor-pointer max-md:whitespace-nowrap">
              {editing.id ? "Save changes" : "Create ride"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
