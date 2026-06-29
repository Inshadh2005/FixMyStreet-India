import React, { useState, useEffect } from "react";
import { Report } from "../../types";
import { getSLAForReport } from "./SlaTracker";
import { motion } from "motion/react";
import { Clock, ShieldAlert, AlertTriangle, CheckCircle, Zap } from "lucide-react";
import { useLocationStore } from "../../store/locationStore";
import { getJurisdictionInfo } from "../../utils/jurisdictionRouter";

interface SlaCountdownBarProps {
  report: Report;
  showDetails?: boolean;
}

export default function SlaCountdownBar({ report, showDetails = false }: SlaCountdownBarProps) {
  const locState = useLocationStore();
  const activeCity = locState?.city || "Bengaluru";
  const coords = locState?.coordinates;
  const jur = getJurisdictionInfo(activeCity, coords);

  const [timeLeft, setTimeLeft] = useState<{
    hours: number;
    minutes: number;
    seconds: number;
    totalHoursLeft: number;
    percentLeft: number;
    isOverdue: boolean;
  }>({
    hours: 0,
    minutes: 0,
    seconds: 0,
    totalHoursLeft: 0,
    percentLeft: 100,
    isOverdue: false,
  });

  const sla = getSLAForReport(report);
  const isResolved = report.status === "resolved" || report.status === "closed";

  useEffect(() => {
    if (isResolved) return;

    const calculateTime = () => {
      const createdAt = new Date(report.createdAt).getTime();
      const slaMs = sla.hours * 60 * 60 * 1000;
      const deadlineAt = createdAt + slaMs;
      const now = Date.now();
      
      const diffMs = deadlineAt - now;

      if (diffMs <= 0 || report.severity === "CRITICAL_OVERDUE" || report.isEscalated) {
        setTimeLeft({
          hours: 0,
          minutes: 0,
          seconds: 0,
          totalHoursLeft: 0,
          percentLeft: 0,
          isOverdue: true,
        });
        return;
      }

      const totalHoursLeft = diffMs / (1000 * 60 * 60);
      const percentLeft = Math.max(0, Math.min(100, (totalHoursLeft / sla.hours) * 100));

      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

      setTimeLeft({
        hours,
        minutes,
        seconds,
        totalHoursLeft,
        percentLeft,
        isOverdue: false,
      });
    };

    calculateTime();
    const interval = setInterval(calculateTime, 1000);
    return () => clearInterval(interval);
  }, [report.createdAt, sla.hours, report.severity, report.isEscalated, isResolved]);

  if (isResolved) {
    return (
      <div className="flex items-center gap-2 bg-emerald-50 text-emerald-800 border border-emerald-100 p-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider font-mono">
        <CheckCircle size={12} className="text-emerald-600 stroke-[3]" />
        <span>SLA COMPLIED & RESOLVED</span>
      </div>
    );
  }

  // Determine status color/themes
  let trackColor = "bg-slate-100 border-slate-200/50";
  let barGradient = "bg-gradient-to-r from-emerald-500 to-teal-500";
  let textColor = "text-slate-700";
  let bgTheme = "bg-slate-50/50 border-slate-100";
  let icon = <Clock size={12} className="text-slate-500 stroke-[2.5]" />;

  if (timeLeft.isOverdue) {
    barGradient = "bg-gradient-to-r from-red-600 to-rose-600";
    textColor = "text-rose-700";
    bgTheme = "bg-rose-50 border-rose-100";
    icon = <ShieldAlert size={12} className="text-red-500 stroke-[2.5] animate-bounce" />;
  } else if (timeLeft.percentLeft < 25) {
    barGradient = "bg-gradient-to-r from-amber-500 to-rose-500 animate-pulse";
    textColor = "text-amber-800";
    bgTheme = "bg-amber-50/50 border-amber-200";
    icon = <AlertTriangle size={12} className="text-amber-600 stroke-[2.5] animate-pulse" />;
  } else if (timeLeft.percentLeft < 50) {
    barGradient = "bg-gradient-to-r from-yellow-400 to-amber-500";
    textColor = "text-amber-700";
    bgTheme = "bg-amber-50/30 border-amber-100";
  }

  const formatWithZero = (num: number) => String(num).padStart(2, "0");

  return (
    <div className={`p-3.5 rounded-2xl border ${bgTheme} space-y-2.5 transition-all shadow-2xs text-left`} id={`sla-countdown-${report.id}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="text-[10px] font-black tracking-widest uppercase truncate text-slate-500">
            {timeLeft.isOverdue ? "SLA BREACH ESCALATION" : "ESC. TIMER COMS"}
          </span>
        </div>

        {/* Live Timer Countdown HUD */}
        {!timeLeft.isOverdue ? (
          <div className="flex items-center gap-1 font-mono text-[10.5px] font-black tracking-wider text-slate-800 bg-white px-2 py-0.5 rounded-lg border border-slate-200 shadow-2xs">
            <span className="text-rose-600">{formatWithZero(timeLeft.hours)}</span>
            <span className="opacity-40 animate-pulse">:</span>
            <span className="text-amber-600">{formatWithZero(timeLeft.minutes)}</span>
            <span className="opacity-40 animate-pulse">:</span>
            <span className="text-indigo-600">{formatWithZero(timeLeft.seconds)}</span>
            <span className="text-[8px] font-sans font-black tracking-normal text-slate-400 uppercase ml-1">L/R</span>
          </div>
        ) : (
          <span className="px-2 py-0.5 bg-red-600 text-white text-[9px] font-black tracking-widest rounded-lg animate-pulse uppercase border border-red-500">
            OVERDUE
          </span>
        )}
      </div>

      {/* Shrinking Animated SLA Bar */}
      <div className="space-y-1.5">
        <div className={`relative w-full h-2.5 rounded-full overflow-hidden border ${trackColor}`}>
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${timeLeft.percentLeft}%` }}
            transition={{ type: "spring", stiffness: 40, damping: 15 }}
            className={`h-full rounded-full ${barGradient}`}
          />
        </div>

        <div className="flex justify-between items-center text-[9px] font-bold text-slate-400">
          <span>Active SLA: {sla.hours} hrs</span>
          <span className={`${textColor} font-black font-mono`}>
            {timeLeft.isOverdue ? "0% SLA Left" : `${timeLeft.percentLeft.toFixed(1)}% compliant`}
          </span>
        </div>
      </div>

      {/* Descriptive warning block */}
      <div className="text-[10px] leading-relaxed font-semibold">
        {timeLeft.isOverdue ? (
          <p className="text-red-700 font-extrabold flex items-center gap-1">
            <Zap size={11} className="stroke-[2.5]" />
            <span>Escalation Triggered: Route dispatched directly to {jur.officialDesignation}.</span>
          </p>
        ) : (
          <p className="text-slate-600">
            Automatic escalation to the <span className="font-extrabold text-slate-800">{jur.officialDesignation}</span> will happen in <span className="text-rose-600 font-black">{timeLeft.hours} hours and {timeLeft.minutes} minutes</span> if unresolved.
          </p>
        )}
      </div>

      {showDetails && (
        <div className="pt-2 border-t border-slate-200/60 grid grid-cols-2 gap-2 text-[9px] text-slate-400 font-bold uppercase tracking-wider">
          <div>
            <span className="block text-slate-500">Escalation Authority:</span>
            <span className="text-slate-800 font-black">{jur.officialDesignation}</span>
          </div>
          <div className="border-l border-slate-200/80 pl-2">
            <span className="block text-slate-500">Compliance Limit:</span>
            <span className="text-slate-800 font-black">{new Date(new Date(report.createdAt).getTime() + sla.hours * 60 * 60 * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>
      )}
    </div>
  );
}
