import React, { useState, useEffect } from "react";
import { Report } from "../../types";
import { CATEGORY_DETAILS, STATUS_COLORS } from "./ReportCard";
import { MapPin, Compass, AlertCircle, RefreshCw, ChevronRight, Navigation2, CheckCircle2, Trees, Sparkles } from "lucide-react";
import { useLanguageStore } from "../../store/languageStore";
import { useLocationStore } from "../../store/locationStore";
import { getSLAForReport } from "./SlaTracker";
import { APIProvider, Map as GoogleMap, AdvancedMarker } from "@vis.gl/react-google-maps";

const API_KEY =
  process.env.GOOGLE_MAPS_PLATFORM_KEY ||
  (import.meta as any).env?.VITE_GOOGLE_MAPS_PLATFORM_KEY ||
  (globalThis as any).GOOGLE_MAPS_PLATFORM_KEY ||
  "";
const hasValidKey = Boolean(API_KEY) && API_KEY !== "YOUR_API_KEY" && API_KEY !== "";

// Haversine distance calculation in kilometers
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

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

interface NearbyUpdatesProps {
  reports: Report[];
  onNavigate: (path: string) => void;
  onOpenLeaderboard?: () => void;
}

export default function NearbyUpdates({ reports, onNavigate, onOpenLeaderboard }: NearbyUpdatesProps) {
  const { t } = useLanguageStore();
  const { coordinates: storeCoordinates } = useLocationStore();
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"feed" | "map">("feed");
  const [sortBy, setSortBy] = useState<"distance" | "urgency" | "recent">("distance");
  const [selectedPin, setSelectedPin] = useState<(Report & { distance: number }) | null>(null);

  // Read saved location preference on mount
  useEffect(() => {
    const cachedLoc = localStorage.getItem("fixmystreet_user_loc");
    if (cachedLoc) {
      try {
        setUserLocation(JSON.parse(cachedLoc));
      } catch (e) {
        console.error("Error reading cached location:", e);
      }
    }
  }, []);

  // Sync state coordinates when they are updated (e.g., via PIN Code resolution)
  useEffect(() => {
    if (storeCoordinates) {
      setUserLocation(storeCoordinates);
    }
  }, [storeCoordinates]);

  const requestLocation = () => {
    setIsLoading(true);
    setErrorMsg(null);

    if (!navigator.geolocation) {
      setErrorMsg("Geolocation is not supported by your browser.");
      setIsLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const loc = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setUserLocation(loc);
        localStorage.setItem("fixmystreet_user_loc", JSON.stringify(loc));
        setIsLoading(false);
      },
      (error) => {
        console.error("Geolocation error:", error);
        let msg = "Failed to acquire location. Please enable location permissions in your browser.";
        if (error.code === error.PERMISSION_DENIED) {
          msg = "Location permission was denied. Please allow location access to discover nearby issues.";
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          msg = "Your location is currently unavailable. Please verify your GPS signal.";
        } else if (error.code === error.TIMEOUT) {
          msg = "The request to get your location timed out. Please try again.";
        }
        setErrorMsg(msg);
        setIsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleClearLocation = () => {
    setUserLocation(null);
    localStorage.removeItem("fixmystreet_user_loc");
  };

  // Filter & calculate distance
  const nearbyReportsWithDistance = userLocation
    ? reports
        .map((r) => {
          const distance = getDistance(
            userLocation.lat,
            userLocation.lng,
            r.location.lat,
            r.location.lng
          );
          return { ...r, distance };
        })
        .filter((r) => r.distance <= 5.0) // 5km radius limit
    : [];

  // Helper to score reports based on SLA urgency
  const getUrgencyScore = (r: Report) => {
    const isCompleted = r.status === "resolved" || r.status === "closed";
    if (isCompleted) return -1000000; // Put resolved/closed at the bottom
    
    const sla = getSLAForReport(r);
    const createdAtMs = new Date(r.createdAt).getTime();
    const deadlineMs = createdAtMs + sla.hours * 60 * 60 * 1000;
    const overdueMs = Date.now() - deadlineMs;
    
    let score = overdueMs; // positive if overdue, negative if on track
    
    if (r.isHighPriority) score += 24 * 60 * 60 * 1000; // Equivalent weight of 24 hrs overdue
    if (r.isEscalated) score += 48 * 60 * 60 * 1000; // Equivalent weight of 48 hrs overdue
    
    return score;
  };

  // Sort based on active criteria
  const sortedNearbyReports = [...nearbyReportsWithDistance].sort((a, b) => {
    if (sortBy === "distance") {
      return a.distance - b.distance;
    } else if (sortBy === "urgency") {
      return getUrgencyScore(b) - getUrgencyScore(a);
    } else {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }
  });

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-[0_4px_20px_rgba(15,23,42,0.02)] space-y-4 animate-fade-in" id="nearby-updates-container">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
            <Compass size={16} className={`stroke-[2.5] ${isLoading ? "animate-spin" : ""}`} />
          </div>
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Nearby Updates
            </h3>
            {userLocation && (
              <p className="text-[9px] text-indigo-600 font-extrabold tracking-tight">
                Scanning 5km active radius
              </p>
            )}
          </div>
        </div>

        {userLocation && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {/* View Mode Toggle Switch (Feed vs Map) */}
            <div className="bg-slate-100 p-0.5 rounded-xl flex items-center border border-slate-200" id="nearby-view-toggle">
              <button
                onClick={() => setViewMode("feed")}
                className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide transition-all duration-200 active:scale-95 ${
                  viewMode === "feed"
                    ? "bg-white text-indigo-600 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Feed
              </button>
              <button
                onClick={() => setViewMode("map")}
                className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide transition-all duration-200 active:scale-95 ${
                  viewMode === "map"
                    ? "bg-white text-indigo-600 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Map
              </button>
            </div>

            {/* Sorting Criteria Selector */}
            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2.5 py-1.5 rounded-xl text-[10px] font-extrabold text-slate-700 tracking-wide uppercase transition-all duration-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer appearance-none pr-7"
                id="nearby-sort-select"
              >
                <option value="distance">📍 Proximity</option>
                <option value="urgency">⚠️ Urgency</option>
                <option value="recent">⏱️ Recent</option>
              </select>
              <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none text-slate-400">
                <ChevronRight size={10} className="rotate-90 stroke-[2.5]" />
              </div>
            </div>

            <button
              onClick={requestLocation}
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors"
              title="Refresh location coordinates"
            >
              <RefreshCw size={13} className={`stroke-[2.5] ${isLoading ? "animate-spin" : ""}`} />
            </button>
          </div>
        )}
      </div>

      {/* Geolocation Request State */}
      {!userLocation && !isLoading && (
        <div className="bg-slate-50 border border-slate-150 rounded-2xl p-3 flex items-center justify-between gap-3" id="compact-gps-card">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
              <MapPin size={15} className="stroke-[2.5]" />
            </div>
            <div className="min-w-0 text-left">
              <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-800">Scan Nearby Issues</h4>
              <p className="text-[9px] text-slate-400 font-bold truncate">
                {t("enableGpsDesc")}
              </p>
            </div>
          </div>
          <button
            onClick={requestLocation}
            className="inline-flex items-center gap-1 px-3 py-2 bg-indigo-600 text-white font-black text-[9px] rounded-xl hover:bg-indigo-700 transition-colors shadow-sm active:scale-95 uppercase tracking-wider shrink-0"
            id="enable-gps-button"
          >
            <Navigation2 size={9} className="stroke-[3] fill-white" />
            <span>{t("enableGpsScan")}</span>
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="py-6 flex flex-col items-center justify-center gap-2.5 text-center">
          <div className="relative flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-100 border-t-indigo-600" />
            <Compass size={14} className="absolute text-indigo-600 animate-pulse stroke-[2.5]" />
          </div>
          <div className="space-y-0.5">
            <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider block">Acquiring Geolocation</span>
            <span className="text-[9px] text-slate-400 font-bold block">{t("gpssatellite")}</span>
          </div>
        </div>
      )}

      {/* Error State */}
      {errorMsg && !isLoading && (
        <div className="bg-red-50/50 border border-red-100 rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex gap-2.5 items-start">
            <span className="p-1.5 bg-red-100 text-red-700 rounded-xl shrink-0">
              <AlertCircle size={15} className="stroke-[2.5]" />
            </span>
            <div className="min-w-0">
              <h4 className="text-[11px] font-black text-red-950 uppercase tracking-wider leading-none">{t("gpsInterrupted")}</h4>
              <p className="text-[10px] text-red-600 font-bold leading-normal mt-1.5">
                {errorMsg}
              </p>
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button
              onClick={requestLocation}
              className="px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-800 rounded-lg text-[9px] font-extrabold uppercase tracking-wider transition-colors"
            >
              Retry Connection
            </button>
          </div>
        </div>
      )}

      {/* Success State with Active Nearby Reports */}
      {userLocation && !isLoading && !errorMsg && (
        <div className="space-y-3">
          {/* Active status bar info */}
          <div className="flex justify-between items-center text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">
            <span>
              Active Results:{" "}
              <span className="text-indigo-600 font-extrabold">{sortedNearbyReports.length} found</span>
            </span>
            <button
              onClick={handleClearLocation}
              className="text-slate-400 hover:text-red-500 transition-colors font-bold uppercase tracking-wider text-[9px]"
            >
              {t("disableGps")}
            </button>
          </div>

          {sortedNearbyReports.length > 0 ? (
            viewMode === "map" ? (
              /* Map View Container */
              hasValidKey ? (
                <div className="relative w-full h-[250px] bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden shadow-inner flex flex-col justify-between p-1">
                  <APIProvider apiKey={API_KEY} version="weekly">
                    <GoogleMap
                      defaultCenter={userLocation}
                      defaultZoom={14}
                      mapId="DEMO_MAP_ID"
                      style={{ width: "100%", height: "100%" }}
                      disableDefaultUI={true}
                      gestureHandling="cooperative"
                    >
                      {/* User Marker */}
                      <AdvancedMarker position={userLocation}>
                        <div className="relative flex h-3.5 w-3.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-indigo-600 border-2 border-white shadow-xs" />
                        </div>
                      </AdvancedMarker>

                      {/* Report Pins */}
                      {sortedNearbyReports.map((report) => {
                        const cat = CATEGORY_DETAILS[report.category] || CATEGORY_DETAILS.other;
                        return (
                          <AdvancedMarker
                            key={report.id}
                            position={{ lat: report.location.lat, lng: report.location.lng }}
                            onClick={() => setSelectedPin(report)}
                          >
                            <div className={`relative flex items-center justify-center w-6 h-6 rounded-full border shadow-xs transition-all duration-200 hover:scale-115 cursor-pointer ${
                              selectedPin?.id === report.id
                                ? "bg-indigo-600 border-white text-white scale-110 shadow-[0_0_10px_rgba(99,102,241,0.6)]" 
                                : "bg-white border-slate-300 text-slate-700"
                            }`}>
                              <span className="text-xs">{cat.emoji}</span>
                            </div>
                          </AdvancedMarker>
                        );
                      })}
                    </GoogleMap>
                  </APIProvider>

                  {/* Bottom preview overlay */}
                  <div className="absolute bottom-2 left-2 right-2 z-10">
                    {selectedPin ? (
                      <div 
                        onClick={() => onNavigate(`/report/${selectedPin.id}`)}
                        className="w-full bg-slate-950/90 backdrop-blur-md border border-indigo-500/40 rounded-xl p-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-900/90 transition-all active:scale-[0.99] text-left shadow-lg"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-[8px] text-indigo-400 font-extrabold tracking-wider uppercase leading-none">
                            {CATEGORY_DETAILS[selectedPin.category]?.label || "Issue"} • {selectedPin.distance.toFixed(1)} km
                          </p>
                          <h5 className="text-[10px] text-white font-black truncate mt-1 leading-none">{selectedPin.title}</h5>
                          <p className="text-[8px] text-slate-400 mt-1 truncate leading-none">
                            {selectedPin.location.address}
                          </p>
                        </div>
                        <div className="shrink-0 flex items-center gap-1 bg-indigo-600/20 border border-indigo-500/30 px-2 py-1 rounded-lg text-indigo-300 hover:text-white transition-all">
                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide">View</span>
                          <ChevronRight size={10} className="stroke-[2.5]" />
                        </div>
                      </div>
                    ) : (
                      <div className="w-full bg-slate-950/80 backdrop-blur-md border border-slate-800 rounded-xl py-1.5 px-3 text-center pointer-events-none">
                        <p className="text-[8px] text-slate-400 font-bold uppercase tracking-wider">
                          💡 Tap any hazard icon on the map to inspect details
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Custom SVG radar map fallback when Google Maps API Key is absent */
                <div className="relative w-full h-[250px] bg-slate-950 rounded-2xl border border-slate-900 overflow-hidden flex flex-col justify-between p-3 select-none">
                  {/* Radar Grid Lines */}
                  <div className="absolute inset-0 pointer-events-none opacity-20">
                    <div className="absolute inset-0 border border-emerald-500/30 rounded-full scale-75 animate-pulse" />
                    <div className="absolute inset-0 border border-emerald-500/20 rounded-full scale-50" />
                    <div className="absolute inset-0 border border-emerald-500/10 rounded-full scale-25" />
                    {/* Grid crosshair lines */}
                    <div className="absolute top-1/2 left-0 w-full h-px bg-emerald-500/20" />
                    <div className="absolute left-1/2 top-0 h-full w-px bg-emerald-500/20" />
                    {/* Radar Sweep Effect */}
                    <div className="absolute top-1/2 left-1/2 w-[200%] h-[200%] bg-gradient-to-tr from-emerald-500/0 via-emerald-500/0 to-emerald-500/10 origin-center -translate-x-1/2 -translate-y-1/2 rounded-full animate-[spin_6s_linear_infinite]" />
                  </div>

                  {/* Self dot in center */}
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-white shadow-sm"></span>
                    </span>
                    <span className="text-[7.5px] font-black uppercase text-emerald-400 mt-1 tracking-widest bg-slate-950/80 px-1 rounded-sm border border-emerald-500/20 leading-none">YOU</span>
                  </div>

                  {/* Pins of nearby reports on radar */}
                  {sortedNearbyReports.map((report) => {
                    const cat = CATEGORY_DETAILS[report.category] || CATEGORY_DETAILS.other;
                    const dx = report.location.lng - userLocation.lng;
                    const dy = report.location.lat - userLocation.lat;
                    
                    const latToKm = 111;
                    const lngToKm = 111 * Math.cos((userLocation.lat * Math.PI) / 180);
                    const yKm = dy * latToKm;
                    const xKm = dx * lngToKm;
                    
                    // Scale 5km radius to fit visual board (42% range gives padding)
                    const maxRadiusKm = 5.0;
                    const pctX = 50 + (xKm / maxRadiusKm) * 42;
                    const pctY = 50 - (yKm / maxRadiusKm) * 42;

                    const isSelected = selectedPin?.id === report.id;

                    return (
                      <button
                        key={report.id}
                        onClick={() => setSelectedPin(report)}
                        style={{ left: `${pctX}%`, top: `${pctY}%` }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 transition-all duration-300 active:scale-90 hover:scale-125 hover:z-30 cursor-pointer ${
                          isSelected ? "scale-125 z-30" : "scale-100"
                        }`}
                      >
                        <div className={`relative flex items-center justify-center w-6 h-6 rounded-full border shadow-xs ${
                          isSelected 
                            ? "bg-indigo-600 border-white text-white scale-110 shadow-[0_0_10px_rgba(99,102,241,0.6)]" 
                            : "bg-white border-slate-300 text-slate-700"
                        }`}>
                          <span className="text-xs">{cat.emoji}</span>
                          {/* Status badge ring */}
                          <span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-white ${
                            report.status === "resolved" || report.status === "closed"
                              ? "bg-emerald-500"
                              : report.isHighPriority
                              ? "bg-red-500 animate-pulse"
                              : "bg-amber-500"
                          }`} />
                        </div>
                      </button>
                    );
                  })}

                  {/* Top overlay HUD */}
                  <div className="flex justify-between items-start z-10 w-full pointer-events-none">
                    <div className="bg-slate-950/85 backdrop-blur-xs px-2 py-1 rounded-lg border border-slate-800 text-left">
                      <p className="text-[7.5px] text-slate-400 font-bold uppercase tracking-wider">Compass Grid</p>
                      <p className="text-[8.5px] text-emerald-400 font-mono font-bold leading-none mt-0.5">
                        LAT: {userLocation.lat.toFixed(4)}° / LNG: {userLocation.lng.toFixed(4)}°
                      </p>
                    </div>
                    <div className="bg-slate-950/85 backdrop-blur-xs px-2 py-1 rounded-lg border border-slate-800 text-right">
                      <p className="text-[7.5px] text-slate-400 font-bold uppercase tracking-wider">Detection Zone</p>
                      <p className="text-[8.5px] text-indigo-400 font-mono font-bold leading-none mt-0.5 uppercase">
                        5KM RADAR ACTIVE
                      </p>
                    </div>
                  </div>

                  {/* Bottom preview overlay */}
                  <div className="w-full z-10">
                    {selectedPin ? (
                      <div 
                        onClick={() => onNavigate(`/report/${selectedPin.id}`)}
                        className="w-full bg-slate-950/90 border border-indigo-500/40 rounded-xl p-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-900/90 transition-all active:scale-[0.99] text-left shadow-lg animate-fade-in"
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-[8px] text-indigo-400 font-extrabold tracking-wider uppercase leading-none">
                            {CATEGORY_DETAILS[selectedPin.category]?.label || "Issue"} • {selectedPin.distance.toFixed(1)} km
                          </p>
                          <h5 className="text-[10px] text-white font-black truncate mt-1 leading-none">{selectedPin.title}</h5>
                          <p className="text-[8px] text-slate-400 mt-1 truncate leading-none">
                            {selectedPin.location.address}
                          </p>
                        </div>
                        <div className="shrink-0 flex items-center gap-1 bg-indigo-600/20 border border-indigo-500/30 px-2 py-1 rounded-lg text-indigo-300 hover:text-white transition-all">
                          <span className="text-[8.5px] font-extrabold uppercase tracking-wide">View</span>
                          <ChevronRight size={10} className="stroke-[2.5]" />
                        </div>
                      </div>
                    ) : (
                      <div className="w-full bg-slate-950/80 border border-slate-800 rounded-xl py-2 px-3 text-center pointer-events-none">
                        <p className="text-[8.5px] text-slate-400 font-bold uppercase tracking-wider">
                          💡 Tap any category icon on the grid to inspect details
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )
            ) : (
              /* Horizontal slider layout for compact modern look */
              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x" id="nearby-slider">
                {sortedNearbyReports.map((report) => {
                  const cat = CATEGORY_DETAILS[report.category] || CATEGORY_DETAILS.other;
                  const distanceText = report.distance < 1.0 
                    ? `${Math.round(report.distance * 1000)} meters away`
                    : `${report.distance.toFixed(1)} km away`;
                    
                  return (
                    <div
                      key={report.id}
                      onClick={() => onNavigate(`/report/${report.id}`)}
                      className="w-[230px] flex-shrink-0 bg-slate-50 hover:bg-slate-100/70 border border-slate-150 rounded-2xl p-3.5 snap-center cursor-pointer transition-all active:scale-[0.98] group flex flex-col justify-between h-32 relative overflow-hidden shadow-inner"
                    >
                      {/* Floating top right category emoji */}
                      <div className="absolute top-2.5 right-2.5 text-base bg-white rounded-lg w-7 h-7 flex items-center justify-center shadow-sm">
                        {cat.emoji}
                      </div>

                      <div>
                        {/* Distance Badge */}
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-indigo-50 border border-indigo-100 rounded-md text-[8.5px] font-extrabold text-indigo-700 uppercase tracking-wide">
                          <MapPin size={8} className="stroke-[3] fill-indigo-100" />
                          {distanceText}
                        </span>

                        {/* Complaint Title */}
                        <h4 className="text-[11px] font-black text-slate-800 line-clamp-2 mt-2 leading-tight group-hover:text-indigo-950 transition-colors">
                          {report.title}
                        </h4>
                      </div>

                      {/* Footer Stats Row */}
                      <div className="flex justify-between items-center pt-1.5 border-t border-slate-200/60 mt-2 text-[8px] font-bold text-slate-400">
                        <span className="truncate max-w-[120px] font-mono tracking-tighter text-[9px] uppercase">
                          {cat.label}
                        </span>
                        <span className="text-slate-400 font-mono tracking-tighter">
                          {formatRelativeTime(report.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* Empty Nearby Zone */
            <div className="bg-gradient-to-b from-emerald-50/50 to-emerald-50/10 border border-emerald-150 rounded-3xl p-6 text-center flex flex-col items-center gap-4 animate-fade-in relative overflow-hidden" id="empty-neighborhood-zone">
              {/* Decorative background elements */}
              <div className="absolute -top-10 -right-10 w-24 h-24 bg-emerald-100/30 rounded-full blur-xl pointer-events-none" />
              <div className="absolute -bottom-10 -left-10 w-24 h-24 bg-teal-100/20 rounded-full blur-xl pointer-events-none" />

              {/* Styled illustration representation */}
              <div className="relative flex items-center justify-center w-20 h-20">
                {/* Outer pulsing ring */}
                <span className="absolute inline-flex h-16 w-16 rounded-full bg-emerald-100/60 animate-ping opacity-75" />
                {/* Soft ambient background circles */}
                <div className="absolute inset-0 bg-emerald-100/40 rounded-full scale-90 animate-pulse" />
                <div className="absolute inset-2 bg-emerald-150 rounded-full flex items-center justify-center text-emerald-700 shadow-sm">
                  <Trees size={32} className="stroke-[1.75]" />
                </div>
                {/* Sparkles accent badge */}
                <div className="absolute -top-1 -right-1 bg-amber-100 text-amber-700 border border-amber-200 rounded-lg p-1 animate-bounce shadow-xs">
                  <Sparkles size={12} className="stroke-[2.5]" />
                </div>
              </div>

              <div className="space-y-2 max-w-[280px]">
                <h4 className="text-sm font-black text-emerald-950 uppercase tracking-wider leading-none">
                  Your neighborhood looks clean!
                </h4>
                <p className="text-xs text-emerald-700/80 font-bold leading-relaxed">
                  See a problem? Be the first to report it.
                </p>
              </div>

              <div className="flex flex-col gap-2 w-full max-w-[240px] items-center">
                <button
                  onClick={() => onNavigate("/new-report")}
                  className="w-full mt-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs rounded-2xl transition-all duration-300 transform hover:scale-[1.03] active:scale-95 shadow-md shadow-indigo-600/20 uppercase tracking-wider"
                  id="empty-zone-report-btn"
                >
                  <span>Report Now</span>
                  <ChevronRight size={14} className="stroke-[3]" />
                </button>

                <div className="flex flex-col gap-1.5 w-full mt-1">
                  <button
                    onClick={() => onNavigate("/explore")}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/50 text-indigo-700 font-bold text-[10px] rounded-xl transition-all active:scale-95 uppercase tracking-wide bg-white shadow-xs"
                    id="empty-zone-explore-btn"
                  >
                    <span>View Nearby Active Wards</span>
                    <ChevronRight size={12} className="stroke-[2.5]" />
                  </button>

                  <button
                    onClick={() => onNavigate("/rewards")}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-slate-200 hover:border-indigo-200 hover:bg-indigo-50/50 text-indigo-700 font-bold text-[10px] rounded-xl transition-all active:scale-95 uppercase tracking-wide bg-white shadow-xs"
                    id="empty-zone-leaderboard-btn"
                  >
                    <span>Check Local Leaderboard</span>
                    <ChevronRight size={12} className="stroke-[2.5]" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
