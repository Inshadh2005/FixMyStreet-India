import { useState } from "react";
import { switchUser } from "../api";
import { useAuthStore } from "../store/authStore";
import { Shield, User, ArrowRight, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";

export default function Login() {
  const { setUser, setUserProfile, setLoading } = useAuthStore();
  const [selectedUser, setSelectedUser] = useState<"rahul" | "meena">("rahul");
  const [customPhone, setCustomPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");

  const handleDemoLogin = async () => {
    setLoading(true);
    try {
      const uid = selectedUser === "rahul" ? "user_rahul" : "user_meena";
      const profile = await switchUser(uid);
      setUser({ uid: profile.uid, email: profile.email } as any);
      setUserProfile(profile);
      toast.success(`Welcome to FixMyStreet India! Signed in as ${profile.displayName} 🇮🇳`);
    } catch (err) {
      toast.error("Demo login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = () => {
    if (customPhone.length < 10) {
      toast.error("Please enter a valid 10-digit Indian phone number");
      return;
    }
    setOtpSent(true);
    toast.success("OTP sent! Enter 123456 to verify.");
  };

  const handleVerifyOtp = async () => {
    if (otpCode !== "123456") {
      toast.error("Invalid OTP code. Use 123456 for testing.");
      return;
    }
    setLoading(true);
    try {
      // Simulate citizen creation
      const profile = await switchUser("user_rahul");
      setUser({ uid: profile.uid, email: profile.email } as any);
      setUserProfile(profile);
      toast.success("Identity verified successfully!");
    } catch (err) {
      toast.error("Failed to complete login");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center px-4 animate-fade-in">
        <span className="text-5xl drop-shadow-md">🇮🇳</span>
        <h1 className="mt-3 text-3xl font-extrabold text-slate-900 tracking-tight font-display">
          FixMyStreet India
        </h1>
        <p className="mt-2 text-sm text-slate-500 max-w-sm mx-auto font-medium">
          Report municipal issues, track resolution timelines, and transform your neighborhood.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 animate-slide-up">
        <div className="bg-white py-8 px-6 shadow-md shadow-slate-100 rounded-3xl border border-slate-200">
          
          {/* Custom Testing/Select Role Section */}
          <div className="mb-6">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-3">
              Choose Demo Role to Test Application Flow
            </span>
 
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSelectedUser("rahul")}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  selectedUser === "rahul"
                    ? "border-indigo-600 bg-indigo-50/50 text-indigo-950 ring-2 ring-indigo-100"
                    : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                }`}
              >
                <User className={`mb-2 ${selectedUser === "rahul" ? "text-indigo-600" : "text-slate-400"}`} size={24} />
                <span className="block font-bold text-sm leading-tight font-display">Citizen Profile</span>
                <span className="block text-[10px] text-slate-400 mt-1">Rahul Sharma (Ward 42)</span>
              </button>
 
              <button
                type="button"
                onClick={() => setSelectedUser("meena")}
                className={`p-4 rounded-2xl border text-left transition-all ${
                  selectedUser === "meena"
                    ? "border-indigo-600 bg-indigo-50/50 text-indigo-950 ring-2 ring-indigo-100"
                    : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                }`}
              >
                <Shield className={`mb-2 ${selectedUser === "meena" ? "text-indigo-600" : "text-slate-400"}`} size={24} />
                <span className="block font-bold text-sm leading-tight font-display">BBMP Officer</span>
                <span className="block text-[10px] text-slate-400 mt-1">Meena Iyer (Ward 42)</span>
              </button>
            </div>
 
            <button
              onClick={handleDemoLogin}
              className="mt-4 w-full flex justify-center items-center gap-2 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-sm font-bold shadow-lg shadow-indigo-600/15 hover:shadow-indigo-600/20 transition-all active:scale-98"
            >
              Sign In to Demo Profile
              <ArrowRight size={16} />
            </button>
          </div>
 
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs font-bold uppercase tracking-wider">
              <span className="bg-white px-3 text-slate-400">or Sign in with Phone</span>
            </div>
          </div>
 
          {/* OTP Verification form */}
          {!otpSent ? (
            <div className="space-y-4">
              <div>
                <label htmlFor="phone" className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Phone Number
                </label>
                <div className="relative rounded-2xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <span className="text-slate-400 font-bold text-sm">+91</span>
                  </div>
                  <input
                    type="tel"
                    name="phone"
                    id="phone"
                    maxLength={10}
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value.replace(/\D/g, ""))}
                    className="block w-full pl-12 pr-4 py-3 border border-slate-200 rounded-2xl focus:outline-none focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100 text-sm font-semibold text-slate-700 tracking-wide"
                    placeholder="Enter 10-digit number"
                  />
                </div>
              </div>
 
              <button
                onClick={handleSendOtp}
                className="w-full flex justify-center items-center gap-2 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-sm font-bold active:scale-98 transition-all"
              >
                Send Verification OTP
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label htmlFor="otp" className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 text-center">
                  Verification Code (SMS OTP)
                </label>
                <input
                  type="text"
                  name="otp"
                  id="otp"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  className="block w-full px-4 py-3 text-center border border-slate-200 rounded-2xl focus:outline-none focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100 text-2xl font-bold tracking-[0.75em] text-slate-800"
                  placeholder="------"
                />
                <span className="block text-center text-[10px] text-slate-400 mt-2">
                  Enter <strong>123456</strong> to automatically pass authentication.
                </span>
              </div>

              <button
                onClick={handleVerifyOtp}
                className="w-full flex justify-center items-center gap-2 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-sm font-bold active:scale-98 transition-all shadow-lg shadow-emerald-600/10"
              >
                <CheckCircle2 size={16} />
                Verify & Continue
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
