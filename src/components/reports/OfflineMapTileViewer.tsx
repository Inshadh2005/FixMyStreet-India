import React, { useState, useEffect, useRef } from "react";
import { 
  MapPin, 
  ZoomIn, 
  ZoomOut, 
  ShieldCheck, 
  Compass, 
  RefreshCw, 
  Database,
  Trash2,
  AlertCircle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { 
  getCachedMapTile, 
  saveCachedMapTile, 
  getCachedTilesCount, 
  clearCachedMapTiles 
} from "../../utils/offlineDb";
import toast from "react-hot-toast";

interface OfflineMapTileViewerProps {
  center: { lat: number; lng: number };
  zoom: number;
  reports: any[];
  activeReport: any | null;
  setActiveReport: (r: any | null) => void;
  onCenterChange: (center: { lat: number; lng: number }) => void;
  onZoomChange: (zoom: number) => void;
  isOnline: boolean;
}

// Convert LatLng to tile coordinates
function latLngToTileCoords(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const xTile = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const yTile = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x: xTile, y: yTile };
}

// Convert tile coordinates back to LatLng
function tileCoordsToLatLng(x: number, y: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const lng = (x / n) * 360 - 180;
  const yRad = Math.PI * (1 - 2 * (y / n));
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(yRad) - Math.exp(-yRad)));
  return { lat, lng };
}

export const OfflineMapTileViewer: React.FC<OfflineMapTileViewerProps> = ({
  center,
  zoom,
  reports,
  activeReport,
  setActiveReport,
  onCenterChange,
  onZoomChange,
  isOnline,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 480, height: 480 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [dragStartCenter, setDragStartCenter] = useState({ lat: 12.9716, lng: 77.5946 });
  const [cachedTiles, setCachedTiles] = useState<Record<string, string>>({});
  const [cacheCount, setCacheCount] = useState(0);
  const [preCaching, setPreCaching] = useState(false);
  const [preCacheProgress, setPreCacheProgress] = useState({ current: 0, total: 0 });

  // Update container dimensions on mount/resize
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setDimensions({
          width: entry.contentRect.width || 480,
          height: entry.contentRect.height || 480,
        });
      }
    });
    observer.observe(containerRef.current);
    
    // Get initial cache count
    getCachedTilesCount().then(setCacheCount);

    return () => observer.disconnect();
  }, []);

  // Update cached tiles count periodically
  useEffect(() => {
    getCachedTilesCount().then(setCacheCount);
  }, [cachedTiles]);

  const roundedZoom = Math.max(10, Math.min(18, Math.round(zoom)));

  // Calculate current viewport tile range
  const centerTile = latLngToTileCoords(center.lat, center.lng, roundedZoom);
  const centerPixelX = centerTile.x * 256;
  const centerPixelY = centerTile.y * 256;

  const topLeftPixelX = centerPixelX - dimensions.width / 2;
  const topLeftPixelY = centerPixelY - dimensions.height / 2;

  const startTileX = Math.floor(topLeftPixelX / 256);
  const endTileX = Math.floor((topLeftPixelX + dimensions.width) / 256);
  const startTileY = Math.floor(topLeftPixelY / 256);
  const endTileY = Math.floor((topLeftPixelY + dimensions.height) / 256);

  // Generate tiles array to render
  const visibleTiles: Array<{ x: number; y: number; key: string; left: number; top: number }> = [];
  for (let tx = startTileX - 1; tx <= endTileX + 1; tx++) {
    for (let ty = startTileY - 1; ty <= endTileY + 1; ty++) {
      const maxTileIndex = Math.pow(2, roundedZoom) - 1;
      if (tx >= 0 && tx <= maxTileIndex && ty >= 0 && ty <= maxTileIndex) {
        visibleTiles.push({
          x: tx,
          y: ty,
          key: `${roundedZoom}_${tx}_${ty}`,
          left: tx * 256 - topLeftPixelX,
          top: ty * 256 - topLeftPixelY,
        });
      }
    }
  }

  // Effect to load visible tiles into React state from cache or fetch them online
  useEffect(() => {
    let active = true;
    const loadTiles = async () => {
      const keysToLoad = visibleTiles.filter(tile => !cachedTiles[tile.key]);
      if (keysToLoad.length === 0) return;

      for (const tile of keysToLoad) {
        if (!active) break;
        const cachedData = await getCachedMapTile(roundedZoom, tile.x, tile.y);
        
        if (cachedData) {
          if (active) {
            setCachedTiles((prev) => ({ ...prev, [tile.key]: cachedData }));
          }
        } else if (isOnline) {
          // Fetch from OpenStreetMap and convert to Base64
          try {
            const url = `https://tile.openstreetmap.org/${roundedZoom}/${tile.x}/${tile.y}.png`;
            const response = await fetch(url);
            if (response.ok) {
              const blob = await response.blob();
              const reader = new FileReader();
              reader.onloadend = async () => {
                const base64Data = reader.result as string;
                if (active) {
                  await saveCachedMapTile(roundedZoom, tile.x, tile.y, base64Data);
                  setCachedTiles((prev) => ({ ...prev, [tile.key]: base64Data }));
                }
              };
              reader.readAsDataURL(blob);
            }
          } catch (err) {
            console.warn(`Failed to auto-fetch/cache tile ${tile.key}:`, err);
          }
        }
      }
    };

    loadTiles();
    return () => {
      active = false;
    };
  }, [visibleTiles, isOnline, roundedZoom, cachedTiles]);

  // Handle Dragging
  const handleMouseDown = (e: React.MouseEvent) => {
    if (preCaching) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
    setDragStartCenter({ ...center });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;

    const n = Math.pow(2, roundedZoom);
    const startTile = latLngToTileCoords(dragStartCenter.lat, dragStartCenter.lng, roundedZoom);
    
    const currentPixelX = startTile.x * 256 - dx;
    const currentPixelY = startTile.y * 256 - dy;

    const nextLatLng = tileCoordsToLatLng(currentPixelX / 256, currentPixelY / 256, roundedZoom);
    onCenterChange(nextLatLng);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Touch handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (preCaching || e.touches.length === 0) return;
    setIsDragging(true);
    setDragStart({ x: e.touches[0].clientX, y: e.touches[0].clientY });
    setDragStartCenter({ ...center });
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || e.touches.length === 0) return;
    const dx = e.touches[0].clientX - dragStart.x;
    const dy = e.touches[0].clientY - dragStart.y;

    const n = Math.pow(2, roundedZoom);
    const startTile = latLngToTileCoords(dragStartCenter.lat, dragStartCenter.lng, roundedZoom);
    
    const currentPixelX = startTile.x * 256 - dx;
    const currentPixelY = startTile.y * 256 - dy;

    const nextLatLng = tileCoordsToLatLng(currentPixelX / 256, currentPixelY / 256, roundedZoom);
    onCenterChange(nextLatLng);
  };

  // Pre-cache surrounding tiles for offline usage
  const handlePreCache = async () => {
    if (preCaching || !isOnline) return;
    setPreCaching(true);
    toast.success("Initializing map pre-caching for this area...");

    const targetZooms = [roundedZoom - 1, roundedZoom, roundedZoom + 1].filter(z => z >= 10 && z <= 18);
    const tilesToFetch: Array<{ z: number; x: number; y: number }> = [];

    // Calculate tile ranges for all 3 zoom levels
    for (const z of targetZooms) {
      const tileCoords = latLngToTileCoords(center.lat, center.lng, z);
      const cx = Math.floor(tileCoords.x);
      const cy = Math.floor(tileCoords.y);
      
      // 3x3 grid centered on viewport
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          tilesToFetch.push({ z, x: cx + dx, y: cy + dy });
        }
      }
    }

    setPreCacheProgress({ current: 0, total: tilesToFetch.length });
    
    let processed = 0;
    for (const t of tilesToFetch) {
      try {
        const cached = await getCachedMapTile(t.z, t.x, t.y);
        if (!cached) {
          const url = `https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`;
          const response = await fetch(url);
          if (response.ok) {
            const blob = await response.blob();
            await new Promise<void>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = async () => {
                const base64Data = reader.result as string;
                await saveCachedMapTile(t.z, t.x, t.y, base64Data);
                resolve();
              };
              reader.readAsDataURL(blob);
            });
          }
        }
      } catch (err) {
        console.warn("Failed to prefetch map tile:", err);
      }
      processed++;
      setPreCacheProgress({ current: processed, total: tilesToFetch.length });
    }

    const finalCount = await getCachedTilesCount();
    setCacheCount(finalCount);
    setPreCaching(false);
    toast.success(`Success! Surrounding map areas cached offline! Total tiles: ${finalCount} 💾✨`);
  };

  const handleClearCache = async () => {
    if (window.confirm("Are you sure you want to delete all cached map tiles? This will require an active internet connection to see map layers again.")) {
      await clearCachedMapTiles();
      setCachedTiles({});
      setCacheCount(0);
      toast.success("Local map tile cache cleared successfully.");
    }
  };

  return (
    <div className="w-full h-full relative select-none" ref={containerRef}>
      {/* Offline HUD Badge */}
      <div className="absolute top-3 left-3 z-50 flex flex-col gap-1.5 pointer-events-none">
        <div className={`px-2.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm text-[10px] font-black border uppercase tracking-wider backdrop-blur-md ${
          isOnline 
            ? "bg-emerald-50/90 text-emerald-800 border-emerald-200/80" 
            : "bg-amber-50/90 text-amber-800 border-amber-200/80"
        }`}>
          <ShieldCheck size={12} className={isOnline ? "text-emerald-600 animate-pulse" : "text-amber-600"} />
          <span>{isOnline ? "Offline Caching Active" : "Offline Cache View"}</span>
        </div>
        <div className="px-2.5 py-1 bg-slate-900/85 text-slate-100 rounded-full flex items-center gap-1.5 shadow-sm text-[9px] font-bold border border-slate-700/60 backdrop-blur-md">
          <Database size={10} className="text-indigo-400" />
          <span>{cacheCount} Map Tiles Cached</span>
        </div>
      </div>

      {/* Right HUD Controls */}
      <div className="absolute top-3 right-3 z-50 flex flex-col gap-2">
        <button
          onClick={() => onZoomChange(zoom + 1)}
          className="w-8 h-8 rounded-xl bg-white border border-slate-200 shadow-md flex items-center justify-center text-slate-700 hover:text-indigo-600 active:scale-90 transition-all font-black"
          title="Zoom In"
        >
          <ZoomIn size={16} />
        </button>
        <button
          onClick={() => onZoomChange(zoom - 1)}
          className="w-8 h-8 rounded-xl bg-white border border-slate-200 shadow-md flex items-center justify-center text-slate-700 hover:text-indigo-600 active:scale-90 transition-all font-black"
          title="Zoom Out"
        >
          <ZoomOut size={16} />
        </button>

        {isOnline && (
          <button
            onClick={handlePreCache}
            disabled={preCaching}
            className={`w-8 h-8 rounded-xl bg-indigo-600 shadow-md flex items-center justify-center text-white active:scale-90 transition-all ${
              preCaching ? "animate-spin cursor-not-allowed bg-indigo-500" : "hover:bg-indigo-700"
            }`}
            title="Pre-cache Map Region for Offline View"
          >
            <RefreshCw size={14} className={preCaching ? "animate-spin" : ""} />
          </button>
        )}

        {cacheCount > 0 && (
          <button
            onClick={handleClearCache}
            className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 shadow-md flex items-center justify-center active:scale-90 transition-all"
            title="Clear Cached Tiles"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>

      {/* Pre-caching Progress Overlay */}
      <AnimatePresence>
        {preCaching && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs z-[100] flex flex-col items-center justify-center p-6 text-white text-center"
          >
            <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5 max-w-xs w-full space-y-3.5 shadow-xl">
              <Compass className="w-8 h-8 text-indigo-400 mx-auto animate-spin" />
              <div className="space-y-1">
                <p className="text-xs font-black tracking-tight">Caching Offline Layers</p>
                <p className="text-[10px] text-slate-400 font-semibold leading-relaxed">
                  Downloading high-resolution regional tile graphics to durable local storage...
                </p>
              </div>
              <div className="space-y-1">
                <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-indigo-500 transition-all duration-300" 
                    style={{ width: `${(preCacheProgress.current / preCacheProgress.total) * 100}%` }}
                  />
                </div>
                <p className="text-[9px] text-slate-500 font-black tracking-wider text-right font-mono">
                  {preCacheProgress.current} / {preCacheProgress.total} TILES
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Interactive Map Canvas and Tile Board */}
      <div
        className="w-full h-full bg-[#f4f3f0] overflow-hidden relative cursor-grab active:cursor-grabbing"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleMouseUp}
      >
        {/* Render Tiles */}
        <div className="absolute inset-0 pointer-events-none">
          {visibleTiles.map((tile) => {
            const cachedSrc = cachedTiles[tile.key];
            return (
              <div
                key={tile.key}
                className="absolute w-[256px] h-[256px] border-[0.5px] border-slate-200/40 select-none"
                style={{
                  left: tile.left,
                  top: tile.top,
                }}
              >
                {cachedSrc ? (
                  <img
                    src={cachedSrc}
                    alt=""
                    className="w-full h-full object-cover animate-fade-in pointer-events-none"
                    draggable={false}
                  />
                ) : (
                  // Elegant offline procedural Grid placeholder tile
                  <div className="w-full h-full bg-[#f4f3f0] flex flex-col items-center justify-center p-2 text-center text-slate-400 border border-dashed border-slate-300/50">
                    <div className="h-[2px] w-full bg-slate-200 absolute top-1/2 left-0" />
                    <div className="w-[2px] h-full bg-slate-200 absolute left-1/2 top-0" />
                    <span className="text-[8px] font-mono tracking-wider font-extrabold text-slate-400/80 z-10 bg-[#f4f3f0] px-1">
                      {roundedZoom}/{tile.x}/{tile.y}
                    </span>
                    {!isOnline && (
                      <span className="text-[7px] text-slate-400 font-bold z-10 bg-[#f4f3f0] px-1 mt-1">
                        Uncached Grid
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Render Complaint Markers */}
        <div className="absolute inset-0 pointer-events-none">
          {reports.map((report) => {
            const rawCoords = report.coords || report.location;
            if (!rawCoords) return null;
            const lat = typeof rawCoords.lat === "number" ? rawCoords.lat : rawCoords.latitude;
            const lng = typeof rawCoords.lng === "number" ? rawCoords.lng : rawCoords.longitude;
            if (typeof lat !== "number" || typeof lng !== "number") return null;

            // Compute marker pixel position
            const mCoords = latLngToTileCoords(lat, lng, roundedZoom);
            const mPixelX = mCoords.x * 256;
            const mPixelY = mCoords.y * 256;

            const mLeft = mPixelX - topLeftPixelX;
            const mTop = mPixelY - topLeftPixelY;

            // Filter bounds check
            if (
              mLeft < -20 || 
              mLeft > dimensions.width + 20 || 
              mTop < -20 || 
              mTop > dimensions.height + 20
            ) {
              return null;
            }

            const isSelected = activeReport?.id === report.id;

            return (
              <div
                key={report.id}
                className="absolute pointer-events-auto cursor-pointer"
                style={{
                  left: mLeft,
                  top: mTop,
                  transform: "translate(-50%, -100%)",
                  zIndex: isSelected ? 100 : 50,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveReport(report);
                }}
              >
                <div className="relative group flex flex-col items-center">
                  <motion.div
                    animate={{
                      scale: isSelected ? 1.25 : 1,
                      y: isSelected ? -4 : 0,
                    }}
                    className={`p-1.5 rounded-full border shadow-md flex items-center justify-center transition-all ${
                      isSelected
                        ? "bg-indigo-600 text-white border-white scale-110 z-50 ring-4 ring-indigo-100"
                        : "bg-white text-slate-800 border-slate-200 hover:scale-110"
                    }`}
                  >
                    <MapPin size={isSelected ? 16 : 14} className="stroke-[2.5]" />
                  </motion.div>
                  
                  {/* Miniature category tooltip or status pulse */}
                  <span className={`absolute -bottom-1 h-2 w-2 rounded-full border border-white shadow-xs ${
                    report.status === "resolved" 
                      ? "bg-emerald-500" 
                      : report.isEscalated 
                      ? "bg-red-500 animate-ping" 
                      : "bg-amber-500"
                  }`} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
