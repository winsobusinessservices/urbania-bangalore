import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAdminList } from "../lib/useAdminList";

const vehicleTypes = ["LUXURY", "PREMIUM", "STANDARD", "ECONOMY"];

export function AdminVehicles() {
  const { items: vehicles, reload: refresh, error: loadError } = useAdminList("/api/admin/site/vehicles");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const [images, setImages] = useState([]);
  const [services, setServices] = useState([]);
  const [service, setService] = useState("");
  const fileRef = useRef(null);
  const [categories, setCategories] = useState([]);
  useEffect(() => {
    api.get("/api/admin/pricing/categories").then((r) => setCategories(r.data.data.categories || [])).catch(() => {});
  }, [vehicles]);

  const visible = useMemo(
    () =>
      vehicles.filter((vehicle) =>
        `${vehicle.name} ${vehicle.type} ${vehicle.description}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [query, vehicles],
  );

  const openEditor = (vehicle = {}) => {
    setEditing(vehicle);
    setImages(vehicle.images || []);
    setServices(vehicle.services || []);
    setService("");
  };

  const addImages = async (event) => {
    const files = Array.from(event.target.files || []);
    for (const file of files) {
      const formData = new FormData();
      formData.append("file", file);
      try {
        const res = await api.post("/api/admin/site/uploads", formData);
        if (res.data.success) {
          setImages((current) => [...current, res.data.data.url]);
        }
      } catch (err) {
        alert(
          "Failed to upload image: " +
            apiError(err),
        );
      }
    }
    event.target.value = "";
  };

  const save = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: form.get("name"),
      type: form.get("type"),
      seats: Number(form.get("seats")) || 0,
      phone: form.get("phone"),
      description: form.get("description"),
      badge: form.get("badge"),
      pricing_category_id: Number(form.get("pricing_category_id")) || null,
      images,
      services,
    };

    try {
      if (editing.id) {
        await api.put(`/api/admin/site/vehicles/${editing.id}`, payload);
      } else {
        await api.post("/api/admin/site/vehicles", payload);
      }
      await refresh();
      setEditing(null);
    } catch (err) {
      alert(
        "Failed to save vehicle: " +
          apiError(err),
      );
    }
  };

  const remove = async (id) => {
    if (window.confirm("Delete this vehicle?")) {
      try {
        await api.delete(`/api/admin/site/vehicles/${id}`);
        await refresh();
      } catch (err) {
        alert(
          "Failed to delete vehicle: " +
            apiError(err),
        );
      }
    }
  };

  return (
    <section>
      {loadError && (
        <p className="mb-[16px] bg-[#fdf0f0] text-[#b94c45] p-[12px] text-[13px]">
          {loadError}
        </p>
      )}
      <header className="flex justify-between items-end mb-[28px] max-md:flex-col max-md:items-start max-md:gap-[15px]">
        <div>
          <h1 className="text-[24px] mb-[5px]">Vehicle management</h1>
          <p className="m-0 text-[#67716c] text-[13px]">
            Manage the vehicles displayed on the website.
          </p>
        </div>
        <button
          className="bg-[#10231e] border border-[#10231e] text-white px-[18px] py-[14px] inline-flex items-center gap-[10px] text-[13px] font-medium cursor-pointer"
          onClick={() => openEditor()}
        >
          <Plus size={16} /> Add vehicle
        </button>
      </header>

      <label className="flex items-center gap-[7px] bg-white px-[14px] py-[11px] mb-[20px] max-w-[440px] text-[#67716c]">
        <Search size={16} />
        <input
          className="border-0 outline-none text-[13px] w-full bg-transparent"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or class, e.g. Urbania"
        />
      </label>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-[20px]">
        {visible.map((vehicle) => (
          <article key={vehicle.id} className="bg-white overflow-hidden">
            <div className="h-[180px] bg-[#e8e6de]">
              {vehicle.images?.[0] ? (
                <img
                  className="w-full h-full object-cover"
                  src={vehicle.images[0]}
                  alt={vehicle.name}
                />
              ) : (
                <div className="h-full grid place-items-center text-[13px] text-[#67716c]">
                  No image
                </div>
              )}
            </div>
            <div className="p-[18px]">
              <span className="text-[11px] text-[#9a7340] uppercase">
                {vehicle.badge || vehicle.type}
              </span>
              <h3 className="text-[15px] my-[6px]">{vehicle.name}</h3>
              <p className="text-[13px] text-[#67716c] leading-[1.6]">
                {vehicle.description}
              </p>
              <p className="text-[12px] text-[#67716c]">
                <b className="text-[#10231e]">{vehicle.seats}</b> seats
              </p>
              {vehicle.pricing_category ? (
                <p className="text-[12px] bg-[#edf2ee] text-[#10231e] px-[10px] py-[7px] mt-[8px] mb-0">
                  Pricing: <b>{vehicle.pricing_category.name}</b> · ₹{Number(vehicle.pricing_category.per_km_rate)}/km
                </p>
              ) : (
                <p className="text-[12px] bg-[#fdf1dc] text-[#6b4a0b] px-[10px] py-[7px] mt-[8px] mb-0">No pricing category yet. Customers get a quotation instead of a price. Edit the vehicle to choose one.</p>
              )}
              <div className="flex gap-[6px] flex-wrap my-[12px]">
                {vehicle.services?.map((item) => (
                  <span
                    key={item}
                    className="text-[10px] bg-[#f0ede6] px-[8px] py-[4px]"
                  >
                    {item}
                  </span>
                ))}
              </div>
              <div className="flex gap-[8px] border-t border-[#eee] pt-[12px]">
                <button
                  className="flex-1 border-0 bg-[#edf2ee] p-[9px] text-[12px] cursor-pointer"
                  onClick={() => openEditor(vehicle)}
                >
                  <Pencil className="inline mr-[4px]" size={13} />
                  Edit
                </button>
                <button
                  className="flex-1 border-0 bg-[#fdf0f0] text-[#b94c45] p-[9px] text-[12px] cursor-pointer"
                  onClick={() => remove(vehicle.id)}
                >
                  <Trash2 className="inline mr-[4px]" size={13} />
                  Delete
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {!visible.length && (
        <p className="text-center text-[#67716c] text-[13px] py-[50px]">
          No vehicles found.
        </p>
      )}

      {editing && (
        <div className="fixed inset-0 bg-[#0e241dcc] z-[20] grid place-items-center p-[18px] overflow-y-auto">
          <form
            className="relative bg-[#f8f6f0] w-[min(620px,100%)] p-[32px] max-h-[90vh] overflow-y-auto"
            onSubmit={save}
          >
            <button
              type="button"
              className="absolute right-[16px] top-[16px] border-0 bg-transparent cursor-pointer"
              onClick={() => setEditing(null)}
            >
              <X />
            </button>
            <p className="text-[11px] tracking-[1.5px] text-[#9a7340]">
              {editing.id ? "EDIT VEHICLE" : "NEW VEHICLE"}
            </p>
            <h2 className="text-[18px] mb-[22px]">
              {editing.id ? "Update vehicle" : "Add vehicle"}
            </h2>
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Vehicle photos
              <span className="block text-[11px] text-[#8a8f8b] mt-[2px]">The first photo is the cover image customers see first. Add 3–5 clear photos (outside, inside, seats).</span>
              <div className="flex gap-[8px] flex-wrap mt-[8px]">
                {images.map((image, index) => (
                  <div key={image} className="relative w-[90px] h-[65px]">
                    <img
                      className="w-full h-full object-cover"
                      src={image}
                      alt="Vehicle"
                    />
                    <button
                      type="button"
                      className="absolute top-0 right-0 bg-[#b94c45] text-white border-0 cursor-pointer"
                      onClick={() =>
                        setImages((items) =>
                          items.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="w-[90px] h-[65px] border border-dashed cursor-pointer"
                  onClick={() => fileRef.current?.click()}
                >
                  <ImagePlus className="mx-auto" size={18} />
                  Add
                </button>
              </div>
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={addImages}
            />
            <div className="grid grid-cols-2 gap-[14px] max-sm:grid-cols-1">
              <Field
                label="Vehicle name"
                name="name"
                value={editing.name}
                required
                placeholder="e.g. Force Urbania 12 Seater"
                hint="The name customers see on the website and in quotations."
              />
              <label className="block text-[12px] text-[#67716c]">
                Vehicle class
                <select
                  className="input"
                  name="type"
                  defaultValue={editing.type || "PREMIUM"}
                >
                  {vehicleTypes.map((type) => (
                    <option key={type} value={type}>
                      {type.charAt(0) + type.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
                <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">Used to group vehicles on the site: Luxury, Premium, Standard or Economy.</span>
              </label>
              <Field
                label="Passenger seats"
                name="seats"
                type="number"
                value={editing.seats}
                placeholder="e.g. 12"
                hint="Number of seats for passengers, not counting the driver. Customers only see vehicles that fit their group."
              />
              <Field
                label="Contact phone for this vehicle"
                name="phone"
                value={editing.phone || "+91 97403 71016"}
                placeholder="e.g. +91 97403 71016"
                hint="Shown on the vehicle page for calls and WhatsApp."
              />
            </div>
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Pricing category (required)
              <select className="input" name="pricing_category_id" required defaultValue={editing.pricing_category_id || ""}>
                <option value="" disabled>Choose a category…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} — ₹{Number(c.per_km_rate)}/km</option>
                ))}
              </select>
              <span className="block text-[11px] mt-[4px]">This decides the price per km for outstation, wedding and multi-day corporate trips. Change a category price once under Pricing and every vehicle in it follows.</span>
            </label>
            <Field
              label="Badge (small tag on the vehicle card)"
              name="badge"
              value={editing.badge}
              placeholder="e.g. Most booked, New, Luxury, Family favourite"
              hint="A short label shown above the vehicle name. Leave empty if you don’t want one."
            />
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Description
              <textarea
                className="input min-h-[80px]"
                name="description"
                defaultValue={editing.description}
                placeholder="e.g. Air-conditioned 12-seater with push-back seats, charging points and plenty of luggage space. Ideal for family trips and airport groups."
              />
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">Two or three short sentences about comfort, features and who it suits.</span>
            </label>
            <label className="block text-[12px] text-[#67716c]">
              Services offered with this vehicle
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">Type a service and press Add (for example “Airport Transfers”). Click a tag to remove it.</span>
            </label>
            <div className="flex gap-[6px] flex-wrap my-[8px]">
              {services.map((item, index) => (
                <button
                  key={item}
                  type="button"
                  className="border-0 bg-[#17352d] text-white px-[8px] py-[4px] text-[11px] cursor-pointer"
                  onClick={() =>
                    setServices((items) =>
                      items.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                >
                  {item} ×
                </button>
              ))}
            </div>
            <div className="flex gap-[8px]">
              <input
                className="input flex-1"
                value={service}
                onChange={(event) => setService(event.target.value)}
                placeholder="e.g. Airport Transfers, Outstation Tours, Wedding Transport"
              />
              <button
                type="button"
                className="bg-[#17352d] text-white border-0 px-[12px] text-[12px]"
                onClick={() => {
                  const next = service.trim();
                  if (next && !services.includes(next))
                    setServices((items) => [...items, next]);
                  setService("");
                }}
              >
                Add
              </button>
            </div>
            <button className="mt-[22px] w-full bg-[#10231e] border-0 text-white p-[13px] text-[13px] cursor-pointer">
              Save vehicle
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

function Field({ label, name, type = "text", value, required = false, placeholder, hint }) {
  return (
    <label className="block text-[12px] text-[#67716c] mb-[14px]">
      {label}
      <input
        className="input"
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        placeholder={placeholder}
        min={type === "number" ? 0 : undefined}
      />
      {hint && <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">{hint}</span>}
    </label>
  );
}
