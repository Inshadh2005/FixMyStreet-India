import { useState, useEffect } from "react";
import { getCommunityTips, CommunityTipsResponse } from "../../api";
import { BookOpen, Sparkles, RefreshCw, ExternalLink, ChevronDown, ChevronUp } from "lucide-react";
import toast from "react-hot-toast";
import { useLanguageStore } from "../../store/languageStore";
import { useLocationStore } from "../../store/locationStore";
import { getJurisdictionInfo } from "../../utils/jurisdictionRouter";

const CLIENT_FALLBACK_TIPS: CommunityTipsResponse = {
  content: `### 🚨 What Qualifies as an Urgent Civic Issue?

Civic issues generally fall into two categories: **Urgent Safety Hazards** and **Routine Maintenance**. Recognizing the difference helps municipal bodies dispatch help where it's needed most.

#### 🔴 Urgent Safety Hazards (Immediate Action)
These pose immediate threats to public safety, health, or life. They bypass standard queues:
*   **Critical Road Cavities / Potholes**: Deep craters on high-speed arterial roads or blind turns that can cause fatal accidents for two-wheelers.
*   **Open Live Electrical Wires**: Exposed high-tension cables near footpaths, schools, or water-logged streets.
*   **Burst Sewage Mains / Severe Flooding**: Heavy toxic waterlogging blocking access to homes, or contaminating drinking water.
*   **Imminent Structural Collapse**: Partially fallen trees or weak structural walls leaning over busy walkways.
*   **Aggressive Rabid Stray Animals**: Packs of strays exhibiting highly dangerous behavior near residential blocks.

#### 🟡 Routine Maintenance (Standard Queue)
These are resolved in standard turn-around cycles (usually 3 to 7 days):
*   **Single Out Streetlight**: Standard bulb replacement or non-functioning light pole in well-lit areas.
*   **Routine Dry Garbage / Littering**: Normal rubbish pile or delayed collection bins that don't pose hazardous health blockades.
*   **Minor Potholes**: Small asphalt depressions on low-speed local residential lanes.
*   **General Encroachments**: Sidewalk hawker stalls or parked vehicle obstructions that are not immediate safety threats.`,
  sources: [
    { title: "BBMP Citizen Charter Guidelines", url: "https://bbmp.gov.in" },
    { title: "National Urban Sanitation Policy Guidelines", url: "https://mohua.gov.in" }
  ],
  isMock: true
};

export default function CommunityTips() {
  const { t } = useLanguageStore();
  const locState = useLocationStore();
  const activeCity = locState?.city || "Bengaluru";
  const coords = locState?.coordinates;
  const jur = getJurisdictionInfo(activeCity, coords);

  const [data, setData] = useState<CommunityTipsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOpen, setIsOpen] = useState(false); // Default closed for cleaner "on the go" dashboard

  const fetchTips = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const tips = await getCommunityTips(isRefresh);
      setData(tips);
      if (isRefresh) {
        toast.success("Guidelines synchronized with live municipal data! 🌐");
      }
    } catch (err) {
      console.error("Failed to load live guidelines, using robust client-side fallback:", err);
      setData(CLIENT_FALLBACK_TIPS);
      if (isRefresh) {
        toast.error("Failed to synchronize with live guidelines. Offline mode active.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTips();
  }, []);

  // Pure parser helper to turn markdown headings, lists, and **bold** highlights into Tailwind elements
  const renderFormattedContent = (content: string) => {
    const lines = content.split("\n");
    return lines.map((line, index) => {
      const trimmed = line.trim();
      
      if (!trimmed) {
        return <div key={index} className="h-1.5" />;
      }

      // H3 Headings
      if (trimmed.startsWith("### ")) {
        return (
          <h4 key={index} className="text-[11px] font-black uppercase tracking-wider text-slate-800 mt-4 mb-2 first:mt-1 border-b border-slate-100 pb-1 flex items-center gap-1.5">
            <span>🔹</span> {trimmed.replace("### ", "")}
          </h4>
        );
      }

      // H4 Headings (urgent/routine categorizations)
      if (trimmed.startsWith("#### ")) {
        const title = trimmed.replace("#### ", "");
        const isUrgent = /urgent|critical|hazard|safety|immediate/i.test(title);
        return (
          <h5 
            key={index} 
            className={`text-[10px] font-bold uppercase tracking-widest mt-3.5 mb-2 flex items-center gap-1.5 px-2 py-1 rounded-lg ${
              isUrgent 
                ? "bg-rose-50 text-rose-700 border border-rose-100/50" 
                : "bg-amber-50 text-amber-700 border border-amber-100/50"
            }`}
          >
            <span>{isUrgent ? "🔴" : "🟡"}</span>
            <span>{title}</span>
          </h5>
        );
      }

      // Bullets
      if (trimmed.startsWith("* ") || trimmed.startsWith("- ")) {
        const itemText = trimmed.substring(2);
        return (
          <div key={index} className="flex items-start gap-2 py-1 pl-1">
            <span className="text-indigo-500 font-extrabold shrink-0 text-xs mt-0.5">•</span>
            <p className="text-[11px] text-slate-600 leading-relaxed font-medium">
              {parseBoldText(itemText)}
            </p>
          </div>
        );
      }

      // Normal text
      return (
        <p key={index} className="text-[11px] text-slate-500 leading-relaxed py-1 font-medium">
          {parseBoldText(trimmed)}
        </p>
      );
    });
  };

  const parseBoldText = (text: string) => {
    const parts = text.split(/\*\*([^*]+)\*\*/g);
    if (parts.length === 1) return text;
    return parts.map((part, i) => {
      if (i % 2 === 1) {
        return <strong key={i} className="font-extrabold text-slate-800">{part}</strong>;
      }
      return part;
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4" id="community-tips-card">
      {/* Card Header Block */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-2xl shrink-0 border border-indigo-100/30">
            <BookOpen size={16} className="stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5 flex-wrap">
              <span>{t("communityGuidelines")}</span>
              {!loading && !data?.isMock && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 text-emerald-700 text-[8px] font-black rounded-md tracking-widest border border-emerald-100 uppercase scale-90 origin-left">
                  <Sparkles size={8} className="fill-emerald-700 animate-pulse" />
                  Grounded
                </span>
              )}
            </h3>
            <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
              What qualifies as an urgent civic hazard?
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => fetchTips(true)}
            disabled={loading || refreshing}
            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all disabled:opacity-50 border border-transparent active:scale-90 cursor-pointer"
            title="Refresh Guideline Sources"
            id="refresh-tips-btn"
          >
            <RefreshCw size={12} className={`stroke-[2.5] ${refreshing ? "animate-spin text-indigo-600" : ""}`} />
          </button>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-xl transition-all cursor-pointer"
            title={isOpen ? "Collapse guidelines" : "Expand guidelines"}
          >
            {isOpen ? <ChevronUp size={14} className="stroke-[2.5]" /> : <ChevronDown size={14} className="stroke-[2.5]" />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="space-y-4 pt-1 animate-fade-in border-t border-slate-100/60" id="tips-expanded-content">
          {/* Main Guidelines Body */}
          {loading ? (
            <div className="space-y-2.5 py-2 animate-pulse">
              <div className="h-3 bg-slate-100 rounded-md w-3/4"></div>
              <div className="h-2.5 bg-slate-100 rounded-md w-5/6"></div>
              <div className="h-2.5 bg-slate-100 rounded-md w-full"></div>
              <div className="h-2.5 bg-slate-100 rounded-md w-2/3"></div>
              <div className="h-2 bg-slate-100 rounded-md w-1/2 mt-4"></div>
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto pr-1.5 custom-scrollbar space-y-1 select-text">
              {data && renderFormattedContent(data.content)}
            </div>
          )}

          {/* Sources Section (Verified references from Google Search grounding) */}
          {!loading && data && data.sources && data.sources.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2" id="tips-sources-list">
              <div className="text-[8.5px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                <span>Verified Guidelines Sources</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {data.sources.slice(0, 3).map((source, sIdx) => {
                  const title = source.title === "BBMP Citizen Charter Guidelines"
                    ? `${jur.shortName} Citizen Charter Guidelines`
                    : source.title;
                  return (
                    <a
                      key={sIdx}
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-[9px] font-bold text-slate-600 hover:text-indigo-700 rounded-xl transition-all active:scale-95"
                      id={`source-link-${sIdx}`}
                    >
                      <span className="truncate max-w-[140px]">{title}</span>
                      <ExternalLink size={8} className="shrink-0 stroke-[2.5]" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
