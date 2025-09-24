import React, { useRef, useState, useEffect } from "react";
import Navbar from "../component/Navbar";
import Referal from "./Referal";
import Withdrawal from "./Withdrawal";
import { FaFacebookF, FaEnvelope, FaPlus } from "react-icons/fa";
import { SiMastodon } from "react-icons/si";

const BASE_URL = (import.meta.env.VITE_BASE_URL || "").replace(/\/+$/, ""); // trim trailing slash

// ⏱️ helper: seconds -> mm:ss
const formatTime = (total) => {
  const s = Math.max(0, Math.floor(total || 0));
  const m = Math.floor(s / 60)
    .toString()
    .padStart(2, "0");
  const ss = (s % 60).toString().padStart(2, "0");
  return `${m}:${ss}`;
};

const Studentlogin = () => {
  const [showReferral, setShowReferral] = useState(false);
  const [showWithdrawal, setShowWithdrawal] = useState(false);

  const referralRef = useRef(null);
  const withdrawalRef = useRef(null);

  // 🔁 navbar stats refresh trigger
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);

  // ✅ available balance (Navbar → parent → Withdrawal)
  const [availableBalance, setAvailableBalance] = useState(0);

  // BACKEND FIELDS:
  // studentName, dob(YYYY-MM-DD), gender, phone, email, city, state,
  // courseApplied, admissionYear(number), college
  const [formData, setFormData] = useState({
    studentName: "",
    dob: "",
    gender: "",
    phone: "",
    email: "",
    city: "",
    state: "",
    courseApplied: "",
    admissionYear: "",
    college: "",
  });

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" }); // {type: 'success'|'error', text: string}
  const [createdInfo, setCreatedInfo] = useState(null); // {studentId, reward}

  // ⏳ Cooldown seconds left (null = no cooldown)
  const [cooldownLeft, setCooldownLeft] = useState(null);

  // ⛔ Max-students block seconds left (null = no block) — NEW (only for alert)
  const [blockLeft, setBlockLeft] = useState(null);

  // 🔁 tick the countdown every 1s when active (UI minimal: only button label)
  useEffect(() => {
    if (cooldownLeft == null) return;
    if (cooldownLeft <= 0) {
      setCooldownLeft(null);
      return;
    }
    const id = setInterval(() => {
      setCooldownLeft((t) => (t != null ? t - 1 : null));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownLeft]);

  // 🔁 tick the block timer every 1s — NEW
  useEffect(() => {
    if (blockLeft == null) return;
    if (blockLeft <= 0) {
      setBlockLeft(null);
      return;
    }
    const id = setInterval(() => {
      setBlockLeft((t) => (t != null ? t - 1 : null));
    }, 1000);
    return () => clearInterval(id);
  }, [blockLeft]);

  // 🚦 (optional) detect existing cooldown on mount if your backend supports it
  useEffect(() => {
    const token = localStorage.getItem("authToken") || "";
    const tryCheckCooldown = async () => {
      if (!BASE_URL) return;
      try {
        const res = await fetch(`${BASE_URL}/user/addstudent/cooldown?ngrok-skip-browser-warning=true`, {
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          cache: "no-store",
        });
        if (!res.ok) return; // if endpoint not present / 404, ignore
        const data = await res.json().catch(() => ({}));
        if (typeof data?.remainingTime === "number" && data.remainingTime > 0) {
          setCooldownLeft(data.remainingTime);
          // NOTE: design same rakhna hai, isliye yahan koi alert message set nahi kar rahe
        }
        // NEW: try to read block info if backend provides
        const blk =
          (typeof data?.blockLeft === "number" && data.blockLeft) ||
          (typeof data?.block?.remainingTime === "number" && data.block.remainingTime) ||
          (typeof data?.blockDuration === "number" && data.blockDuration) ||
          null;
        if (blk && blk > 0) setBlockLeft(blk);
      } catch {
        /* silently ignore */
      }
    };
    tryCheckCooldown();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;

    // sanitize phone to digits only
    if (name === "phone") {
      return setFormData((p) => ({ ...p, phone: value.replace(/\D/g, "").slice(0, 15) }));
    }

    // limit admissionYear to 4 digits
    if (name === "admissionYear") {
      const digits = value.replace(/\D/g, "").slice(0, 4);
      return setFormData((p) => ({ ...p, admissionYear: digits }));
    }

    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMsg({ type: "", text: "" });
    setCreatedInfo(null);

    try {
      if (!BASE_URL) throw new Error("VITE_BASE_URL missing. Add it in .env and restart dev server.");
      setLoading(true);

      const token = localStorage.getItem("authToken") || "";

      const payload = {
        studentName: formData.studentName,
        dob: formData.dob, // yyyy-mm-dd (input type="date")
        gender: formData.gender,
        phone: formData.phone,
        email: formData.email,
        city: formData.city,
        state: formData.state,
        courseApplied: formData.courseApplied,
        admissionYear: formData.admissionYear ? Number(formData.admissionYear) : undefined,
        college: formData.college,
      };

      const res = await fetch(`${BASE_URL}/user/addstudent?ngrok-skip-browser-warning=true`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      });

      const ctype = res.headers.get("content-type")?.toLowerCase() || "";
      if (!ctype.includes("application/json")) {
        const text = await res.text();
        throw new Error(`Server did not return JSON (${res.status}). ${text.slice(0, 180)}`);
      }

      const data = await res.json();

      // ❌ Rate-limited: sirf timer set karo; alert me message mat dikhana (design same)
      if (!res.ok) {
        const rt =
          typeof data?.remainingTime === "number"
            ? data.remainingTime
            : (data?.message && parseInt(String(data.message).match(/(\d+)\s*seconds?/i)?.[1], 10)) || null;

        if (rt && rt > 0) {
          setCooldownLeft(rt);
        }

        // NEW: max-students block duration (multiple possible keys)
        const blk =
          (typeof data?.remainingBlockSeconds === "number" && data.remainingBlockSeconds) ||
          (typeof data?.block?.remainingBlockSeconds === "number" && data.block.remainingBlockSeconds) ||
          (typeof data?.blockDuration === "number" && data.blockDuration) ||
          null;
        if (blk && blk > 0) {
          setBlockLeft(blk);
        }

        // yahan msg set nahi kar rahe taki "Please wait ... seconds" line na aaye
        return;
      }

      // ✅ success
      setMsg({ type: "success", text: data?.message || "Student added successfully" });
      setCreatedInfo({
        studentId: data?.student?.studentId,
        reward: data?.reward,
      });

      // 🔁 trigger navbar stats refresh right away
      setStatsRefreshKey((k) => k + 1);

      // Reset form (keep email/phone if you prefer)
      setFormData({
        studentName: "",
        dob: "",
        gender: "",
        phone: "",
        email: "",
        city: "",
        state: "",
        courseApplied: "",
        admissionYear: "",
        college: "",
      });
    } catch (err) {
      setMsg({ type: "error", text: err.message || "Something went wrong" });
    } finally {
      setLoading(false);
    }
  };

  const toggleReferral = () => {
    setShowReferral((prev) => !prev);
    setShowWithdrawal(false);
    setTimeout(() => referralRef.current?.scrollIntoView({ behavior: "smooth" }), 0);
  };

  const toggleWithdrawal = () => {
    setShowWithdrawal((prev) => !prev);
    setShowReferral(false);
    setTimeout(() => withdrawalRef.current?.scrollIntoView({ behavior: "smooth" }), 0);
  };

  // ❗ Design same: inputs enabled rahenge; sirf submit button disable hoga cooldown me
  const submitDisabled = loading || (cooldownLeft != null && cooldownLeft > 0);

  return (
    <div className="min-h-screen flex flex-col bg-gray-100">
      <Navbar
        onReferralClick={toggleReferral}
        onWithdrawalClick={toggleWithdrawal}
        refreshKey={statsRefreshKey}  // 👈 important
        onEarningsChange={setAvailableBalance} // 👈 NEW: Navbar से earnings parent को
      />

      <main className="flex-1">
        {/* Student Form Section */}
        <div className="flex justify-center items-center py-10">
          <div className="bg-white rounded-2xl shadow-lg border-2 border-yellow-400 w-full max-w-3xl">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-900 to-cyan-500 rounded-t-2xl p-6 text-center">
              <h1 className="text-2xl font-bold text-white">Student Application Portal</h1>
              <p className="text-gray-200">Process new Student applications accurately</p>
            </div>

            {/* 🔔 Block alert (only visual; submitDisabled untouched) */}
            {blockLeft > 0 && (
              <div className="mx-6 mt-4 rounded px-4 py-3 text-sm bg-red-100 text-red-800">
                Maximum student limit reached. Please wait <b>{formatTime(blockLeft)}</b> before submitting again.
              </div>
            )}

            {/* Alerts */}
            {msg.text && (
              <div
                className={`mx-6 mt-4 rounded px-4 py-3 text-sm ${
                  msg.type === "success" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700"
                }`}
              >
                {msg.text}
                {createdInfo?.studentId && (
                  <span className="block">
                    Assigned Student ID: <b>{createdInfo.studentId}</b>
                  </span>
                )}
                {typeof createdInfo?.reward === "number" && (
                  <span className="block">Updated Reward: <b>₹{createdInfo.reward}</b></span>
                )}
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-8 space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Student Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="studentName"
                  placeholder="Enter full name as per documents"
                  value={formData.studentName}
                  onChange={handleChange}
                  required
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                />
              </div>

              {/* Row: DOB + Gender */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Date of Birth <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="dob"
                    value={formData.dob}
                    onChange={handleChange}
                    required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Gender <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="gender"
                    value={formData.gender}
                    onChange={handleChange}
                    required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200 bg-white"
                  >
                    <option value="" disabled>
                      Select gender
                    </option>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </div>
              </div>

              {/* Row: Phone + Email */}
              <div className="grid grid-cols-1 md-grid-cols-2 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Phone <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="10-digit mobile number"
                    value={formData.phone}
                    onChange={handleChange}
                    required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    name="email"
                    placeholder="applicant@example.com"
                    value={formData.email}
                    onChange={handleChange}
                    required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                  />
                </div>
              </div>

              {/* Row: City + State */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="city"
                    placeholder="e.g., Mumbai"
                    value={formData.city}
                    onChange={handleChange}
                    required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    State <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="state"
                    placeholder="e.g., Maharashtra"
                    value={formData.state}
                    onChange={handleChange}
                    required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                  />
                </div>
              </div>

              {/* Row: Course + Admission Year */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Course Applied <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="courseApplied"
                    placeholder="e.g., B.Tech CSE"
                    value={formData.courseApplied}
                    onChange={handleChange}
                    required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Admission Year <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="admissionYear"
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    placeholder="e.g., 2025"
                    value={formData.admissionYear}
                    onChange={handleChange}
                    required
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                  />
                </div>
              </div>

              {/* College */}
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  College <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="college"
                  placeholder="e.g., IIT Bombay"
                  value={formData.college}
                  onChange={handleChange}
                  required
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring focus:ring-blue-200"
                />
              </div>

              <div className="text-center">
                <button
                  type="submit"
                  disabled={submitDisabled}
                  className="w-full bg-gradient-to-r from-cyan-500 to-blue-900 py-3 px-6 rounded-full text-white font-semibold  shadow-lg disabled:opacity-70"
                >
                  {loading ? "Submitting..." : cooldownLeft > 0 ? `Wait ${formatTime(cooldownLeft)}` : " Submit Entry"}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Conditional Sections */}
        <div className="px-4">
          <div ref={referralRef}>{showReferral && <Referal />}</div>
          <div ref={withdrawalRef}>{showWithdrawal && <Withdrawal availableBalance={availableBalance} />}</div>
        </div>
      </main>

      {/* Footer content directly in this file */}
      <footer className="bg-gray-50 border-t shadow-sm mt-10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center px-6 py-6">
          {/* Left - Social Icons */}
          <div className="flex space-x-3">
            <a href="#" className="bg-blue-600 hover:bg-blue-700 text-white p-2 rounded" aria-label="Facebook">
              <FaFacebookF size={18} />
            </a>
            <a href="#" className="bg-purple-500 hover:bg-purple-600 text-white p-2 rounded" aria-label="Mastodon">
              <SiMastodon size={18} />
            </a>
            <a href="mailto:info@placify.com" className="bg-gray-400 hover:bg-gray-500 text-white p-2 rounded" aria-label="Email">
              <FaEnvelope size={18} />
            </a>
            <a href="#" className="bg-blue-500 hover:bg-blue-600 text-white p-2 rounded" aria-label="More">
              <FaPlus size={18} />
            </a>
          </div>

          {/* Right - Copyright */}
          <div className="text-center md:text-right text-sm text-gray-500 mt-3 md:mt-0">
            © 2019-2025 <span className="font-semibold text-teal-700">Placify Data Solutions</span> | Professional Data Management Platform
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Studentlogin;
