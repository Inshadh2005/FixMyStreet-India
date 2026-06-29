import { useState } from "react";
import { useLocationStore } from "../../store/locationStore";
import { CITIES_CONFIG } from "../../utils/geo";
import { MapPin, Navigation, Compass, ChevronDown, Check, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export default function LocationBar() {
  const { city, gpsStatus, isGpsActive, setCity, enableGps } = useLocationStore();
  const [isOpen, setIsOpen] = useState(false);

  const currentCityConfig = CITIES_CONFIG[city] || CITIES_CONFIG.Bengaluru;

  return (
    <div className="bg-slate-900 text-slate-100 border-b border-slate-800 py-2 px-6 shadow-sm" id="civic-location-bar">
      <div className="max-w-lg mx-auto flex items-center justify-between text-xs font-semibold relative">
        
        {/* Active City Selection trigger */}
        <div className="flex items-center gap-2">
          <MapPin size={14} className="text-emerald-400 stroke-[2.5]" />
          <span className="text-[10px] uppercase font-black tracking-wider text-slate-400">Region:</span>
          
          <div className="relative">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="flex items-center gap-1 hover:text-emerald-300 active:scale-95 transition-all bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700/60 cursor-pointer"
              id="city-switcher-trigger"
            >
              <span className="font-extrabold text-slate-100">{currentCityConfig.fullName}</span>
              <ChevronDown size={12} className={`text-slate-400 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
            </button>

            {/* Dropdown containing other Indian cities */}
            <AnimatePresence>
              {isOpen && (
                <>
                  {/* Backdrop click dismisser */}
                  <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
                  
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    className="absolute left-0 mt-1.5 w-52 bg-slate-800 border border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden divide-y divide-slate-700/50"
                    id="city-switcher-dropdown"
                  >
                    <div className="px-3 py-1.5 bg-slate-850 text-[9px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Compass size={10} />
                      Switch Geography
                    </div>
                    {Object.values(CITIES_CONFIG).map((cityItem) => {
                      const isSelected = cityItem.name === city;
                      return (
                        <button
                          key={cityItem.name}
                          onClick={() => {
                            setCity(cityItem.name);
                            setIsOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2 text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                            isSelected 
                              ? "bg-emerald-600/20 text-emerald-300 font-extrabold" 
                              : "text-slate-200 hover:bg-slate-700"
                          }`}
                        >
                          <div className="text-left">
                            <span className="block leading-none">{cityItem.name}</span>
                            <span className="text-[9px] text-slate-400 font-semibold">{cityItem.state}</span>
                          </div>
                          {isSelected && <Check size={12} className="text-emerald-400 stroke-[2.5]" />}
                        </button>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Browser Geolocation GPS trigger */}
        <div>
          <button
            onClick={() => enableGps()}
            disabled={gpsStatus === "requesting"}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[10.5px] font-black uppercase tracking-wider transition-all active:scale-95 disabled:opacity-75 disabled:scale-100 cursor-pointer ${
              isGpsActive
                ? "bg-emerald-600/15 border-emerald-500/40 text-emerald-400"
                : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700"
            }`}
            id="gps-trigger-btn"
          >
            {gpsStatus === "requesting" ? (
              <>
                <Loader2 size={12} className="animate-spin text-emerald-400" />
                <span>Locating...</span>
              </>
            ) : (
              <>
                <Navigation size={12} className={`stroke-[2.5] ${isGpsActive ? "fill-emerald-400 animate-pulse text-emerald-400" : "text-slate-400"}`} />
                <span>{isGpsActive ? "GPS Connected" : "Use Live GPS"}</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
}
