import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useNotificationStore } from "../../store/notificationStore";
import { useAuthStore } from "../../store/authStore";
import { useLocationStore } from "../../store/locationStore";
import { getJurisdictionInfo } from "../../utils/jurisdictionRouter";
import { getReports, simulateGpsCheckin, simulateStatusTransition, simulateOfficerComment } from "../../api";
import { Report, Notification } from "../../types";
import { 
  Radio, 
  X, 
  MapPin, 
  Activity, 
  Check, 
  MessageSquare, 
  Wrench, 
  ArrowRight, 
  Play, 
  Layers, 
  RefreshCw, 
  User, 
  Sparkles,
  ShieldCheck,
  AlertCircle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import toast from "react-hot-toast";

export default function CivicNotificationTray() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { notifications, unreadCount, fetchNotifications, markAsRead, markAllAsRead } = useNotificationStore();

  const locState = useLocationStore();
  const activeCity = locState?.city || "Bengaluru";
  const coords = locState?.coordinates;
  const jur = getJurisdictionInfo(activeCity, coords);
  
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"feed" | "simulator">("feed");
  
  // Simulator states
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string>("");
  const [customCommentText, setCustomCommentText] = useState("");
  const [simulatingStatus, setSimulatingStatus] = useState<"in_progress" | "resolved">("in_progress");
  const [isSimulating, setIsSimulating] = useState(false);

  useEffect(() => {
    if (user) {
      fetchNotifications();
      loadReports();
    }
  }, [user]);

  const loadReports = async () => {
    try {
      const data = await getReports();
      setReports(data || []);
      if (data && data.length > 0) {
        setSelectedReportId(data[0].id);
      }
    } catch (err) {
      console.warn("Failed to load reports in simulator:", err);
    }
  };

  const handleGpsSimulation = async () => {
    if (!selectedReportId) {
      toast.error("Please create or select a complaint report first!");
      return;
    }
    setIsSimulating(true);
    try {
      await simulateGpsCheckin(selectedReportId);
      toast.success("GPS fence breach simulated! Repair crew check-in triggered.");
      await fetchNotifications();
      loadReports(); // Refresh data
    } catch (err: any) {
      toast.error(err.message || "Failed to trigger GPS simulation");
    } finally {
      setIsSimulating(false);
    }
  };

  const handleStatusSimulation = async () => {
    if (!selectedReportId) {
      toast.error("Please create or select a complaint report first!");
      return;
    }
    setIsSimulating(true);
    const remarkMap = {
      in_progress: `Asphalt mixer dispatched. Ground repair crew beginning bitumen overlay processes for ${jur.shortName}.`,
      resolved: `${jur.shortName} Executive Engineers completed pothole/leak inspection and closed site operations successfully.`
    };
    try {
      await simulateStatusTransition(selectedReportId, simulatingStatus, remarkMap[simulatingStatus]);
      toast.success(`Simulated ticket transition to ${simulatingStatus.replace("_", " ")} successfully!`);
      await fetchNotifications();
      loadReports(); // Refresh data
    } catch (err: any) {
      toast.error(err.message || "Failed to trigger status simulation");
    } finally {
      setIsSimulating(false);
    }
  };

  const handleCommentSimulation = async () => {
    if (!selectedReportId) {
      toast.error("Please create or select a complaint report first!");
      return;
    }
    const text = customCommentText.trim() || `Scheduled asphalt repair team with ${jur.shortName} Contract. Expected completion within 48 hours.`;
    setIsSimulating(true);
    try {
      await simulateOfficerComment(selectedReportId, text, `Rajesh Kumar (${jur.shortName} Assistant Commissioner)`);
      toast.success("Simulated official commentary post!");
      setCustomCommentText("");
      await fetchNotifications();
      loadReports(); // Refresh data
    } catch (err: any) {
      toast.error(err.message || "Failed to trigger comment simulation");
    } finally {
      setIsSimulating(false);
    }
  };

  // Helper to choose beautiful, animated badges depending on the notification content
  const getNotificationBadge = (notif: Notification) => {
    const titleLower = notif.title.toLowerCase();
    const bodyLower = notif.body.toLowerCase();

    if (titleLower.includes("gps") || bodyLower.includes("gps") || titleLower.includes("crew")) {
      return (
        <div className="relative flex items-center justify-center w-9 h-9 rounded-2xl bg-cyan-50 text-cyan-600 border border-cyan-100 shrink-0">
          <span className="absolute inline-flex h-full w-full rounded-2xl bg-cyan-400 opacity-20 animate-ping" />
          <Radio size={16} className="stroke-[2.5]" />
        </div>
      );
    }
    
    if (titleLower.includes("progress") || bodyLower.includes("progress") || titleLower.includes("status")) {
      return (
        <div className="relative flex items-center justify-center w-9 h-9 rounded-2xl bg-amber-50 text-amber-600 border border-amber-100 shrink-0">
          <span className="absolute inline-flex h-full w-full rounded-2xl bg-amber-400 opacity-25 animate-pulse" />
          <RefreshCw size={15} className="stroke-[2.5]" />
        </div>
      );
    }

    if (titleLower.includes("resolved") || bodyLower.includes("resolved") || titleLower.includes("close")) {
      return (
        <div className="relative flex items-center justify-center w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 shrink-0">
          <span className="absolute inline-flex h-full w-full rounded-2xl bg-emerald-400 opacity-25 animate-bounce" />
          <ShieldCheck size={16} className="stroke-[2.5]" />
        </div>
      );
    }

    if (notif.type === "comment" || titleLower.includes("comment") || bodyLower.includes("posted")) {
      return (
        <div className="relative flex items-center justify-center w-9 h-9 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 shrink-0">
          <MessageSquare size={16} className="stroke-[2.5] animate-bounce" />
        </div>
      );
    }

    return (
      <div className="flex items-center justify-center w-9 h-9 rounded-2xl bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
        <Activity size={16} className="stroke-[2.2]" />
      </div>
    );
  };

  return (
    <div className="fixed bottom-[calc(9rem+env(safe-area-inset-bottom,0px))] left-4 z-[9999]">
      {/* Floating Action Badge Button for Live Notification Tray */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            id="live-feed-tray-fab"
            initial={{ scale: 0, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0, opacity: 0, y: 20 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setIsOpen(true)}
            className="w-14 h-14 bg-slate-900 hover:bg-slate-800 text-white rounded-full flex items-center justify-center shadow-xl border border-slate-800 cursor-pointer relative"
          >
            <Radio size={22} className="stroke-[2.2] text-indigo-400 animate-pulse" />
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-indigo-500 border-2 border-slate-900 items-center justify-center text-[8.5px] text-white font-black">
                {unreadCount > 0 ? unreadCount : "LIVE"}
              </span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Slide-Up System Tray Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="live-feed-tray-panel"
            initial={{ opacity: 0, y: 80, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 80, scale: 0.95 }}
            transition={{ type: "spring", damping: 25, stiffness: 350 }}
            className="w-[360px] max-w-[calc(100vw-32px)] h-[520px] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden text-left"
          >
            {/* Header */}
            <div className="bg-slate-950 text-white p-4 flex items-center justify-between border-b border-slate-900">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-indigo-950 text-indigo-400 flex items-center justify-center border border-indigo-800/40 relative">
                  <Radio size={16} className="stroke-[2.5] animate-pulse" />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-slate-950 animate-ping" />
                </div>
                <div>
                  <h3 className="text-xs font-black font-display tracking-tight text-white flex items-center gap-1 leading-none">
                    Civic Action Room
                  </h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                    Live Dispatch & SLA tracking
                  </p>
                </div>
              </div>
              
              <button 
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-900 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer border border-transparent hover:border-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            {/* Tabs Selector */}
            <div className="grid grid-cols-2 bg-slate-100 p-1.5 border-b border-slate-200">
              <button
                onClick={() => {
                  setActiveTab("feed");
                  fetchNotifications();
                }}
                className={`py-2 text-[11px] font-black tracking-wider uppercase rounded-xl transition-all cursor-pointer ${
                  activeTab === "feed" 
                    ? "bg-white text-slate-900 shadow-xs border border-slate-200/50" 
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                🔔 In-App Feed ({unreadCount})
              </button>
              <button
                onClick={() => {
                  setActiveTab("simulator");
                  loadReports();
                }}
                className={`py-2 text-[11px] font-black tracking-wider uppercase rounded-xl transition-all cursor-pointer ${
                  activeTab === "simulator" 
                    ? "bg-white text-slate-900 shadow-xs border border-slate-200/50" 
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                🛠️ SLA Simulator
              </button>
            </div>

            {/* TAB CONTENT */}
            <div className="flex-1 overflow-y-auto bg-slate-50 p-4 space-y-3.5">
              {activeTab === "feed" ? (
                <>
                  {notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
                      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 border border-slate-200/50">
                        <Radio size={20} className="stroke-[1.8]" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-800">No active events logged</h4>
                        <p className="text-[10px] text-slate-400 font-bold max-w-[200px] mt-1 leading-relaxed">
                          Your live telemetry feed is online. Navigate to the "SLA Simulator" tab to trigger custom events!
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold px-1 uppercase tracking-wider">
                        <span>Latest Telemetry Alerts</span>
                        <button 
                          onClick={() => {
                            markAllAsRead();
                          }}
                          className="text-indigo-600 hover:text-indigo-700 cursor-pointer hover:underline font-black"
                        >
                          Mark all read
                        </button>
                      </div>

                      <div className="space-y-2 max-h-[360px] overflow-y-auto">
                        {notifications.map((notif) => (
                          <div
                            key={notif.id}
                            onClick={async () => {
                              await markAsRead(notif.id);
                              navigate(`/report/${notif.reportId}`);
                              setIsOpen(false);
                            }}
                            className={`flex items-start gap-3 p-3 rounded-2xl border transition-all cursor-pointer ${
                              notif.read
                                ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                                : "bg-indigo-50/50 hover:bg-indigo-50 border-indigo-100 text-indigo-950 hover:border-indigo-200 shadow-sm shadow-indigo-600/5"
                            }`}
                          >
                            {getNotificationBadge(notif)}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1">
                                <span className={`text-[9px] font-black uppercase tracking-wider ${
                                  notif.read ? "text-slate-400" : "text-indigo-600"
                                }`}>
                                  {notif.type.replace("_", " ")}
                                </span>
                                <span className="text-[9px] text-slate-400 font-bold font-mono">
                                  {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <h4 className={`text-xs font-bold leading-tight mt-0.5 ${notif.read ? "text-slate-750" : "text-slate-900"}`}>
                                {notif.title}
                              </h4>
                              <p className="text-[11px] text-slate-500 font-semibold leading-relaxed mt-1">
                                {notif.body}
                              </p>
                              <div className="flex items-center gap-1 text-[9px] font-black text-indigo-500 mt-2 hover:text-indigo-600">
                                <span>Track SLA report</span>
                                <ArrowRight size={10} className="stroke-[2.5]" />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-4 text-xs font-semibold text-slate-700">
                  <div className="bg-slate-900 text-white rounded-2xl p-3.5 border border-slate-800 flex items-start gap-3 shadow-md">
                    <Sparkles size={16} className="text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-[11px] font-black uppercase tracking-widest text-indigo-300">Telemetry Engine</h4>
                      <p className="text-[10px] text-slate-300 leading-normal font-bold mt-1">
                        Trigger simulated events securely on any active complaint report to test push audio-chimes, visual slider cards, and status transitions!
                      </p>
                    </div>
                  </div>

                  {reports.length === 0 ? (
                    <div className="bg-amber-50 border border-amber-200 text-amber-950 p-4 rounded-2xl space-y-2 text-center">
                      <AlertCircle className="mx-auto text-amber-600" size={24} />
                      <p className="text-[11px] font-black">No reports available to simulate on!</p>
                      <p className="text-[10px] leading-relaxed font-bold">
                        Please file a quick mock report via the bottom "+" menu first, then return here to run the dispatcher simulations!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Target Select Dropdown */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block">
                          🎯 Target Complaint Ticket
                        </label>
                        <select
                          value={selectedReportId}
                          onChange={(e) => setSelectedReportId(e.target.value)}
                          className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500 transition-colors"
                        >
                          {reports.map((r) => (
                            <option key={r.id} value={r.id}>
                              #{r.id.slice(-6).toUpperCase()} - {r.title} ({r.status.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Simulation Grid Actions */}
                      <div className="space-y-3.5 border-t border-slate-200/60 pt-4">
                        {/* Event 1: GPS check-in */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-col justify-between items-stretch gap-3 shadow-xs">
                          <div className="flex items-start gap-2.5">
                            <div className="p-2 rounded-xl bg-cyan-50 text-cyan-600 border border-cyan-100 shrink-0">
                              <Radio size={14} className="stroke-[2.5]" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-900 leading-tight">Simulate GPS Fence Check-In</h4>
                              <p className="text-[10px] text-slate-400 font-bold mt-0.5">
                                Emulates field repair crew entering the 50m geofenced barrier around the ticket site.
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={handleGpsSimulation}
                            disabled={isSimulating}
                            className="w-full bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-black py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 disabled:opacity-40 cursor-pointer"
                          >
                            <Play size={12} className="stroke-[2.5] fill-white" />
                            Trigger Geofence Breach 🛰️
                          </button>
                        </div>

                        {/* Event 2: Status Transition */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-col justify-between items-stretch gap-3 shadow-xs">
                          <div className="flex items-start gap-2.5">
                            <div className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 shrink-0">
                              <RefreshCw size={14} className="stroke-[2.5]" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-900 leading-tight">Simulate SLA Transition</h4>
                              <p className="text-[10px] text-slate-400 font-bold mt-0.5">
                                Shifts the ticket status from Open directly into In Progress or Resolved.
                              </p>
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl text-[10px] font-bold">
                            <button
                              onClick={() => setSimulatingStatus("in_progress")}
                              className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                                simulatingStatus === "in_progress"
                                  ? "bg-white text-slate-900 shadow-xs border border-slate-200"
                                  : "text-slate-500 hover:text-slate-800"
                              }`}
                            >
                              🟡 In Progress
                            </button>
                            <button
                              onClick={() => setSimulatingStatus("resolved")}
                              className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                                simulatingStatus === "resolved"
                                  ? "bg-white text-slate-900 shadow-xs border border-slate-200"
                                  : "text-slate-500 hover:text-slate-800"
                              }`}
                            >
                              🟢 Resolved
                            </button>
                          </div>

                          <button
                            onClick={handleStatusSimulation}
                            disabled={isSimulating}
                            className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-black py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 disabled:opacity-40 cursor-pointer"
                          >
                            <Play size={12} className="stroke-[2.5] fill-slate-950" />
                            Trigger Status Transition 🔄
                          </button>
                        </div>

                        {/* Event 3: Officer Comment */}
                        <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-col justify-between items-stretch gap-3 shadow-xs">
                          <div className="flex items-start gap-2.5">
                            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 shrink-0">
                              <MessageSquare size={14} className="stroke-[2.5]" />
                            </div>
                            <div>
                              <h4 className="text-xs font-black text-slate-900 leading-tight">Simulate Ward Officer Comment</h4>
                              <p className="text-[10px] text-slate-400 font-bold mt-0.5">
                                Adds official commentary regarding dispatch times from Ward Commissioner Rajesh Kumar.
                              </p>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={customCommentText}
                            onChange={(e) => setCustomCommentText(e.target.value)}
                            placeholder="Optional: Type custom commentary note here..."
                            className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[11px] font-semibold text-slate-800 focus:outline-none focus:border-indigo-500 transition-colors"
                          />

                          <button
                            onClick={handleCommentSimulation}
                            disabled={isSimulating}
                            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 disabled:opacity-40 cursor-pointer"
                          >
                            <Play size={12} className="stroke-[2.5] fill-white" />
                            Post Official Officer Note 💬
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="bg-slate-900 px-4 py-3 border-t border-slate-800 flex items-center justify-between text-[9px] text-slate-500 font-black tracking-wide uppercase">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Civic Telemetry Active
              </span>
              <span>Ward Guard v2.4</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
