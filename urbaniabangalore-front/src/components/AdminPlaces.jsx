import { useMemo, useRef, useState } from "react";
import { ImagePlus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAdminList } from "../lib/useAdminList";

const statuses = ["ACTIVE", "INACTIVE"];

export function AdminPlaces() {
  const { items: places, reload: refresh, error: loadError } = useAdminList("/api/admin/site/places");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const [image, setImage] = useState("");
  const [highlights, setHighlights] = useState([]);
  const [highlight, setHighlight] = useState("");
  const fileRef = useRef(null);

  const visible = useMemo(
    () =>
      places.filter((place) =>
        `${place.name} ${place.description} ${(place.highlights || []).join(" ")}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [places, query],
  );

  const openEditor = (place = {}) => {
    setEditing(place);
    setImage(place.image || "");
    setHighlights(place.highlights || []);
    setHighlight("");
  };

  const readImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await api.post("/api/admin/site/uploads", formData);
      if (res.data.success) {
        setImage(res.data.data.url);
      }
    } catch (err) {
      alert("Failed to upload image: " + apiError(err));
    }
    event.target.value = "";
  };

  const save = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      name: form.get("name"),
      distance: form.get("distance"),
      description: form.get("description"),
      status: form.get("status"),
      image,
      highlights,
    };

    try {
      if (editing.id) {
        await api.put(`/api/admin/site/places/${editing.id}`, payload);
      } else {
        await api.post("/api/admin/site/places", payload);
      }
      await refresh();
      setEditing(null);
    } catch (err) {
      alert("Failed to save destination: " + apiError(err));
    }
  };

  const remove = async (id) => {
    if (window.confirm("Delete this destination?")) {
      try {
        await api.delete(`/api/admin/site/places/${id}`);
        await refresh();
      } catch (err) {
        alert("Failed to delete destination: " + apiError(err));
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
          <h1 className="text-[24px] mb-[5px]">Destinations</h1>
          <p className="m-0 text-[#67716c] text-[13px]">
            Manage the destinations shown across the website.
          </p>
        </div>
        <button
          className="bg-[#10231e] border border-[#10231e] text-white px-[18px] py-[14px] inline-flex items-center gap-[10px] text-[13px] font-medium cursor-pointer"
          onClick={() => openEditor()}
        >
          <Plus size={16} /> Add destination
        </button>
      </header>
      <label className="flex items-center gap-[7px] bg-white px-[14px] py-[11px] mb-[20px] max-w-[440px] text-[#67716c]">
        <Search size={16} />
        <input
          className="border-0 outline-none text-[13px] w-full bg-transparent"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search destinations, e.g. Coorg"
        />
      </label>
      <div className="grid lg:grid-cols-3 gap-[20px]">
        {visible.map((place) => (
          <article key={place.id} className="bg-white overflow-hidden">
            <div className="h-[180px] bg-[#e8e6de]">
              {place.image ? (
                <img
                  className="w-full h-full object-cover"
                  src={place.image}
                  alt={place.name}
                />
              ) : (
                <div className="h-full grid place-items-center text-[13px] text-[#67716c]">
                  No image
                </div>
              )}
            </div>
            <div className="p-[18px]">
              <span className="text-[11px] text-[#4a7a62] uppercase">
                {place.status}
              </span>
              <h3 className="text-[15px] my-[6px]">{place.name}</h3>
              <p className="text-[12px] text-[#67716c]">{place.distance}</p>
              <p className="text-[13px] text-[#67716c] leading-[1.6]">
                {place.description}
              </p>
              <div className="flex gap-[6px] flex-wrap my-[12px]">
                {place.highlights?.map((item) => (
                  <span
                    key={item}
                    className="text-[10px] bg-[#e8f0ec] px-[8px] py-[4px]"
                  >
                    {item}
                  </span>
                ))}
              </div>
              <div className="flex gap-[8px] border-t border-[#eee] pt-[12px]">
                <button
                  className="flex-1 border-0 bg-[#edf2ee] p-[9px] text-[12px] cursor-pointer"
                  onClick={() => openEditor(place)}
                >
                  <Pencil className="inline mr-[4px]" size={13} />
                  Edit
                </button>
                <button
                  className="flex-1 border-0 bg-[#fdf0f0] text-[#b94c45] p-[9px] text-[12px] cursor-pointer"
                  onClick={() => remove(place.id)}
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
          No destinations found.
        </p>
      )}
      {editing && (
        <div className="fixed inset-0 bg-[#0e241dcc] z-[20] grid place-items-center p-[18px] overflow-y-auto">
          <form
            className="relative bg-[#f8f6f0] w-[min(580px,100%)] p-[32px] max-h-[90vh] overflow-y-auto"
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
              {editing.id ? "EDIT DESTINATION" : "NEW DESTINATION"}
            </p>
            <h2 className="text-[18px] mb-[22px]">
              {editing.id ? "Update destination" : "Add destination"}
            </h2>
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Cover image
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">The photo shown on the destination card. Use a wide, bright photo of the place.</span>
              <div className="mt-[8px] w-full h-[140px] bg-[#e8e6de] overflow-hidden grid place-items-center">
                {image ? (
                  <img
                    className="w-full h-full object-cover"
                    src={image}
                    alt="Preview"
                  />
                ) : (
                  <button
                    className="border border-dashed px-[14px] py-[10px] text-[12px] cursor-pointer"
                    type="button"
                    onClick={() => fileRef.current?.click()}
                  >
                    <ImagePlus className="inline mr-[5px]" size={15} />
                    Upload image
                  </button>
                )}
              </div>
            </label>
            {image && (
              <button
                type="button"
                className="text-[12px] border-0 bg-transparent text-[#b94c45] cursor-pointer"
                onClick={() => setImage("")}
              >
                Remove image
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={readImage}
            />
            <Field
              label="Destination name"
              name="name"
              value={editing.name}
              required
              placeholder="e.g. Coorg"
              hint="The place customers can pick when planning a trip."
            />
            <Field
              label="Distance and duration from Bangalore"
              name="distance"
              value={editing.distance}
              placeholder="e.g. 250 km · about 5 hours"
              maxLength={60}
              hint="Shown on the destination card as a quick guide. Prices are always worked out from the real road distance."
            />
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Description
              <textarea
                className="input min-h-[80px]"
                name="description"
                maxLength={500}
                defaultValue={editing.description}
                placeholder="e.g. Misty hills, coffee estates and waterfalls — a favourite weekend getaway from Bangalore."
              />
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">Two or three sentences that make customers want to visit (up to 500 characters).</span>
            </label>
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Show on website?
              <select
                className="input"
                name="status"
                defaultValue={editing.status || "ACTIVE"}
              >
                {statuses.map((status) => (
                  <option key={status} value={status}>{status === "ACTIVE" ? "Active — visible to customers" : "Inactive — hidden from customers"}</option>
                ))}
              </select>
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">Set to Inactive to hide the destination without deleting it.</span>
            </label>
            <label className="block text-[12px] text-[#67716c]">
              Highlights (things to see and do)
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">Type one place or activity and press Add. Click a tag to remove it.</span>
            </label>
            <div className="flex gap-[6px] flex-wrap my-[8px]">
              {highlights.map((item, index) => (
                <button
                  key={item}
                  type="button"
                  className="border-0 bg-[#17352d] text-white px-[8px] py-[4px] text-[11px] cursor-pointer"
                  onClick={() =>
                    setHighlights((items) =>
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
                value={highlight}
                onChange={(event) => setHighlight(event.target.value)}
                placeholder="e.g. Abbey Falls, Raja’s Seat, coffee estate walk"
              />
              <button
                type="button"
                className="bg-[#17352d] text-white border-0 px-[12px] text-[12px]"
                onClick={() => {
                  const next = highlight.trim();
                  if (next && !highlights.includes(next))
                    setHighlights((items) => [...items, next]);
                  setHighlight("");
                }}
              >
                Add
              </button>
            </div>
            <button className="mt-[22px] w-full bg-[#10231e] border-0 text-white p-[13px] text-[13px] cursor-pointer">
              Save destination
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

function Field({ label, name, value, required = false, placeholder, hint, maxLength }) {
  return (
    <label className="block text-[12px] text-[#67716c] mb-[14px]">
      {label}
      <input
        className="input"
        name={name}
        defaultValue={value}
        required={required}
        placeholder={placeholder}
        maxLength={maxLength}
      />
      {hint && <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">{hint}</span>}
    </label>
  );
}
