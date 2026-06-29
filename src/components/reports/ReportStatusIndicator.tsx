import { FileText, ShieldCheck, PlayCircle, CheckCircle2, Check, Clock } from "lucide-react";
import { ReportStatus } from "../../types";
import { useLocationStore } from "../../store/locationStore";
import { getJurisdictionInfo } from "../../utils/jurisdictionRouter";

export type LifecycleStage = "submitted" | "verified" | "in_progress" | "resolved";

export interface ReportStatusIndicatorProps {
  /**
   * The current status of the report.
   */
  status: ReportStatus;
  
  /**
   * Whether the report is verified by municipal authorities.
   */
  isVerified?: boolean;
  
  /**
   * The visual layout style.
   * - 'badge': A single highly polished color-coded badge.
   * - 'stepper': A horizontal step progression visualizer with a connecting line.
   * - 'timeline': A vertical compact list showing the status list.
   */
  layout?: "badge" | "stepper" | "timeline";
  
  /**
   * Size of the indicator.
   */
  size?: "sm" | "md" | "lg";
  
  /**
   * Custom class names.
   */
  className?: string;
}

// Map the Report's database status to the 4 key visual lifecycle stages
export function getActiveLifecycleStage(status: ReportStatus, isVerified: boolean = false): LifecycleStage {
  if (status === "resolved" || status === "closed") {
    return "resolved";
  }
  const isEscalatedStatus = typeof status === "string" && (status.includes("SLA OVERDUE") || status.includes("Escalated"));
  if (status === "in_progress" || status === "Open - Citizen Disputed" || isEscalatedStatus) {
    return "in_progress";
  }
  if (isVerified || status === "acknowledged") {
    return "verified";
  }
  return "submitted";
}

export const STAGE_DETAILS = {
  submitted: {
    label: "Submitted",
    icon: FileText,
    color: "text-indigo-600 bg-indigo-50 border-indigo-100",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-150",
    glowingColor: "ring-indigo-100 bg-indigo-600",
    description: "Issue logged with GPS data",
  },
  verified: {
    label: "Assigned to Ward Officer",
    icon: ShieldCheck,
    color: "text-blue-600 bg-blue-50 border-blue-100",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-150",
    glowingColor: "ring-blue-100 bg-blue-600",
    description: "Assigned for field action",
  },
  in_progress: {
    label: "Work in Progress",
    icon: PlayCircle,
    color: "text-amber-600 bg-amber-50 border-amber-100",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-150",
    glowingColor: "ring-amber-100 bg-amber-600",
    description: "Maintenance crew on site",
  },
  resolved: {
    label: "Resolved",
    icon: CheckCircle2,
    color: "text-emerald-600 bg-emerald-50 border-emerald-100",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-150",
    glowingColor: "ring-emerald-100 bg-emerald-600",
    description: "Civic issue fully fixed",
  },
};

const STAGES: LifecycleStage[] = ["submitted", "verified", "in_progress", "resolved"];

export default function ReportStatusIndicator({
  status,
  isVerified = false,
  layout = "badge",
  size = "md",
  className = "",
}: ReportStatusIndicatorProps) {
  const locState = useLocationStore();
  const activeCity = locState?.city || "Bengaluru";
  const coords = locState?.coordinates;
  const jur = getJurisdictionInfo(activeCity, coords);

  const dynamicStageDetails = {
    ...STAGE_DETAILS,
    verified: {
      ...STAGE_DETAILS.verified,
      label: `Assigned to ${jur.shortName} ${jur.subdivisionLabel} Officer`,
      description: `Assigned to field ${jur.subdivisionLabel.toLowerCase()} officer`
    }
  };

  const currentStage = getActiveLifecycleStage(status, isVerified);
  const currentDetails = dynamicStageDetails[currentStage];
  
  // 1. Single Badge Layout
  if (layout === "badge") {
    if (status === "Open - Citizen Disputed") {
      const sizeClasses = {
        sm: "px-2 py-0.5 text-[9px] gap-1",
        md: "px-2.5 py-1 text-[10px] gap-1.5",
        lg: "px-3.5 py-1.5 text-xs gap-2",
      };
      return (
        <div
          id="status-indicator-badge-disputed"
          className={`inline-flex items-center font-black uppercase tracking-wider border rounded-full transition-all shadow-sm bg-rose-50 text-rose-700 border-rose-200 animate-pulse ${sizeClasses[size]} ${className}`}
        >
          <span className="flex h-1.5 w-1.5 relative shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-600"></span>
          </span>
          <span>Citizen Disputed</span>
        </div>
      );
    }

    if (status === "FORWARDED TO CPGRAMS PORTAL") {
      const sizeClasses = {
        sm: "px-2 py-0.5 text-[8px] gap-1",
        md: "px-2.5 py-1 text-[9px] gap-1.5",
        lg: "px-3.5 py-1.5 text-xs gap-2",
      };
      return (
        <div
          id="status-indicator-badge-cpgrams"
          className={`inline-flex items-center font-black uppercase tracking-wider border rounded-full transition-all shadow-sm bg-indigo-50 text-indigo-700 border-indigo-250 animate-pulse ${sizeClasses[size]} ${className}`}
        >
          <span className="flex h-1.5 w-1.5 relative shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-indigo-600"></span>
          </span>
          <span>CPGRAMS PORTAL</span>
        </div>
      );
    }

    const Icon = currentDetails.icon;
    const sizeClasses = {
      sm: "px-2 py-0.5 text-[9px] gap-1",
      md: "px-2.5 py-1 text-[10px] gap-1.5",
      lg: "px-3.5 py-1.5 text-xs gap-2",
    };
    
    return (
      <div
        id="status-indicator-badge"
        className={`inline-flex items-center font-bold uppercase tracking-wider border rounded-full transition-all shadow-sm ${currentDetails.badgeColor} ${sizeClasses[size]} ${className}`}
      >
        <Icon size={size === "sm" ? 10 : size === "md" ? 12 : 14} className="stroke-[2.5]" />
        <span>{currentDetails.label}</span>
      </div>
    );
  }

  // 2. Stepper / Progress Bar Layout
  if (layout === "stepper") {
    const currentIdx = STAGES.indexOf(currentStage);

    return (
      <div id="status-indicator-stepper" className={`w-full py-4 ${className}`}>
        {/* Connecting Line Progress Container */}
        <div className="relative flex justify-between items-center w-full">
          {/* Background tracks */}
          <div className="absolute top-[15px] left-0 right-0 h-1 bg-slate-100 rounded-full -z-10" />
          <div
            className="absolute top-[15px] left-0 h-1 bg-indigo-600 rounded-full transition-all duration-500 -z-10"
            style={{ width: `${(currentIdx / (STAGES.length - 1)) * 100}%` }}
          />

          {STAGES.map((stage, idx) => {
            const details = dynamicStageDetails[stage];
            const isCompleted = idx < currentIdx;
            const isActive = idx === currentIdx;
            const isFuture = idx > currentIdx;
            const StageIcon = details.icon;

            return (
              <div key={stage} className="flex flex-col items-center flex-1 relative">
                {/* Visual Circle Node */}
                <div
                  className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all duration-300 shadow-sm ${
                    isCompleted
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : isActive
                      ? `${details.color} ring-4 ${details.glowingColor.replace("bg-", "ring-")}/30 border-indigo-500 scale-110 animate-pulse`
                      : "bg-white text-slate-300 border-slate-200"
                  }`}
                >
                  {isCompleted ? (
                    <Check size={14} className="stroke-[3]" />
                  ) : (
                    <StageIcon size={14} className={`stroke-[2.5] ${isActive ? "" : "text-slate-400"}`} />
                  )}
                </div>

                {/* Text Labels under nodes */}
                <div className="mt-2 text-center px-1">
                  <span
                    className={`block text-[10px] font-bold tracking-tight leading-none ${
                      isActive
                        ? "text-slate-900 font-extrabold scale-105"
                        : isCompleted
                        ? "text-indigo-600"
                        : "text-slate-400"
                    }`}
                  >
                    {details.label}
                  </span>
                  <span className="hidden xs:block text-[8px] text-slate-400 mt-0.5 leading-none max-w-[64px] mx-auto truncate font-medium">
                    {details.description}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        
        {status === "Open - Citizen Disputed" && (
          <div className="mt-4 p-2.5 bg-rose-50 border border-rose-150 rounded-xl flex items-center gap-2 text-rose-700 text-[10px] font-bold text-left shadow-xs">
            <span className="flex h-2 w-2 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600"></span>
            </span>
            <span>🚨 Citizen Dispute Alert: 5+ citizens flagged this issue as still broken. Re-assigned to crew for urgent fix.</span>
          </div>
        )}

        {status === "FORWARDED TO CPGRAMS PORTAL" && (
          <div className="mt-4 p-2.5 bg-indigo-50 border border-indigo-150 rounded-xl flex items-center gap-2 text-indigo-700 text-[10px] font-bold text-left shadow-xs">
            <span className="flex h-2 w-2 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-600"></span>
            </span>
            <span>🏛️ CPGRAMS Portal Escalation: Forwarded to Central Government oversight due to unresolved local municipal delay (&gt;48h SLA).</span>
          </div>
        )}
      </div>
    );
  }

  // 3. Compact Vertical Timeline Layout
  return (
    <div id="status-indicator-timeline" className={`space-y-4 ${className}`}>
      {STAGES.map((stage, idx) => {
        const details = dynamicStageDetails[stage];
        const currentIdx = STAGES.indexOf(currentStage);
        const isCompleted = idx < currentIdx;
        const isActive = idx === currentIdx;
        const isLast = idx === STAGES.length - 1;
        const StageIcon = details.icon;

        return (
          <div key={stage} className="flex gap-3 group items-start">
            <div className="flex flex-col items-center flex-shrink-0">
              <div
                className={`w-7 h-7 rounded-full border flex items-center justify-center transition-all duration-300 shadow-sm ${
                  isCompleted
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : isActive
                    ? `${details.color} ring-4 ${details.glowingColor.replace("bg-", "ring-")}/20 border-indigo-400 animate-pulse`
                    : "bg-white text-slate-300 border-slate-200"
                }`}
              >
                {isCompleted ? (
                  <Check size={12} className="stroke-[3]" />
                ) : (
                  <StageIcon size={12} className="stroke-[2.5]" />
                )}
              </div>
              {!isLast && (
                <div
                  className={`w-0.5 h-6 my-1 transition-colors ${
                    isCompleted ? "bg-indigo-600" : "bg-slate-100"
                  }`}
                />
              )}
            </div>

            <div className="flex-1 pt-0.5">
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-xs font-bold ${
                    isActive ? "text-slate-900 font-extrabold" : isCompleted ? "text-indigo-600" : "text-slate-400"
                  }`}
                >
                  {status === "Open - Citizen Disputed" && isActive ? "Citizen Disputed" : details.label}
                </span>
                {isActive && (
                  <span className="flex h-1.5 w-1.5 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-600"></span>
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 leading-normal font-medium">
                {status === "Open - Citizen Disputed" && isActive 
                  ? "5+ unique citizens verified this is still broken" 
                  : details.description}
              </p>
            </div>
          </div>
        );
      })}
      {status === "Open - Citizen Disputed" && (
        <div className="mt-2 p-2.5 bg-rose-50 border border-rose-150 rounded-xl flex items-center gap-2 text-rose-700 text-[10px] font-bold text-left shadow-xs">
          <span className="flex h-2 w-2 relative shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600"></span>
          </span>
          <span>🚨 Citizen Dispute Alert: Resolution disputed by 5+ citizens. Assigned field crew has been notified.</span>
        </div>
      )}

      {status === "FORWARDED TO CPGRAMS PORTAL" && (
        <div className="mt-2 p-2.5 bg-indigo-50 border border-indigo-150 rounded-xl flex items-center gap-2 text-indigo-700 text-[10px] font-bold text-left shadow-xs">
          <span className="flex h-2 w-2 relative shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-600"></span>
          </span>
          <span>🏛️ CPGRAMS Portal Escalation: Resolution oversight transferred to Central Government. Ref tracking ID is active.</span>
        </div>
      )}
    </div>
  );
}
