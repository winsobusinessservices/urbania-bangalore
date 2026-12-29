import { useState } from "react";
import { api, apiError } from "../lib/api";
import { Dialog, inputCls } from "./adminBookingUi";

/** Lets the signed-in admin change their own password. Same rule as the server: 8+ characters with a letter and a number. */
export function ChangePasswordDialog({ onClose }) {
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  const strong = pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
  const problem = !pw ? "" : !strong ? "Use at least 8 characters, with a letter and a number." : again && again !== pw ? "The two new passwords are not the same." : pw === cur ? "The new password must be different from the current one." : "";
  const ready = cur && strong && again === pw && pw !== cur;

  const save = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setErr("");
    try {
      await api.post("/api/admin/auth/change-password", { currentPassword: cur, newPassword: pw });
      setDone(true);
    } catch (e) {
      setErr(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Dialog title="Password changed" confirmLabel="Done" cancelLabel="Close" busy={false} onConfirm={onClose} onCancel={onClose}>
        <p className="m-0">Your password has been changed. Use the new password the next time you sign in.</p>
      </Dialog>
    );
  }
  const f = "block text-[12px] text-[#67716c] mb-[10px]";
  return (
    <Dialog title="Change my password" confirmLabel="Save new password" cancelLabel="Cancel" busy={busy} disabled={!ready} onConfirm={save} onCancel={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label className={f}>Current password
          <input className={`${inputCls} mt-[4px]`} type="password" autoComplete="current-password" autoFocus value={cur} onChange={(e) => setCur(e.target.value)} placeholder="The password you use now" />
        </label>
        <label className={f}>New password
          <input className={`${inputCls} mt-[4px]`} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="At least 8 characters, with a letter and a number" />
        </label>
        <label className={f}>Type the new password again
          <input className={`${inputCls} mt-[4px]`} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="Same new password" />
        </label>
        {(problem || err) && <p className="m-0 text-[12.5px] text-[#b94c45]">{err || problem}</p>}
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialog>
  );
}
