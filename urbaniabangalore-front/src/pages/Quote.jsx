import { useEffect, useState } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { CircleCheck, Loader2, Phone } from "lucide-react";
import { phoneNumber } from "../data";
import { Title } from "../components/ui/Title";
import { Wrap } from "../components/ui/Wrap";
import { api, apiError, apiUrl } from "../lib/api";
import { fdate, inr } from "../lib/bookingStatus";

// Page the customer opens from the WhatsApp / email link to see the price and accept it.
export function Quote() {
  const { reference } = useParams();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [b, setB] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    api.get(`/api/bookings/${reference}`, { params: { token } }).then((r) => setB(r.data.data)).catch(() => setErr("We could not find this request. Please check the link we sent you."));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference, token]);

  const accept = async () => {
    setBusy(true);
    try {
      await api.post(`/api/bookings/${reference}/accept`, {}, { params: { token } });
      await load();
    } catch (e) {
      setErr(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const q = b?.quotation;
  return (
    <>
      <Title eyebrow="YOUR QUOTATION" title={<>Your price for <em>{reference}</em></>} />
      <main className="bg-[#f4f1ea] pb-[100px]">
        <Wrap>
          <div className="bg-white p-[32px] max-w-[640px] max-sm:p-[20px]">
            {err && <p className="text-[#b94c45] text-[13px] m-0">{err}</p>}
            {!b && !err && <p className="text-[13px] text-[#67716c] flex items-center gap-[8px] m-0"><Loader2 size={14} className="animate-spin" /> Loading…</p>}
            {b && (
              <>
                <p className="text-[13px] text-[#67716c] m-0">Hello {b.customer_name}. Trip on <b className="text-[#10231e]">{fdate(b.start_date)}</b>{b.return_date ? ` to ${fdate(b.return_date)}` : ""}, {b.passengers} passengers.</p>
                <ol className="list-none p-0 my-[14px] text-[13px]">
                  {b.stops?.map((s, i) => <li key={i} className="py-[3px]">{String.fromCharCode(65 + (i % 26))}. {s.location_name}</li>)}
                </ol>

                {q ? (
                  <>
                    <div className="border-t border-[#eee] pt-[12px]">
                      {(q.breakdown?.lines || []).map((l, i) => <div key={i} className="flex justify-between text-[13px] py-[3px]"><span>{l.label}</span><span>{inr(l.amount)}</span></div>)}
                      {q.breakdown?.gst > 0 && <div className="flex justify-between text-[13px] py-[3px]"><span>GST</span><span>{inr(q.breakdown.gst)}</span></div>}
                      <div className="flex justify-between items-end mt-[10px] pt-[10px] border-t border-[#eee]">
                        <b className="text-[14px]">Total</b>
                        <b className="font-['Playfair_Display',serif] text-[28px] font-medium">{inr(q.total)}</b>
                      </div>
                      <p className="text-[12px] text-[#67716c] mt-[8px] mb-0">Valid until {fdate(q.valid_until)}.</p>
                      {q.terms && <p className="text-[12px] text-[#67716c] mt-[6px] mb-0">{q.terms}</p>}
                    </div>

                    {b.status === "quote_sent" && !b.customer_accepted && (
                      <div className="mt-[22px]">
                        <button onClick={accept} disabled={busy} className="bg-[#c69a59] border border-[#c69a59] text-[#10231e] px-[22px] py-[15px] text-[14px] font-semibold cursor-pointer disabled:opacity-60">
                          {busy ? "Please wait…" : "Yes, I accept this price"}
                        </button>
                        <p className="text-[12px] text-[#67716c] mt-[10px] mb-0">Accepting tells us you are happy with the price. Your booking is confirmed only after we check the vehicle and message you.</p>
                      </div>
                    )}
                    {b.customer_accepted && b.status === "quote_sent" && (
                      <p className="flex gap-[8px] items-start text-[13px] text-[#23704a] mt-[20px] mb-0"><CircleCheck size={18} className="shrink-0" /> Thank you. We have your reply and are confirming your vehicle. We will message you shortly.</p>
                    )}
                    {["confirmed", "completed"].includes(b.status) && (
                      <div className="mt-[20px]">
                        <p className="flex gap-[8px] items-start text-[13px] text-[#23704a] m-0"><CircleCheck size={18} className="shrink-0" /> {b.status === "confirmed" ? `Your booking is confirmed. See you on ${fdate(b.start_date)}!` : "Your trip is complete. Thank you for travelling with us!"}</p>
                        {b.invoice_number && <a href={apiUrl(`/api/bookings/${reference}/invoice.pdf?token=${token}`)} target="_blank" rel="noreferrer" className="inline-block mt-[12px] bg-[#10231e] text-white no-underline px-[18px] py-[12px] text-[13px] font-medium">Download invoice {b.invoice_number}</a>}
                      </div>
                    )}
                    {["cancelled", "rejected"].includes(b.status) && <p className="text-[13px] text-[#b0382f] mt-[20px] mb-0">This request is no longer active. Please contact us if you need help.</p>}
                  </>
                ) : (
                  <p className="text-[13px] text-[#67716c] m-0">We are still preparing your price. We will message you as soon as it is ready.</p>
                )}
                <div className="mt-[22px] border-t border-[#ece9e0] pt-[16px]">
                  <p className="text-[13px] text-[#10231e] m-0 mb-[10px]"><b>Cannot find your quotation, or need help?</b> Call us and we will help you straight away. Please keep your reference <b>{reference}</b> ready.</p>
                  <a href={"tel:" + phoneNumber} className="inline-flex items-center gap-[8px] no-underline bg-[#10231e] text-white px-[18px] py-[13px] text-[13px] font-semibold"><Phone size={15} /> Call us: {phoneNumber.replace("+91", "+91 ")}</a>
                  <p className="text-[12px] text-[#67716c] mt-[12px] mb-0"><Link to="/contact" className="text-[#10231e]">Other ways to contact us</Link></p>
                </div>
              </>
            )}
          </div>
        </Wrap>
      </main>
    </>
  );
}
