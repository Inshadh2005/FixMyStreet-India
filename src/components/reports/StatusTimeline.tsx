import { CheckCircle2, Clock, AlertCircle, PlayCircle, Lock } from "lucide-react";
import { StatusHistoryEntry } from "../../types";

const STATUS_ICONS: Record<string, any> = {
  open: { icon: AlertCircle, color: "text-red-500 bg-red-50 border-red-200" },
  acknowledged: { icon: Clock, color: "text-blue-500 bg-blue-50 border-blue-200" },
  in_progress: { icon: PlayCircle, color: "text-amber-500 bg-amber-50 border-amber-200" },
  resolved: { icon: CheckCircle2, color: "text-emerald-500 bg-emerald-50 border-emerald-200" },
  closed: { icon: Lock, color: "text-slate-500 bg-slate-50 border-slate-200" },
};

interface StatusTimelineProps {
  history: StatusHistoryEntry[];
}

export default function StatusTimeline({ history }: StatusTimelineProps) {
  // Sort history ascending to show progression
  const sortedHistory = [...history].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  return (
    <div className="space-y-4">
      {sortedHistory.map((entry, idx) => {
        const config = STATUS_ICONS[entry.status] || STATUS_ICONS.open;
        const Icon = config.icon;
        const isLast = idx === sortedHistory.length - 1;

        return (
          <div key={idx} className="flex gap-4 group">
            {/* Left line & point */}
            <div className="flex flex-col items-center flex-shrink-0">
              <div className={`w-8 h-8 rounded-full border flex items-center justify-center shadow-sm ${config.color}`}>
                <Icon size={16} className="stroke-[2.5]" />
              </div>
              {!isLast && (
                <div className="w-0.5 flex-1 bg-slate-100 group-hover:bg-slate-200 transition-colors my-1.5" />
              )}
            </div>

            {/* Right details */}
            <div className="pb-4 min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {entry.status.replace("_", " ")}
                </span>
                <span className="text-[10px] text-slate-400 font-medium">
                  {new Date(entry.timestamp).toLocaleString("en-IN", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                  })}
                </span>
              </div>
              
              <h4 className="text-sm font-semibold text-slate-800 tracking-tight leading-snug mt-0.5">
                Updated by {entry.updatedByName}
              </h4>
              
              {entry.note && (
                <p className="text-xs text-slate-500 mt-1 leading-relaxed bg-slate-50 rounded-xl p-2.5 border border-slate-100/50">
                  {entry.note}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
