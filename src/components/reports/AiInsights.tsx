import { Sparkles, AlertTriangle, Check, RefreshCw } from "lucide-react";
import { AiAnalysisResult } from "../../types";
import { CATEGORY_DETAILS } from "./ReportCard";

interface AiInsightsProps {
  analysis: AiAnalysisResult;
  onApply: () => void;
  onDiscard?: () => void;
  hasApplied?: boolean;
}

export default function AiInsights({ analysis, onApply, onDiscard, hasApplied = false }: AiInsightsProps) {
  const cat = CATEGORY_DETAILS[analysis.category] || CATEGORY_DETAILS.other;

  return (
    <div className="bg-gradient-to-br from-indigo-50/50 via-purple-50/50 to-pink-50/20 border border-purple-100 rounded-3xl p-5 shadow-sm animate-fade-in">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5 text-purple-700">
          <Sparkles size={18} className="text-purple-500 fill-purple-100 animate-pulse stroke-[2.5]" />
          <span className="text-xs font-bold tracking-wider uppercase font-display">Gemini Vision AI Analysis</span>
        </div>
        <span className="text-[10px] font-bold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full border border-purple-200">
          {Math.round(analysis.confidence * 100)}% Certainty
        </span>
      </div>

      <div className="space-y-3">
        {/* Suggested details */}
        <div>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Suggested Title</span>
          <h4 className="text-sm font-semibold text-slate-800 tracking-tight leading-snug mt-0.5">
            {analysis.suggestedTitle}
          </h4>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Detected Category</span>
            <div className="flex items-center gap-1 mt-0.5">
              <span className="text-sm">{cat.emoji}</span>
              <span className="text-sm font-medium text-gray-700 capitalize">{cat.label}</span>
            </div>
          </div>
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Estimated Severity</span>
            <span className="text-xs font-semibold text-slate-700 capitalize block mt-0.5">
              {analysis.severityEstimate}
            </span>
          </div>
        </div>

        {analysis.suggestedDescription && (
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Description Suggestion</span>
            <p className="text-xs text-slate-600 leading-relaxed mt-0.5 bg-white/60 rounded-xl p-2.5 border border-slate-100/50">
              {analysis.suggestedDescription}
            </p>
          </div>
        )}

        {analysis.safetyRisk && (
          <div className="bg-red-50 border border-red-100 rounded-xl p-2.5 flex items-center gap-2">
            <AlertTriangle size={14} className="text-red-500 stroke-[2.5] flex-shrink-0" />
            <span className="text-xs text-red-800 font-semibold leading-none">
              Immediate Public Safety Risk Flagged
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 mt-4">
        <button
          type="button"
          onClick={onApply}
          disabled={hasApplied}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-98 shadow-sm ${
            hasApplied
              ? "bg-emerald-500 text-white shadow-emerald-500/10"
              : "bg-purple-600 hover:bg-purple-700 text-white shadow-purple-600/10"
          }`}
        >
          {hasApplied ? (
            <>
              <Check size={14} className="stroke-[3]" />
              Applied Suggestions
            </>
          ) : (
            <>
              <Sparkles size={14} className="stroke-[2.5]" />
              Auto-fill Form with AI
            </>
          )}
        </button>

        {onDiscard && !hasApplied && (
          <button
            type="button"
            onClick={onDiscard}
            className="p-2.5 border border-slate-200 hover:border-slate-300 text-slate-500 hover:text-slate-700 rounded-xl bg-white hover:bg-slate-50 transition-colors"
          >
            <RefreshCw size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
