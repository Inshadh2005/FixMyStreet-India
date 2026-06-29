import { useState, useEffect } from "react";
import { Report, ReportStatus, IssueCategory } from "../../types";
import { CITIES_CONFIG } from "../../utils/geo";
import { getWorkOrderInfo } from "../../utils/workOrder";
import { updateReportOfficerAction } from "../../api";
import {
  MapPin,
  Clock,
  User,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Users,
  FileText,
  Upload,
  Check,
  ChevronDown,
  ChevronUp,
  RotateCw,
  Shield,
  Activity,
  Plus,
  Compass,
  ArrowUpRight
} from "lucide-react";
import toast from "react-hot-toast";
import CrewDirectionsPanel from "./CrewDirectionsPanel";
import { getJurisdictionInfo } from "../../utils/jurisdictionRouter";

interface MunicipalOfficerDashboardProps {
  city: string;
  reports: Report[];
  onRefreshReports: () => Promise<void>;
}

const FIELD_CREWS = [
  "South Zone Repair Crew A",
  "L&T Sewage Task Force",
  "BESCOM Emergency Team",
  "Ward Road Maintenance Team",
  "Public Health Sanitation Crew",
  "Stormwater Drain Management Team",
  "Streetlight Electrical Response Unit",
  "Rapid Action Garbage Dispersal Group"
];

const SLA_OPTIONS = [
  { value: "Within 6 Hours (Urgent)", label: "6 Hours (Critical)" },
  { value: "Within 12 Hours", label: "12 Hours (High Priority)" },
  { value: "Within 24 Hours", label: "24 Hours (Next-day)" },
  { value: "Within 48 Hours", label: "48 Hours (Standard)" },
  { value: "Within 3 Days", label: "3 Days" },
  { value: "Within 5 Days", label: "5 Days" },
  { value: "Within 7 Days", label: "7 Days (Standard Cycle)" }
];

export default function MunicipalOfficerDashboard({
  city,
  reports,
  onRefreshReports
}: MunicipalOfficerDashboardProps) {
  const cityInfo = CITIES_CONFIG[city] || CITIES_CONFIG["Bengaluru"];
  const wards = cityInfo.wards || [];
  
  const [selectedWard, setSelectedWard] = useState<string>(wards[0] || "");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Form states for the expanded ticket
  const [formStatus, setFormStatus] = useState<ReportStatus>("open");
  const [formCrew, setFormCrew] = useState<string>("");
  const [formSla, setFormSla] = useState<string>("");
  const [formRemarks, setFormRemarks] = useState<string>("");
  const [formProofBase64, setFormProofBase64] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedRouteReport, setSelectedRouteReport] = useState<Report | null>(null);
  const [overrideToken, setOverrideToken] = useState<string>("");
  const [secondaryOfficerId, setSecondaryOfficerId] = useState<string>("");

  // Sync selected ward when city changes
  useEffect(() => {
    if (wards.length > 0) {
      setSelectedWard(wards[0]);
    }
  }, [city]);

  // Reset form states when changing the active/expanded report
  useEffect(() => {
    if (expandedReportId) {
      const activeReport = reports.find((r) => r.id === expandedReportId);
      if (activeReport) {
        setFormStatus(activeReport.status);
        setFormCrew(activeReport.assignedCrew || "");
        setFormSla(activeReport.slaTimeline || "");
        setFormRemarks(activeReport.remarks || "");
        setFormProofBase64(activeReport.resolvedImage || "");
        setOverrideToken("");
        setSecondaryOfficerId("");
      }
    } else {
      setFormStatus("open");
      setFormCrew("");
      setFormSla("");
      setFormRemarks("");
      setFormProofBase64("");
      setOverrideToken("");
      setSecondaryOfficerId("");
    }
  }, [expandedReportId, reports]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefreshReports();
      toast.success("Officer dashboard live sync complete! 📡");
    } catch (err) {
      toast.error("Failed to fetch fresh municipal feeds");
    } finally {
      setIsRefreshing(false);
    }
  };

  // Filter reports by selected ward
  const wardReports = reports.filter((r) => {
    if (!selectedWard) return true;
    return r.location.ward === selectedWard;
  });

  // Further filter reports by status
  const filteredReports = wardReports.filter((r) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "open") return r.status === "open" || r.status === "Open - Citizen Disputed";
    if (statusFilter === "in_progress") return r.status === "in_progress" || r.status === "acknowledged";
    if (statusFilter === "resolved") return r.status === "resolved";
    return true;
  });

  // Calculate stats for the selected ward
  const totalInWard = wardReports.length;
  const openInWard = wardReports.filter((r) => r.status === "open" || r.status === "Open - Citizen Disputed").length;
  const inProgressInWard = wardReports.filter((r) => r.status === "in_progress" || r.status === "acknowledged").length;
  const resolvedInWard = wardReports.filter((r) => r.status === "resolved").length;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormProofBase64(reader.result as string);
        toast.success("Resolution proof uploaded successfully! 📸");
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitActions = async (reportId: string) => {
    setIsSubmitting(true);
    try {
      await updateReportOfficerAction(reportId, {
        assignedCrew: formCrew,
        slaTimeline: formSla,
        remarks: formRemarks,
        status: formStatus,
        resolvedImage: formProofBase64 || undefined,
        overrideToken: overrideToken || undefined,
        secondaryOfficerId: secondaryOfficerId || undefined,
        secondaryOfficerVerified: secondaryOfficerId ? true : undefined
      });
      toast.success("✅ Work order updated & citizen notified instantly!");
      setExpandedReportId(null);
      await onRefreshReports();
    } catch (err: any) {
      toast.error(err.message || "Failed to commit officer directives");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getCategoryColor = (cat: IssueCategory) => {
    switch (cat) {
      case "pothole": return "bg-amber-50 text-amber-700 border-amber-100";
      case "garbage": return "bg-emerald-50 text-emerald-700 border-emerald-100";
      case "sewage": return "bg-indigo-50 text-indigo-700 border-indigo-100";
      case "streetlight": return "bg-blue-50 text-blue-700 border-blue-100";
      case "flooding": return "bg-cyan-50 text-cyan-700 border-cyan-100";
      case "road_damage": return "bg-rose-50 text-rose-700 border-rose-100";
      default: return "bg-slate-50 text-slate-700 border-slate-100";
    }
  };

  const getStatusBadge = (status: ReportStatus, reportId?: string, category?: string, ward?: string) => {
    switch (status) {
      case "Open - Citizen Disputed":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 text-rose-700 text-[10px] font-black uppercase tracking-wider rounded-lg border border-rose-100 animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping"></span>
            Citizen Disputed
          </span>
        );
      case "open":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-50 text-red-700 text-[10px] font-black uppercase tracking-wider rounded-lg border border-red-100">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
            Awaiting Action
          </span>
        );
      case "acknowledged":
      case "in_progress":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-700 text-[10px] font-black uppercase tracking-wider rounded-lg border border-amber-100">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
            Field Work Active
          </span>
        );
      case "FORWARDED TO CPGRAMS PORTAL":
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 text-indigo-700 text-[10px] font-black uppercase tracking-wider rounded-lg border border-indigo-250 animate-pulse">
              <Shield className="w-3.5 h-3.5 text-indigo-600 stroke-[2.5]" />
              CPGRAMS PORTAL
            </span>
            {reportId && (
              <div 
                className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-indigo-50 border border-indigo-250/50 rounded-md text-[8.5px] font-mono font-bold text-indigo-800 shadow-3xs select-none max-w-[200px] truncate"
                title={`Official CPGRAMS centralized reference key: CPGRAMS-GOI-2026-${reportId.slice(-5).toUpperCase()}`}
              >
                <span className="text-indigo-600 font-extrabold shrink-0">🏛️ CPGRAMS-GOI-2026-{reportId.slice(-5).toUpperCase()}</span>
              </div>
            )}
          </div>
        );
      case "resolved":
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider rounded-lg border border-emerald-100">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              RESOLVED
            </span>
            {reportId && category && (() => {
              const { refTag, team } = getWorkOrderInfo(reportId, category, ward);
              return (
                <div 
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 border border-emerald-200/60 rounded-md text-[8px] font-mono font-bold text-emerald-800 shadow-3xs select-none max-w-[140px] truncate"
                  title={`Official Government Work Order Receipt: ${refTag} | Completed by ${team}`}
                >
                  <span className="text-emerald-600 font-extrabold shrink-0">🎫 {refTag}</span>
                  <span className="text-emerald-300">|</span>
                  <span className="truncate" title={team}>{team}</span>
                </div>
              );
            })()}
          </div>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 text-slate-700 text-[10px] font-black uppercase tracking-wider rounded-lg border border-slate-100">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-4 animate-fade-in" id="officer-dashboard-main">
      {/* Premium Header Widget */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-bl-[100px] -mr-8 -mt-8 pointer-events-none"></div>
        
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600/30 p-2.5 rounded-2xl border border-indigo-500/20">
              <Shield size={20} className="text-indigo-400 stroke-[2.5]" />
            </div>
            <div>
              <span className="text-[9px] font-black uppercase tracking-wider text-indigo-400">Control Center</span>
              <h2 className="text-base font-black tracking-tight mt-0.5">Municipal Officer Console</h2>
            </div>
          </div>
          
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className={`p-2 bg-white/10 hover:bg-white/20 active:scale-95 disabled:opacity-50 text-white rounded-xl border border-white/5 transition-all flex items-center justify-center cursor-pointer`}
            id="officer-refresh-btn"
            title="Refresh dashboard data"
          >
            <RotateCw size={14} className={`stroke-[2.5] ${isRefreshing ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Ward Selection Row inside Slate Box */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex flex-col gap-2 relative z-10">
          <label className="text-[10px] text-slate-400 font-extrabold tracking-wider uppercase">Active Inspecting Sector</label>
          <div className="relative">
            <MapPin size={14} className="absolute left-3.5 top-3.5 text-indigo-400 stroke-[2.5]" />
            <select
              value={selectedWard}
              onChange={(e) => {
                setSelectedWard(e.target.value);
                setExpandedReportId(null);
              }}
              className="w-full bg-slate-800 text-white border border-slate-700/60 focus:outline-none focus:border-indigo-500 rounded-xl py-3 pl-10 pr-10 text-xs font-bold appearance-none cursor-pointer"
              id="officer-ward-selector"
            >
              {wards.map((ward) => (
                <option key={ward} value={ward}>
                  {ward}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-3.5 top-3.5 text-slate-400 pointer-events-none stroke-[2.5]" />
          </div>
        </div>
      </div>

      {/* Bento Grid Ward Metric Overview */}
      <div className="grid grid-cols-3 gap-2.5" id="officer-stats-grid">
        <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-col justify-between shadow-xs">
          <div className="flex items-center justify-between text-slate-400">
            <Activity size={12} className="stroke-[2.5]" />
            <span className="text-[8px] font-black tracking-wider uppercase">Total</span>
          </div>
          <div className="mt-2">
            <span className="text-lg font-black text-slate-950 font-mono leading-none">{totalInWard}</span>
            <p className="text-[9px] text-slate-500 font-bold uppercase mt-1 leading-none">Complaints</p>
          </div>
        </div>

        <div className="bg-red-50/50 border border-red-100 rounded-2xl p-3 flex flex-col justify-between shadow-xs">
          <div className="flex items-center justify-between text-red-500">
            <AlertTriangle size={12} className="stroke-[2.5]" />
            <span className="text-[8px] font-black tracking-wider uppercase text-red-600">Open</span>
          </div>
          <div className="mt-2">
            <span className="text-lg font-black text-red-700 font-mono leading-none">{openInWard}</span>
            <p className="text-[9px] text-red-600 font-bold uppercase mt-1 leading-none">Unassigned</p>
          </div>
        </div>

        <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-3 flex flex-col justify-between shadow-xs">
          <div className="flex items-center justify-between text-emerald-500">
            <CheckCircle2 size={12} className="stroke-[2.5]" />
            <span className="text-[8px] font-black tracking-wider uppercase text-emerald-600">Fixed</span>
          </div>
          <div className="mt-2">
            <span className="text-lg font-black text-emerald-700 font-mono leading-none">{resolvedInWard}</span>
            <p className="text-[9px] text-emerald-600 font-bold uppercase mt-1 leading-none">Resolved</p>
          </div>
        </div>
      </div>

      {/* Community Dispute Warning Logs */}
      {wardReports.some((r) => r.status === "Open - Citizen Disputed") && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-3 shadow-xs text-left" id="disputed-warning-log-container">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertTriangle size={16} className="stroke-[2.5] animate-bounce" />
            <h3 className="text-xs font-black uppercase tracking-wider">
              🚨 COMMUNITY DISPUTE WARNING ALERT (5/5 CITIZEN FLAGS REACHED)
            </h3>
          </div>
          <p className="text-[10px] text-rose-600 leading-normal font-semibold">
            The following complaints have been verified as STILL BROKEN / INCOMPLETE by at least 5 unique citizen flags. Re-assigned to assigned crew with urgent warning.
          </p>

          <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
            {wardReports
              .filter((r) => r.status === "Open - Citizen Disputed")
              .map((r) => (
                <div key={r.id} className="bg-white p-3 rounded-xl border border-rose-100 flex items-center justify-between gap-3 shadow-2xs hover:border-rose-300 transition-all">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black text-rose-700 font-mono">#{r.id.slice(-6).toUpperCase()}</span>
                      <span className="text-[9px] font-black tracking-wider uppercase bg-rose-100 text-rose-800 px-1.5 py-0.5 rounded">
                        DISPUTED BY CITIZENS
                      </span>
                    </div>
                    <p className="text-[11px] font-extrabold text-slate-800 truncate mt-1">{r.title}</p>
                    <p className="text-[9.5px] text-slate-500 font-semibold truncate">{r.location.address}</p>
                    <p className="text-[9px] text-rose-600 font-extrabold mt-1">
                      ⚠️ Field Crew: {r.assignedCrew || "Not Assigned"}
                    </p>
                  </div>
                  <button
                    onClick={() => setExpandedReportId(r.id)}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[9.5px] font-black uppercase tracking-wider rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    Investigate
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Filter Tabs Row */}
      <div className="flex bg-slate-100 p-1 rounded-xl" id="officer-status-filter-tabs">
        <button
          onClick={() => { setStatusFilter("all"); setExpandedReportId(null); }}
          className={`flex-1 py-2 text-center text-[10px] font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
            statusFilter === "all" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-800"
          }`}
        >
          All ({totalInWard})
        </button>
        <button
          onClick={() => { setStatusFilter("open"); setExpandedReportId(null); }}
          className={`flex-1 py-2 text-center text-[10px] font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
            statusFilter === "open" ? "bg-white text-red-600 shadow-xs" : "text-slate-600 hover:text-red-500"
          }`}
        >
          Unassigned ({openInWard})
        </button>
        <button
          onClick={() => { setStatusFilter("in_progress"); setExpandedReportId(null); }}
          className={`flex-1 py-2 text-center text-[10px] font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
            statusFilter === "in_progress" ? "bg-white text-amber-600 shadow-xs" : "text-slate-600 hover:text-amber-500"
          }`}
        >
          Active ({inProgressInWard})
        </button>
        <button
          onClick={() => { setStatusFilter("resolved"); setExpandedReportId(null); }}
          className={`flex-1 py-2 text-center text-[10px] font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
            statusFilter === "resolved" ? "bg-white text-emerald-600 shadow-xs" : "text-slate-600 hover:text-emerald-500"
          }`}
        >
          Resolved ({resolvedInWard})
        </button>
      </div>

      {/* Ticket Stack List */}
      <div className="space-y-3" id="officer-ticket-stack">
        {filteredReports.length > 0 ? (
          filteredReports.map((report) => {
            const isExpanded = expandedReportId === report.id;
            return (
              <div
                key={report.id}
                className={`bg-white border rounded-2xl overflow-hidden transition-all duration-300 ${
                  isExpanded ? "border-indigo-400 shadow-md ring-1 ring-indigo-50" : "border-slate-200 hover:border-slate-300 shadow-xs"
                }`}
              >
                {/* Card Header clickable area to toggle expansion */}
                <div
                  onClick={() => setExpandedReportId(isExpanded ? null : report.id)}
                  className="p-4 cursor-pointer flex gap-3.5 items-start active:bg-slate-50/50 transition-all select-none"
                >
                  {/* Photo Thumbnail */}
                  {report.images?.[0]?.url ? (
                    <img
                      src={report.images[0].url}
                      alt={report.title}
                      className="w-12 h-12 object-cover rounded-xl border border-slate-100 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 border border-slate-100 shrink-0">
                      📋
                    </div>
                  )}

                  {/* High level details */}
                  <div className="flex-1 min-w-0 pr-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-md text-[8.5px] font-extrabold border uppercase tracking-wider ${getCategoryColor(report.category)}`}>
                        {report.category.replace("_", " ")}
                      </span>
                      {getStatusBadge(report.status, report.id, report.category, report.location?.ward)}
                    </div>

                    <h4 className="text-[12px] font-extrabold text-slate-900 mt-1.5 leading-snug truncate">
                      {report.title}
                    </h4>
                    
                    <p className="text-[10px] text-slate-400 font-semibold flex items-center gap-1 mt-1">
                      <MapPin size={10} className="stroke-[2.5]" />
                      <span className="truncate">{report.location.address}</span>
                    </p>
                  </div>

                  <button
                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 mt-1"
                    title={isExpanded ? "Collapse actions" : "Manage actions"}
                  >
                    {isExpanded ? <ChevronUp size={14} className="stroke-[2.5]" /> : <ChevronDown size={14} className="stroke-[2.5]" />}
                  </button>
                </div>

                {/* Inline current parameters bar if collapsed but has values */}
                {!isExpanded && (report.assignedCrew || report.slaTimeline) && (
                  <div className="px-4 py-2 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-[9px] text-slate-500 font-bold uppercase tracking-wider">
                    {report.assignedCrew ? (
                      <span className="flex items-center gap-1">
                        🛠️ Crew: <span className="text-slate-800">{report.assignedCrew}</span>
                      </span>
                    ) : (
                      <span>Unassigned</span>
                    )}
                    {report.slaTimeline && (
                      <span className="flex items-center gap-1">
                        ⏳ SLA: <span className="text-indigo-600">{report.slaTimeline}</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Expandable Management Form Panel */}
                {isExpanded && (
                  <div className="px-4 pb-5 pt-1 border-t border-slate-100 bg-slate-50/50 space-y-4 animate-slide-down">
                    
                    {/* CPGRAMS Official Seal Badge if forwarded */}
                    {report.status === "FORWARDED TO CPGRAMS PORTAL" && (
                      <div className="bg-gradient-to-br from-indigo-600 to-indigo-850 text-white border border-indigo-700 rounded-2xl p-4 shadow-sm flex items-center gap-3.5 relative overflow-hidden" id={`cpgrams-expanded-seal-${report.id}`}>
                        <div className="absolute right-0 bottom-0 opacity-15 select-none pointer-events-none transform translate-x-3 translate-y-3">
                          <Shield size={100} className="stroke-[1.5]" />
                        </div>
                        <div className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0 text-base shadow-inner">
                          🏛️
                        </div>
                        <div className="space-y-1 min-w-0 flex-1 text-left">
                          <span className="inline-flex items-center gap-1.5 text-[8.5px] font-black uppercase tracking-widest text-indigo-200 animate-pulse">
                            🇮🇳 GOVT OF INDIA CENTRAL AUDIT SEAL
                          </span>
                          <h4 className="text-[11px] font-black tracking-tight leading-snug">
                            CPGRAMS Portal Central Redressal Pipeline
                          </h4>
                          <div className="flex items-center gap-1.5 mt-1 bg-white/15 px-2.5 py-1 rounded-xl border border-white/10 w-fit">
                            <span className="font-mono text-[9.5px] font-black tracking-widest text-white selection:bg-indigo-300">
                              CPGRAMS-GOI-2026-{report.id.slice(-5).toUpperCase()}
                            </span>
                          </div>
                          <p className="text-[9px] text-indigo-100 font-medium leading-relaxed mt-1">
                            This critical hazard ticket has been officially forwarded to the Cabinet Secretariat public grievance audit pipeline due to local SLA non-compliance (&gt;48h SLA). Local officers are restricted from standard modifications without central verification.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Brief description */}
                    <div className="bg-white border border-slate-200/80 rounded-xl p-3 space-y-1.5">
                      <p className="text-[9.5px] text-slate-400 font-black uppercase tracking-wider">Complaint Description</p>
                      <p className="text-[11.5px] font-semibold text-slate-700 leading-relaxed">
                        {report.description}
                      </p>
                      
                      {/* Reporter details */}
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 mt-2 text-[10px] text-slate-500 font-bold">
                        <User size={11} className="stroke-[2.5]" />
                        <span>Submitted by {report.anonymous ? "Anonymous Neighbor" : report.reporterName}</span>
                        <span>•</span>
                        <span>{new Date(report.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    {report.status === "resolved" && (() => {
                      const { refTag, team } = getWorkOrderInfo(report.id, report.category, report.location?.ward);
                      const reportJur = getJurisdictionInfo(report.location?.city || city, report.location, report.category);
                      return (
                        <div className="bg-emerald-50/30 border-2 border-dashed border-emerald-300 rounded-2xl p-4 space-y-3 relative overflow-hidden shadow-3xs text-left">
                          {/* Official watermarked-style background */}
                          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-bl-[100px] -mr-8 -mt-8 pointer-events-none flex items-center justify-center text-4xl select-none font-bold opacity-20 rotate-12">
                            ✓
                          </div>
                          
                          <div className="flex items-center justify-between gap-2 border-b border-dashed border-emerald-250 pb-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm select-none">🎫</span>
                              <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                Govt Work Order Receipt
                              </h4>
                            </div>
                            <div className="text-[8.5px] font-mono font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-200">
                              Verified Resolution
                            </div>
                          </div>
 
                          <div className="grid grid-cols-2 gap-3 text-[10px] font-medium text-slate-600 font-sans">
                            <div>
                              <span className="text-[8px] text-slate-400 font-extrabold uppercase tracking-wider block mb-0.5">
                                Order Reference
                              </span>
                              <strong className="text-slate-800 font-mono text-[10.5px] font-extrabold bg-slate-100 px-1.5 py-0.5 rounded border border-slate-250">
                                {refTag}
                              </strong>
                            </div>
                            <div>
                              <span className="text-[8px] text-slate-400 font-extrabold uppercase tracking-wider block mb-0.5">
                                Assigned Ward Agency
                              </span>
                              <span className="text-slate-800 font-bold block leading-snug">
                                {reportJur.authorityName}
                              </span>
                            </div>
                            <div className="col-span-2">
                              <span className="text-[8px] text-slate-400 font-extrabold uppercase tracking-wider block mb-0.5">
                                Contractor / Municipal Crew Team
                              </span>
                              <span className="text-emerald-800 font-extrabold bg-emerald-50/80 border border-emerald-100/80 px-2 py-1 rounded-lg block leading-relaxed">
                                🛠️ {team}
                              </span>
                            </div>
                          </div>

                          <div className="border-t border-dashed border-emerald-250 pt-2 flex justify-between items-center text-[8.5px] text-slate-400 font-mono">
                            <span>MUNICIPAL DESPATCH STATUS: CLOSED SUCCESS</span>
                            <span className="font-extrabold text-emerald-600 uppercase tracking-widest">● AUDITED</span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Field Crew Navigation & Dispatch Segment */}
                    <div className="bg-slate-900 text-slate-100 rounded-2xl p-4 space-y-3 shadow-md border border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Compass className="text-emerald-400 stroke-[2.5] animate-spin-slow w-4 h-4" />
                          <div className="text-left">
                            <span className="text-[9px] text-emerald-400 font-black tracking-wider uppercase block">Field Navigation Active</span>
                            <h5 className="text-[11px] font-black text-white uppercase tracking-wider mt-0.5">Optimized Routing Directive</h5>
                          </div>
                        </div>
                        <span className="text-[9px] font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700/60 font-black uppercase tracking-wider">
                          {report.assignedCrew ? "CREW DISPATCHED" : "AWAITING CREW"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3 bg-slate-950 p-3 rounded-xl border border-slate-850">
                        <div className="min-w-0 flex-1 text-left">
                          <p className="text-[10px] font-black text-slate-300 font-mono">Route: Ward Office ➔ Site</p>
                          <p className="text-[9.5px] text-slate-400 font-semibold mt-1 leading-normal truncate">{report.location.address}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRouteReport(report);
                          }}
                          className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-slate-950 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all flex items-center gap-1 shrink-0 shadow-lg shadow-emerald-500/10 cursor-pointer"
                          id={`get-directions-btn-${report.id}`}
                        >
                          <span>Get Directions</span>
                          <ArrowUpRight size={12} className="stroke-[3]" />
                        </button>
                      </div>
                    </div>

                    {/* Interactive Form Controls */}
                    <div className="space-y-3.5">
                      <div className="grid grid-cols-2 gap-3">
                        {/* Status dropdown */}
                        <div className="flex flex-col gap-1.5 text-left">
                          <label className="text-[10px] text-slate-500 font-extrabold tracking-wider uppercase flex items-center gap-1">
                            <span>Update Status</span>
                          </label>
                          <div className="relative">
                            <select
                              value={formStatus}
                              onChange={(e) => setFormStatus(e.target.value as ReportStatus)}
                              className="w-full bg-white text-slate-800 border border-slate-200 focus:outline-none focus:border-indigo-500 rounded-xl py-2.5 pl-3 pr-8 text-xs font-bold appearance-none cursor-pointer shadow-xs"
                              id={`status-select-${report.id}`}
                            >
                              <option value="open">Awaiting Action</option>
                              <option value="acknowledged">Acknowledged</option>
                              <option value="in_progress">Field Work Active</option>
                              <option value="resolved">RESOLVED (Success)</option>
                            </select>
                            <ChevronDown size={12} className="absolute right-3 top-3.5 text-slate-400 pointer-events-none stroke-[2.5]" />
                          </div>
                        </div>

                        {/* Update SLA Timeline Picker */}
                        <div className="flex flex-col gap-1.5 text-left">
                          <label className="text-[10px] text-slate-500 font-extrabold tracking-wider uppercase flex items-center gap-1">
                            <Calendar size={10} />
                            <span>SLA Target Limit</span>
                          </label>
                          <div className="relative">
                            <select
                              value={formSla}
                              onChange={(e) => setFormSla(e.target.value)}
                              className="w-full bg-white text-slate-800 border border-slate-200 focus:outline-none focus:border-indigo-500 rounded-xl py-2.5 pl-3 pr-8 text-xs font-bold appearance-none cursor-pointer shadow-xs"
                              id={`sla-select-${report.id}`}
                            >
                              <option value="">Choose Timeline...</option>
                              {SLA_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <ChevronDown size={12} className="absolute right-3 top-3.5 text-slate-400 pointer-events-none stroke-[2.5]" />
                          </div>
                        </div>
                      </div>

                      {/* Assign Field Crew Dropdown */}
                      <div className="flex flex-col gap-1.5 text-left">
                        <label className="text-[10px] text-slate-500 font-extrabold tracking-wider uppercase flex items-center gap-1">
                          <Users size={11} className="stroke-[2.5]" />
                          <span>Assign to Field Crew</span>
                        </label>
                        <div className="relative">
                          <select
                            value={formCrew}
                            onChange={(e) => setFormCrew(e.target.value)}
                            className="w-full bg-white text-slate-800 border border-slate-200 focus:outline-none focus:border-indigo-500 rounded-xl py-2.5 pl-3 pr-8 text-xs font-bold appearance-none cursor-pointer shadow-xs"
                            id={`crew-select-${report.id}`}
                          >
                            <option value="">Select Crew Division...</option>
                            {FIELD_CREWS.map((crew) => (
                              <option key={crew} value={crew}>
                                {crew}
                              </option>
                            ))}
                          </select>
                          <ChevronDown size={12} className="absolute right-3 top-3.5 text-slate-400 pointer-events-none stroke-[2.5]" />
                        </div>
                      </div>

                      {/* Remarks text area */}
                      <div className="flex flex-col gap-1.5 text-left">
                        <label className="text-[10px] text-slate-500 font-extrabold tracking-wider uppercase flex items-center gap-1">
                          <FileText size={11} className="stroke-[2.5]" />
                          <span>Official Inspection Remarks / Citizen Update Notes</span>
                        </label>
                        <textarea
                          value={formRemarks}
                          onChange={(e) => setFormRemarks(e.target.value)}
                          placeholder="e.g., Excavation machinery dispatched. Field repair completed by South Zone road division. Restoring asphalt layer..."
                          rows={3}
                          className="w-full bg-white text-slate-800 border border-slate-200 focus:outline-none focus:border-indigo-500 rounded-xl p-3 text-xs font-semibold shadow-xs resize-none placeholder:text-slate-400"
                          id={`remarks-input-${report.id}`}
                        />
                      </div>

                      {/* Optional proof of resolution photo */}
                      <div className="flex flex-col gap-1.5 text-left pt-1">
                        <label className="text-[10px] text-slate-500 font-extrabold tracking-wider uppercase flex items-center gap-1">
                          <Upload size={11} className="stroke-[2.5]" />
                          <span>Proof of Resolution Photo (Base64)</span>
                        </label>
                        
                        <div className="flex gap-3 items-center">
                          <label className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-[10px] font-black uppercase tracking-wider text-indigo-700 border border-indigo-200 rounded-xl cursor-pointer shadow-xs active:scale-95 transition-all">
                            <Upload size={11} className="stroke-[3]" />
                            <span>Upload Proof</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleFileChange}
                              className="hidden"
                            />
                          </label>

                          {formProofBase64 && (
                            <div className="relative shrink-0">
                              <img
                                src={formProofBase64}
                                alt="Proof upload"
                                className="w-10 h-10 object-cover rounded-xl border border-indigo-200"
                              />
                              <button
                                type="button"
                                onClick={() => setFormProofBase64("")}
                                className="absolute -top-1.5 -right-1.5 h-4.5 w-4.5 rounded-full bg-red-500 text-white font-black text-[8px] flex items-center justify-center border border-white"
                                title="Remove proof"
                              >
                                ×
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Anti-Exploit Security Lock Verification Inputs */}
                      {report.isAntiExploitLocked && (
                        <div className="bg-amber-50 border border-amber-200/60 rounded-2xl p-4 space-y-3 text-left">
                          <div className="flex items-center gap-1.5 text-amber-800">
                            <Shield size={14} className="stroke-[2.5]" />
                            <span className="text-[10px] font-black uppercase tracking-wider">Anti-Exploit Security Lock Active</span>
                          </div>
                          <p className="text-[10.5px] text-slate-650 font-bold leading-normal">
                            This ticket has been locked due to reaching the dispute threshold (5/5). Resolving or closing this issue now requires an official municipal override token or a secondary ward officer's verification.
                          </p>
                          
                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div className="flex flex-col gap-1.5 text-left">
                              <label className="text-[9px] text-slate-500 font-extrabold uppercase tracking-wider">Override Token</label>
                              <input 
                                type="text"
                                value={overrideToken}
                                onChange={(e) => setOverrideToken(e.target.value)}
                                placeholder="e.g. MUNI_OVERRIDE_2026"
                                className="w-full bg-white border border-slate-200 focus:outline-none focus:border-indigo-500 rounded-xl py-2 px-3 text-xs font-mono shadow-xs"
                              />
                            </div>
                            <div className="flex flex-col gap-1.5 text-left">
                              <label className="text-[9px] text-slate-500 font-extrabold uppercase tracking-wider">Secondary Officer ID</label>
                              <input 
                                type="text"
                                value={secondaryOfficerId}
                                onChange={(e) => setSecondaryOfficerId(e.target.value)}
                                placeholder="Enter Officer ID"
                                className="w-full bg-white border border-slate-200 focus:outline-none focus:border-indigo-500 rounded-xl py-2 px-3 text-xs font-bold shadow-xs"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Submit Actions Row */}
                    <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedReportId(null)}
                        className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-500 text-[10px] font-black uppercase tracking-wider rounded-xl border border-slate-200 active:scale-95 transition-all"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSubmitActions(report.id)}
                        disabled={isSubmitting}
                        className="px-4.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black uppercase tracking-wider rounded-xl active:scale-95 transition-all disabled:opacity-50 flex items-center gap-1.5 shadow-md shadow-indigo-600/10 cursor-pointer"
                        id={`submit-action-btn-${report.id}`}
                      >
                        {isSubmitting ? (
                          <>
                            <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                            <span>Saving...</span>
                          </>
                        ) : (
                          <>
                            <Check size={11} className="stroke-[3]" />
                            <span>Commit Action Directives</span>
                          </>
                        )}
                      </button>
                    </div>

                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-4 animate-fade-in">
            <span className="text-5xl block select-none">👮✨</span>
            <div>
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">All Clean in this Sector!</h4>
              <p className="text-[10px] text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed font-semibold">
                No tickets found matching the "{statusFilter}" status filter inside {selectedWard}. Excellent work dispatching active field responses!
              </p>
            </div>
          </div>
        )}
      </div>
      {selectedRouteReport && (
        <CrewDirectionsPanel
          report={selectedRouteReport}
          onClose={() => setSelectedRouteReport(null)}
        />
      )}
    </div>
  );
}
