import React from "react";
import { Report } from "../../types";
import { Clock, AlertTriangle, CheckCircle2, AlertCircle, Hourglass, Shield, Calendar } from "lucide-react";
import SlaCountdownBar from "./SlaCountdownBar";
import { useLocationStore } from "../../store/locationStore";
import { getJurisdictionInfo } from "../../utils/jurisdictionRouter";

interface SlaTrackerProps {
  report: Report;
}

export interface SLAInfo {
  hours: number;
  label: string;
  description: string;
}

// Map SLA hours based on Category, Severity, and High Priority Override
export const getSLAForReport = (report: Report): SLAInfo => {
  // 1. Immediate Safety Hazard or Critical Severity Overrides -> 12 Hours Emergency SLA
  if (report.isHighPriority || report.severity === "critical") {
    return {
      hours: 12,
      label: "12-Hour Emergency SLA",
      description: "Critical safety hazards require immediate escalation and stabilization within 12 hours.",
    };
  }

  // 2. High Severity Override -> 24 Hours Urgent SLA
  if (report.severity === "high") {
    return {
      hours: 24,
      label: "24-Hour Urgent SLA",
      description: "High-urgency complaints are scheduled for direct civic department turnaround within 24 hours.",
    };
  }

  // 3. Category-Specific SLAs for Medium & Low Urgency
  switch (report.category) {
    case "flooding":
      return {
        hours: 12,
        label: "12-Hour Flooding SLA",
        description: "Water logging and drainage blockades demand fast track clearing within 12 hours.",
      };
    case "sewage":
      return {
        hours: 24,
        label: "24-Hour Public Health SLA",
        description: "Sewage overflow poses immediate sanitation risks and has a standard 24-hour response limit.",
      };
    case "garbage":
      return {
        hours: 24,
        label: "24-Hour Cleanliness SLA",
        description: "Commercial garbage dump clearing and bin servicing is scheduled for daily collection cycles.",
      };
    case "pothole":
      return {
        hours: 48,
        label: "48-Hour Pothole SLA",
        description: "Standard road safety potholes must be barricaded and filled within 48 hours of verification.",
      };
    case "streetlight":
      return {
        hours: 72,
        label: "72-Hour Infrastructure SLA",
        description: "Streetlight bulb replacements and minor cable fixes must be closed within 72 hours.",
      };
    case "road_damage":
      return {
        hours: 96,
        label: "96-Hour Maintenance SLA",
        description: "Asphalt repairs and side curbing repairs have a standard 4-day civic service target.",
      };
    case "encroachment":
      return {
        hours: 120,
        label: "5-Day Civic Jurisdiction SLA",
        description: "Sidewalk clearances and unauthorized construction inspections require legal dispatch within 5 days.",
      };
    default:
      return report.severity === "low"
        ? {
            hours: 168,
            label: "7-Day Standard SLA",
            description: "Low urgency general complaints have a standard 7-day community service SLA.",
          }
        : {
            hours: 72,
            label: "72-Hour Standard SLA",
            description: "Medium urgency general complaints are targetted for resolution within 3 days.",
          };
  }
};

export const formatDuration = (hoursTotal: number): string => {
  if (hoursTotal < 1) {
    const minutes = Math.round(hoursTotal * 60);
    return `${minutes} ${minutes === 1 ? "Minute" : "Minutes"}`;
  }
  const days = Math.floor(hoursTotal / 24);
  const hours = Math.round(hoursTotal % 24);
  if (days === 0) {
    return `${hoursTotal.toFixed(1)} Hours`;
  }
  return `${days} ${days === 1 ? "Day" : "Days"} ${hours} ${hours === 1 ? "Hour" : "Hours"}`;
};

export default function SlaTracker({ report }: SlaTrackerProps) {
  const locState = useLocationStore();
  const activeCity = locState?.city || "Bengaluru";
  const coords = locState?.coordinates;
  const jur = getJurisdictionInfo(activeCity, coords);

  const sla = getSLAForReport(report);

  const createdAt = new Date(report.createdAt);
  const deadlineAt = new Date(createdAt.getTime() + sla.hours * 60 * 60 * 1000);
  
  // End point of measurement: either resolved/closed date, or current local time
  const isResolved = report.status === "resolved" || report.status === "closed";
  const resolvedTime = report.resolvedAt || report.updatedAt;
  const endComparisonDate = isResolved && resolvedTime ? new Date(resolvedTime) : new Date();

  const elapsedMs = Math.max(0, endComparisonDate.getTime() - createdAt.getTime());
  const elapsedHours = elapsedMs / (1000 * 60 * 60);
  const progressPercent = Math.min(100, (elapsedHours / sla.hours) * 100);
  const isBreached = elapsedHours > sla.hours;

  // Color mappings for UI highlights
  let progressColor = "bg-emerald-500";
  let textColor = "text-emerald-700";
  let ringColor = "ring-emerald-500/20";
  let statusBadgeBg = "bg-emerald-50 text-emerald-800 border-emerald-200";
  let statusLabel = "On Track";
  let statusIcon = <CheckCircle2 className="w-4 h-4 text-emerald-600 stroke-[2.5]" />;

  if (isResolved) {
    if (isBreached) {
      progressColor = "bg-amber-500";
      textColor = "text-amber-700";
      ringColor = "ring-amber-500/20";
      statusBadgeBg = "bg-amber-50 text-amber-800 border-amber-200";
      statusLabel = "Resolved (SLA Exceeded)";
      statusIcon = <AlertTriangle className="w-4 h-4 text-amber-600 stroke-[2.5]" />;
    } else {
      progressColor = "bg-emerald-500";
      textColor = "text-emerald-700";
      ringColor = "ring-emerald-500/20";
      statusBadgeBg = "bg-emerald-50 text-emerald-800 border-emerald-200";
      statusLabel = "Resolved In SLA";
      statusIcon = <CheckCircle2 className="w-4 h-4 text-emerald-600 stroke-[2.5]" />;
    }
  } else {
    if (report.status === "FORWARDED TO CPGRAMS PORTAL") {
      progressColor = "bg-indigo-700 animate-pulse";
      textColor = "text-indigo-900";
      ringColor = "ring-indigo-700/25";
      statusBadgeBg = "bg-indigo-50 text-indigo-900 border-indigo-200 animate-pulse font-extrabold";
      statusLabel = "FORWARDED TO CPGRAMS PORTAL";
      statusIcon = <Shield className="w-4 h-4 text-indigo-700 stroke-[2.5]" />;
    } else if (report.isEscalated) {
      progressColor = "bg-red-600 animate-pulse";
      textColor = "text-red-700";
      ringColor = "ring-red-500/20";
      statusBadgeBg = "bg-red-50 text-red-700 border-red-300 animate-pulse";
      statusLabel = `Escalated to ${jur.officialDesignation}`;
      statusIcon = <AlertCircle className="w-4 h-4 text-red-600 stroke-[2.5]" />;
    } else if (isBreached) {
      progressColor = "bg-rose-500 animate-pulse";
      textColor = "text-rose-700";
      ringColor = "ring-rose-500/20";
      statusBadgeBg = "bg-rose-50 text-rose-800 border-rose-200 animate-pulse";
      statusLabel = "SLA Breached";
      statusIcon = <AlertCircle className="w-4 h-4 text-rose-600 stroke-[2.5]" />;
    } else if (progressPercent >= 75) {
      progressColor = "bg-amber-500";
      textColor = "text-amber-700";
      ringColor = "ring-amber-500/20";
      statusBadgeBg = "bg-amber-50 text-amber-800 border-amber-200";
      statusLabel = "Nearing Breach Warning";
      statusIcon = <AlertTriangle className="w-4 h-4 text-amber-600 stroke-[2.5]" />;
    }
  }

  const formattedDeadline = deadlineAt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const formattedReported = createdAt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4" id="sla-tracker-panel">
      {/* SLA Section Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-2xl border border-indigo-100/40">
            <Hourglass size={15} className="stroke-[2.5] animate-spin-slow" />
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <span>Resolution SLA Tracker</span>
              <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 text-[8px] font-black rounded uppercase tracking-wider scale-95 border border-indigo-100/30">
                Civic SLA
              </span>
            </h4>
            <p className="text-[10px] text-slate-500 font-semibold leading-none">
              Right to Service (RTS) Agreement Progress
            </p>
          </div>
        </div>
        <div className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border flex items-center gap-1.5 ${statusBadgeBg}`}>
          {statusIcon}
          <span>{statusLabel}</span>
        </div>
      </div>

      {/* Live, animated visual countdown timer bar */}
      <SlaCountdownBar report={report} showDetails={true} />

      {/* Progress Indicator Track */}
      <div className="space-y-2">
        <div className="flex justify-between items-baseline text-[10px] font-black uppercase tracking-wider text-slate-400">
          <span>Elapsed Time: {formatDuration(elapsedHours)}</span>
          <span>SLA: {sla.hours} Hours</span>
        </div>

        <div className="relative w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200/50">
          {/* Progress bar fill */}
          <div
            className={`h-full rounded-full transition-all duration-500 ${progressColor}`}
            style={{ width: `${progressPercent}%` }}
          />
          {/* Over-elapsed warning indicator if breached */}
          {isBreached && (
            <div className="absolute right-0 top-0 bottom-0 w-2 bg-rose-600 animate-ping" />
          )}
        </div>

        <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
            Reported
          </span>
          <span className={`${textColor} font-black`}>
            {progressPercent.toFixed(0)}% Target Met
          </span>
          <span className="flex items-center gap-1">
            <span className={`w-1.5 h-1.5 rounded-full ${isBreached ? "bg-rose-500" : "bg-emerald-500"}`} />
            SLA Limit
          </span>
        </div>
      </div>

      {/* Detailed SLA Breakdown Grid */}
      <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-100 rounded-2xl p-3.5 text-xs">
        <div className="space-y-1">
          <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
            Report Registered
          </span>
          <div className="font-bold text-slate-800 truncate" title={formattedReported}>
            {formattedReported}
          </div>
          <span className="text-[10px] text-slate-500 leading-none block">
            Official Ward Timestamp
          </span>
        </div>

        <div className="space-y-1 border-l border-slate-200 pl-3.5">
          <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">
            Resolution SLA Deadline
          </span>
          <div className={`font-bold truncate ${isBreached && !isResolved ? "text-rose-600" : "text-slate-800"}`} title={formattedDeadline}>
            {formattedDeadline}
          </div>
          <span className="text-[10px] text-slate-500 leading-none block">
            {isBreached ? "SLA Limit Exceeded" : "Target Compliance Limit"}
          </span>
        </div>
      </div>

      {/* Time-Remaining Box or Success Confirmation */}
      <div className={`p-3.5 rounded-2xl border flex items-start gap-2.5 ${
        isResolved
          ? isBreached
            ? "bg-amber-50/50 border-amber-100 text-amber-800"
            : "bg-emerald-50/50 border-emerald-100 text-emerald-800"
          : isBreached
          ? "bg-rose-50 border-rose-100 text-rose-800"
          : "bg-slate-50 border-slate-200 text-slate-700"
      }`}>
        <span className="text-base mt-0.5 select-none">
          {isResolved ? (isBreached ? "⚠️" : "🎉") : isBreached ? "🚨" : "⏱️"}
        </span>
        <div className="space-y-0.5">
          <h5 className="text-[11px] font-black uppercase tracking-wider">
            {isResolved
              ? isBreached
                ? `Resolved, but exceeded SLA by ${formatDuration(elapsedHours - sla.hours)}`
                : "Resolved on-time within legal SLA compliance!"
              : isBreached
              ? `SLA Breach: Overdue by ${formatDuration(elapsedHours - sla.hours)}`
              : `${formatDuration(sla.hours - elapsedHours)} remaining before SLA breach`}
          </h5>
          <p className="text-[10px] opacity-90 font-medium leading-relaxed">
            {isResolved
              ? isBreached
                ? "This ticket required additional engineering work causing a delay. We are analyzing the ward performance to improve turnaround times."
                : `This ticket was successfully verified and closed within the target ${sla.hours}-hour window.`
              : isBreached
              ? "This complaint has exceeded standard Right to Service timelines. It has been automatically escalated to senior department engineers."
              : `Currently compliant with local civic Right to Service targets. Expected turnaround is before ${formattedDeadline}.`}
          </p>
        </div>
      </div>

      {/* CPGRAMS Government Tracking Seal Badge */}
      {report.status === "FORWARDED TO CPGRAMS PORTAL" && (
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-850 text-white border border-indigo-700 rounded-3xl p-5 shadow-md flex items-center gap-4 relative overflow-hidden" id="cpgrams-tracking-seal">
          <div className="absolute right-0 bottom-0 opacity-15 select-none pointer-events-none transform translate-x-3 translate-y-3">
            <Shield size={140} className="stroke-[1.5]" />
          </div>
          <div className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0 text-2xl shadow-inner">
            🏛️
          </div>
          <div className="space-y-1.5 min-w-0 flex-1 text-left">
            <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-indigo-200">
              🇮🇳 CENTRAL GOVT AUDIT SEAL
            </span>
            <h4 className="text-xs font-black tracking-tight leading-snug">
              CPGRAMS Centralized Grievance Redressal
            </h4>
            <div className="flex items-center gap-1.5 mt-1 bg-white/15 px-3 py-1.5 rounded-xl border border-white/10 w-fit">
              <span className="font-mono text-xs font-black tracking-widest text-white select-all">
                CPGRAMS-GOI-2026-{report.id.slice(-5).toUpperCase()}
              </span>
            </div>
            <p className="text-[10px] text-indigo-100 font-medium leading-relaxed mt-1">
              Escalated directly to the Central Public Grievance Redress and Monitoring System (CPGRAMS) under government accountability mandate due to local SLA breach.
            </p>
          </div>
        </div>
      )}

      {/* Legal & SLA Guidelines Detail Panel */}
      <div className="bg-indigo-50/30 border border-indigo-100/30 rounded-2xl p-4 flex items-start gap-3">
        <Shield size={16} className="text-indigo-500 mt-0.5 flex-shrink-0 stroke-[2.5]" />
        <div className="space-y-1">
          <h5 className="text-[10px] font-black text-indigo-900 uppercase tracking-wider">
            {sla.label} Policy
          </h5>
          <p className="text-[10px] text-indigo-700/90 leading-relaxed font-semibold">
            {sla.description}
          </p>
        </div>
      </div>
    </div>
  );
}
