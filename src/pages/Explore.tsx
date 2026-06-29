import { useState, useEffect, useRef } from "react";
import { getReports } from "../api";
import { Report } from "../types";
import { CATEGORY_DETAILS, STATUS_COLORS } from "../components/reports/ReportCard";
import ReportStatusIndicator from "../components/reports/ReportStatusIndicator";
import { Map as MapIcon, Flame, List, Search, MapPin, ZoomIn, ZoomOut, AlertCircle, AlertTriangle, Locate, Layers, ShieldAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ReportFeedSkeleton } from "../components/common/Skeletons";
import { APIProvider, Map, AdvancedMarker, Pin, InfoWindow, useApiLoadingStatus, APILoadingStatus, useMap } from "@vis.gl/react-google-maps";
import { useOfflineStore } from "../store/offlineStore";
import { OfflineMapTileViewer } from "../components/reports/OfflineMapTileViewer";
import { translations, getActiveNativeLanguageConfig } from "../store/languageStore";

const API_KEY =
  process.env.GOOGLE_MAPS_PLATFORM_KEY ||
  (import.meta as any).env?.VITE_GOOGLE_MAPS_PLATFORM_KEY ||
  (globalThis as any).GOOGLE_MAPS_PLATFORM_KEY ||
  "";
const hasValidKey = Boolean(API_KEY) && API_KEY !== "YOUR_API_KEY" && API_KEY !== "";

// Preset landmarks in Bengaluru for high-fidelity fallback routing / simulation
const PRESET_LANDMARKS = [
  { name: "Vidhana Soudha", lat: 12.9796, lng: 77.5906 },
  { name: "M.G. Road Metro", lat: 12.9754, lng: 77.6068 },
  { name: "Commercial Street", lat: 12.9822, lng: 77.6083 },
  { name: "Lalbagh Gardens", lat: 12.9507, lng: 77.5844 },
  { name: "Cubbon Park", lat: 12.9738, lng: 77.5913 },
  { name: "Indiranagar 100ft Rd", lat: 12.9629, lng: 77.6377 },
  { name: "Whitefield ITPL", lat: 12.9842, lng: 77.7289 }
];

// Utility to calculate distance between coordinates (Haversine formula) in meters
function getDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000; // meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Generate an offline / fallback mock route path with realistic street-zigzag offsets
function generateFallbackRoute(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): { lat: number; lng: number }[] {
  const path: { lat: number; lng: number }[] = [];
  path.push(origin);

  const steps = 12;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    let lat = origin.lat + (destination.lat - origin.lat) * t;
    let lng = origin.lng + (destination.lng - origin.lng) * t;

    // Simulate standard city grid zigzags
    if (i % 3 === 1) {
      lat += 0.0006 * Math.sin(i * 1.5);
    } else if (i % 3 === 2) {
      lng += 0.0006 * Math.cos(i * 1.5);
    }

    path.push({ lat, lng });
  }

  path.push(destination);
  return path;
}

// Custom Circle component utilizing Advanced Map bindings
function Circle({
  center,
  radius,
  strokeColor,
  strokeOpacity,
  strokeWeight,
  fillColor,
  fillOpacity,
}: {
  center: { lat: number; lng: number };
  radius: number;
  strokeColor?: string;
  strokeOpacity?: number;
  strokeWeight?: number;
  fillColor?: string;
  fillOpacity?: number;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map) return;

    const circle = new google.maps.Circle({
      map,
      center,
      radius,
      strokeColor: strokeColor || "#ef4444",
      strokeOpacity: strokeOpacity || 0.8,
      strokeWeight: strokeWeight || 2,
      fillColor: fillColor || "#ef4444",
      fillOpacity: fillOpacity || 0.25,
    });

    circleRef.current = circle;

    return () => {
      circle.setMap(null);
    };
  }, [map, center.lat, center.lng, radius, strokeColor, strokeOpacity, strokeWeight, fillColor, fillOpacity]);

  return null;
}

// Custom Polyline component utilizing Advanced Map bindings
function Polyline({
  path,
  strokeColor,
  strokeOpacity,
  strokeWeight,
}: {
  path: { lat: number; lng: number }[];
  strokeColor?: string;
  strokeOpacity?: number;
  strokeWeight?: number;
}) {
  const map = useMap();
  const polylineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || !path || path.length === 0) return;

    const polyline = new google.maps.Polyline({
      map,
      path,
      strokeColor: strokeColor || "#4f46e5",
      strokeOpacity: strokeOpacity || 0.85,
      strokeWeight: strokeWeight || 5,
    });

    polylineRef.current = polyline;

    return () => {
      polyline.setMap(null);
    };
  }, [map, path, strokeColor, strokeOpacity, strokeWeight]);

  return null;
}

// Helper to map report category to a high-visibility icon or emoji
const getCategoryIcon = (category: string): string => {
  const normalized = category?.toLowerCase();
  switch (normalized) {
    case "garbage":
      return "🗑️";
    case "pothole":
      return "🕳️";
    case "sewage":
      return "💧";
    case "streetlight":
      return "💡";
    case "electrical":
      return "⚡";
    default:
      return CATEGORY_DETAILS[category]?.emoji || "⚠️";
  }
};

// Helper to determine custom border and background styles based on status & severity & escalation state
const getMarkerBorderColor = (status: string, severity: string, isEscalated?: boolean) => {
  const normStatus = status?.toLowerCase();
  const normSeverity = severity?.toLowerCase();

  // ESCALATED or CRITICAL_OVERDUE
  if (isEscalated || normSeverity === "critical_overdue") {
    return {
      border: "border-rose-600 border-2 animate-pulse",
      bg: "bg-rose-100 text-rose-950 font-black",
      shadow: "shadow-[0_0_15px_rgba(239,68,68,0.7)]",
      isPulsing: true,
      isOverdue: true,
    };
  }

  // RESOLVED / CLOSED Status
  if (normStatus === "resolved" || normStatus === "closed") {
    return {
      border: "border-emerald-500",
      bg: "bg-emerald-50 text-emerald-800",
      shadow: "shadow-[0_2px_10px_rgba(16,185,129,0.4)]",
      isPulsing: false,
    };
  }

  // CRITICAL / HIGH Severity
  if (normSeverity === "critical" || normSeverity === "high") {
    return {
      border: "border-red-600",
      bg: "bg-red-50 text-red-950",
      shadow: "shadow-[0_0_12px_rgba(220,38,38,0.5)]",
      isPulsing: true,
    };
  }

  // STANDARD / MEDIUM / Routine items
  return {
    border: "border-amber-500",
    bg: "bg-amber-50 text-amber-950",
    shadow: "shadow-[0_2px_10px_rgba(245,158,11,0.4)]",
    isPulsing: false,
  };
};

// Helper to handle maps dynamic zoom-based scaling down to prevent clutter
const getScaleStyle = (currentZoom: number) => {
  let factor = 1.0;
  if (currentZoom >= 17) factor = 1.25;
  else if (currentZoom === 16) factor = 1.15;
  else if (currentZoom === 15) factor = 1.05;
  else if (currentZoom === 14) factor = 1.0;
  else if (currentZoom === 13) factor = 0.85;
  else if (currentZoom === 12) factor = 0.7;
  else if (currentZoom === 11) factor = 0.55;
  else factor = 0.45;

  return {
    transform: `scale(${factor})`,
    transition: "transform 0.15s cubic-bezier(0.4, 0, 0.2, 1)",
    transformOrigin: "center bottom",
  };
};

interface MapWithStatusProps {
  center: { lat: number; lng: number };
  zoom: number;
  mapTypeId: "roadmap" | "satellite";
  reportsWithCoords: any[];
  activeReport: any | null;
  setActiveReport: (r: any | null) => void;
  setCenter: React.Dispatch<React.SetStateAction<{ lat: number; lng: number }>>;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  setMapTypeId: React.Dispatch<React.SetStateAction<"roadmap" | "satellite">>;
  handleRecenter: () => void;
  view: "map" | "heat" | "list";
  navigate: (path: string) => void;
  routePath?: { lat: number; lng: number }[] | null;
  criticalHazards?: any[];
}

function MapWithStatus({
  center,
  zoom,
  mapTypeId,
  reportsWithCoords,
  activeReport,
  setActiveReport,
  setCenter,
  setZoom,
  setMapTypeId,
  handleRecenter,
  view,
  navigate,
  routePath,
  criticalHazards,
}: MapWithStatusProps) {
  const status = useApiLoadingStatus();

  if (status === APILoadingStatus.LOADING || status === APILoadingStatus.NOT_LOADED) {
    return (
      <div className="absolute inset-0 bg-slate-50 flex flex-col justify-between p-6 z-40 animate-pulse">
        {/* Top Header Placeholder */}
        <div className="flex justify-between items-center">
          <div className="h-6 w-24 bg-slate-200 rounded-lg" />
          <div className="h-6 w-32 bg-slate-200 rounded-lg" />
        </div>

        {/* Street grid simulation */}
        <div className="absolute inset-x-0 top-1/4 bottom-1/4 flex flex-col justify-around px-8 opacity-40 pointer-events-none">
          <div className="h-[2px] w-full bg-slate-200 rotate-12" />
          <div className="h-[2px] w-full bg-slate-200 -rotate-6" />
          <div className="h-[2px] w-full bg-slate-200" />
          <div className="absolute left-1/3 top-1/4 h-8 w-8 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center animate-bounce">
            <span className="h-2 w-2 rounded-full bg-indigo-500" />
          </div>
          <div className="absolute right-1/4 bottom-1/3 h-6 w-6 rounded-full bg-rose-100 border border-rose-200 flex items-center justify-center animate-pulse">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          </div>
        </div>

        {/* Centered Spinner info */}
        <div className="flex flex-col items-center justify-center space-y-3 z-10 bg-white/75 backdrop-blur-md rounded-2xl p-4 max-w-xs mx-auto border border-slate-100 shadow-sm">
          <div className="w-8 h-8 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin" />
          <div className="space-y-1 text-center">
            <p className="text-xs font-black text-slate-800 font-display">Initializing Vector Map...</p>
            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider animate-pulse">Loading Map Layers & Credentials</p>
          </div>
        </div>

        {/* Bottom HUD Placeholder */}
        <div className="flex justify-between items-center">
          <div className="h-4 w-36 bg-slate-200 rounded-lg" />
          <div className="h-4 w-24 bg-slate-200 rounded-lg" />
        </div>
      </div>
    );
  }

  if (status === APILoadingStatus.FAILED) {
    return (
      <OfflineMapTileViewer
        center={center}
        zoom={zoom}
        reports={reportsWithCoords}
        activeReport={activeReport}
        setActiveReport={setActiveReport}
        onCenterChange={setCenter}
        onZoomChange={setZoom}
        isOnline={false}
      />
    );
  }

  return (
    <div className="w-full h-full relative">
      <Map
        center={center}
        zoom={zoom}
        mapTypeId={mapTypeId}
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
        disableDefaultUI={true}
        onCenterChanged={(ev) => setCenter(ev.detail.center)}
        onZoomChanged={(ev) => setZoom(ev.detail.zoom)}
      >
        {/* Render Markers and Handle Interactive Tooltips */}
        {view === "map" &&
          reportsWithCoords.map((r) => {
            const markerStyle = getMarkerBorderColor(r.status, r.severity, r.isEscalated);
            const scaleStyle = getScaleStyle(zoom);
            
            return (
              <AdvancedMarker
                key={r.id}
                position={r.coords}
                onClick={() => {
                  setActiveReport(r);
                }}
              >
                <div 
                  className="relative flex items-center justify-center select-none"
                  style={scaleStyle}
                >
                  {markerStyle.isPulsing && (
                    <>
                      <span className="absolute h-9 w-9 rounded-full bg-red-500/35 animate-ping" />
                      <span className="absolute h-11 w-11 rounded-full bg-red-500/20 animate-pulse" />
                    </>
                  )}
                  <div 
                    className={`relative flex items-center justify-center w-8 h-8 rounded-full border-2 text-base font-medium shadow-md transition-all duration-200 hover:scale-115 active:scale-90 cursor-pointer ${markerStyle.bg} ${markerStyle.border} ${markerStyle.shadow}`}
                  >
                    <span className="leading-none select-none">
                      {getCategoryIcon(r.category)}
                    </span>
                  </div>
                </div>
              </AdvancedMarker>
            );
          })}

        {/* Heatmap Simulation */}
        {view === "heat" &&
          reportsWithCoords.map((r) => {
            const isCritical = r.severity === "critical" || r.severity === "high" || r.severity === "CRITICAL_OVERDUE" || r.isEscalated;
            const scaleStyle = getScaleStyle(zoom);
            
            return (
              <AdvancedMarker
                key={`heat-${r.id}`}
                position={r.coords}
                onClick={() => {
                  setActiveReport(r);
                }}
              >
                <div 
                  className="relative flex items-center justify-center select-none"
                  style={scaleStyle}
                >
                  <span className={`absolute inline-flex h-12 w-12 rounded-full animate-ping opacity-45 ${
                    isCritical ? "bg-red-400" : "bg-amber-400"
                  }`} />
                  <span className={`absolute inline-flex h-8 w-8 rounded-full opacity-35 ${
                    isCritical ? "bg-red-300" : "bg-amber-300"
                  }`} />
                  <div className={`w-3.5 h-3.5 rounded-full border border-white shadow ${
                    isCritical ? "bg-red-500" : "bg-amber-500"
                  }`} />
                </div>
              </AdvancedMarker>
            );
          })}

        {/* Render Critical safety hazard radius circles */}
        {criticalHazards && criticalHazards.map((hazard) => (
          <Circle
            key={`hazard-circle-${hazard.id}`}
            center={hazard.coords}
            radius={150} // 150 meter heat zone
            strokeColor="#dc2626"
            strokeOpacity={0.7}
            strokeWeight={2}
            fillColor="#ef4444"
            fillOpacity={0.25}
          />
        ))}

        {/* Render route path polyline if calculated */}
        {routePath && (
          <Polyline
            path={routePath}
            strokeColor="#4f46e5"
            strokeOpacity={0.85}
            strokeWeight={5}
          />
        )}

        {/* Render glowing destination flag marker */}
        {routePath && routePath.length > 0 && (
          <AdvancedMarker position={routePath[routePath.length - 1]}>
            <div className="relative flex items-center justify-center select-none">
              <span className="absolute h-8 w-8 rounded-full bg-emerald-500/30 animate-ping" />
              <div className="relative flex items-center justify-center w-8.5 h-8.5 rounded-full border-2 bg-emerald-50 border-emerald-500 text-sm font-bold shadow-md">
                🏁
              </div>
            </div>
          </AdvancedMarker>
        )}

        {/* Interactive Info Window with functional links */}
        {activeReport && (
          <InfoWindow
            position={activeReport.coords}
            onCloseClick={() => setActiveReport(null)}
          >
            <div className="p-2 min-w-[200px] text-slate-800 space-y-2">
              <div 
                onClick={() => {
                  setActiveReport(null);
                  navigate(`/report/${activeReport.id}`);
                }}
                className="flex items-start gap-1.5 font-bold text-xs text-slate-955 leading-snug cursor-pointer hover:text-indigo-600 transition-colors"
              >
                <span className="text-sm flex-shrink-0">
                  {CATEGORY_DETAILS[activeReport.category]?.emoji || "📋"}
                </span>
                <div className="min-w-0 text-left">
                  <p className="font-extrabold truncate text-slate-900">{activeReport.title}</p>
                  <p className="text-[10px] text-slate-400 font-semibold truncate mt-0.5">{activeReport.location.address}</p>
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] pt-1.5 border-t border-slate-100 flex-wrap gap-1">
                <span className={`font-black uppercase px-2 py-0.5 rounded-full text-[9px] ${
                  activeReport.isEscalated || activeReport.severity === "CRITICAL_OVERDUE"
                    ? "bg-red-100 text-red-950 border border-red-300 animate-pulse font-extrabold"
                    : activeReport.status?.toLowerCase() === "open" 
                    ? "bg-red-50 text-red-650 border border-red-150" 
                    : activeReport.status?.toLowerCase() === "in_progress" || activeReport.status?.toLowerCase() === "acknowledged"
                    ? "bg-amber-50 text-amber-650 border border-amber-150" 
                    : "bg-emerald-50 text-emerald-650 border border-emerald-150"
                }`}>
                  {activeReport.isEscalated ? "ESCALATED" : activeReport.status?.toUpperCase()?.replace("_", " ")}
                </span>
                <span className="font-bold text-slate-500">
                  👍 {activeReport.upvotes} upvotes
                </span>
              </div>

              <button
                onClick={() => {
                  setActiveReport(null);
                  navigate(`/report/${activeReport.id}`);
                }}
                className="w-full mt-2 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] rounded-lg text-center transition-all active:scale-95"
              >
                View Full Details
              </button>
            </div>
          </InfoWindow>
        )}
      </Map>

      {/* Standard Interactive Controls HUD Overlay */}
      <div className="absolute left-3 top-3 z-10 flex flex-col gap-1.5">
        {/* Zoom Controls */}
        <button
          onClick={() => {
            setZoom((prev) => Math.min(20, prev + 1));
          }}
          className="p-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl shadow-md border border-slate-200/60 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
          title="Zoom In"
        >
          <ZoomIn size={14} className="stroke-[2.5]" />
        </button>
        <button
          onClick={() => {
            setZoom((prev) => Math.max(1, prev - 1));
          }}
          className="p-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl shadow-md border border-slate-200/60 active:scale-95 transition-all flex items-center justify-center cursor-pointer"
          title="Zoom Out"
        >
          <ZoomOut size={14} className="stroke-[2.5]" />
        </button>

        {/* Recenter Location Button */}
        <button
          onClick={handleRecenter}
          className="p-2 bg-white hover:bg-slate-50 text-indigo-600 rounded-xl shadow-md border border-slate-200/60 active:scale-95 transition-all flex items-center justify-center mt-1 cursor-pointer"
          title="Recenter Map on My Location"
        >
          <Locate size={14} className="stroke-[2.5]" />
        </button>
      </div>

      {/* Top Right HUD: Map/Satellite Switcher */}
      <div className="absolute right-3 top-3 z-10">
        <button
          onClick={() => {
            setMapTypeId((prev) => (prev === "roadmap" ? "satellite" : "roadmap"));
          }}
          className="px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl shadow-md border border-slate-200/60 active:scale-95 transition-all flex items-center gap-1 text-[10px] font-bold cursor-pointer"
          title="Toggle View Mode"
        >
          <Layers size={12} className="text-indigo-600 stroke-[2.5]" />
          {mapTypeId === "roadmap" ? "Satellite View" : "Map View"}
        </button>
      </div>
    </div>
  );
}

export default function Explore() {
  const navigate = useNavigate();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"map" | "heat" | "list">("map");
  const [searchQuery, setSearchTerm] = useState("");
  
  // Custom Google Maps States
  const { isOnline } = useOfflineStore();
  const [forceOfflineMap, setForceOfflineMap] = useState(false);
  const [zoom, setZoom] = useState(13);
  const [center, setCenter] = useState({ lat: 12.9716, lng: 77.5946 });
  const [mapTypeId, setMapTypeId] = useState<"roadmap" | "satellite">("roadmap");
  const [isMapLoading, setIsMapLoading] = useState(true);
  const [activeReport, setActiveReport] = useState<any | null>(null);

  // Route Safety overlay states
  const [exploreMode, setExploreMode] = useState<"search" | "route">("search");
  const [destinationQuery, setDestinationQuery] = useState("");
  const [selectedDestination, setSelectedDestination] = useState<{ name: string; lat: number; lng: number } | null>(null);
  const [routePath, setRoutePath] = useState<{ lat: number; lng: number }[] | null>(null);
  const [intersectingHazards, setIntersectingHazards] = useState<any[]>([]);

  useEffect(() => {
    async function loadExploreData() {
      try {
        const result = await getReports();
        setReports(result);
      } catch (e) {
        toast.error("Failed to load map data");
      } finally {
        setLoading(false);
      }
    }
    loadExploreData();
  }, []);

  // Soft pulse simulation while loading map viewport
  useEffect(() => {
    if (!loading) {
      const timer = setTimeout(() => {
        setIsMapLoading(false);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [loading]);

  // Unified coordinate mapping on all reports
  const allReportsWithCoords = reports.map((r, index) => {
    const lat = r.location?.lat && r.location?.lat !== 0 ? r.location.lat : 12.9716 + Math.sin(index * 2.5) * 0.007;
    const lng = r.location?.lng && r.location?.lng !== 0 ? r.location.lng : 77.5946 + Math.cos(index * 2.5) * 0.011;
    return {
      ...r,
      coords: { lat, lng }
    };
  });

  // Filter for search view
  const filteredReports = allReportsWithCoords.filter((r) => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;

    const catKey = `category_${r.category}`;
    const nativeLangConfig = getActiveNativeLanguageConfig();
    const activeNativeCategory = translations[nativeLangConfig.code]?.[catKey as keyof typeof translations[typeof nativeLangConfig.code]] || "";
    const categoryLocal = (r as any).category_local || "";
    
    const otherLocalCategories = Object.keys(translations).map(lang => {
      const transObj = (translations as any)[lang];
      return transObj ? transObj[catKey] : "";
    }).filter(Boolean);

    return (
      r.title.toLowerCase().includes(query) ||
      r.location.address.toLowerCase().includes(query) ||
      r.category.toLowerCase().includes(query) ||
      activeNativeCategory.toLowerCase().includes(query) ||
      categoryLocal.toLowerCase().includes(query) ||
      otherLocalCategories.some(lc => lc.toLowerCase().includes(query))
    );
  });

  const reportsWithCoords = filteredReports;

  // Filter unaddressed critical / overdue active hazards
  const criticalHazards = allReportsWithCoords.filter(
    (r) => (r.severity?.toLowerCase() === "critical" || r.severity?.toLowerCase() === "critical_overdue" || r.isEscalated) &&
           r.status !== "resolved" &&
           r.status !== "closed"
  );

  // Auto-calculate route and safety intersections
  useEffect(() => {
    if (exploreMode !== "route" || !selectedDestination) {
      setRoutePath(null);
      setIntersectingHazards([]);
      return;
    }

    const start = center;
    const end = { lat: selectedDestination.lat, lng: selectedDestination.lng };
    const path = generateFallbackRoute(start, end);
    setRoutePath(path);

    // Calculate intersections with critical hazards (within 200m)
    const intersections: any[] = [];
    criticalHazards.forEach((hazard) => {
      const hazardCoords = hazard.coords;
      const nearPoint = path.find((pt) => {
        const dist = getDistanceMeters(pt.lat, pt.lng, hazardCoords.lat, hazardCoords.lng);
        return dist <= 200; // 200 meters hazard radius
      });
      if (nearPoint) {
        const distToHazard = getDistanceMeters(start.lat, start.lng, hazardCoords.lat, hazardCoords.lng);
        intersections.push({
          hazard,
          distance: Math.round(distToHazard),
        });
      }
    });
    setIntersectingHazards(intersections);
  }, [exploreMode, selectedDestination, center, reports]);

  const matchingLandmarks = PRESET_LANDMARKS.filter(landmark =>
    landmark.name.toLowerCase().includes(destinationQuery.toLowerCase())
  );

  const handleSelectDestination = (landmark: typeof PRESET_LANDMARKS[0]) => {
    setSelectedDestination(landmark);
    setDestinationQuery(landmark.name);
    
    // Pan map to midpoint to beautifully frame the route
    const midpoint = {
      lat: (center.lat + landmark.lat) / 2,
      lng: (center.lng + landmark.lng) / 2
    };
    setCenter(midpoint);
    setZoom(14);
    toast.success(`Safe route calculated to ${landmark.name}! 🛣️`);
  };

  // Smooth browser GPS geolocation trigger
  const handleRecenter = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const userCenter = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setCenter(userCenter);
          setZoom(15);
          toast.success("Recentered on your physical location! 📍");
        },
        (error) => {
          console.warn("Geolocation blocked/failed:", error);
          toast.error("Could not fetch device coordinates. Defaulting to Bengaluru.");
          setCenter({ lat: 12.9716, lng: 77.5946 });
        }
      );
    } else {
      toast.error("Geolocation is not supported by your browser.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* Search and Toggle Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-50 p-4 shadow-[0_2px_12px_rgba(15,23,42,0.02)] max-w-lg mx-auto space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-base font-bold tracking-tight text-slate-900 font-display">
            🗺️ Explore Civic Map
          </h1>
          <div className="flex bg-slate-100 rounded-xl p-1 border border-slate-200/50">
            {[
              { id: "map", icon: MapIcon, label: "Map" },
              { id: "heat", icon: Flame, label: "Heat" },
              { id: "list", icon: List, label: "List" },
            ].map((btn) => (
              <button
                key={btn.id}
                onClick={() => setView(btn.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all active:scale-95 ${
                  view === btn.id
                    ? "bg-white text-indigo-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                <btn.icon size={13} className="stroke-[2.5]" />
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Explore and Route Search Selector */}
        <div className="flex bg-slate-100/80 rounded-2xl p-1 border border-slate-200/40 w-full">
          <button
            onClick={() => {
              setExploreMode("search");
              setSelectedDestination(null);
              setDestinationQuery("");
              setRoutePath(null);
              setIntersectingHazards([]);
            }}
            className={`flex-1 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all active:scale-98 cursor-pointer ${
              exploreMode === "search"
                ? "bg-white text-indigo-600 shadow-xs"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🔍 Search Map
          </button>
          <button
            onClick={() => {
              setExploreMode("route");
            }}
            className={`flex-1 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all active:scale-98 cursor-pointer ${
              exploreMode === "route"
                ? "bg-white text-indigo-600 shadow-xs"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            🛣️ Route Safety
          </button>
        </div>

        {exploreMode === "search" ? (
          /* Live Search bar */
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-3 text-slate-400 stroke-[2.5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search active complaints to view on map..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 rounded-xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 tracking-wide transition-all"
            />
          </div>
        ) : (
          /* Interactive Destination Routing Search bar */
          <div className="space-y-2">
            {!selectedDestination ? (
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-3 text-slate-400 stroke-[2.5]" />
                <input
                  type="text"
                  value={destinationQuery}
                  onChange={(e) => setDestinationQuery(e.target.value)}
                  placeholder="Enter local destination (e.g. Cubbon Park)..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 rounded-xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 tracking-wide transition-all"
                />
              </div>
            ) : (
              <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm">🛣️</span>
                  <div>
                    <h4 className="text-[10px] font-black text-emerald-950 uppercase tracking-wide">
                      Active Safety Route To
                    </h4>
                    <p className="text-xs font-black text-emerald-800 leading-tight">
                      {selectedDestination.name}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setSelectedDestination(null);
                    setDestinationQuery("");
                    setRoutePath(null);
                    setIntersectingHazards([]);
                  }}
                  className="text-[9px] font-black uppercase tracking-wide text-rose-600 hover:text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg cursor-pointer"
                >
                  Change
                </button>
              </div>
            )}

            {/* Quick Suggestions list */}
            {!selectedDestination && (
              <div className="space-y-1">
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-400 pl-0.5">
                  Select a Landmark to route safely:
                </p>
                <div className="flex gap-1.5 overflow-x-auto pb-1 pl-0.5 no-scrollbar scroll-smooth">
                  {matchingLandmarks.map((landmark) => (
                    <button
                      key={landmark.name}
                      onClick={() => handleSelectDestination(landmark)}
                      className="shrink-0 px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 rounded-lg text-[10px] font-bold text-slate-600 transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <span>📍</span>
                      <span>{landmark.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {intersectingHazards.length > 0 && (
          <div className="bg-rose-50 border border-rose-200 p-4 rounded-3xl shadow-sm flex gap-3 text-left animate-fade-in">
            <div className="shrink-0 text-rose-600 mt-0.5">
              <ShieldAlert size={18} className="stroke-[2.5]" />
            </div>
            <div className="space-y-1 flex-1 min-w-0">
              <h4 className="text-xs font-black text-rose-950 uppercase tracking-wider">
                🚨 Route Safety Warning
              </h4>
              <p className="text-[10px] text-rose-800 font-bold leading-relaxed">
                Your path passes through {intersectingHazards.length} unaddressed critical safety hazard zone(s). Click any below to center on map:
              </p>
              <div className="space-y-1.5 mt-2">
                {intersectingHazards.map((item, idx) => (
                  <div 
                    key={idx} 
                    onClick={() => {
                      setActiveReport(item.hazard);
                      setCenter(item.hazard.coords);
                      setZoom(16);
                      toast.success(`Centered map on: ${item.hazard.title} 📍`);
                    }}
                    className="bg-white/90 hover:bg-white p-2 rounded-xl border border-rose-200 text-[10px] text-slate-800 hover:text-rose-955 font-bold flex justify-between items-center cursor-pointer transition-all shadow-xs"
                  >
                    <span className="truncate pr-2">
                      ⚠️ {CATEGORY_DETAILS[item.hazard.category]?.emoji || "🚨"} {item.hazard.title}
                    </span>
                    <span className="text-[8px] bg-rose-600 text-white px-2 py-0.5 rounded-md font-black uppercase shrink-0">
                      {item.distance}m away
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <ReportFeedSkeleton />
        ) : view === "list" ? (
          <div className="space-y-4">
            {filteredReports.length > 0 ? (
              filteredReports.map((report) => (
                <div
                  key={report.id}
                  onClick={() => navigate(`/report/${report.id}`)}
                  className="bg-white p-4 rounded-3xl border border-slate-200 hover:border-slate-300 hover:shadow-md shadow-sm flex gap-4 cursor-pointer active:scale-[0.99] transition-all animate-fade-in relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 w-12 h-12 bg-slate-50 rounded-bl-[24px] pointer-events-none" />
                  {report.images && report.images[0] ? (
                    <img
                      src={report.images[0].url}
                      alt={report.title}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 relative z-10 flex-shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center text-2xl font-bold border border-indigo-100 relative z-10 flex-shrink-0">
                      {CATEGORY_DETAILS[report.category]?.emoji || "📋"}
                    </div>
                  )}
                  <div className="flex-1 min-w-0 relative z-10">
                    <h4 className="font-bold text-slate-800 text-sm truncate leading-snug font-display">
                      {report.title}
                    </h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate flex items-center gap-0.5">
                      <MapPin size={10} className="text-slate-300" />
                      {report.location.address}
                    </p>
                    <div className="flex items-center gap-1.5 mt-2">
                      <span className="text-[9px] font-black uppercase text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                        {CATEGORY_DETAILS[report.category]?.label || "Issue"}
                      </span>
                      <ReportStatusIndicator status={report.status} isVerified={report.isVerified} layout="badge" size="sm" />
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center space-y-4 shadow-sm">
                <div className="w-16 h-16 bg-slate-50 border border-slate-100 rounded-2xl flex items-center justify-center mx-auto text-slate-400">
                  <List size={28} className="stroke-[1.8]" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-800 font-display">No Reports Found</h4>
                  <p className="text-xs text-slate-500 font-semibold leading-relaxed max-w-xs mx-auto">
                    No active civic data recorded in this sector yet. Start by filing your first report!
                  </p>
                </div>
                <button
                  onClick={() => navigate("/new-report")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 text-white font-bold text-xs rounded-xl hover:bg-indigo-700 transition-colors shadow-md shadow-indigo-600/10 active:scale-95"
                >
                  File Your First Report 🚀
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 animate-fade-in">
            <div className="relative w-full h-[480px] bg-slate-100 rounded-3xl border border-slate-200 overflow-hidden shadow-inner">
              
              {!isOnline || forceOfflineMap ? (
                <OfflineMapTileViewer
                  center={center}
                  zoom={zoom}
                  reports={reportsWithCoords}
                  activeReport={activeReport}
                  setActiveReport={setActiveReport}
                  onCenterChange={setCenter}
                  onZoomChange={setZoom}
                  isOnline={isOnline}
                />
              ) : !hasValidKey ? (
                /* Beautiful API Key Setup Splash Screen (Rule 1C) */
                <div className="absolute inset-0 bg-slate-50 border border-slate-200 rounded-3xl p-6 flex flex-col items-center justify-center text-center space-y-4 shadow-sm h-full overflow-y-auto">
                  <div className="w-16 h-16 bg-amber-50 border border-amber-100 rounded-2xl flex items-center justify-center text-amber-500">
                    <AlertTriangle size={28} className="stroke-[1.8]" />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <h4 className="text-sm font-bold text-slate-800 font-display">Google Maps API Key Required</h4>
                    <p className="text-xs text-slate-500 font-semibold leading-relaxed">
                      To explore Bengaluru's active ward complaints on a live interactive map, please configure a Google Maps API Key.
                    </p>
                  </div>
                  <div className="text-left bg-white border border-slate-200 rounded-2xl p-4 w-full max-w-xs space-y-2">
                    <p className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">Configuration Steps:</p>
                    <ol className="text-[10px] text-slate-500 font-semibold space-y-1.5 list-decimal pl-4">
                      <li>
                        <a 
                          href="https://console.cloud.google.com/google/maps-apis/start?utm_campaign=gmp-code-assist-ais" 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-indigo-600 hover:underline inline-flex items-center gap-0.5"
                        >
                          Get an API Key from Google Cloud
                        </a>
                      </li>
                      <li>Open <strong>Settings</strong> (⚙️ gear icon, top-right corner)</li>
                      <li>Select <strong>Secrets</strong> and add <code>GOOGLE_MAPS_PLATFORM_KEY</code></li>
                      <li>Paste your key and press Enter. The app will auto-rebuild.</li>
                    </ol>
                  </div>
                </div>
              ) : (
                /* Dynamic Interactive Map Wrapper with fail-safe status checking */
                <APIProvider apiKey={API_KEY} version="weekly">
                  <MapWithStatus
                    center={center}
                    zoom={zoom}
                    mapTypeId={mapTypeId}
                    reportsWithCoords={reportsWithCoords}
                    activeReport={activeReport}
                    setActiveReport={setActiveReport}
                    setCenter={setCenter}
                    setZoom={setZoom}
                    setMapTypeId={setMapTypeId}
                    handleRecenter={handleRecenter}
                    view={view}
                    navigate={navigate}
                    routePath={routePath}
                    criticalHazards={criticalHazards}
                  />
                </APIProvider>
              )}

              {isOnline && (
                <button
                  type="button"
                  onClick={() => setForceOfflineMap(!forceOfflineMap)}
                  className={`absolute bottom-12 left-3 z-30 px-2.5 py-1.5 bg-white/90 backdrop-blur-md rounded-xl text-[9px] font-black uppercase tracking-wider shadow-md border hover:bg-slate-100 transition-all cursor-pointer ${
                    forceOfflineMap 
                      ? "text-rose-600 border-rose-300 bg-rose-50/90" 
                      : "text-slate-600 border-slate-200"
                  }`}
                  id="simulate-offline-map-toggle"
                >
                  {forceOfflineMap ? "📶 Simulate Online Map" : "📴 Simulate Offline Map"}
                </button>
              )}

              {/* Live Count HUD banner on top of layout */}
              <div className="absolute bottom-0 inset-x-0 z-10 flex justify-between items-center p-3 bg-white/80 backdrop-blur-md border-t border-slate-200/50">
                <span className="text-[9px] text-slate-500 font-semibold uppercase tracking-wider flex items-center gap-1">
                  <AlertTriangle size={10} className="text-indigo-600" />
                  Showing {filteredReports.length} Ward Complaints
                </span>
                <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wider">
                  © {new Date().getFullYear()} Google Maps Platform
                </span>
              </div>
            </div>

            {/* Side-by-Side Context Detail card if user clicks a marker but we also support standard detail routes */}
            {activeReport && (
              <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-md flex gap-4 relative animate-slide-up overflow-hidden text-left">
                <button
                  onClick={() => setActiveReport(null)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 text-xs font-bold bg-slate-50 rounded-full w-5 h-5 flex items-center justify-center border border-slate-200 shadow-sm"
                >
                  ×
                </button>

                {activeReport.images && activeReport.images[0] ? (
                  <img
                    src={activeReport.images[0].url}
                    alt={activeReport.title}
                    className="w-16 h-16 rounded-2xl object-cover border border-slate-200 flex-shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-indigo-50/50 border border-indigo-100/50 flex items-center justify-center text-2xl flex-shrink-0">
                    {CATEGORY_DETAILS[activeReport.category]?.emoji || "📋"}
                  </div>
                )}

                <div className="flex-1 min-w-0 pr-4">
                  <span className={`text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-block ${
                    activeReport.isEscalated || activeReport.severity === "CRITICAL_OVERDUE"
                      ? "bg-red-100 text-red-700 border border-red-200 animate-pulse font-extrabold"
                      : activeReport.severity === "critical" || activeReport.severity === "high" 
                      ? "bg-red-50 text-red-600 border border-red-150" 
                      : "bg-amber-50 text-amber-600 border border-amber-150"
                  }`}>
                    {activeReport.isEscalated || activeReport.severity === "CRITICAL_OVERDUE" 
                      ? "Escalated SLA Overdue" 
                      : activeReport.severity === "critical" || activeReport.severity === "high" 
                      ? "Critical Hazard" 
                      : "Routine Issue"}
                  </span>
                  <h4 className="font-bold text-slate-900 text-xs truncate tracking-tight font-display mt-1 leading-snug">
                    {activeReport.title}
                  </h4>
                  <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1 flex items-center gap-0.5 font-semibold">
                    <MapPin size={10} className="text-slate-400" />
                    {activeReport.location.address}
                  </p>
                  <div className="flex items-center gap-3 mt-2">
                    <button
                      onClick={() => navigate(`/report/${activeReport.id}`)}
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[9px] font-black active:scale-95 transition-all"
                    >
                      View Ticket Details
                    </button>
                    <span className="text-[9px] text-slate-400 font-extrabold">👍 {activeReport.upvotes} UPVOTES</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
