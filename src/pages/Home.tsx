import { useState, useEffect } from "react";
import { getReports, triggerStatusShift } from "../api";
import { useAuthStore } from "../store/authStore";
import { useNotificationStore } from "../store/notificationStore";
import { useOfflineStore } from "../store/offlineStore";
import { useLanguageStore, getActiveNativeLanguageConfig, translations } from "../store/languageStore";
import { useLocationStore } from "../store/locationStore";
import { decodePincode } from "../utils/pincodeRouter";
import { CITIES_CONFIG } from "../utils/geo";
import { Report } from "../types";
import ReportCard from "../components/reports/ReportCard";
import { Bell, Search, Shield, ChevronRight, TrendingUp, AlertTriangle, X, CheckCheck, BellOff, MessageSquare, ThumbsUp, Radio, WifiOff, Trash2, Camera, Mic, HelpCircle, RefreshCw, SlidersHorizontal, MapPin, ChevronDown, Check, LogOut, Globe, Menu, Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ReportFeedSkeleton } from "../components/common/Skeletons";
import NearbyUpdates from "../components/reports/NearbyUpdates";
import CommunityTips from "../components/home/CommunityTips";
import { LEVELS } from "../components/profile/CivicScore";
import { motion, AnimatePresence } from "motion/react";
import LocalLeaderboard from "../components/profile/LocalLeaderboard";
import MunicipalOfficerDashboard from "../components/home/MunicipalOfficerDashboard";
import EmergencyHazardAlert from "../components/home/EmergencyHazardAlert";

function formatRelativeTime(dateString: string) {
  const diffMs = Date.now() - new Date(dateString).getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

export default function Home() {
  const navigate = useNavigate();
  const { userProfile, logout } = useAuthStore();
  const { city, setCity, coordinates } = useLocationStore();

  const userScore = userProfile?.civicScore ?? 120;
  const currentLevel = LEVELS.find((l) => userScore >= l.min && userScore <= l.max) || LEVELS[0];
  const userInitials = userProfile?.displayName
    ? userProfile.displayName.substring(0, 1).toUpperCase()
    : userProfile?.email
    ? userProfile.email.substring(0, 1).toUpperCase()
    : "U";

  const getTierGlowClass = (score: number) => {
    if (score >= 1000) return "shadow-purple-500/50 ring-purple-400/80 animate-pulse";
    if (score >= 600) return "shadow-violet-500/40 ring-violet-400/80";
    if (score >= 300) return "shadow-teal-500/40 ring-teal-400/80";
    if (score >= 100) return "shadow-indigo-500/40 ring-indigo-400/80";
    return "shadow-slate-500/30 ring-slate-400/50";
  };
  const { language, toggleLanguage, t } = useLanguageStore();
  const { notifications, unreadCount, fetchNotifications, markAsRead, markAllAsRead } = useNotificationStore();
  const { pendingReports, isOnline, deleteOfflineReport } = useOfflineStore();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchTerm] = useState("");
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [filterUnreadOnly, setFilterUnreadOnly] = useState(false);
  
  // Failsafe PIN Code Router States
  const [homePincode, setHomePincode] = useState("");

  const handleResolveHomePincode = (codeToResolve?: string) => {
    const code = codeToResolve || homePincode;
    if (!code || code.trim().length !== 6) {
      if (!codeToResolve) {
        toast.error("Please enter a valid 6-digit PIN code");
      }
      return;
    }
    const decoded = decodePincode(code);
    if (decoded) {
      // Update global location store
      useLocationStore.setState({
        city: decoded.region,
        state: decoded.state,
        coordinates: decoded.coordinates
      });

      // Update global language store
      useLanguageStore.setState({
        language: decoded.languageCode
      });

      // Update localStorage so components like NearbyUpdates can pick up
      localStorage.setItem("fixmystreet_user_loc", JSON.stringify(decoded.coordinates));

      toast.success(`PIN Code resolved: ${decoded.region}, ${decoded.state} (${decoded.languageName})`);
      setHomePincode("");
    } else {
      if (!codeToResolve) {
        toast.error("Unsupported or invalid PIN code. Please verify.");
      }
    }
  };

  // Instantly decode PIN code when 6 digits are typed in Home
  useEffect(() => {
    if (homePincode && homePincode.trim().length === 6) {
      handleResolveHomePincode(homePincode);
    }
  }, [homePincode]);
  const filteredNotifications = filterUnreadOnly ? notifications.filter((n) => !n.read) : notifications;
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isRegionDropdownOpen, setIsRegionDropdownOpen] = useState(false);
  const [showHighPriorityOnly, setShowHighPriorityOnly] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isStatsExpanded, setIsStatsExpanded] = useState(false);
  const [isOfficerMode, setIsOfficerMode] = useState(() => localStorage.getItem("fixmystreet_officer_mode") === "true");

  const toggleOfficerMode = () => {
    const nextVal = !isOfficerMode;
    setIsOfficerMode(nextVal);
    localStorage.setItem("fixmystreet_officer_mode", String(nextVal));
    toast.success(nextVal ? "👮 Officer Mode Activated! Welcome, Inspector." : "Citizen Mode Activated. Thank you!");
  };

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstallable(false);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log(`User installation response: ${outcome}`);
    setDeferredPrompt(null);
    setIsInstallable(false);
  };

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const fetchFeed = async () => {
    setLoading(true);
    try {
      const filters: any = {};
      if (activeFilter !== "all") {
        filters.status = activeFilter;
      }
      if (selectedCategory !== "all") {
        filters.category = selectedCategory;
      }
      filters.city = city;
      if (coordinates) {
        filters.lat = coordinates.lat;
        filters.lng = coordinates.lng;
      }
      const result = await getReports(filters);
      setReports(result);
    } catch (err) {
      toast.error("Failed to load reports feed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeed();
  }, [activeFilter, selectedCategory, city, coordinates]);

  const filteredReports = reports.filter((r) => {
    // 1. Status Filter (Client-side backup & offline caching fallback)
    if (activeFilter !== "all" && r.status !== activeFilter) return false;

    // 2. Category Filter (Client-side backup & offline caching fallback)
    if (selectedCategory !== "all" && r.category !== selectedCategory) return false;

    // 3. High Priority Filter
    if (showHighPriorityOnly && !r.isHighPriority) return false;

    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;

    // 4. Report ID check
    const matchesId = r.id.toLowerCase().includes(query);

    // 5. Keyword check (title, description, category, and localized state-language/alternate category strings)
    const catKey = `category_${r.category}`;
    const nativeLangConfig = getActiveNativeLanguageConfig();
    const activeNativeCategory = translations[nativeLangConfig.code]?.[catKey as keyof typeof translations[typeof nativeLangConfig.code]] || "";
    const categoryLocal = (r as any).category_local || "";
    
    // Also support checking other native translations to prevent empty states
    const otherLocalCategories = Object.keys(translations).map(lang => {
      const transObj = (translations as any)[lang];
      return transObj ? transObj[catKey] : "";
    }).filter(Boolean);

    const matchesKeyword =
      r.title.toLowerCase().includes(query) ||
      r.description.toLowerCase().includes(query) ||
      r.category.toLowerCase().includes(query) ||
      activeNativeCategory.toLowerCase().includes(query) ||
      categoryLocal.toLowerCase().includes(query) ||
      otherLocalCategories.some(lc => lc.toLowerCase().includes(query));

    // 6. Location check (address, ward, pincode, city)
    const matchesLocation =
      r.location.address.toLowerCase().includes(query) ||
      (r.location.ward && r.location.ward.toLowerCase().includes(query)) ||
      (r.location.pincode && r.location.pincode.toLowerCase().includes(query)) ||
      (r.location.city && r.location.city.toLowerCase().includes(query));

    return matchesId || matchesKeyword || matchesLocation;
  });

  const filters = [
    { id: "all", label: t("allComplaints") },
    { id: "open", label: t("open") },
    { id: "in_progress", label: t("inProgress") },
    { id: "resolved", label: t("resolved") },
  ];

  const categoryFilters = [
    { id: "all", label: "All Hazards", emoji: "📋" },
    { id: "pothole", label: "Potholes & Roads", emoji: "🛣️" },
    { id: "garbage", label: "Garbage & Waste", emoji: "🧹" },
    { id: "sewage", label: "Sewage & Drainage", emoji: "🚰" },
    { id: "streetlight", label: "Streetlights", emoji: "💡" },
    { id: "flooding", label: "Flooding & Water", emoji: "🌊" },
    { id: "encroachment", label: "Encroachments", emoji: "🚧" },
    { id: "other", label: "Other Issues", emoji: "⚙️" },
  ];

  // Calculation of ESTIMATED CITIZENS HELPED
  const myReportsInFeed = reports.filter(r => r.reporterId === userProfile?.uid);
  const totalUpvotes = myReportsInFeed.reduce((sum, r) => sum + (r.upvotes || 0), 0);
  const totalViews = myReportsInFeed.reduce((sum, r) => sum + (r.viewsCount || 0), 0);
  const totalResolved = myReportsInFeed.filter(r => r.status === "resolved").length;
  
  const baseEstimate = ((userProfile?.reportsCount || 0) * 15) + (totalResolved * 150) + Math.max(0, ((userProfile?.civicScore || 0) - (userProfile?.reportsCount || 0) * 10) * 10);
  const estimatedHelped = Math.max(baseEstimate, (totalUpvotes * 10) + totalViews + (totalResolved * 150));

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {/* Refactored Header with proper padding & spacing */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 px-4 py-3 shadow-[0_2px_12px_rgba(15,23,42,0.02)]">
        <div className="flex items-center justify-between max-w-lg mx-auto w-full">
          {/* App Logo */}
          <div className="flex items-center gap-1.5 shrink-0" id="header-brand-logo">
            <span className="text-xl">🏗️</span>
            <span className="text-base font-black tracking-tight text-slate-900 font-display">
              {t("brandName")}
            </span>
          </div>

          {/* Active Region Selector */}
          <div className="relative z-10" id="header-region-selector">
            <button
              onClick={() => {
                setIsRegionDropdownOpen(!isRegionDropdownOpen);
                setIsProfileOpen(false);
                setIsNotifOpen(false);
              }}
              className="flex items-center gap-1 bg-slate-50 hover:bg-slate-100 active:scale-95 transition-all px-2.5 py-1.5 rounded-xl border border-slate-200 text-[10px] font-black text-slate-700 tracking-wide uppercase cursor-pointer"
            >
              <MapPin size={11} className="text-indigo-600 stroke-[2.5]" />
              <span>{city}</span>
              <ChevronDown size={10} className={`text-slate-400 transition-transform duration-200 ${isRegionDropdownOpen ? "rotate-180" : ""}`} />
            </button>

            {/* Dropdown Options for Active Cities */}
            <AnimatePresence>
              {isRegionDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsRegionDropdownOpen(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    className="absolute left-1/2 -translate-x-1/2 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden divide-y divide-slate-100"
                    id="region-dropdown-menu"
                  >
                    <div className="px-3 py-1.5 bg-slate-50 text-[8.5px] font-black uppercase tracking-wider text-slate-400">
                      🌍 Select Region
                    </div>
                    {Object.values(CITIES_CONFIG).map((cityItem) => {
                      const isSelected = cityItem.name === city;
                      return (
                        <button
                          key={cityItem.name}
                          onClick={() => {
                            setCity(cityItem.name);
                            setIsRegionDropdownOpen(false);
                            toast.success(`Active region changed to ${cityItem.name}`);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                            isSelected 
                              ? "bg-indigo-50 text-indigo-700 font-extrabold" 
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="text-left">
                            <span className="block leading-none text-[11px]">{cityItem.name}</span>
                            <span className="text-[8px] text-slate-400 font-medium">{cityItem.state}</span>
                          </div>
                          {isSelected && <Check size={11} className="text-indigo-600 stroke-[3]" />}
                        </button>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Action Row: Notifications & Profile Trigger */}
          <div className="flex items-center gap-1.5">
            {/* Notification Bell with Pull-Out Drawer */}
            <div>
              <button
                onClick={() => {
                  setIsNotifOpen(!isNotifOpen);
                  setIsProfileOpen(false);
                  setIsRegionDropdownOpen(false);
                }}
                className={`relative p-2 rounded-xl border transition-all h-8.5 w-8.5 flex items-center justify-center shrink-0 active:scale-95 cursor-pointer ${
                  isNotifOpen 
                    ? "bg-indigo-50 border-indigo-200 text-indigo-600" 
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
                title="Notifications"
                id="notification-bell-btn"
              >
                <Bell size={15} className="stroke-[2.5]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[15px] h-3.5 bg-red-500 rounded-full text-[8.5px] font-black text-white flex items-center justify-center px-1 border border-white animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>

            {/* Profile trigger (collapsible profile dropdown) */}
            <div className="relative">
              <button
                onClick={() => {
                  setIsProfileOpen(!isProfileOpen);
                  setIsNotifOpen(false);
                  setIsRegionDropdownOpen(false);
                }}
                className={`h-8.5 w-8.5 rounded-xl border flex items-center justify-center font-black text-xs transition-all shrink-0 active:scale-95 cursor-pointer shadow-xs ${
                  isProfileOpen
                    ? "bg-indigo-50 border-indigo-200 text-indigo-600"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
                id="profile-menu-trigger-btn"
                title="Profile & Settings"
              >
                <span className="text-[10px] font-black">{userInitials}</span>
              </button>

              {/* Collapsible Profile Dropdown Menu */}
              <AnimatePresence>
                {isProfileOpen && (
                  <>
                    <div className="fixed inset-0 z-45" onClick={() => setIsProfileOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.95 }}
                      className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden flex flex-col"
                      id="profile-dropdown-menu"
                    >
                      {/* User Profile Header */}
                      <div className="p-4 border-b border-slate-100 bg-slate-50/50 text-left">
                        <div className="flex items-center gap-2.5">
                          <div className="h-9 w-9 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center font-black text-[11px] shrink-0">
                            {userInitials}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-xs font-black text-slate-900 truncate">
                              {userProfile?.displayName || userProfile?.email || "Citizen Reporter"}
                            </h4>
                            <p className="text-[9.5px] text-slate-500 truncate mt-0.5 font-semibold">
                              {userProfile?.email || "No email"}
                            </p>
                          </div>
                        </div>

                        {/* Civic Score Status Card */}
                        <div 
                          onClick={() => {
                            setIsProfileOpen(false);
                            navigate("/rewards");
                          }}
                          className="mt-3 bg-indigo-50/70 hover:bg-indigo-100/70 transition-colors border border-indigo-100/50 rounded-xl p-2.5 flex items-center justify-between cursor-pointer group"
                        >
                          <div>
                            <p className="text-[8px] text-indigo-600 font-black uppercase tracking-wider leading-none">Civic Score</p>
                            <p className="text-xs font-black text-slate-800 mt-1 leading-none group-hover:text-indigo-700 transition-colors">{userScore} pts</p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className="text-[8px] font-extrabold bg-indigo-600 text-white px-2 py-0.5 rounded-md uppercase tracking-wider">
                              {currentLevel.label}
                            </span>
                            <span className="text-[7px] font-bold text-indigo-600 uppercase tracking-wider">
                              🎁 Redeem
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Settings & Language Selection */}
                      <div className="p-3 space-y-2.5">
                        {/* PWA offline install button inside dropdown menu if installable */}
                        {isInstallable && (
                          <button
                            onClick={() => {
                              handleInstallClick();
                              setIsProfileOpen(false);
                            }}
                            className="w-full text-left text-[10px] font-black text-rose-600 border border-rose-100 rounded-xl px-3 py-2 bg-rose-50/50 hover:bg-rose-50 active:scale-[0.97] transition-all flex items-center gap-1.5 animate-pulse cursor-pointer"
                            id="pwa-install-menu-btn"
                          >
                            <span>📲</span> Install App for Offline Use
                          </button>
                        )}

                        {/* Language Selector block */}
                        <div className="space-y-1.5 text-left bg-slate-50/50 border border-slate-100 rounded-xl p-2.5">
                          <div className="flex items-center gap-1 text-[8px] font-black uppercase text-slate-400 tracking-wider">
                            <Globe size={10} className="stroke-[2.5]" />
                            <span>App Language</span>
                          </div>
                          {(() => {
                            const config = getActiveNativeLanguageConfig();
                            const toggleOptionText = config.code === "kn" ? "KN" : config.nativeName;
                            return (
                              <button
                                onClick={() => {
                                  const wasEnglish = language === "en";
                                  toggleLanguage();
                                  toast.success(
                                    wasEnglish 
                                      ? config.successMsg 
                                      : "Language switched to English"
                                  );
                                }}
                                className="w-full text-left flex items-center justify-between bg-white border border-slate-200 px-2.5 py-1.5 rounded-lg hover:bg-slate-50 transition-all active:scale-[0.97] text-[10px] font-extrabold text-slate-700 cursor-pointer"
                                id="language-menu-toggle-btn"
                              >
                                <span>Current: <span className="text-indigo-600">{language === "en" ? "English" : toggleOptionText}</span></span>
                                <span className="text-[8.5px] text-indigo-600 font-black uppercase tracking-wider bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded">
                                  Switch
                                </span>
                              </button>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Admin / Officer Mode Toggle */}
                      <div className="px-3 pb-2 pt-1 border-t border-slate-100 text-left">
                        <div className="flex items-center justify-between bg-slate-50 border border-slate-200 p-2.5 rounded-xl">
                          <div className="flex items-center gap-2">
                            <span className="text-sm">👮</span>
                            <div className="flex flex-col">
                              <span className="text-[10px] font-black text-slate-800 uppercase tracking-wider leading-none">Officer Mode</span>
                              <span className="text-[8px] text-slate-400 font-bold mt-1">Access admin dashboard</span>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              toggleOfficerMode();
                              setIsProfileOpen(false); // close profile on toggle
                            }}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              isOfficerMode ? "bg-indigo-600" : "bg-slate-200"
                            }`}
                            id="officer-mode-toggle-btn"
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                isOfficerMode ? "translate-x-4" : "translate-x-0"
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Sign Out Option */}
                      <div className="p-3 bg-slate-50 border-t border-slate-100 text-left">
                        <button
                          onClick={() => {
                            setIsProfileOpen(false);
                            logout();
                            toast.success("Logged out successfully");
                          }}
                          className="w-full flex items-center justify-center gap-1.5 text-[10px] font-black text-red-600 hover:bg-red-50 border border-red-200 rounded-xl py-2 bg-white active:scale-95 transition-all shadow-xs uppercase tracking-wider cursor-pointer"
                        >
                          <LogOut size={11} className="stroke-[2.5]" />
                          <span>{t("signOut")}</span>
                        </button>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      <EmergencyHazardAlert reports={reports} city={city} />

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {isOfficerMode ? (
          <MunicipalOfficerDashboard
            city={city}
            reports={reports}
            onRefreshReports={fetchFeed}
          />
        ) : (
          <>
            {/* Switch to Authority Dashboard CTA for testing if logged-in user is an authority */}
        {userProfile?.role === "authority" && (
          <div className="bg-indigo-600 text-white rounded-3xl p-5 shadow-lg shadow-indigo-600/10 flex items-center justify-between animate-fade-in relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 bg-white/5 rounded-bl-[60px] -mr-4 -mt-4 pointer-events-none"></div>
            <div className="flex items-center gap-3 relative z-10">
              <div className="bg-white/20 p-2.5 rounded-2xl">
                <Shield size={20} className="stroke-[2.5]" />
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-widest text-indigo-100">Authority Panel</h4>
                <h3 className="text-base font-bold font-display mt-0.5 leading-tight">Access Active</h3>
              </div>
            </div>
            <button
              onClick={() => navigate("/dashboard")}
              className="bg-white hover:bg-slate-50 text-indigo-700 hover:text-indigo-800 text-xs font-extrabold px-4 py-2 rounded-xl active:scale-95 transition-all shadow-md relative z-10"
            >
              Open Panel
            </button>
          </div>
        )}

        {/* Sleek, Collapsible User Profile & Civic Score Section */}
        {userProfile && (
          <div 
            onClick={() => setIsStatsExpanded(!isStatsExpanded)}
            className="bg-slate-900 text-white rounded-3xl p-3.5 shadow-md relative overflow-hidden transition-all duration-300 cursor-pointer border border-slate-800 hover:border-slate-700 select-none animate-fade-in"
          >
            {/* Subtle top-right corner background blob */}
            <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-bl-[80px] -mr-6 -mt-6 pointer-events-none"></div>

            <div className="relative z-10 flex items-center justify-between">
              {/* Left Side: Avatar and Quick Identity */}
              <div className="flex items-center gap-2.5 min-w-0">
                <div 
                  className={`relative w-9 h-9 rounded-full p-[2px] bg-gradient-to-br ${currentLevel.gradient} ring-1 ${getTierGlowClass(userScore)} shadow-sm flex items-center justify-center shrink-0`}
                  id="user-civic-tier-badge-collapsed"
                >
                  {userProfile.photoURL ? (
                    <img 
                      src={userProfile.photoURL} 
                      alt={userProfile.displayName} 
                      className="w-full h-full object-cover rounded-full"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center text-white font-black text-[10px]">
                      <span>{userInitials}</span>
                    </div>
                  )}
                  <div className="absolute -bottom-0.5 -right-0.5 bg-white text-slate-950 text-[6.5px] font-black px-1 rounded-full border border-slate-200 shadow-xs scale-90 leading-none">
                    L{Math.floor(userScore / 100) + 1}
                  </div>
                </div>

                <div className="min-w-0 text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">{currentLevel.label}</span>
                  </div>
                  <h3 className="text-xs font-black tracking-tight text-white truncate mt-0.5">
                    {userProfile.displayName || "Citizen Reporter"}
                  </h3>
                </div>
              </div>

              {/* Right Side: Score & Expand Chevron */}
              <div className="flex items-center gap-3 shrink-0">
                <div 
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate("/rewards");
                  }}
                  className="text-right bg-white/5 hover:bg-white/10 active:scale-95 transition-all px-2.5 py-1.5 rounded-xl border border-white/10 cursor-pointer text-left"
                  title="Open Civic Rewards Marketplace"
                >
                  <div className="text-xs font-black text-white font-mono leading-none">
                    {userProfile.civicScore} <span className="text-[8px] text-amber-350 font-extrabold">PTS</span>
                  </div>
                  <div className="text-[8px] font-bold text-indigo-300 mt-1 leading-none uppercase tracking-wide">
                    🎁 Redeem
                  </div>
                </div>

                <div className="h-7 w-7 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-indigo-300">
                  <ChevronDown size={14} className={`stroke-[2.5] transition-transform duration-300 ${isStatsExpanded ? "rotate-180" : ""}`} />
                </div>
              </div>
            </div>

            {/* Expanded section with Framer Motion height animation */}
            <motion.div
              initial={false}
              animate={{ height: isStatsExpanded ? "auto" : 0, opacity: isStatsExpanded ? 1 : 0 }}
              style={{ overflow: "hidden" }}
              transition={{ duration: 0.3, ease: "easeInOut" }}
            >
              <div className="pt-4 mt-3.5 border-t border-slate-800 space-y-4 text-left" onClick={(e) => e.stopPropagation()}>
                <div className="space-y-1">
                  <h2 className="text-lg font-black tracking-tight font-display text-white">
                    {t("activeVoice")}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {t("civicScoreText")}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-1">
                  <div>
                    <div className="text-base font-black text-white font-mono flex items-baseline gap-1">
                      <span>{userProfile.civicScore}</span>
                      <span className="text-[8px] text-slate-400 font-black">PTS</span>
                    </div>
                    <div className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">{t("civicPoints")}</div>
                  </div>
                  <div>
                    <div className="text-base font-black text-emerald-400 font-mono flex items-baseline gap-1">
                      <span>👤 {estimatedHelped.toLocaleString()}</span>
                    </div>
                    <div className="text-[8px] font-bold text-slate-400 uppercase tracking-wider">{t("estimatedHelped")}</div>
                  </div>
                  <div>
                    <div className="text-base font-black text-white font-mono">{userProfile.reportsCount}</div>
                    <div className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">{t("reportsFiled")}</div>
                  </div>
                  <div>
                    <div className="text-base font-black text-indigo-400 font-mono">+{userProfile.resolvedCount}</div>
                    <div className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">{t("resolvedIssues")}</div>
                  </div>
                </div>

                {/* Check Local Leaderboard action button */}
                <div className="pt-2">
                  <button
                    onClick={() => navigate("/rewards")}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-black text-[10px] rounded-xl transition-all duration-200 uppercase tracking-wider cursor-pointer shadow-md shadow-indigo-600/10 border border-indigo-500/30"
                    id="home-leaderboard-trigger-btn"
                  >
                    <Trophy size={11} className="fill-white/10 stroke-[2.5]" />
                    <span>Check Local Leaderboard</span>
                    <ChevronRight size={11} className="stroke-[2.5]" />
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* On-The-Go Action Hub */}
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 text-white rounded-3xl p-5 shadow-lg shadow-indigo-600/10 space-y-4 relative overflow-hidden" id="rapid-report-hub">
          {/* Decorative background accent */}
          <div className="absolute -bottom-8 -right-8 w-24 h-24 bg-white/5 rounded-full pointer-events-none"></div>
          
          <div className="flex justify-between items-start">
            <div>
              <span className="bg-white/20 text-[9px] font-black tracking-widest uppercase px-2.5 py-1 rounded-full text-indigo-100">
                {t("onTheGoActionHub")}
              </span>
              <h3 className="text-base font-black tracking-tight font-display mt-2">
                {t("reportCivicHazardInstantly")}
              </h3>
            </div>
            {/* Contextual Help Icon with Tooltip */}
            <div className="relative group shrink-0">
              <button 
                type="button"
                onClick={() => {
                  const el = document.getElementById("community-tips-card");
                  if (el) {
                    el.scrollIntoView({ behavior: "smooth" });
                    toast.success("Scrolled to full guidelines below!");
                  }
                }}
                className="w-7 h-7 bg-white/10 hover:bg-white/20 rounded-xl flex items-center justify-center border border-white/5 transition-all text-white"
                title="View guidelines"
              >
                <HelpCircle size={14} className="stroke-[2.5]" />
              </button>
              <div className="absolute right-0 top-8 scale-0 group-hover:scale-100 transition-all duration-150 origin-top-right bg-slate-900 text-slate-100 text-[10px] p-2.5 rounded-xl shadow-lg border border-slate-800 w-48 font-semibold leading-normal z-50">
                ⚠️ **Civic Reporting Rules**: Filing false reports is a punishable offense. Standard reporting includes road potholes, open manholes, active water-clogging/flooding, and garbage black spots.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Primary CTA: Snap Photo */}
            <button
              onClick={() => navigate("/new-report")}
              className="flex items-center justify-center gap-2 py-3 bg-white hover:bg-slate-50 text-indigo-700 text-xs font-black uppercase tracking-wider rounded-2xl shadow-md active:scale-95 transition-all"
              id="rapid-snap-photo-cta"
            >
              <Camera size={14} className="stroke-[3]" />
              <span>{t("snapPhoto")}</span>
            </button>

            {/* Dedicated Action: Quick Voice Report */}
            <button
              onClick={() => navigate("/new-report", { state: { autoStartVoice: true } })}
              className="flex items-center justify-center gap-2 py-3 bg-indigo-950 hover:bg-indigo-900 text-white text-xs font-black uppercase tracking-wider rounded-2xl shadow-md active:scale-95 transition-all border border-indigo-900/60"
              id="rapid-voice-report-cta"
            >
              <Mic size={14} className="stroke-[3] text-indigo-400 animate-pulse" />
              <span>{t("quickVoice")}</span>
            </button>
          </div>
        </div>

        {/* Offline cached reports section */}
        {pendingReports.length > 0 && (
          <div className="bg-amber-50 border border-amber-200/80 rounded-3xl p-5 shadow-sm space-y-3 animate-fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="p-2 bg-amber-100 rounded-xl text-amber-800 shrink-0">
                  <WifiOff size={16} className="stroke-[2.5]" />
                </span>
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">Unsynced Local Complaints</h4>
                  <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                    {pendingReports.length} report(s) saved in local cache
                  </p>
                </div>
              </div>
              <span className="text-[9px] font-black tracking-wider uppercase text-amber-800 px-2 py-0.5 bg-amber-100 rounded-full font-mono">
                PENDING SYNC
              </span>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar">
              <AnimatePresence initial={false}>
                {pendingReports.map((report) => (
                  <motion.div
                    key={report.id}
                    layout
                    initial={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}
                    className="relative overflow-hidden rounded-2xl"
                  >
                    {/* Background Delete Action Panel */}
                    <div className="absolute inset-0 bg-gradient-to-l from-red-500 to-red-600 flex items-center justify-between px-4 text-white rounded-2xl">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white/70 select-none">Swipe left to remove</span>
                      <button
                        onClick={() => {
                          if (confirm("Are you sure you want to delete this unsynced local draft?")) {
                            deleteOfflineReport(report.id);
                          }
                        }}
                        className="h-9 w-9 flex items-center justify-center bg-white/20 hover:bg-white/30 rounded-xl transition-all active:scale-90"
                        title="Delete draft"
                      >
                        <Trash2 size={15} className="text-white" />
                      </button>
                    </div>

                    {/* Sliding Card Content */}
                    <motion.div
                      drag="x"
                      dragDirectionLock
                      dragConstraints={{ left: -90, right: 0 }}
                      dragElastic={{ left: 0.15, right: 0.05 }}
                      onDragEnd={(event, info) => {
                        // If swiped hard enough to the left, trigger deletion after a confirm dialog
                        if (info.offset.x < -140) {
                          if (confirm("Are you sure you want to delete this unsynced local draft?")) {
                            deleteOfflineReport(report.id);
                          }
                        }
                      }}
                      className="p-3 bg-white border border-slate-100 rounded-2xl flex items-center justify-between gap-3 shadow-inner relative z-10 cursor-grab active:cursor-grabbing touch-pan-y"
                    >
                      <div className="min-w-0 flex-1 select-none">
                        <div className="flex items-center gap-1.5 justify-between">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{report.payload.title || "Untitled Complaint"}</p>
                            <span className="inline-flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-full select-none shrink-0 animate-pulse border border-amber-200">
                              🔒 Pending Sync
                            </span>
                          </div>
                          <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wide select-none shrink-0 bg-slate-100 px-1 py-0.5 rounded-md">◀ swipe</span>
                        </div>
                        <p className="text-[10px] text-slate-400 font-bold tracking-tight mt-1 flex items-center gap-1.5 flex-wrap">
                          <span className="capitalize text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold">{report.payload.category.replace("_", " ")}</span>
                          <span>•</span>
                          <span className="truncate max-w-[150px]">{report.payload.location.address}</span>
                        </p>
                      </div>
                      {report.payload.images?.[0] ? (
                        <img
                          src={report.payload.images[0]}
                          alt="Local Issue preview"
                          className="w-10 h-10 object-cover rounded-xl border border-slate-100 shrink-0 select-none pointer-events-none"
                        />
                      ) : (
                        <span className="w-10 h-10 bg-slate-50 border border-slate-100 rounded-xl text-xl flex items-center justify-center shrink-0 select-none">
                          📋
                        </span>
                      )}
                    </motion.div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            
            <p className="text-[9px] text-amber-600 font-bold text-center pt-1 animate-pulse">
              ⚡ Connection is active but checking... We'll sync them instantly on internet restore!
            </p>
          </div>
        )}

        {/* Manual PIN Code Failsafe Location Option */}
        <div className="bg-white border border-slate-200 rounded-3xl p-4 space-y-3.5 shadow-[0_4px_20px_rgba(15,23,42,0.02)] text-left" id="home-pincode-failsafe">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
              <span className="text-sm">🧭</span>
            </div>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">Failsafe Location Engine</h3>
              <p className="text-[9.5px] text-slate-400 font-bold mt-0.5">Enter PIN code to decode region & language bypass</p>
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={homePincode}
              onChange={(e) => {
                const clean = e.target.value.replace(/\D/g, "");
                setHomePincode(clean);
              }}
              placeholder="Enter 6-digit Indian PIN Code (e.g. 781001, 110001)"
              className="flex-1 px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100/50 focus:bg-white border border-slate-200 focus:border-indigo-600 rounded-2xl text-xs font-semibold focus:outline-none transition-all placeholder:text-slate-400"
            />
            <button
              onClick={() => handleResolveHomePincode()}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] rounded-2xl transition-all uppercase tracking-wider active:scale-95 cursor-pointer border border-indigo-500/30"
            >
              Resolve
            </button>
          </div>
        </div>

        {/* Nearby Geolocation-based Updates within 5km */}
        <NearbyUpdates reports={reports} onNavigate={navigate} onOpenLeaderboard={() => setIsLeaderboardOpen(true)} />

        {/* Live Grounded Civic Guidelines Community Tips Section */}
        <CommunityTips />

        {/* Search Bar - styled as a beautiful bento-inspired input */}
        <div className="space-y-2 animate-fade-in">
          <div className="relative">
            <Search size={18} className="absolute left-4 top-3.5 text-slate-400 stroke-[2.5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="w-full pl-11 pr-10 py-3.5 bg-white border border-slate-200 focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 rounded-2xl text-xs font-semibold text-slate-700 shadow-sm placeholder:text-slate-400 tracking-wide transition-all animate-fade-in"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-4 top-3.5 text-slate-400 hover:text-slate-600 transition-colors p-0.5 hover:bg-slate-100 rounded-full"
                title="Clear Search"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-x"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
              </button>
            )}
          </div>

          {searchQuery && (
            <div className="flex items-center justify-between px-2 py-0.5 text-[11px] font-bold text-slate-500 animate-slide-up">
              <span>
                Found <span className="text-indigo-600 font-extrabold">{filteredReports.length}</span> matching reports
              </span>
              <button
                onClick={() => setSearchTerm("")}
                className="text-indigo-600 hover:text-indigo-800 transition-colors uppercase tracking-wider text-[10px] font-black"
              >
                Clear Filters
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Filters Dashboard Section */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-4.5 space-y-4 shadow-[0_4px_20px_rgba(15,23,42,0.02)] animate-fade-in" id="feed-filters-container">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={14} className="text-indigo-600 stroke-[2.5]" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">Feed Customization</h3>
            </div>
            {(activeFilter !== "all" || selectedCategory !== "all" || showHighPriorityOnly || searchQuery) && (
              <button
                onClick={() => {
                  setActiveFilter("all");
                  setSelectedCategory("all");
                  setSearchTerm("");
                  setShowHighPriorityOnly(false);
                }}
                className="text-[10px] font-black uppercase tracking-wider text-indigo-600 hover:text-indigo-800 transition-all active:scale-95"
              >
                Reset All
              </button>
            )}
          </div>

          {/* Status Filters */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Status Filter</p>
            <div className="flex gap-2 overflow-x-auto scrollbar-hide py-1">
              {filters.map((filter) => (
                <button
                  key={filter.id}
                  onClick={() => setActiveFilter(filter.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-200 active:scale-95 border ${
                    activeFilter === filter.id
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/10"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          {/* Category/Hazard Filters */}
          <div className="space-y-1.5 border-t border-slate-100 pt-3">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Hazard Category</p>
            <div className="flex gap-2 overflow-x-auto scrollbar-hide py-1">
              {categoryFilters.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all duration-200 active:scale-95 flex items-center gap-1.5 border ${
                    selectedCategory === cat.id
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/10"
                      : "bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* High Priority Filter Toggle Switch */}
          <div className="bg-red-50/40 hover:bg-red-50 border border-red-100/70 rounded-2xl p-3 flex items-center justify-between transition-all duration-200">
            <div className="flex items-center gap-2 text-red-700">
              <span className="text-sm">⚠️</span>
              <span className="text-[11px] font-bold">{t("showImmediateSafetyHazardsOnly")}</span>
            </div>
            <button
              onClick={() => setShowHighPriorityOnly(!showHighPriorityOnly)}
              className={`w-9 h-5.5 flex items-center rounded-full p-0.5 transition-all duration-200 focus:outline-none ${
                showHighPriorityOnly ? "bg-red-600 justify-end" : "bg-slate-200 justify-start"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs block transition-all" />
            </button>
          </div>
        </div>

        {/* Reports Feed */}
        <div className="space-y-4">
          {loading ? (
            <ReportFeedSkeleton />
          ) : filteredReports.length > 0 ? (
            filteredReports.map((report) => <ReportCard key={report.id} report={report} />)
          ) : (
            <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center space-y-4 animate-fade-in" id="no-results-filters-state">
              <span className="text-5xl block select-none">🔍</span>
              <div>
                <h4 className="text-sm font-bold text-slate-800 tracking-tight font-display">No results found matching your filters</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                  We couldn't find any municipal complaints in this sector that match your current status, category, or search filters. Try clearing some filters to see more.
                </p>
              </div>
              <div className="flex justify-center gap-3">
                <button
                  onClick={() => {
                    setActiveFilter("all");
                    setSelectedCategory("all");
                    setSearchTerm("");
                    setShowHighPriorityOnly(false);
                  }}
                  className="px-4 py-2.5 bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold text-xs rounded-xl transition-colors active:scale-95"
                >
                  Clear All Filters
                </button>
                <button
                  onClick={() => navigate("/new-report")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 text-white font-bold text-xs rounded-xl hover:bg-indigo-700 transition-colors shadow-md shadow-indigo-600/10 active:scale-95"
                >
                  {t("fileReportNow")}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Offline Caching Status Notice */}
        <div 
          className="bg-emerald-50/40 border border-emerald-100/60 rounded-2xl p-4 flex items-center gap-3 text-left shadow-[0_1px_2px_rgba(0,0,0,0.02)] animate-fade-in" 
          id="offline-sync-notice-banner"
        >
          <span className="text-sm shrink-0 leading-none" aria-hidden="true">🟢</span>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] text-emerald-800 font-extrabold tracking-wide uppercase">{t("offlineSyncStatus")}</p>
            <p className="text-[11.5px] text-slate-700 font-semibold leading-normal mt-0.5">
              {(() => {
                const cityName = CITIES_CONFIG[city]?.name || city;
                const wards = CITIES_CONFIG[city]?.wards || [];
                let wardName = "Ward 1";
                if (city.toLowerCase() === "hyderabad") {
                  const ward12 = wards.find(w => w.toLowerCase().includes("ward 12"));
                  if (ward12) {
                    wardName = ward12.split(" - ")[0];
                  } else {
                    wardName = wards[0]?.split(" - ")[0] || "Ward 1";
                  }
                } else {
                  wardName = wards[0]?.split(" - ")[0] || "Ward 1";
                }
                return t("offlineSyncMessage")
                  .replace("{city}", cityName)
                  .replace("{ward}", wardName);
              })()}
            </p>
          </div>
        </div>
          </>
        )}
      </main>

      {/* High-visibility Floating Action Button (FAB) for Quick Voice Report */}
      {!isOfficerMode && (
        <div className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] right-4 z-[450] max-w-lg mx-auto md:right-[calc(50%-240px)]">
          <button
            onClick={() => {
              toast.success("Launching Instant Voice Recorder... 🎙️");
              navigate("/new-report", { state: { autoStartVoice: true } });
            }}
            className="flex items-center gap-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs uppercase tracking-wider px-4.5 py-2.5 rounded-full shadow-lg shadow-amber-500/25 hover:shadow-xl hover:shadow-amber-500/35 active:scale-95 transition-all duration-200 border border-amber-400/30"
            id="floating-voice-report-fab"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-slate-950 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-slate-950"></span>
            </span>
            <Mic size={13} className="stroke-[3] text-slate-950" />
            <span>{t("quickVoiceReport")}</span>
          </button>
        </div>
      )}

      {/* Local Leaderboard Drawer Overlay */}
      <LocalLeaderboard isOpen={isLeaderboardOpen} onClose={() => setIsLeaderboardOpen(false)} />

      {/* Clean Slide-out Drawer Panel */}
      <AnimatePresence>
        {isNotifOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsNotifOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-[999] cursor-pointer"
              id="notification-backdrop"
            />
            
            {/* Right-hand side Drawer container */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="fixed right-0 top-0 h-full w-full max-w-sm sm:max-w-md bg-white shadow-2xl z-[1000] flex flex-col border-l border-slate-200"
              id="notification-drawer"
            >
              {/* Drawer Header */}
              <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                      <Bell size={16} className="stroke-[2.5]" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                        Civic Updates
                      </h3>
                      <p className="text-[10px] text-slate-500 font-semibold">
                        Real-time municipal action logs
                      </p>
                    </div>
                  </div>
                  
                  <button
                    onClick={() => setIsNotifOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer flex items-center justify-center"
                    id="close-drawer-btn"
                  >
                    <X size={16} className="stroke-[2.5]" />
                  </button>
                </div>

                {/* Controls & Filter Pills row */}
                <div className="flex items-center justify-between gap-2 bg-slate-100 p-1 rounded-xl">
                  <div className="flex items-center gap-1 flex-1">
                    <button
                      onClick={() => setFilterUnreadOnly(false)}
                      className={`flex-1 py-1.5 px-3 text-center text-[10px] font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                        !filterUnreadOnly
                          ? "bg-white text-indigo-600 shadow-sm"
                          : "text-slate-600 hover:bg-slate-50/50"
                      }`}
                      id="filter-all-btn"
                    >
                      All ({notifications.length})
                    </button>
                    <button
                      onClick={() => setFilterUnreadOnly(true)}
                      className={`flex-1 py-1.5 px-3 text-center text-[10px] font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                        filterUnreadOnly
                          ? "bg-white text-indigo-600 shadow-sm"
                          : "text-slate-600 hover:bg-slate-50/50"
                      }`}
                      id="filter-unread-btn"
                    >
                      Unread ({unreadCount})
                    </button>
                  </div>
                  
                  {unreadCount > 0 && (
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        await markAllAsRead();
                      }}
                      className="px-2.5 py-1.5 text-[9px] font-black bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-all flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer"
                      id="mark-all-read-btn"
                    >
                      <CheckCheck size={10} className="stroke-[2.5]" />
                      Mark Read
                    </button>
                  )}
                </div>
              </div>

              {/* Drawer Notification List */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar bg-slate-50/30">
                {filteredNotifications.length > 0 ? (
                  filteredNotifications.map((notif) => {
                    const isUnread = !notif.read;
                    return (
                      <div
                        key={notif.id}
                        onClick={async () => {
                          if (isUnread) {
                            await markAsRead(notif.id);
                          }
                          setIsNotifOpen(false);
                          navigate(`/report/${notif.reportId}`);
                        }}
                        className={`p-4 rounded-xl border transition-all cursor-pointer relative flex gap-3.5 items-start active:scale-[0.98] ${
                          isUnread
                            ? "bg-white border-indigo-100 shadow-[0_2px_8px_rgba(99,102,241,0.05)] hover:border-indigo-200 ring-1 ring-indigo-50/50"
                            : "bg-white border-slate-100 hover:bg-slate-50 text-slate-600 hover:border-slate-200"
                        }`}
                      >
                        {/* Icon Accent */}
                        <div className={`p-2 rounded-xl flex-shrink-0 ${
                          isUnread ? "bg-indigo-50 text-indigo-600" : "bg-slate-100 text-slate-400"
                        }`}>
                          {notif.type === "status_update" ? (
                            <Radio size={14} className="stroke-[2.5]" />
                          ) : notif.type === "comment" ? (
                            <MessageSquare size={14} className="stroke-[2.5]" />
                          ) : (
                            <ThumbsUp size={14} className="stroke-[2.5]" />
                          )}
                        </div>

                        {/* Text content */}
                        <div className="flex-1 min-w-0 pr-1">
                          <div className="flex items-start justify-between gap-1">
                            <h4 className={`text-[11.5px] font-extrabold leading-snug ${isUnread ? "text-slate-900" : "text-slate-700"}`}>
                              {notif.title}
                            </h4>
                            <span className="text-[8px] text-slate-400 font-extrabold tracking-wider uppercase font-mono mt-0.5 shrink-0">
                              {formatRelativeTime(notif.createdAt)}
                            </span>
                          </div>
                          <p className={`text-[11px] font-semibold leading-relaxed mt-1 ${isUnread ? "text-slate-600" : "text-slate-500"}`}>
                            {notif.body}
                          </p>
                        </div>
                        
                        {isUnread && (
                          <span className="w-2 h-2 bg-indigo-600 rounded-full animate-pulse flex-shrink-0 mt-2" />
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="py-20 flex flex-col items-center justify-center text-center p-6 space-y-3">
                    <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                      <BellOff size={20} className="stroke-[1.5]" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider">All caught up!</h4>
                      <p className="text-[10px] text-slate-400 mt-1 max-w-[220px] mx-auto leading-relaxed font-semibold">
                        {filterUnreadOnly 
                          ? "No unread alerts! Try switching the filter pill to 'All' to view historical updates."
                          : "No active updates at the moment. We'll alert you as soon as municipal actions occur!"}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Drawer Footer: Test Simulator Action */}
              <div className="p-4 border-t border-slate-100 bg-white flex flex-col gap-2 shadow-[0_-4px_12px_rgba(15,23,42,0.02)]">
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    try {
                      await triggerStatusShift();
                      await fetchNotifications();
                      toast.success("⚠️ Mock status shift triggered successfully!");
                    } catch (err: any) {
                      toast.error(err.message || "Please file a report first to simulate status changes!");
                    }
                  }}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black tracking-widest uppercase rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md shadow-indigo-600/15 active:scale-[0.98] cursor-pointer"
                  id="trigger-mock-status-shift-btn"
                >
                  <RefreshCw size={11} className="stroke-[2.5]" />
                  Mock BBMP Status Update 🚀
                </button>
                <p className="text-[8.5px] text-slate-400 text-center font-bold tracking-wider uppercase">
                  Simulate a live government action
                </p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
