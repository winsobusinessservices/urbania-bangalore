import { Link, useNavigate } from "react-router-dom";
import { useUser } from "../context/UserContext";
import { useState } from "react";
import { Eyebrow } from "../components/ui/Eyebrow";
import { ArrowRight } from "lucide-react";

export function Login() {
  const { login } = useUser();
  const nav = useNavigate();
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!f.get("email") || !f.get("password"))
      return setError("Enter your credentials.");
    try {
      const loggedInUser = await login(f.get("email"), f.get("password"));
      if (loggedInUser.role !== "admin")
        return setError("This area is for administrators only.");
      nav("/admin");
    } catch (err) {
      setError(err.message || "Failed to log in.");
    }
  };

  return (
    <main
      className="min-h-[calc(100vh-84px)] py-[80px] px-[16px] grid place-items-center"
      style={{
        background:
          "linear-gradient(135deg,#112820dd,#11282099), url('https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1600&q=85') center/cover",
      }}
    >
      <form
        className="w-[min(460px,100%)] bg-[#f7f5ef] p-[40px]"
        onSubmit={submit}
      >
        <Link
          className="block text-[18px] tracking-[3px] no-underline text-[#112820] font-semibold mb-[42px]"
          to="/"
        >
          URBANIA{" "}
          <i className="font-['Playfair_Display',serif] font-medium tracking-[1px]">
            ADMIN
          </i>
        </Link>
        <Eyebrow dark>SECURE ACCESS</Eyebrow>
        <h1 className="text-[42px] mb-[14px]">
          Admin <em>login.</em>
        </h1>
        <label className="block text-[11px] my-[20px] text-[#67716c]">
          Email address
          <input
            name="email"
            type="email"
            required
            className="w-full block mt-[7px] py-[11px] border-0 border-b border-[#d8d5cc] bg-transparent outline-none"
          />
        </label>
        <label className="block text-[11px] my-[20px] text-[#67716c]">
          Password
          <input
            name="password"
            type="password"
            required
            className="w-full block mt-[7px] py-[11px] border-0 border-b border-[#d8d5cc] bg-transparent outline-none"
          />
        </label>
        {error && <small className="text-[#af453b]">{error}</small>}
        <button
          className="mt-[12px] mb-[20px] w-full justify-center bg-[#10231e] border border-[#10231e] text-white px-[18px] py-[14px] inline-flex items-center gap-[10px] text-[12px] font-medium cursor-pointer"
          type="submit"
        >
          Sign in <ArrowRight size={17} />
        </button>
      </form>
    </main>
  );
}