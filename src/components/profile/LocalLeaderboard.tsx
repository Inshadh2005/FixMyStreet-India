import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Trophy, Calendar, Sparkles, Award, Medal, ArrowUpRight, TrendingUp, MapPin, Shield, Zap, Check, Lock, ChevronRight } from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { useLocationStore } from "../../store/locationStore";
import { useNavigate } from "react-router-dom";

interface LocalLeaderboardProps {
  isOpen: boolean;
  onClose: () => void;
}

interface LeaderboardUser {
  id: string;
  name: string;
  badge: string;
  photoURL?: string;
  scoreThisMonth: number;
  scoreAllTime: number;
  isCurrentUser?: boolean;
}

// Pre-defined top citizen profiles per city (with Chennai explicitly tailored to Ward 112)
const TOP_CITIZENS_BY_CITY: Record<string, LeaderboardUser[]> = {
  Bengaluru: [
    { id: "b1", name: "Ramesh Gowda", badge: "Namma Warrior", scoreThisMonth: 420, scoreAllTime: 2420 },
    { id: "b2", name: "Priya Hegde", badge: "Clean-Green Boss", scoreThisMonth: 380, scoreAllTime: 1980 },
    { id: "b3", name: "Dr. Kiran Kumar", badge: "Civic Champion", scoreThisMonth: 310, scoreAllTime: 1850 },
    { id: "b4", name: "Amit Patel", badge: "Traffic Watchdog", scoreThisMonth: 250, scoreAllTime: 1420 },
    { id: "b5", name: "Vikram Prasad", badge: "Pothole Knight", scoreThisMonth: 180, scoreAllTime: 1210 }
  ],
  Hyderabad: [
    { id: "h1", name: "Rajesh Kumar", badge: "Eco-Warrior", scoreThisMonth: 430, scoreAllTime: 2510 },
    { id: "h2", name: "Priya Sharma", badge: "Litter-Fighter", scoreThisMonth: 375, scoreAllTime: 1950 },
    { id: "h3", name: "Ananya Reddy", badge: "Road-Watch Captain", scoreThisMonth: 315, scoreAllTime: 1780 },
    { id: "h4", name: "Dr. Kiran Rao", badge: "Clean-Hyd Pioneer", scoreThisMonth: 240, scoreAllTime: 1450 },
    { id: "h5", name: "Karthik Rao", badge: "Safety Warden", scoreThisMonth: 190, scoreAllTime: 1180 }
  ],
  Chennai: [
    { id: "c1", name: "Karthik Raja", badge: "Ward 112 Champion", scoreThisMonth: 410, scoreAllTime: 2390 },
    { id: "c2", name: "Janani Srinivasan", badge: "Sewer Patrol Guru", scoreThisMonth: 390, scoreAllTime: 2010 },
    { id: "c3", name: "Murugan Swamy", badge: "Kodambakkam Green Guard", scoreThisMonth: 295, scoreAllTime: 1650 },
    { id: "c4", name: "Aarthi Krishnan", badge: "Santhome Watch", scoreThisMonth: 230, scoreAllTime: 1390 },
    { id: "c5", name: "Siddharth Rajan", badge: "Pothole Fighter", scoreThisMonth: 185, scoreAllTime: 1150 }
  ],
  Mumbai: [
    { id: "m1", name: "Sachin Kulkarni", badge: "Chowpatty Hero", scoreThisMonth: 440, scoreAllTime: 2650 },
    { id: "m2", name: "Priya Mehta", badge: "Green-Bandra Lead", scoreThisMonth: 360, scoreAllTime: 1890 },
    { id: "m3", name: "Rohan Deshmukh", badge: "Street Patrol", scoreThisMonth: 320, scoreAllTime: 1720 },
    { id: "m4", name: "Sneha Sawant", badge: "Local Ecologist", scoreThisMonth: 255, scoreAllTime: 1490 },
    { id: "m5", name: "Vikram Joshi", badge: "Sewer Monitor", scoreThisMonth: 195, scoreAllTime: 1240 }
  ],
  Kochi: [
    { id: "k1", name: "Dr. Mathew Joseph", badge: "Metro-Clean Envoy", scoreThisMonth: 405, scoreAllTime: 2280 },
    { id: "k2", name: "Priya Menon", badge: "Vembanad Watch", scoreThisMonth: 350, scoreAllTime: 1850 },
    { id: "k3", name: "Anoop George", badge: "Waste Inspector", scoreThisMonth: 300, scoreAllTime: 1620 },
    { id: "k4", name: "Sneha Thomas", badge: "Civic Alert Pro", scoreThisMonth: 245, scoreAllTime: 1410 },
    { id: "k5", name: "Vikram Varghese", badge: "Aqua Conservator", scoreThisMonth: 175, scoreAllTime: 1190 }
  ]
};

const DEFAULT_LEADERBOARD: LeaderboardUser[] = [
  { id: "d1", name: "Rajesh Kumar", badge: "Eco-Warrior", scoreThisMonth: 410, scoreAllTime: 2350 },
  { id: "d2", name: "Priya Sharma", badge: "Litter-Fighter", scoreThisMonth: 360, scoreAllTime: 1910 },
  { id: "d3", name: "Amit Patel", badge: "Traffic Watchdog", scoreThisMonth: 290, scoreAllTime: 1620 },
  { id: "d4", name: "Sneha Gupta", badge: "Clean-Air Advocate", scoreThisMonth: 220, scoreAllTime: 1350 },
  { id: "d5", name: "Vikram Prasad", badge: "Civic General", scoreThisMonth: 170, scoreAllTime: 1100 }
];

export default function LocalLeaderboard({ isOpen, onClose }: LocalLeaderboardProps) {
  const navigate = useNavigate();
  const { userProfile } = useAuthStore();
  const { city } = useLocationStore();
  const [activeTab, setActiveTab] = useState<"month" | "allTime" | "rewards">("month");

  // Dynamically calculate the combined ranking list including the current user
  const leaderboardList = useMemo(() => {
    // Get baseline top performers for current city
    const baseCitizens = TOP_CITIZENS_BY_CITY[city] || DEFAULT_LEADERBOARD;
    
    // Map current user profile as a user entry
    const userScore = userProfile?.civicScore ?? 120;
    
    // Extrapolate monthly score for current user realistically based on total points
    const userScoreThisMonth = Math.max(15, Math.floor(userScore * 0.35));
    const userScoreAllTime = userScore;

    const highestBadge = (() => {
      const badges = userProfile?.badges || [];
      if (badges.includes("pothole_patrol_3")) return "🏗️ Pothole Patrol Master";
      if (badges.includes("street_guardian_3")) return "⚜️ Street Guardian Legend";
      if (badges.includes("sla_enforcer_3")) return "💥 SLA Enforcer Supreme";
      if (badges.includes("pothole_patrol_2")) return "🛠️ Pothole Patrol II";
      if (badges.includes("street_guardian_2")) return "🏰 Street Guardian Pro";
      if (badges.includes("sla_enforcer_2")) return "⚡ SLA Enforcer Pro";
      if (badges.includes("pothole_patrol_1")) return "🕳️ Pothole Patrol I";
      if (badges.includes("street_guardian_1")) return "🛡️ Street Guardian I";
      if (badges.includes("sla_enforcer_1")) return "⚖️ SLA Enforcer I";
      return "Active Reporter";
    })();

    const currentUserEntry: LeaderboardUser = {
      id: "current-user",
      name: userProfile?.displayName || userProfile?.email?.split("@")[0] || "You (Citizen)",
      badge: highestBadge,
      photoURL: userProfile?.photoURL || undefined,
      scoreThisMonth: userScoreThisMonth,
      scoreAllTime: userScoreAllTime,
      isCurrentUser: true
    };

    // Combine and sort
    const combined = [...baseCitizens, currentUserEntry];
    
    if (activeTab === "month") {
      combined.sort((a, b) => b.scoreThisMonth - a.scoreThisMonth);
    } else {
      combined.sort((a, b) => b.scoreAllTime - a.scoreAllTime);
    }

    // Add explicit ranking index
    return combined.map((item, index) => ({
      ...item,
      rank: index + 1
    }));
  }, [city, userProfile, activeTab]);

  // Find current user's entry for highlight details
  const currentUserRankDetails = useMemo(() => {
    return leaderboardList.find(item => item.isCurrentUser);
  }, [leaderboardList]);

  // Get user initials for display
  const getUserInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-100 flex items-end justify-center sm:items-center p-0 sm:p-4">
          {/* Backdrop blur/shadow */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
          />

          {/* Leaderboard Drawer / Modal */}
          <motion.div
            initial={{ y: "100%", opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0.5 }}
            transition={{ type: "spring", damping: 25, stiffness: 220 }}
            className="relative bg-white w-full max-w-md rounded-t-[32px] sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[600px] border border-slate-100 z-101"
            id="local-leaderboard-drawer"
          >
            {/* Top decorative handle for mobile swipe */}
            <div className="w-12 h-1 bg-slate-200 rounded-full mx-auto my-3 shrink-0 sm:hidden" />

            {/* Header section */}
            <div className="px-6 pb-4 pt-1 sm:pt-6 border-b border-slate-100 bg-slate-50/40 relative">
              <button
                onClick={onClose}
                className="absolute right-4 top-2 sm:top-5 p-1.5 rounded-full hover:bg-slate-200/60 text-slate-400 hover:text-slate-700 transition-colors active:scale-95 cursor-pointer"
                title="Close"
              >
                <X size={16} className="stroke-[2.5]" />
              </button>

              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 bg-amber-50 rounded-xl border border-amber-200/60 flex items-center justify-center text-amber-500 shadow-sm shrink-0">
                  <Trophy size={18} className="fill-amber-100 stroke-[2]" />
                </div>
                <div className="text-left">
                  <span className="text-[9px] font-black text-indigo-600 uppercase tracking-widest flex items-center gap-1">
                    <MapPin size={10} className="stroke-[2.5]" />
                    {city === "Chennai" ? "Chennai Ward 112" : `${city} Region`}
                  </span>
                  <h3 className="text-base font-black text-slate-900 tracking-tight leading-none mt-1">
                    {city === "Chennai" ? "Ward 112 Leaderboard" : "Local Leaderboard"}
                  </h3>
                </div>
              </div>

              {/* Interactive Sliding Tabs */}
              <div className="mt-4 bg-slate-100 p-1 rounded-xl flex gap-1">
                <button
                  onClick={() => setActiveTab("month")}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[9px] font-black tracking-wider uppercase transition-all duration-200 cursor-pointer ${
                    activeTab === "month"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  id="leaderboard-tab-month"
                >
                  <Calendar size={11} className="stroke-[2.5]" />
                  <span>Month</span>
                </button>
                <button
                  onClick={() => setActiveTab("allTime")}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[9px] font-black tracking-wider uppercase transition-all duration-200 cursor-pointer ${
                    activeTab === "allTime"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  id="leaderboard-tab-alltime"
                >
                  <Sparkles size={11} className="stroke-[2.5]" />
                  <span>All-Time</span>
                </button>
                <button
                  onClick={() => setActiveTab("rewards")}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[9px] font-black tracking-wider uppercase transition-all duration-200 cursor-pointer ${
                    activeTab === "rewards"
                      ? "bg-white text-indigo-700 shadow-xs animate-pulse"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  id="leaderboard-tab-rewards"
                >
                  <Award size={11} className="stroke-[2.5]" />
                  <span>Rewards 🎁</span>
                </button>
              </div>
            </div>

            {/* Scrollable citizen rankings list */}
            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2 min-h-0 bg-slate-50/50">
              {activeTab === "rewards" ? (
                (() => {
                  const userScore = userProfile?.civicScore ?? 120;
                  
                  // Determine user tier & details
                  let tierDetails = {
                    name: "Bronze Sentinel",
                    color: "text-amber-600 bg-amber-50 border-amber-200",
                    nextTier: "Silver Guardian",
                    nextTierPoints: 51,
                    progress: (userScore / 50) * 100,
                    description: "Starting your journey to purify our civic spaces."
                  };

                  if (userScore > 50 && userScore <= 150) {
                    tierDetails = {
                      name: "Silver Guardian",
                      color: "text-slate-700 bg-slate-50 border-slate-200",
                      nextTier: "Gold Champion",
                      nextTierPoints: 151,
                      progress: ((userScore - 51) / (150 - 51)) * 100,
                      description: "An active guardian driving critical local ward resolutions."
                    };
                  } else if (userScore > 150 && userScore <= 300) {
                    tierDetails = {
                      name: "Gold Champion",
                      color: "text-amber-500 bg-amber-50/50 border-amber-200",
                      nextTier: "Civic Legend",
                      nextTierPoints: 301,
                      progress: ((userScore - 151) / (300 - 151)) * 100,
                      description: "A major pillar of the community directing municipal priorities."
                    };
                  } else if (userScore > 300) {
                    tierDetails = {
                      name: "Civic Legend",
                      color: "text-indigo-600 bg-indigo-50 border-indigo-200",
                      nextTier: "Max Tier Achieved 🎉",
                      nextTierPoints: 301,
                      progress: 100,
                      description: "A legendary figure whose civic alerts command instantaneous attention."
                    };
                  }

                  return (
                    <div className="space-y-4 text-left">
                      {/* Current standing card */}
                      <div className="bg-gradient-to-br from-indigo-950 to-slate-900 text-white rounded-2xl p-4 shadow-md border border-indigo-900">
                        <div className="flex justify-between items-start">
                          <div>
                            <span className="text-[8px] font-extrabold uppercase tracking-widest text-indigo-300">Your Standing</span>
                            <h4 className="text-sm font-black mt-0.5 text-white">{tierDetails.name}</h4>
                            <p className="text-[9.5px] text-indigo-200 mt-1 leading-normal font-bold max-w-[210px]">
                              {tierDetails.description}
                            </p>
                          </div>
                          <div className="text-right">
                            <div className="text-base font-black font-mono text-amber-300 leading-none">
                              {userScore} <span className="text-[8px] text-white">PTS</span>
                            </div>
                            <span className="text-[7px] text-indigo-300 font-extrabold uppercase tracking-wider block mt-1">
                              Current Score
                            </span>
                          </div>
                        </div>

                        {/* Progress slider */}
                        <div className="mt-4 pt-0.5">
                          <div className="flex justify-between text-[8px] font-bold text-indigo-200 mb-1">
                            <span>Level Progress</span>
                            <span>{userScore} / {tierDetails.nextTierPoints} PTS</span>
                          </div>
                          <div className="w-full h-1.5 bg-indigo-950/80 rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-gradient-to-r from-emerald-400 to-indigo-400 rounded-full transition-all duration-500"
                              style={{ width: `${Math.min(100, Math.max(5, tierDetails.progress))}%` }}
                            />
                          </div>
                          {userScore < 301 && (
                            <p className="text-[8.5px] text-indigo-300 font-bold mt-1.5 flex items-center gap-1">
                              <Sparkles size={9} className="text-amber-300 animate-spin" />
                              Need <span className="text-white font-black">{tierDetails.nextTierPoints - userScore} PTS</span> to unlock <span className="text-white font-black">{tierDetails.nextTier}</span>!
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Marketplace CTA Button */}
                      <button
                        onClick={() => {
                          onClose();
                          navigate("/rewards");
                        }}
                        className="w-full inline-flex items-center justify-between px-4 py-3.5 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-black text-xs rounded-2xl transition-all duration-300 transform active:scale-95 shadow-md shadow-indigo-600/15 uppercase tracking-wider cursor-pointer"
                        id="leaderboard-go-to-rewards-btn"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm">🎁</span>
                          <span>Civic Rewards Marketplace</span>
                        </div>
                        <ChevronRight size={14} className="stroke-[3]" />
                      </button>

                      {/* Rewards Breakdown Header */}
                      <div className="flex items-center gap-1.5 px-1 pt-1">
                        <Shield size={12} className="text-indigo-600 stroke-[2.5]" />
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">Impact Tiers & Perks</span>
                      </div>

                      {/* Dynamic Tier Cards */}
                      <div className="space-y-3 pb-2">
                        {/* Bronze Sentinel */}
                        <div className={`p-3 rounded-2xl border transition-all ${userScore >= 0 ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-50/50 border-slate-100 opacity-60'}`}>
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center font-black text-[10px] ${userScore >= 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-400'}`}>
                                I
                              </div>
                              <div className="text-left">
                                <h5 className="text-[10.5px] font-black text-slate-800 flex items-center gap-1 leading-none">
                                  Bronze Sentinel
                                  {userScore >= 0 && <span className="text-[7px] font-black text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded uppercase">Unlocked</span>}
                                </h5>
                                <p className="text-[7.5px] text-slate-400 font-extrabold uppercase tracking-wider mt-0.5">0 - 50 PTS</p>
                              </div>
                            </div>
                            {userScore >= 0 ? <Check size={14} className="text-emerald-500 stroke-[3]" /> : <Lock size={12} className="text-slate-400" />}
                          </div>
                          <div className="mt-2 pl-8 space-y-1.5 border-l-2 border-slate-100">
                            <div className="flex items-start gap-1.5 text-[9.5px] text-slate-600 font-bold leading-normal">
                              <span className="text-amber-500 text-xs leading-none">🎖️</span>
                              <p>Bronze Citizen digital profile badge on public boards</p>
                            </div>
                            <div className="flex items-start gap-1.5 text-[9.5px] text-slate-600 font-bold leading-normal">
                              <span className="text-indigo-500 text-xs leading-none">📢</span>
                              <p>Submit voice-enabled reports for instant transcription</p>
                            </div>
                          </div>
                        </div>

                        {/* Silver Guardian */}
                        <div className={`p-3 rounded-2xl border transition-all ${userScore >= 51 ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-50/50 border-slate-100 opacity-65'}`}>
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center font-black text-[10px] ${userScore >= 51 ? 'bg-slate-200 text-slate-800' : 'bg-slate-100 text-slate-400'}`}>
                                II
                              </div>
                              <div className="text-left">
                                <h5 className="text-[10.5px] font-black text-slate-800 flex items-center gap-1 leading-none">
                                  Silver Guardian
                                  {userScore >= 51 && <span className="text-[7px] font-black text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded uppercase">Unlocked</span>}
                                </h5>
                                <p className="text-[7.5px] text-slate-400 font-extrabold uppercase tracking-wider mt-0.5">51 - 150 PTS</p>
                              </div>
                            </div>
                            {userScore >= 51 ? <Check size={14} className="text-emerald-500 stroke-[3]" /> : <Lock size={12} className="text-slate-400" />}
                          </div>
                          <div className="mt-2 pl-8 space-y-1.5 border-l-2 border-slate-100">
                            <div className="flex items-start gap-1.5 text-[9.5px] text-slate-600 font-bold leading-normal">
                              <span className="text-indigo-500 text-xs leading-none">🛡️</span>
                              <p>Silver Guardian Badge: community recognition in Chennai Ward 112</p>
                            </div>
                            <div className="flex items-start gap-1.5 text-[9.5px] text-slate-600 font-bold leading-normal">
                              <span className="text-amber-500 text-xs leading-none">⚡</span>
                              <p><span className="text-indigo-600 font-black">Priority Routing (1.5x SLA acceleration)</span>: Your tickets bypass the standard queue directly to municipal crews!</p>
                            </div>
                          </div>
                        </div>

                        {/* Gold Champion */}
                        <div className={`p-3 rounded-2xl border transition-all ${userScore >= 151 ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-50/50 border-slate-100 opacity-70'}`}>
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center font-black text-[10px] ${userScore >= 151 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-400'}`}>
                                III
                              </div>
                              <div className="text-left">
                                <h5 className="text-[10.5px] font-black text-slate-800 flex items-center gap-1 leading-none">
                                  Gold Champion
                                  {userScore >= 151 && <span className="text-[7px] font-black text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded uppercase">Unlocked</span>}
                                </h5>
                                <p className="text-[7.5px] text-slate-400 font-extrabold uppercase tracking-wider mt-0.5">151 - 300 PTS</p>
                              </div>
                            </div>
                            {userScore >= 151 ? <Check size={14} className="text-emerald-500 stroke-[3]" /> : <Lock size={12} className="text-slate-400" />}
                          </div>
                          <div className="mt-2 pl-8 space-y-1.5 border-l-2 border-slate-100">
                            <div className="flex items-start gap-1.5 text-[9.5px] text-slate-600 font-bold leading-normal">
                              <span className="text-amber-500 text-xs leading-none">🌟</span>
                              <p>Gold profile aura on your reports making them stand out</p>
                            </div>
                            <div className="flex items-start gap-1.5 text-[9.5px] text-slate-600 font-bold leading-normal">
                              <span className="text-emerald-500 text-xs leading-none">🚨</span>
                              <p><span className="text-indigo-600 font-black">Super-Priority Routing</span>: Automatic -24 hours on any SLA timelines for your reports</p>
                            </div>
                          </div>
                        </div>

                        {/* Civic Legend */}
                        <div className={`p-3 rounded-2xl border transition-all ${userScore >= 301 ? 'bg-white border-indigo-200 shadow-xs' : 'bg-slate-50/50 border-slate-100 opacity-70'}`}>
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <div className={`w-6 h-6 rounded-lg flex items-center justify-center font-black text-[10px] ${userScore >= 301 ? 'bg-indigo-100 text-indigo-800 animate-bounce' : 'bg-slate-100 text-slate-400'}`}>
                                👑
                              </div>
                              <div className="text-left">
                                <h5 className="text-[10.5px] font-black text-slate-800 flex items-center gap-1 leading-none">
                                  Civic Legend
                                  {userScore >= 301 && <span className="text-[7px] font-black text-indigo-600 bg-indigo-50 px-1 py-0.5 rounded uppercase">Unlocked</span>}
                                </h5>
                                <p className="text-[7.5px] text-slate-400 font-extrabold uppercase tracking-wider mt-0.5">301+ PTS</p>
                              </div>
                            </div>
                            {userScore >= 301 ? <Check size={14} className="text-emerald-500 stroke-[3]" /> : <Lock size={12} className="text-slate-400" />}
                          </div>
                          <div className="mt-2 pl-8 space-y-1.5 border-l-2 border-slate-100">
                            <div className="flex items-start gap-1.5 text-[9.5px] text-slate-600 font-bold leading-normal">
                              <span className="text-indigo-600 text-xs leading-none">📰</span>
                              <p>Featured in Chennai Ward 112 Monthly newsletter spotlight</p>
                            </div>
                            <div className="flex items-start gap-1.5 text-[9.5px] text-slate-600 font-bold leading-normal">
                              <span className="text-amber-500 text-xs leading-none">🏛️</span>
                              <p>Annual Ward Honor Council Dinner Invitation with District Mayor</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                leaderboardList.map((item) => {
                  const isUser = item.isCurrentUser;
                  const points = activeTab === "month" ? item.scoreThisMonth : item.scoreAllTime;
                  
                  // Styling per rank tier
                  let rankStyle = "bg-slate-100 text-slate-700 border-slate-200";
                  let rankVisual = <span>{item.rank}</span>;
                  
                  if (item.rank === 1) {
                    rankStyle = "bg-amber-50 text-amber-700 border-amber-200 font-black scale-105";
                    rankVisual = <Medal size={12} className="fill-amber-100 stroke-[2.5] text-amber-500" />;
                  } else if (item.rank === 2) {
                    rankStyle = "bg-slate-100 text-slate-700 border-slate-200 font-black";
                    rankVisual = <Medal size={12} className="fill-slate-50 stroke-[2.5] text-slate-500" />;
                  } else if (item.rank === 3) {
                    rankStyle = "bg-amber-50/40 text-amber-800/80 border-amber-150 font-black";
                    rankVisual = <Medal size={12} className="fill-amber-50/20 stroke-[2.5] text-amber-700/80" />;
                  }

                  return (
                    <motion.div
                      key={item.id}
                      layoutId={`leaderboard-item-${item.id}`}
                      className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all ${
                        isUser
                          ? "bg-indigo-600 border-indigo-700 text-white shadow-md shadow-indigo-600/10 ring-2 ring-indigo-400"
                          : "bg-white hover:bg-slate-50 border-slate-150/80 text-slate-800 shadow-xs"
                      }`}
                    >
                      {/* Rank Badge & Citizen Identity */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-6 h-6 rounded-lg border flex items-center justify-center text-[10px] font-black shrink-0 ${
                          isUser 
                            ? "bg-white/20 border-white/20 text-white" 
                            : rankStyle
                        }`}>
                          {rankVisual}
                        </div>

                        {/* Avatar picture or formatted initials */}
                        <div className="relative shrink-0">
                          {item.photoURL ? (
                            <img
                              src={item.photoURL}
                              alt={item.name}
                              className={`w-8.5 h-8.5 object-cover rounded-full border ${
                                isUser ? "border-white/30" : "border-slate-150"
                              }`}
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className={`w-8.5 h-8.5 rounded-full flex items-center justify-center font-black text-[9px] border ${
                              isUser
                                ? "bg-white/10 border-white/20 text-white"
                                : "bg-slate-100 border-slate-200 text-slate-700"
                            }`}>
                              {getUserInitials(item.name)}
                            </div>
                          )}
                          
                          {/* Status crown decoration for Rank 1 */}
                          {item.rank === 1 && (
                            <span className="absolute -top-1.5 -right-1.5 text-[9px] drop-shadow-sm rotate-12">
                              👑
                            </span>
                          )}
                        </div>

                        {/* Name and special civic title badge */}
                        <div className="text-left min-w-0">
                          <h4 className="text-[11px] font-black truncate leading-tight flex items-center gap-1.5">
                            <span>{item.name}</span>
                            {isUser && (
                              <span className="shrink-0 bg-white/20 text-white text-[7.5px] font-black px-1.5 py-0.5 rounded-md uppercase tracking-wide">
                                You
                              </span>
                            )}
                          </h4>
                          <p className={`text-[8.5px] truncate mt-0.5 font-bold ${
                            isUser ? "text-indigo-200" : "text-slate-400"
                          }`}>
                            {item.badge}
                          </p>
                        </div>
                      </div>

                      {/* Score section */}
                      <div className="text-right shrink-0 ml-2">
                        <div className="text-[11px] font-black font-mono leading-none">
                          {points.toLocaleString()}
                        </div>
                        <div className={`text-[7px] font-extrabold uppercase tracking-widest mt-0.5 ${
                          isUser ? "text-indigo-200" : "text-slate-400"
                        }`}>
                          Civic Points
                        </div>
                      </div>
                    </motion.div>
                  );
                })
              )}
            </div>

            {/* Dynamic Bottom Footer - showing current user rank snippet or tier indicator */}
            {activeTab === "rewards" ? (
              <div className="p-4 border-t border-slate-150 bg-slate-900 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 bg-indigo-500/20 border border-indigo-400/30 rounded-lg flex items-center justify-center text-indigo-300">
                    🎁
                  </div>
                  <div className="text-left">
                    <p className="text-[7.5px] text-slate-400 font-extrabold uppercase tracking-wider leading-none">Your Status</p>
                    <p className="text-[10px] font-black text-white mt-1 leading-none">
                      Rewards Engine Active
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 bg-emerald-600 border border-emerald-500 px-3 py-1.5 rounded-xl">
                  <Zap size={11} className="text-white animate-pulse" />
                  <span className="text-[9px] font-black uppercase tracking-wide text-white">
                    Priority Queue Active
                  </span>
                </div>
              </div>
            ) : (
              currentUserRankDetails && (
                <div className="p-4 border-t border-slate-150 bg-slate-900 text-white flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2.5">
                    <div className="h-7 w-7 bg-indigo-500/20 border border-indigo-400/30 rounded-lg flex items-center justify-center font-black text-[10px] text-indigo-300">
                      #{currentUserRankDetails.rank}
                    </div>
                    <div className="text-left">
                      <p className="text-[7.5px] text-slate-400 font-extrabold uppercase tracking-wider leading-none">Your Rank</p>
                      <p className="text-[10px] font-black text-white mt-1 leading-none">
                        Active Citizen
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 bg-indigo-600 border border-indigo-500 px-3 py-1.5 rounded-xl">
                    <TrendingUp size={11} className="text-emerald-300" />
                    <span className="text-[9px] font-black uppercase tracking-wide">
                      {activeTab === "month" 
                        ? `${currentUserRankDetails.scoreThisMonth} pts this month`
                        : `${currentUserRankDetails.scoreAllTime} pts total`
                      }
                    </span>
                  </div>
                </div>
              )
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
