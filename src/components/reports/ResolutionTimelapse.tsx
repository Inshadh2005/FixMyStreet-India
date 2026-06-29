import React, { useState } from "react";
import { MoveHorizontal, Columns, Sparkles, Image as ImageIcon } from "lucide-react";

interface ResolutionTimelapseProps {
  beforeImage: string;
  afterImage: string;
  reportTitle?: string;
}

export default function ResolutionTimelapse({
  beforeImage,
  afterImage,
  reportTitle = "Civic Issue Resolution",
}: ResolutionTimelapseProps) {
  const [sliderPosition, setSliderPosition] = useState<number>(50);
  const [viewMode, setViewMode] = useState<"slider" | "side-by-side">("slider");

  // Prevent parent link triggers when interacting with the timelapse
  const handleContainerInteraction = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div 
      className="mt-4 mb-4 bg-slate-50 border border-slate-200/60 rounded-2xl p-3 relative z-10"
      onClick={handleContainerInteraction}
      onMouseDown={handleContainerInteraction}
      onTouchStart={handleContainerInteraction}
    >
      {/* Header controls for Resolution Timelapse */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-5 rounded-md bg-emerald-500 flex items-center justify-center text-white">
            <Sparkles size={11} className="stroke-[2.5]" />
          </div>
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
              Resolution Timelapse
            </span>
            <span className="text-[8px] font-bold text-slate-400 block leading-none">
              Slide or toggle to inspect the civic repair
            </span>
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex bg-slate-200/60 p-0.5 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setViewMode("slider")}
            className={`px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all ${
              viewMode === "slider"
                ? "bg-white text-slate-800 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <MoveHorizontal size={10} className="stroke-[2.5]" />
            <span>Interactive Slider</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("side-by-side")}
            className={`px-2 py-1 rounded-md text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all ${
              viewMode === "side-by-side"
                ? "bg-white text-slate-800 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Columns size={10} className="stroke-[2.5]" />
            <span>Side-by-Side</span>
          </button>
        </div>
      </div>

      {/* Main Interactive Visual Frame */}
      {viewMode === "slider" ? (
        <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-200 select-none bg-slate-100 group">
          {/* BEFORE Image (Base/Bottom) */}
          <img
            src={beforeImage}
            alt={`${reportTitle} - Before`}
            className="absolute inset-0 w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />

          {/* AFTER Image (Clipped/Top) */}
          <img
            src={afterImage}
            alt={`${reportTitle} - After`}
            className="absolute inset-0 w-full h-full object-cover"
            style={{
              clipPath: `inset(0 ${100 - sliderPosition}% 0 0)`,
            }}
            referrerPolicy="no-referrer"
          />

          {/* Vertical Divider Line */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-lg pointer-events-none z-20"
            style={{ left: `${sliderPosition}%` }}
          >
            {/* Round Drag Knob */}
            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-7 w-7 rounded-full bg-white border-2 border-emerald-500 shadow-md flex items-center justify-center text-slate-700 hover:scale-105 active:scale-95 transition-transform">
              <MoveHorizontal size={12} className="text-emerald-600 stroke-[3]" />
            </div>
          </div>

          {/* Labels */}
          {sliderPosition > 15 && (
            <div className="absolute bottom-3 left-3 bg-red-950/80 border border-red-500/30 text-red-200 px-2 py-0.5 text-[8px] font-black tracking-widest uppercase rounded-md backdrop-blur-xs select-none pointer-events-none z-10 shadow-sm">
              🚨 BEFORE (Mishap)
            </div>
          )}
          {sliderPosition < 85 && (
            <div className="absolute bottom-3 right-3 bg-emerald-950/80 border border-emerald-500/30 text-emerald-200 px-2 py-0.5 text-[8px] font-black tracking-widest uppercase rounded-md backdrop-blur-xs select-none pointer-events-none z-10 shadow-sm">
              🟢 AFTER (Resolved)
            </div>
          )}

          {/* Invisible Overlay Range Slider Input */}
          <input
            type="range"
            min="0"
            max="100"
            value={sliderPosition}
            onChange={(e) => setSliderPosition(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-30"
          />
        </div>
      ) : (
        /* Side-by-Side Static Card Comparison */
        <div className="grid grid-cols-2 gap-2">
          <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <img
              src={beforeImage}
              alt={`${reportTitle} - Before`}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-2 left-2 bg-red-950/80 border border-red-500/30 text-red-200 px-1.5 py-0.5 text-[7px] font-black tracking-widest uppercase rounded-sm shadow-xs">
              Before
            </div>
          </div>

          <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <img
              src={afterImage}
              alt={`${reportTitle} - After`}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-2 left-2 bg-emerald-950/80 border border-emerald-500/30 text-emerald-200 px-1.5 py-0.5 text-[7px] font-black tracking-widest uppercase rounded-sm shadow-xs">
              After
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
