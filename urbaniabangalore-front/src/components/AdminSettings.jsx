import { useEffect, useState } from "react";
import { api, apiError } from "../lib/api";
import { useUser } from "../context/UserContext";

// Each group is a card; `rows` > 1 renders a textarea. Keys are stored in the site_settings table.
const GROUPS = [
  {
    title: "Business details",
    hint: "Shown on the website and in messages sent to customers.",
    fields: [
      ["site_name", "Business name", "e.g. Urbania Bangalore", 0, "Printed on the website, invoices and every message to customers."],
      ["phone", "Phone number", "e.g. +919740371016", 0, "The number customers call. Include +91."],
      ["whatsapp", "WhatsApp number", "e.g. +919740371016", 0, "Where customers chat with you and where booking alerts are sent. Include +91."],
      ["email", "Email address", "e.g. info@urbaniabangalore.com", 0, "Shown on the Contact page."],
      ["address", "Office address (printed on invoices)", "e.g. 12, 3rd Cross, Indiranagar, Bengaluru, Karnataka 560038", 2, "Full postal address, including the PIN code."],
      ["gstin", "GST number (printed on invoices; leave empty if not registered)", "e.g. 29ABCDE1234F1Z5", 0, "15 characters. Leave empty if you do not charge GST."],
      ["about", "About us (short)", "e.g. Urbania Bangalore offers premium chauffeur-driven vehicles for airport transfers, outstation tours, weddings and corporate travel across South India.", 3, "Two or three sentences shown on the website."],
    ],
  },
  {
    title: "Policies",
    hint: "Customers see these when they request a booking or receive a quote.",
    fields: [
      ["cancellation_policy", "Cancellation policy", "e.g. Free cancellation up to 24 hours before pickup. Within 24 hours, 50% of the fare is charged.", 3, "Tell customers when they can cancel and what it costs."],
      ["airport_waiting_rule", "Airport waiting rule", "e.g. 60 minutes of free waiting after the flight lands. After that, ₹300 for every extra hour.", 2, "Explains how long the driver waits at the airport."],
      ["terms", "Terms & conditions (shown on quotes)", "e.g. Tolls, parking and state entry fees are extra unless stated. Night halt charges apply after 10 PM.", 4, "Printed at the bottom of every quotation."],
    ],
  },
];
const KEYS = GROUPS.flatMap((g) => g.fields.map((f) => f[0]));

const inputCls = "w-full border border-[#d8d5cc] bg-white px-[10px] py-[9px] text-[13px] outline-none focus:border-[#c9a469]";

export function AdminSettings() {
  const { user } = useUser();
  const canEdit = ["manager", "super_admin"].includes(user?.adminRole);
  const [vals, setVals] = useState(null);
  const [saved, setSaved] = useState(null); // last saved copy, to know if anything changed
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [alertTest, setAlertTest] = useState(null);
  const [testing, setTesting] = useState(false);
  const runAlertTest = async () => {
    setTesting(true);
    setAlertTest(null);
    try {
      setAlertTest((await api.post("/api/admin/notifications/test")).data.data);
    } catch (e) {
      setAlertTest({ error: apiError(e) });
    } finally {
      setTesting(false);
    }
  };

  useEffect(() => {
    api
      .get("/api/admin/settings")
      .then((r) => {
        const v = Object.fromEntries(KEYS.map((k) => [k, r.data.data?.[k] ?? ""]));
        setVals(v);
        setSaved(v);
      })
      .catch((e) => setError(apiError(e)));
  }, []);

  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);

  const dirty = vals && saved && KEYS.some((k) => vals[k] !== saved[k]);

  const save = async () => {
    setBusy(true);
    try {
      await api.put("/api/admin/settings", vals);
      setSaved(vals);
      setMsg({ t: "Settings saved", err: false });
    } catch (e) {
      setMsg({ t: apiError(e), err: true });
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="text-[#b94c45] text-[13px]">{error}</p>;
  if (!vals) return <p className="text-[#67716c] text-[13px]">Loading…</p>;

  return (
    <section>
      <div className="flex justify-between items-end gap-[16px] mb-[24px] flex-wrap">
        <div>
          <h1 className="text-[24px] mb-[5px]">Website settings</h1>
          <p className="m-0 text-[#67716c] text-[13px]">Change your contact details and policies. Press Save when you are done.</p>
        </div>
        <button
          onClick={save}
          disabled={!dirty || busy || !canEdit}
          title={!canEdit ? "Only managers can change settings" : ""}
          className="bg-[#10231e] text-white border-0 px-[20px] py-[11px] text-[13px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {busy ? "Saving…" : dirty ? "Save changes" : "Saved"}
        </button>
      </div>

      {!canEdit && <p className="text-[12px] text-[#9a6a14] bg-[#fdf1dc] px-[12px] py-[8px] mb-[16px]">You can view these settings, but only a manager can change them.</p>}

      {GROUPS.map((g) => (
        <div key={g.title} className="bg-white border border-[#e7e3d9] p-[22px] mb-[16px]">
          <h2 className="text-[16px] mt-0 mb-[4px]">{g.title}</h2>
          <p className="text-[12px] text-[#67716c] mt-0 mb-[16px]">{g.hint}</p>
          <div className="grid grid-cols-2 gap-[16px] max-md:grid-cols-1">
            {g.fields.map(([key, label, ph, rows, help]) => (
              <label key={key} className={`text-[12px] text-[#67716c] ${rows ? "col-span-2 max-md:col-span-1" : ""}`}>
                {label}
                {rows ? (
                  <textarea className={`${inputCls} mt-[5px]`} rows={rows} maxLength={5000} placeholder={ph} disabled={!canEdit} value={vals[key]} onChange={(e) => setVals({ ...vals, [key]: e.target.value })} />
                ) : (
                  <input className={`${inputCls} mt-[5px]`} placeholder={ph} disabled={!canEdit} value={vals[key]} onChange={(e) => setVals({ ...vals, [key]: e.target.value })} />
                )}
                {help && <span className="block text-[11px] text-[#8a8f8b] mt-[4px] leading-[1.5]">{help}</span>}
              </label>
            ))}
          </div>
        </div>
      ))}

      {canEdit && (
        <div className="bg-white border border-[#e7e3d9] p-[22px] mb-[16px]">
          <h2 className="text-[16px] mt-0 mb-[4px]">New booking alerts</h2>
          <p className="text-[12px] text-[#67716c] mt-0 mb-[14px]">Send a test message to check that you will be told when a customer sends a request. Alerts are set up on the server (see NOTIFICATIONS_SETUP.md).</p>
          <button type="button" onClick={runAlertTest} disabled={testing} className="bg-[#10231e] text-white border-0 px-[16px] py-[10px] text-[13px] cursor-pointer disabled:opacity-60">{testing ? "Sending…" : "Send a test alert"}</button>
          {alertTest?.error && <p className="text-[12px] text-[#b94c45] mt-[12px] mb-0">{alertTest.error}</p>}
          {alertTest?.whatsapp && (
            <ul className="text-[12px] text-[#10231e] mt-[12px] mb-0 pl-[18px] leading-[1.8]">
              <li><b>WhatsApp</b> to {alertTest.whatsapp.to || "—"}: {alertTest.whatsapp.result}{alertTest.whatsapp.link && <> · <a href={alertTest.whatsapp.link} target="_blank" rel="noreferrer">send it by hand</a></>}</li>
              <li><b>Email</b> to {alertTest.email.to || "—"}: {alertTest.email.result}</li>
            </ul>
          )}
        </div>
      )}

      {msg && <div className={`fixed top-[16px] left-1/2 -translate-x-1/2 z-[300] w-max px-[18px] py-[11px] text-[13px] text-white shadow-lg max-w-[92vw] break-words ${msg.err ? "bg-[#b94c45]" : "bg-[#10231e]"}`}>{msg.t}</div>}
    </section>
  );
}
