import { useState, useEffect } from "react";
import { Report } from "../../types";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Compass,
  MapPin,
  Truck,
  Navigation,
  CornerDownRight,
  ExternalLink,
  Clock,
  Gauge,
  Shield,
  Volume2,
  ThumbsUp
} from "lucide-react";

interface CrewDirectionsPanelProps {
  report: Report | null;
  onClose: () => void;
}

export default function CrewDirectionsPanel({ report, onClose }: CrewDirectionsPanelProps) {
  const [activeStep, setActiveStep] = useState(0);
  const [gpsLocked, setGpsLocked] = useState(false);
  const [simulationSpeed, setSimulationSpeed] = useState<"standard" | "urgent">("standard");

  // Lock GPS with delay
  useEffect(() => {
    if (!report) return;
    setGpsLocked(false);
    const timer = setTimeout(() => {
      setGpsLocked(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [report]);

  if (!report) return null;

  // Generate deterministic route stats based on report ID
  const seed = report.id.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const distance = Number(((seed % 25) / 10 + 0.9).toFixed(1)); // between 0.9 and 3.4 km
  const baseMinutes = Math.ceil(distance * 3.5);
  const minutes = simulationSpeed === "urgent" ? Math.ceil(baseMinutes * 0.75) : baseMinutes;
  const crewName = report.assignedCrew || "Emergency Repair Crew Delta";
  const wardName = report.location.ward || "Ward Zone 12";

  // Formulate directions steps
  const steps = [
    {
      instruction: `Depart Ward Office Gate 1, head toward major arterial road.`,
      distance: "200m",
      landmark: "Opposite Post Office"
    },
    {
      instruction: `Turn right at the main crossing onto ${wardName} Central Avenue.`,
      distance: `${Math.round(distance * 400)}m`,
      landmark: "Near Police Station"
    },
    {
      instruction: `At the circle, take the 2nd exit and continue past local park sector.`,
      distance: `${Math.round(distance * 300)}m`,
      landmark: "Pass Water Tower"
    },
    {
      instruction: `Turn into the lane heading to ${report.location.address.split(",")[0] || "reported location"}.`,
      distance: `${Math.round(distance * 200)}m`,
      landmark: "Slow down: narrow street"
    },
    {
      instruction: `Arrive at exact reported hazard: "${report.title}". Deploy barricades.`,
      distance: "Destination reached",
      landmark: "Hazard site"
    }
  ];

  // Direct Google Maps URL for genuine navigation
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    `Ward Office, ${report.location.city || "Hyderabad"}`
  )}&destination=${report.location.lat},${report.location.lng}&travelmode=driving`;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center p-0 sm:p-4" id="crew-directions-hud-overlay">
        {/* Deep blur backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-md cursor-pointer"
        />

        {/* GPS Navigation Modal Card */}
        <motion.div
          initial={{ y: "100%", opacity: 0.8 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "100%", opacity: 0.8 }}
          transition={{ type: "spring", damping: 25, stiffness: 220 }}
          className="relative w-full sm:max-w-xl bg-slate-900 text-slate-100 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-800 flex flex-col max-h-[92vh] sm:max-h-[85vh] overflow-hidden"
        >
          {/* Header Bar styled as active GPS HUD */}
          <div className="bg-slate-950 px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <div className={`p-2 rounded-xl ${gpsLocked ? "bg-emerald-500/10 text-emerald-400" : "bg-indigo-500/10 text-indigo-400"} transition-all`}>
                  <Compass className={`w-5 h-5 ${gpsLocked ? "animate-spin-slow" : "animate-pulse"}`} />
                </div>
                {gpsLocked && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                )}
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-black tracking-widest text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-1.5 py-0.5 rounded uppercase font-mono">
                    {gpsLocked ? "GPS SECURE LOCK" : "SEARCHING LOCK..."}
                  </span>
                  <span className="text-[9px] font-mono text-slate-500">v1.2</span>
                </div>
                <h3 className="text-sm font-black tracking-tight mt-0.5 text-slate-100">
                  Tactical Route Dispatch Panel
                </h3>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
              id="close-gps-panel-btn"
            >
              <X size={18} className="stroke-[2.5]" />
            </button>
          </div>

          {/* Core GPS / Map Simulator Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-slate-900">
            
            {/* Live Map Display mockup */}
            <div className="relative bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden h-44 flex flex-col justify-end">
              
              {/* Animated Map Grid Graphic using CSS Background grid */}
              <div 
                className="absolute inset-0 opacity-15 pointer-events-none" 
                style={{
                  backgroundImage: `radial-gradient(#334155 1.5px, transparent 1.5px), linear-gradient(to right, #1e293b 1px, transparent 1px), linear-gradient(to bottom, #1e293b 1px, transparent 1px)`,
                  backgroundSize: "24px 24px, 12px 12px, 12px 12px"
                }} 
              />

              {/* Vector Street Routing simulation via SVG */}
              <svg className="absolute inset-0 w-full h-full p-4 pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                {/* Background road network lines */}
                <line x1="10" y1="50" x2="90" y2="50" stroke="#334155" strokeWidth="2" strokeDasharray="2, 2" />
                <line x1="50" y1="10" x2="50" y2="90" stroke="#334155" strokeWidth="2" strokeDasharray="2, 2" />
                <line x1="10" y1="20" x2="90" y2="80" stroke="#334155" strokeWidth="1" strokeDasharray="3, 3" />
                
                {/* Active Dispatched Crew Route Polyline */}
                <motion.path
                  id="dispatch-route-path"
                  d="M 15 25 Q 40 40, 50 65 T 85 75"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray="4, 4"
                  initial={{ strokeDashoffset: 100 }}
                  animate={{ strokeDashoffset: 0 }}
                  transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
                />

                {/* Simulated Road network overlay map tags */}
                <text x="18" y="20" fill="#475569" fontSize="3" fontWeight="bold">WARD OFFICE</text>
                <text x="65" y="80" fill="#f43f5e" fontSize="3" fontWeight="bold">HAZARD ZONE</text>
              </svg>

              {/* Start point marker */}
              <div className="absolute left-[15%] top-[25%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <span className="w-4 h-4 rounded-full bg-indigo-500 border border-slate-900 shadow-lg flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                </span>
                <span className="text-[7.5px] font-black tracking-wider text-indigo-400 bg-indigo-950/80 px-1 py-0.5 rounded border border-indigo-900 mt-1">
                  START
                </span>
              </div>

              {/* End point hazard beacon */}
              <div className="absolute left-[85%] top-[75%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                <span className="w-5 h-5 rounded-full bg-rose-500 border-2 border-slate-900 shadow-xl flex items-center justify-center">
                  <MapPin size={10} className="text-white fill-white stroke-[3] animate-bounce" />
                </span>
                <span className="text-[7.5px] font-black tracking-wider text-rose-400 bg-rose-950/80 px-1 py-0.5 rounded border border-rose-900 mt-1">
                  SITE
                </span>
              </div>

              {/* Moving Repair Truck Icon along the path */}
              <motion.div
                className="absolute w-8 h-8 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg border border-slate-900"
                style={{
                  transformOrigin: "center center",
                }}
                animate={{
                  x: [0, 80, 150, 240, 320, 380, 440],
                  y: [0, 25, 60, 95, 110, 100, 90],
                }}
                transition={{
                  repeat: Infinity,
                  duration: simulationSpeed === "urgent" ? 7 : 12,
                  ease: "easeInOut",
                }}
              >
                <Truck size={14} className="stroke-[2.5]" />
              </motion.div>

              {/* Map Floating HUD Info overlay */}
              <div className="absolute top-3 right-3 flex flex-col gap-1.5">
                <div className="bg-slate-950/95 border border-slate-800 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 shadow-md">
                  <Gauge size={12} className="text-amber-400" />
                  <div className="text-[9px]">
                    <span className="text-slate-500 font-bold block uppercase leading-none">Speed Class</span>
                    <button
                      onClick={() => setSimulationSpeed(prev => prev === "standard" ? "urgent" : "standard")}
                      className="text-amber-400 font-extrabold focus:outline-none hover:underline"
                    >
                      {simulationSpeed === "urgent" ? "🚨 EMERGENCY (90 km/h)" : "⚙️ STANDARD (45 km/h)"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Compass Card Left Overlay */}
              <div className="absolute top-3 left-3 bg-slate-950/90 border border-slate-800 rounded-lg p-1.5 flex items-center gap-2">
                <div className="w-6 h-6 rounded-full border border-emerald-500/30 flex items-center justify-center text-emerald-400 bg-emerald-950/30">
                  <Navigation size={11} className="stroke-[2.5] transform -rotate-45 animate-pulse" />
                </div>
                <div className="text-[8.5px] font-mono leading-none pr-1">
                  <p className="text-slate-400 font-extrabold">GPS COORDS</p>
                  <p className="text-emerald-400 font-black mt-0.5">{report.location.lat.toFixed(5)}, {report.location.lng.toFixed(5)}</p>
                </div>
              </div>

              {/* Location Name bottom overlay bar */}
              <div className="bg-slate-950/90 border-t border-slate-850 px-3.5 py-2 flex items-center justify-between z-10">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <p className="text-[10px] font-bold text-slate-300 truncate">
                    Tracking Crew Route: <span className="text-white font-extrabold">{crewName}</span>
                  </p>
                </div>
                <span className="text-[8.5px] font-mono font-black text-slate-500">OPTIMIZED ROAD DRAFT</span>
              </div>

            </div>

            {/* Tactical Statistics grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[8.5px] font-black text-slate-500 uppercase tracking-wider block">ROUTE DISTANCE</span>
                <span className="text-sm font-black text-slate-100 font-mono mt-0.5 block">{distance} KM</span>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[8.5px] font-black text-slate-500 uppercase tracking-wider block">EST. CREW ETA</span>
                <span className="text-sm font-black text-emerald-400 font-mono mt-0.5 block">{minutes} MINS</span>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-center">
                <span className="text-[8.5px] font-black text-slate-500 uppercase tracking-wider block">TRAFFIC CLASS</span>
                <span className="text-sm font-black text-amber-400 font-mono mt-0.5 block">MODERATE</span>
              </div>
            </div>

            {/* Turn by Turn Step Directives */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1">
                  <Clock size={12} className="text-indigo-400" />
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest font-mono">OPTIMIZED ROUTE DIRECTIVES</h4>
                </div>
                <span className="text-[9px] font-mono text-slate-500">Avoiding construction gridlocks</span>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {steps.map((step, idx) => {
                  const isActive = idx === activeStep;
                  return (
                    <div
                      key={idx}
                      onClick={() => setActiveStep(idx)}
                      className={`flex gap-3.5 items-start p-3 rounded-xl border transition-all cursor-pointer ${
                        isActive
                          ? "bg-slate-950 border-emerald-500 text-white ring-1 ring-emerald-500/20"
                          : "bg-slate-950/40 border-slate-800 hover:border-slate-700 text-slate-300"
                      }`}
                    >
                      <div className={`h-6 w-6 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                        isActive ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-400 font-mono"
                      }`}>
                        {idx === steps.length - 1 ? <MapPin size={11} className="stroke-[3]" /> : idx + 1}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className={`text-[11.5px] leading-snug font-bold ${isActive ? "text-white" : "text-slate-300"}`}>
                            {step.instruction}
                          </p>
                          <span className="text-[9px] font-mono text-slate-500 shrink-0 uppercase">{step.distance}</span>
                        </div>
                        <p className="text-[9.5px] text-slate-500 font-semibold mt-1 flex items-center gap-1">
                          <CornerDownRight size={10} />
                          <span>Landmark: {step.landmark}</span>
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Safety Dispatch Equipment Log */}
            <div className="bg-slate-950/60 border border-slate-850/80 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <Shield size={13} className="text-indigo-400 stroke-[2.5]" />
                <span className="text-[9.5px] font-black text-slate-400 uppercase tracking-widest">TACTICAL FIELD CHECKLIST</span>
              </div>
              <p className="text-[10px] text-slate-400 leading-relaxed font-semibold">
                Dispatch crew has confirmed loadout. Road sign markers, high-visibility warning ribbons, photo telemetry devices, and municipal work uniforms are onboard.
              </p>
            </div>

          </div>

          {/* Bottom GPS actions bar */}
          <div className="bg-slate-950 border-t border-slate-800 p-4 flex items-center gap-2.5 shrink-0">
            <button
              onClick={onClose}
              className="flex-1 py-3 text-[10px] font-black uppercase tracking-wider text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-slate-800 rounded-xl active:scale-95 transition-all"
            >
              Close Dispatch HUD
            </button>

            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-[10px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all shadow-lg shadow-emerald-500/10 flex items-center justify-center gap-1.5"
              id="launch-google-maps-gps"
            >
              <span>Launch Google Maps GPS</span>
              <ExternalLink size={11} className="stroke-[3]" />
            </a>
          </div>

        </motion.div>
      </div>
    </AnimatePresence>
  );
}
