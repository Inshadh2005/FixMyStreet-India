import { useState, useEffect } from "react";
import { Report } from "../../types";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertOctagon,
  MapPin,
  ShieldAlert,
  ChevronRight,
  X,
  Compass,
  ArrowRight,
  ExternalLink
} from "lucide-react";

interface EmergencyHazardAlertProps {
  reports: Report[];
  city: string;
}

export default function EmergencyHazardAlert({ reports, city }: EmergencyHazardAlertProps) {
  const navigate = useNavigate();
  const [activeAlertIndex, setActiveAlertIndex] = useState(0);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);

  // Filter reports:
  // Must be critical severity, NOT resolved or closed, and match flooding or open manhole.
  const criticalHazards = reports.filter((r) => {
    const isCritical = r.severity === "critical" || r.severity === "CRITICAL_OVERDUE";
    const isActive = r.status !== "resolved" && r.status !== "closed";
    const hasCategoryMatch =
      r.category === "flooding" ||
      r.title.toLowerCase().includes("manhole") ||
      r.description.toLowerCase().includes("manhole") ||
      r.title.toLowerCase().includes("flooding") ||
      r.description.toLowerCase().includes("flooding");
    
    return isCritical && isActive && hasCategoryMatch;
  });

  // Cycle alerts if there are multiple
  useEffect(() => {
    if (criticalHazards.length <= 1) {
      setActiveAlertIndex(0);
      return;
    }
    const interval = setInterval(() => {
      setActiveAlertIndex((prev) => (prev + 1) % criticalHazards.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [criticalHazards.length]);

  if (criticalHazards.length === 0) return null;

  const currentReport = criticalHazards[activeAlertIndex] || criticalHazards[0];

  const getSafetyGuidelines = (report: Report) => {
    const isManhole =
      report.title.toLowerCase().includes("manhole") ||
      report.description.toLowerCase().includes("manhole");

    if (isManhole) {
      return [
        {
          title: "Maintain Absolute Visual Awareness",
          text: "Never use mobile phones or look down while navigating pavements, especially during night hours or heavy rainfall when manholes might be submerged."
        },
        {
          title: "Keep a Safe Perimeter",
          text: "Avoid walking within 3 meters of any open drain or sewer opening. Ground structures around unsealed shafts can undergo spontaneous collapse."
        },
        {
          title: "Deploy Instant Warning Markers",
          text: "If safe to do so, place a long branch, wooden stick, or reflective cone near the open shaft to alert two-wheelers and pedestrians of the blind spot."
        },
        {
          title: "Secure Dependents Immediately",
          text: "Ensure toddlers, young children, and pets are carried or held securely on a short leash when walking on affected streets."
        }
      ];
    } else {
      // Flooding guidelines
      return [
        {
          title: "Do Not Drive or Wade Through Floodwater",
          text: "Just 6 inches of moving water can knock an adult down, and 12 inches can sweep away small sedans or two-wheelers. Turn around, don't drown!"
        },
        {
          title: "Avoid Active Submerged Cables & Transformers",
          text: "Waterlogged streets conduct electricity rapidly. Stay clear of submerged electric poles, streetlights, or loose cables."
        },
        {
          title: "Sanitize Immediately Post-Exposure",
          text: "Floodwaters often carry raw sewage, chemical industrial run-offs, and lethal pathogens. Thoroughly wash skin that comes in contact with contaminated logging."
        },
        {
          title: "Plan Safe Detours in Advance",
          text: "Follow the municipal safety grid guidelines, use designated bridges, and stay updated with real-time ward evacuation or rerouting notifications."
        }
      ];
    }
  };

  const getAlertTagText = (report: Report) => {
    const isManhole =
      report.title.toLowerCase().includes("manhole") ||
      report.description.toLowerCase().includes("manhole");
    return isManhole
      ? `⚠️ CRITICAL OPEN MANHOLE HAZARD IN ${report.location.ward?.toUpperCase() || city.toUpperCase()}`
      : `⚠️ CRITICAL FLOODING HAZARD REPORTED NEAR YOU IN ${report.location.ward?.toUpperCase() || city.toUpperCase()}`;
  };

  return (
    <>
      {/* Flashing Red Emergency Marquee/Banner component */}
      <div className="w-full max-w-lg mx-auto px-4" id="emergency-hazard-alert-banner">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          onClick={() => setSelectedReport(currentReport)}
          className="group relative flex items-center justify-between gap-3 bg-red-600 hover:bg-red-700 text-white p-3 rounded-2xl shadow-lg shadow-red-600/15 border border-red-500 overflow-hidden cursor-pointer active:scale-[0.99] transition-all select-none"
        >
          {/* Pulsing Emergency Backdrop Effect */}
          <div className="absolute inset-0 bg-red-500 animate-pulse opacity-20 pointer-events-none" />
          
          <div className="flex items-center gap-2.5 min-w-0 z-10">
            <div className="p-1.5 rounded-lg bg-white/10 shrink-0 text-white animate-bounce">
              <AlertOctagon size={14} className="stroke-[2.5]" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="block text-[10px] font-black tracking-widest uppercase text-red-100">
                🚨 EMERGENCY ACTIVE HAZARD
              </span>
              <p className="text-[11px] font-extrabold truncate uppercase mt-0.5 leading-tight tracking-wide">
                {getAlertTagText(currentReport)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 bg-white/15 px-2.5 py-1 rounded-xl group-hover:bg-white/20 transition-all z-10">
            <span className="text-[9px] font-black tracking-wider uppercase">GUIDELINES</span>
            <ChevronRight size={12} className="stroke-[3] group-hover:translate-x-0.5 transition-transform" />
          </div>
        </motion.div>
      </div>

      {/* Safety Guidelines Modal */}
      <AnimatePresence>
        {selectedReport && (
          <>
            {/* Backdrop with elegant blur */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedReport(null)}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[9999] cursor-pointer"
              id="emergency-alert-backdrop"
            />

            {/* Modal Dialog Container */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", duration: 0.4 }}
              className="fixed inset-x-4 top-[10%] max-w-md mx-auto bg-white rounded-3xl shadow-2xl z-[10000] overflow-hidden border border-red-100 flex flex-col max-h-[80vh]"
              id="emergency-alert-dialog"
            >
              {/* Red Header Bar */}
              <div className="bg-red-600 text-white p-5 relative overflow-hidden shrink-0">
                <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-bl-[80px] -mr-6 -mt-6 pointer-events-none" />
                
                <div className="flex items-center justify-between relative z-10">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-white/15 rounded-lg text-white">
                      <ShieldAlert size={18} className="stroke-[2.5]" />
                    </div>
                    <div>
                      <span className="text-[9px] font-black uppercase tracking-widest text-red-100">Live Hazard Advisory</span>
                      <h3 className="text-base font-black tracking-tight leading-none mt-0.5">Critical Public Warning</h3>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedReport(null)}
                    className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-colors cursor-pointer"
                    id="close-emergency-modal"
                  >
                    <X size={16} className="stroke-[2.5]" />
                  </button>
                </div>
              </div>

              {/* Scrollable Content details & safety tips */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar bg-slate-50/50">
                
                {/* Hazard Summary card */}
                <div className="bg-white border border-red-100 rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-lg text-[9px] font-black bg-red-50 border border-red-200 text-red-700 tracking-wider uppercase font-mono">
                      CRITICAL SEVERITY
                    </span>
                    <span className="text-[10px] text-slate-400 font-extrabold tracking-wider uppercase font-mono">
                      {selectedReport.location.ward || "Active Ward Sector"}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-black text-slate-900 leading-snug">
                      {selectedReport.title}
                    </h4>
                    <p className="text-[11.5px] text-slate-600 font-semibold leading-relaxed mt-2.5">
                      {selectedReport.description}
                    </p>
                  </div>

                  {/* Exact Location Panel */}
                  <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-slate-500">
                    <MapPin size={14} className="text-red-500 stroke-[2.5] mt-0.5 shrink-0" />
                    <div className="text-[11px] leading-tight">
                      <p className="font-extrabold text-slate-800">Exact Logged Location</p>
                      <p className="font-semibold text-slate-500 mt-1 leading-normal">
                        {selectedReport.location.address}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Safety Guidelines */}
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 px-1">
                    <Compass size={14} className="text-red-500 stroke-[2.5]" />
                    <h5 className="text-[11px] font-black text-slate-800 uppercase tracking-widest">
                      CIVIC SAFETY DIRECTIVES
                    </h5>
                  </div>

                  <div className="space-y-3">
                    {getSafetyGuidelines(selectedReport).map((tip, idx) => (
                      <div
                        key={idx}
                        className="flex gap-3 items-start p-3.5 bg-white border border-slate-200/60 rounded-2xl shadow-2xs"
                      >
                        <div className="h-5 w-5 rounded-full bg-red-50 text-red-600 flex items-center justify-center text-[11px] font-black shrink-0 font-mono">
                          {idx + 1}
                        </div>
                        <div className="space-y-0.5">
                          <h6 className="text-[11.5px] font-extrabold text-slate-900 leading-snug">
                            {tip.title}
                          </h6>
                          <p className="text-[11px] font-semibold text-slate-500 leading-normal">
                            {tip.text}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </div>

              {/* Bottom Nav Footer */}
              <div className="p-4 border-t border-slate-100 bg-white shadow-[0_-4px_12px_rgba(15,23,42,0.02)] flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setSelectedReport(null)}
                  className="flex-1 py-3 text-[10px] font-black uppercase tracking-wider text-slate-500 hover:bg-slate-50 border border-slate-200 rounded-xl active:scale-95 transition-all"
                >
                  Close Advisory
                </button>
                <button
                  onClick={() => {
                    setSelectedReport(null);
                    navigate(`/report/${selectedReport.id}`);
                  }}
                  className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white text-[10px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all shadow-md shadow-red-600/15 flex items-center justify-center gap-1.5"
                  id="view-emergency-ticket-btn"
                >
                  <span>View Public Ticket</span>
                  <ArrowRight size={11} className="stroke-[3]" />
                </button>
              </div>

            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
