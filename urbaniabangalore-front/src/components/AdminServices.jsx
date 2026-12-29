import { useMemo, useState } from "react";
import {
  Building2,
  Heart,
  Pencil,
  Plane,
  Plus,
  Route,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { api, apiError } from "../lib/api";
import { useAdminList } from "../lib/useAdminList";

const icons = { Plane, Building2, Heart, Route };
const iconOptions = Object.keys(icons);

export default function AdminServices() {
  const { items: services, reload: refresh, error: loadError } = useAdminList("/api/admin/site/services");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);

  const visible = useMemo(
    () =>
      services.filter((service) =>
        `${service.title} ${service.description}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [query, services],
  );

  const save = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      title: form.get("title"),
      description: form.get("description"),
      icon: form.get("icon"),
    };

    try {
      if (editing.id) {
        await api.put(`/api/admin/site/services/${editing.id}`, payload);
      } else {
        await api.post("/api/admin/site/services", payload);
      }
      await refresh();
      setEditing(null);
    } catch (err) {
      alert("Failed to save service: " + apiError(err));
    }
  };

  const remove = async (id) => {
    if (window.confirm("Delete this service?")) {
      try {
        await api.delete(`/api/admin/site/services/${id}`);
        await refresh();
      } catch (err) {
        alert("Failed to delete service: " + apiError(err));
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
          <h1 className="text-[24px] mb-[5px]">Services</h1>
          <p className="m-0 text-[#67716c] text-[13px]">
            Manage the services promoted on the public website.
          </p>
        </div>
        <button
          className="bg-[#10231e] border border-[#10231e] text-white px-[18px] py-[14px] inline-flex items-center gap-[10px] text-[13px] font-medium cursor-pointer"
          onClick={() => setEditing({})}
        >
          <Plus size={16} /> Add service
        </button>
      </header>
      <label className="flex items-center gap-[7px] bg-white px-[14px] py-[11px] mb-[20px] max-w-[440px] text-[#67716c]">
        <Search size={16} />
        <input
          className="border-0 outline-none text-[13px] w-full bg-transparent"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search services, e.g. Airport"
        />
      </label>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-[18px]">
        {visible.map((service) => {
          const Icon = icons[service.icon] || Route;
          return (
            <article key={service.id} className="bg-white p-[22px]">
              <div className="flex items-center gap-2">
                <Icon className="text-[#b48648] shrink-0" size={24} />
                <h3 className="text-[15px] mt-[18px] mb-[8px]">
                  {service.title}
                </h3>
              </div>
              <p className="text-[13px] leading-[1.6] text-[#67716c] min-h-[58px]">
                {service.description}
              </p>
              <div className="flex gap-[8px] border-t border-[#eee] pt-[12px] mt-[16px]">
                <button
                  className="flex-1 border-0 bg-[#edf2ee] p-[9px] text-[12px] cursor-pointer"
                  onClick={() => setEditing(service)}
                >
                  <Pencil className="inline mr-[4px]" size={13} />
                  Edit
                </button>
                <button
                  className="flex-1 border-0 bg-[#fdf0f0] text-[#b94c45] p-[9px] text-[12px] cursor-pointer"
                  onClick={() => remove(service.id)}
                >
                  <Trash2 className="inline mr-[4px]" size={13} />
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {!visible.length && (
        <p className="text-center text-[#67716c] text-[13px] py-[50px]">
          No services found.
        </p>
      )}
      {editing && (
        <div className="fixed inset-0 bg-[#0e241dcc] z-[20] flex overflow-y-auto p-[12px] sm:p-[18px]">
          <form
            className="relative m-auto bg-[#f8f6f0] w-[min(520px,100%)] p-[32px] max-sm:p-[20px]"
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
              {editing.id ? "EDIT SERVICE" : "NEW SERVICE"}
            </p>
            <h2 className="text-[18px] mb-[22px]">
              {editing.id ? "Update service" : "Add service"}
            </h2>
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Service name
              <input
                className="input"
                name="title"
                defaultValue={editing.title}
                required
                placeholder="e.g. Airport Transfers"
              />
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">The heading customers see on the Services page.</span>
            </label>
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Description
              <textarea
                className="input min-h-[90px]"
                name="description"
                defaultValue={editing.description}
                required
                placeholder="e.g. Seamless KIA pickups and drops — real-time flight tracking, zero wait time."
              />
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">One or two sentences telling the customer what this service gives them.</span>
            </label>
            <label className="block text-[12px] text-[#67716c] mb-[14px]">
              Icon shown on the service card
              <select
                className="input"
                name="icon"
                defaultValue={editing.icon || "Route"}
              >
                {iconOptions.map((icon) => (
                  <option key={icon}>{icon}</option>
                ))}
              </select>
              <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">Pick the picture that best matches this service (for example Plane for airport transfers).</span>
            </label>
            <button className="w-full bg-[#10231e] border-0 text-white p-[13px] text-[13px] cursor-pointer">
              Save service
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
