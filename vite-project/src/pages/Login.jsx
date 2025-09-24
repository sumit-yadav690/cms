import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

// Strip trailing slashes so fetch URLs don't end up as //user/login
const BASE_URL = (import.meta.env.VITE_BASE_URL || "").replace(/\/+$/, "");

// FRONTEND-ONLY ADMIN SHORTCUT (UI redirect)
const ADMIN_EMAIL = "admin@placify-connect.com";
const ADMIN_PHONE = "9087654321";

const Login = () => {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const emailToDisplayName = (addr) => {
    const prefix = (addr || "").split("@")[0] || "";
    const spaced = prefix.replace(/[._-]+/g, " ").trim();
    const titled = spaced.replace(/\b\w/g, (c) => c.toUpperCase());
    return titled || "User";
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      // ---------- ADMIN SHORT-CIRCUIT (frontend only) ----------
      const emailNorm = String(email).trim().toLowerCase();
      const phoneDigits = String(phone).trim().replace(/\D/g, "");

      if (emailNorm === ADMIN_EMAIL.toLowerCase() && phoneDigits === ADMIN_PHONE) {
        const displayName = emailToDisplayName(ADMIN_EMAIL);

        // set the same keys your app already uses so other parts don't break
        localStorage.setItem("userRole", "admin");
        localStorage.setItem("userEmail", ADMIN_EMAIL);
        localStorage.setItem("phone", ADMIN_PHONE);
        localStorage.setItem("displayName", displayName);

        // optional placeholder token for UI checks (backend-verified APIs will still need a real token)
        localStorage.setItem("authToken", "admin-frontonly");

        // compatibility keys if other pages read them
        localStorage.setItem("studentId", "admin-local");
        localStorage.setItem("userId", "admin-local");

        navigate("/admin");
        return; // don't call backend for admin shortcut
      }
      // ---------- /ADMIN SHORT-CIRCUIT ----------

      // original backend-driven flow (unchanged)
      const res = await fetch(`${BASE_URL}/user/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, phone }),
      });

      const ct = res.headers.get("content-type") || "";
      const isJson = ct.toLowerCase().includes("application/json");

      let data = null;
      try {
        data = isJson ? await res.json() : null;
      } catch (_) {
        // ignore JSON parse errors
      }

      if (!res.ok) {
        const fallback = !isJson ? await res.text().catch(() => "") : "";
        const msg =
          (data && (data.message || data.error)) ||
          (fallback ? fallback.slice(0, 200) : "") ||
          `Login failed (${res.status})`;
        throw new Error(msg);
      }

      const displayName = emailToDisplayName((data && data.user && data.user.email) || email);

      // --- SAVE important items ---
      const sid = (data && data.user && data.user._id) || "";
      if (sid) {
        localStorage.setItem("studentId", sid);
        localStorage.setItem("userId", sid);
      }

      if (data && data.token) localStorage.setItem("authToken", data.token);
      localStorage.setItem("userEmail", (data && data.user && data.user.email) || email);
      localStorage.setItem("phone", (data && data.user && data.user.phone) || phone);
      localStorage.setItem("displayName", displayName);

      if (data && data.user && data.user.referralCode)
        localStorage.setItem("activeReferralCode", data.user.referralCode);
      if (data && data.user && typeof data.user.studentCount !== "undefined")
        localStorage.setItem("studentCount", String(data.user.studentCount));
      if (data && data.user && typeof data.user.reward !== "undefined")
        localStorage.setItem("userReward", String(data.user.reward));

      const roleFromApi =
        (data && data.user && String(data.user.role || "").toLowerCase()) || "";
      const isAdmin = (data && data.user && data.user.isAdmin === true) || roleFromApi === "admin";

      localStorage.setItem("userRole", isAdmin ? "admin" : roleFromApi || "student");

      if (isAdmin) {
        navigate("/admin");
      } else {
        navigate("/student");
      }
    } catch (err) {
      setError((err && err.message) || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  // PUBLIC folder image with BASE_URL (works even on subpath deploys)
  const bgUrl = `${import.meta.env.BASE_URL}login-bg.png`; // ensure public/login-bg.png exists

  return (
    <div
      className="h-screen flex items-center justify-center bg-cover bg-center"
      style={{ backgroundImage: `url(${bgUrl})` }}
    >
      <div className="bg-white/90 p-8 rounded-lg shadow-lg max-w-sm w-full">
        <div className="bg-blue-500 text-white text-center py-2 rounded-t-lg -mt-8 -mx-8 mb-6">
          <h2 className="text-lg font-semibold">Login Form</h2>
        </div>

        {error && (
          <div className="bg-red-100 text-red-600 p-2 rounded mb-4 text-center">{error}</div>
        )}

        <form onSubmit={handleLogin}>
          <input
            type="email"
            placeholder="Email (e.g., sumit@placify-connect.com)"
            className="w-full mb-4 p-2 border rounded"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
          <input
            type="text"
            placeholder="Phone (Enter your phone)"
            className="w-full mb-4 p-2 border rounded"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
            autoComplete="tel"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-500 hover:bg-blue-600 disabled:opacity-60 text-white p-2 rounded"
          >
            {loading ? "Logging in..." : "Log In"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
