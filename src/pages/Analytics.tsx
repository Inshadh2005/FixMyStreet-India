import { useState, useEffect } from "react";
import { getAnalytics, getReports } from "../api";
import { CATEGORY_DETAILS } from "../components/reports/ReportCard";
import { BarChart3, TrendingUp, AlertTriangle, CheckCircle, ShieldAlert, Award, Clock, Map, Flame, ZoomIn, ZoomOut, Layers, Sliders, Info, Eye } from "lucide-react";
import toast from "react-hot-toast";
import { AnalyticsSkeleton } from "../components/common/Skeletons";

export default function Analytics() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState<any[]>([]);
  const [heatmapCategory, setHeatmapCategory] = useState<string>("all");
  const [zoom, setZoom] = useState(3);
  const [glowRadius, setGlowRadius] = useState(32); // Glow intensity slider value
  const [selectedHotspot, setSelectedHotspot] = useState<any | null>(null);
  const [selectedHeatNode, setSelectedHeatNode] = useState<any | null>(null);

  useEffect(() => {
    async function loadStats() {
      try {
        const [stats, fetchedReports] = await Promise.all([
          getAnalytics(),
          getReports()
        ]);
        setData(stats);
        setReports(fetchedReports);
      } catch (err) {
        toast.error("Failed to load analytics dashboard data");
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 pb-28">
        {/* Header */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-50 px-6 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.02)] max-w-lg mx-auto">
          <h1 className="text-base font-black tracking-tight text-slate-900 font-display flex items-center gap-2 leading-none">
            <BarChart3 size={18} className="text-indigo-600 stroke-[2.5]" />
            City Analytics & SLA Metrics
          </h1>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
            Ward 42 Ward-Level Audit Performance Data
          </p>
        </header>

        <AnalyticsSkeleton />
      </div>
    );
  }

  const { totalReports, open, inProgress, resolved, avgDays, categoryStats } = data;

  // Convert stats to sorted array of percentages
  const maxCount = Math.max(...Object.values(categoryStats) as number[]) || 1;
  const categoriesList = Object.entries(categoryStats).map(([key, count]) => {
    const details = CATEGORY_DETAILS[key] || { emoji: "📋", label: key };
    return {
      id: key,
      emoji: details.emoji,
      label: details.label,
      count: count as number,
      percent: totalReports > 0 ? Math.round(((count as number) / totalReports) * 100) : 0,
    };
  }).sort((a, b) => b.count - a.count);

  // Helper to map lat/lng coordinates to visual top/left percentages on our high-fidelity map
  const getPinPosition = (lat: number, lng: number, currentZoom: number) => {
    const centerLat = 12.9716;
    const centerLng = 77.5946;

    // Scale outward from the map's center based on zoom level factor
    const baseLngScale = 3000;
    const baseLatScale = 3000;
    const zoomFactor = Math.pow(1.35, currentZoom - 3);

    let left = 50 + (lng - centerLng) * baseLngScale * zoomFactor;
    let top = 50 - (lat - centerLat) * baseLatScale * zoomFactor;

    // Clamp values within safe visual boundaries of the map frame
    left = Math.max(8, Math.min(92, left));
    top = Math.max(8, Math.min(92, top));

    return { top: `${top}%`, left: `${left}%`, x: left, y: top };
  };

  const getCategoryHeatStyle = (category: string) => {
    switch (category) {
      case "pothole":
      case "road_damage":
        return {
          bg: "bg-rose-500",
          rgba: "rgba(244, 63, 94, 0.45)",
          solid: "#f43f5e",
          label: "Roads & Potholes",
          text: "text-rose-500",
          border: "border-rose-400",
          badge: "bg-rose-50 text-rose-700 border-rose-200"
        };
      case "garbage":
        return {
          bg: "bg-emerald-500",
          rgba: "rgba(16, 185, 129, 0.45)",
          solid: "#10b981",
          label: "Garbage & Waste",
          text: "text-emerald-500",
          border: "border-emerald-400",
          badge: "bg-emerald-50 text-emerald-700 border-emerald-200"
        };
      case "streetlight":
        return {
          bg: "bg-amber-400",
          rgba: "rgba(251, 191, 36, 0.5)",
          solid: "#fbbf24",
          label: "Streetlights",
          text: "text-amber-500",
          border: "border-amber-400",
          badge: "bg-amber-50 text-amber-700 border-amber-200"
        };
      case "flooding":
      case "sewage":
        return {
          bg: "bg-cyan-500",
          rgba: "rgba(6, 182, 212, 0.45)",
          solid: "#06b6d4",
          label: "Water & Sewage",
          text: "text-cyan-500",
          border: "border-cyan-400",
          badge: "bg-cyan-50 text-cyan-700 border-cyan-200"
        };
      default:
        return {
          bg: "bg-indigo-500",
          rgba: "rgba(99, 102, 241, 0.45)",
          solid: "#6366f1",
          label: "Other Civic Issues",
          text: "text-indigo-500",
          border: "border-indigo-400",
          badge: "bg-indigo-50 text-indigo-700 border-indigo-200"
        };
    }
  };

  // Filter reports according to selected category
  const filteredHeatReports = reports.filter((r) => {
    if (heatmapCategory === "all") return true;
    if (heatmapCategory === "roads") return r.category === "pothole" || r.category === "road_damage";
    if (heatmapCategory === "garbage") return r.category === "garbage";
    if (heatmapCategory === "lights") return r.category === "streetlight";
    if (heatmapCategory === "water") return r.category === "flooding" || r.category === "sewage";
    if (heatmapCategory === "other") return r.category === "encroachment" || r.category === "other";
    return true;
  });

  // Calculate sector-level statistics
  const getSectorStats = () => {
    const sectors: Record<string, { count: number; name: string; reports: any[]; categoryDistribution: Record<string, number> }> = {};
    
    filteredHeatReports.forEach((r) => {
      let sectorName = "Central Ward Sector";
      const address = r.location?.address || "";
      if (/residency/i.test(address)) sectorName = "Residency Road Sector";
      else if (/richmond/i.test(address)) sectorName = "Richmond Town Sector";
      else if (/m\.?g\.?\s*road/i.test(address)) sectorName = "M.G. Road Corridor";
      else if (/indiranagar/i.test(address)) sectorName = "Indiranagar South";
      else if (/shanthi/i.test(address)) sectorName = "Shanthi Nagar Area";
      else if (/lavelle/i.test(address)) sectorName = "Lavelle Road Sector";

      if (!sectors[sectorName]) {
        sectors[sectorName] = { name: sectorName, count: 0, reports: [], categoryDistribution: {} };
      }
      sectors[sectorName].count++;
      sectors[sectorName].reports.push(r);
      sectors[sectorName].categoryDistribution[r.category] = (sectors[sectorName].categoryDistribution[r.category] || 0) + 1;
    });

    return Object.values(sectors).sort((a, b) => b.count - a.count);
  };

  const sectorStats = getSectorStats();

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 px-6 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.02)] max-w-lg mx-auto">
        <h1 className="text-base font-black tracking-tight text-slate-900 font-display flex items-center gap-2 leading-none">
          <BarChart3 size={18} className="text-indigo-600 stroke-[2.5]" />
          City Analytics & SLA Metrics
        </h1>
        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
          Ward 42 Ward-Level Audit Performance Data
        </p>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Core KPI metrics grid */}
        <div className="grid grid-cols-2 gap-3 animate-fade-in">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-3">
            <div className="bg-indigo-50 text-indigo-600 p-3 rounded-2xl border border-indigo-100/50">
              <TrendingUp size={18} className="stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total Filed</span>
              <span className="text-lg font-black tracking-tight text-slate-800 font-mono leading-none">{totalReports}</span>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-3">
            <div className="bg-emerald-50 text-emerald-600 p-3 rounded-2xl border border-emerald-100/50">
              <CheckCircle size={18} className="stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Resolved SLA</span>
              <span className="text-lg font-black tracking-tight text-emerald-700 font-mono leading-none">
                {resolved}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-3">
            <div className="bg-amber-50 text-amber-700 p-3 rounded-2xl border border-amber-100/50">
              <Clock size={18} className="stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">In Progress</span>
              <span className="text-lg font-black tracking-tight text-slate-800 font-mono leading-none">{inProgress}</span>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-all flex items-center gap-3">
            <div className="bg-indigo-50 text-indigo-700 p-3 rounded-2xl border border-indigo-100/50">
              <Award size={18} className="stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Avg Fix SLA</span>
              <span className="text-lg font-black tracking-tight text-indigo-700 font-mono leading-none">{avgDays} Days</span>
            </div>
          </div>
        </div>

        {/* Color-Coded Category Density Heatmap section */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 animate-fade-in relative" id="city-heatmap-section">
          <div>
            <h3 className="font-bold text-slate-800 tracking-tight font-display text-sm uppercase tracking-wider flex items-center gap-1.5">
              <Flame size={16} className="text-rose-500 fill-rose-500/20 stroke-[2.5]" />
              <span>GIS Category Density Heatmap</span>
            </h3>
            <p className="text-[10px] text-slate-400 font-medium mt-0.5">
              Visualizing real-time geographic concentration of active issues in Ward 42
            </p>
          </div>

          {/* Horizontal category filtering tabs with emojis */}
          <div className="flex gap-1.5 overflow-x-auto pb-2 -mx-1 px-1 custom-scrollbar shrink-0">
            {[
              { id: "all", label: "All Issues", emoji: "🔥" },
              { id: "roads", label: "Roads", emoji: "🚧" },
              { id: "garbage", label: "Garbage", emoji: "🗑️" },
              { id: "lights", label: "Streetlights", emoji: "💡" },
              { id: "water", label: "Water/Sewage", emoji: "🚰" },
              { id: "other", label: "Other", emoji: "📋" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setHeatmapCategory(tab.id);
                  setSelectedHeatNode(null);
                  setSelectedHotspot(null);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-all active:scale-95 flex items-center gap-1 cursor-pointer ${
                  heatmapCategory === tab.id
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-600/10"
                    : "bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-700"
                }`}
              >
                <span>{tab.emoji}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Map Container */}
          <div className="relative w-full h-[320px] bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden shadow-inner flex flex-col justify-between">
            {/* Dynamic Static Mapbox scale */}
            <div
              className="absolute inset-0 bg-cover bg-center select-none transition-all duration-500"
              style={{
                backgroundImage: `url('https://api.mapbox.com/styles/v1/mapbox/streets-v11/static/77.5946,12.9716,${11 + zoom},0/500x500?access_token=mock')`,
                opacity: 0.85,
              }}
            />
            <div className="absolute inset-0 bg-slate-900/[0.04] backdrop-blur-[0.5px]" />

            {/* Heatmap Overlay nodes using CSS radial blurs */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              {filteredHeatReports.map((r, index) => {
                // Calculate lat/lng position
                const reportLat = r.location?.lat && r.location?.lat !== 0 ? r.location.lat : 12.9716 + Math.sin(index * 2.5) * 0.007;
                const reportLng = r.location?.lng && r.location?.lng !== 0 ? r.location.lng : 77.5946 + Math.cos(index * 2.5) * 0.011;
                const pos = getPinPosition(reportLat, reportLng, zoom);
                const style = getCategoryHeatStyle(r.category);

                // Render heatglow overlay
                return (
                  <div
                    key={`heat-glow-${r.id}`}
                    style={{
                      top: pos.top,
                      left: pos.left,
                      width: `${glowRadius * (r.severity === "critical" ? 1.4 : r.severity === "high" ? 1.2 : 1.0)}px`,
                      height: `${glowRadius * (r.severity === "critical" ? 1.4 : r.severity === "high" ? 1.2 : 1.0)}px`,
                      background: `radial-gradient(circle, ${style.rgba} 0%, rgba(255,255,255,0) 70%)`,
                      transform: "translate(-50%, -50%)",
                    }}
                    className="absolute rounded-full animate-pulse pointer-events-none mix-blend-multiply"
                  />
                );
              })}
            </div>

            {/* Interactive clickable nodes for heat centers */}
            <div className="absolute inset-0">
              {filteredHeatReports.map((r, index) => {
                const reportLat = r.location?.lat && r.location?.lat !== 0 ? r.location.lat : 12.9716 + Math.sin(index * 2.5) * 0.007;
                const reportLng = r.location?.lng && r.location?.lng !== 0 ? r.location.lng : 77.5946 + Math.cos(index * 2.5) * 0.011;
                const pos = getPinPosition(reportLat, reportLng, zoom);
                const style = getCategoryHeatStyle(r.category);
                const isSelected = selectedHeatNode?.id === r.id;

                return (
                  <button
                    key={`node-btn-${r.id}`}
                    onClick={() => {
                      setSelectedHeatNode(r);
                      setSelectedHotspot(null);
                    }}
                    style={{ top: pos.top, left: pos.left }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 group z-20 focus:outline-none"
                  >
                    {/* Core point of the heatspot */}
                    <span className="relative flex h-3 w-3">
                      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${style.bg}`} />
                      <span className={`relative inline-flex rounded-full h-3 w-3 ${style.bg} border border-white shadow-md ${
                        isSelected ? "ring-4 ring-indigo-200 scale-125" : "hover:scale-110"
                      }`} />
                    </span>
                    
                    {/* Simple Tooltip on hover */}
                    <div className="absolute bottom-5 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[8px] font-bold px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-30 pointer-events-none">
                      {r.title}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Zoom and configuration panel overlay */}
            <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
              <div className="flex flex-col bg-white/90 backdrop-blur-md rounded-xl p-1 shadow border border-slate-200">
                <button
                  onClick={() => setZoom((prev) => Math.min(6, prev + 1))}
                  className="p-1.5 hover:bg-slate-100 text-slate-700 rounded-lg active:scale-90 transition-all cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn size={12} className="stroke-[2.5]" />
                </button>
                <button
                  onClick={() => setZoom((prev) => Math.max(1, prev - 1))}
                  className="p-1.5 hover:bg-slate-100 text-slate-700 rounded-lg active:scale-90 transition-all cursor-pointer border-t border-slate-100"
                  title="Zoom Out"
                >
                  <ZoomOut size={12} className="stroke-[2.5]" />
                </button>
              </div>
            </div>

            {/* Legend & Summary Info panel at bottom */}
            <div className="relative z-10 flex items-center justify-between p-2.5 bg-white/95 backdrop-blur-md border-t border-slate-100 text-[8.5px] font-bold text-slate-500 uppercase tracking-wider">
              <div className="flex flex-wrap gap-2 items-center">
                <span className="text-slate-400 font-extrabold flex items-center gap-0.5">
                  <Layers size={9} /> LEGEND:
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Roads
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Waste
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-400" /> Lights
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-cyan-500" /> Sewage
                </span>
              </div>
              <span className="text-slate-400 shrink-0">Zoom Level: L{zoom}</span>
            </div>
          </div>

          {/* Glow Intensity Adjustment Slider Control */}
          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-slate-500">
              <Sliders size={14} className="stroke-[2.5]" />
              <span className="text-[10px] font-extrabold uppercase tracking-wider">Glow Heat Intensity</span>
            </div>
            <div className="flex items-center gap-2 flex-1 max-w-[200px]">
              <input
                type="range"
                min={15}
                max={65}
                value={glowRadius}
                onChange={(e) => setGlowRadius(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 focus:outline-none"
              />
              <span className="text-[10px] font-mono text-slate-500 font-black shrink-0 w-8 text-right">
                {glowRadius}px
              </span>
            </div>
          </div>

          {/* Active Selection Details display */}
          {selectedHeatNode && (
            <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-4 space-y-2 animate-slide-up relative">
              <button
                onClick={() => setSelectedHeatNode(null)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ×
              </button>
              <div className="flex items-center gap-2">
                <span className="text-sm">{CATEGORY_DETAILS[selectedHeatNode.category]?.emoji || "📋"}</span>
                <span className={`text-[9px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-full border ${getCategoryHeatStyle(selectedHeatNode.category).badge}`}>
                  {getCategoryHeatStyle(selectedHeatNode.category).label}
                </span>
                <span className="text-[8px] font-bold uppercase tracking-wide text-indigo-500 bg-indigo-100 px-1.5 py-0.2 rounded">
                  {selectedHeatNode.severity}
                </span>
              </div>
              <h4 className="text-xs font-black text-slate-800 font-display leading-tight">{selectedHeatNode.title}</h4>
              <p className="text-[10px] text-slate-500 leading-normal font-semibold">📍 {selectedHeatNode.location?.address}</p>
            </div>
          )}

          {/* Density Breakdown of Ward Sectors */}
          <div className="space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                Density by Ward 42 Sectors
              </span>
              <span className="text-[9px] text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full font-bold">
                {filteredHeatReports.length} Active Issues
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {sectorStats.slice(0, 4).map((sector) => {
                const percent = Math.min(100, Math.round((sector.count / Math.max(1, filteredHeatReports.length)) * 100));
                return (
                  <div
                    key={sector.name}
                    onClick={() => {
                      setSelectedHotspot(sector);
                      setSelectedHeatNode(null);
                      toast.success(`Highlighting ${sector.name} reports!`, { icon: "📍" });
                    }}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                      selectedHotspot?.name === sector.name
                        ? "bg-indigo-50/40 border-indigo-200 shadow-sm"
                        : "bg-slate-50/50 hover:bg-slate-50 border-slate-100"
                    }`}
                  >
                    <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                      <span className="text-slate-800">{sector.name}</span>
                      <span className="text-[10px] text-slate-400 font-bold shrink-0">
                        {sector.count} {sector.count === 1 ? "report" : "reports"} ({percent}%)
                      </span>
                    </div>
                    
                    {/* Progress bar */}
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mt-2 border border-slate-200/20">
                      <div
                        className="h-full bg-indigo-600 rounded-full transition-all duration-700"
                        style={{ width: `${percent}%` }}
                      />
                    </div>

                    {/* Quick distribution indicators inside the active sector */}
                    {selectedHotspot?.name === sector.name && (
                      <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-slate-100">
                        {Object.entries(sector.categoryDistribution).map(([category, count]) => {
                          const style = getCategoryHeatStyle(category);
                          return (
                            <span key={category} className={`text-[8px] font-black uppercase px-2 py-0.5 rounded-md ${style.badge}`}>
                              {count} {style.label}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Category breakdown bars chart */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 animate-fade-in relative overflow-hidden">
          <div className="absolute top-0 right-0 w-16 h-16 bg-slate-50 rounded-bl-[40px] pointer-events-none" />
          
          <div className="relative z-10">
            <h3 className="font-bold text-slate-800 tracking-tight font-display text-sm uppercase tracking-wide">📊 Grievance Category Breakdown</h3>
            <p className="text-[10px] text-slate-400 font-medium mt-0.5">Proportion of reported issues categorized by Gemini Vision</p>
          </div>

          <div className="space-y-4 pt-2 relative z-10">
            {categoriesList.map((cat) => (
              <div key={cat.id} className="space-y-1.5">
                <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                  <div className="flex items-center gap-1.5">
                    <span>{cat.emoji}</span>
                    <span className="capitalize">{cat.label}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-bold">
                    {cat.count} ({cat.percent}%)
                  </span>
                </div>
                {/* Visual bar tracker */}
                <div className="h-2.5 w-full bg-slate-100 border border-slate-200/50 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all duration-1000 shadow-sm"
                    style={{ width: `${cat.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Resolution Stats (pure CSS visual bar grid) */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 animate-fade-in">
          <div>
            <h3 className="font-bold text-slate-800 tracking-tight font-display text-sm uppercase tracking-wide">📈 Resolution Speed Index</h3>
            <p className="text-[10px] text-slate-400 font-medium mt-0.5">Daily cleared maintenance count over the last 5 days</p>
          </div>

          <div className="h-40 flex items-end gap-3.5 px-4 pt-4 border-b border-slate-200">
            {[
              { label: "Mon", count: 4, height: "h-[30%]" },
              { label: "Tue", count: 8, height: "h-[65%]" },
              { label: "Wed", count: 6, height: "h-[50%]" },
              { label: "Thu", count: 12, height: "h-[100%]" },
              { label: "Fri", count: 9, height: "h-[75%]" },
            ].map((day, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1 group cursor-pointer">
                {/* Bar */}
                <div className="relative w-full flex items-end justify-center">
                  <div className={`w-full bg-indigo-600 group-hover:bg-indigo-700 rounded-t-xl transition-all duration-500 ${day.height} relative shadow`}>
                    <div className="absolute top-[-24px] left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[9px] font-bold px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                      {day.count} fixed
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-wider">{day.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Hotspots checklist section as Dark Bento box */}
        <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-md flex justify-between items-center relative overflow-hidden animate-fade-in border border-slate-800">
          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-bl-[100px] pointer-events-none" />
          <div className="absolute right-[-20px] bottom-[-20px] opacity-10 select-none text-white/5 pointer-events-none">
            <ShieldAlert size={120} />
          </div>
          <div className="space-y-1.5 relative z-10 pr-12">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-red-500/20 text-red-400 border border-red-500/30 rounded-full text-[9px] font-bold uppercase tracking-wider">
              Critical Warning
            </div>
            <h4 className="text-sm font-bold font-display leading-tight text-white pt-1">Residency Road Congestion</h4>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Ward 42 currently displays elevated pothole concentration densities near Residency Road. Patrol teams are alerted.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
