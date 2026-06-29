import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getReports, updateReportStatus, getAnalytics } from "../api";
import { Report } from "../types";
import { useAuthStore } from "../store/authStore";
import { AlertCircle, Clock, CheckCircle2, Search, ArrowRight, ShieldCheck, Mail, Phone, MapPin, Download, Sparkles } from "lucide-react";
import ReportStatusIndicator from "../components/reports/ReportStatusIndicator";
import toast from "react-hot-toast";
import { DashboardFeedSkeleton } from "../components/common/Skeletons";

export default function Dashboard() {
  const navigate = useNavigate();
  const { userProfile } = useAuthStore();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [searchQuery, setSearchQuery] = useState("");
  const [showHighPriorityOnly, setShowHighPriorityOnly] = useState(false);
  const [analytics, setAnalytics] = useState<any>({
    totalReports: 0,
    open: 0,
    inProgress: 0,
    resolved: 0,
    avgDays: "3.5",
  });

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const filters: any = {};
      if (statusFilter !== "all") {
        filters.status = statusFilter;
      }
      const reportsResult = await getReports(filters);
      setReports(reportsResult);

      const statsResult = await getAnalytics();
      setAnalytics(statsResult);
    } catch (e) {
      toast.error("Failed to load authority panel records");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [statusFilter]);

  const handleAction = async (id: string, nextStatus: string, actionLabel: string) => {
    const note = prompt(`Provide status update remarks/notes for ${actionLabel}:`, `${actionLabel} has commenced.`);
    if (note === null) return; // cancel

    try {
      await updateReportStatus(id, nextStatus, note);
      toast.success(`Complaint status set to ${nextStatus.replace("_", " ")}!`);
      loadDashboardData(); // Refresh feed
    } catch (e) {
      toast.error("Failed to perform status transition action");
    }
  };

  const filteredReports = reports.filter((r) => {
    if (showHighPriorityOnly && !r.isHighPriority) return false;
    return (
      r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.location.address.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const handleExport = (format: "csv" | "excel") => {
    if (filteredReports.length === 0) {
      toast.error("No reports matching current filters to export!");
      return;
    }

    try {
      // Define CSV columns
      const headers = [
        "Report ID",
        "Title",
        "Category",
        "Status",
        "Severity",
        "Address",
        "Latitude",
        "Longitude",
        "Upvotes",
        "Comments Count",
        "Is High Priority",
        "Created At",
        "Verified"
      ];

      // Map rows
      const rows = filteredReports.map((r) => [
        r.id,
        r.title,
        r.category,
        r.status,
        r.severity,
        r.location.address,
        r.location.lat || "",
        r.location.lng || "",
        r.upvotes,
        r.commentsCount,
        r.isHighPriority ? "TRUE" : "FALSE",
        new Date(r.createdAt).toISOString(),
        r.isVerified ? "TRUE" : "FALSE"
      ]);

      // Combine headers and rows
      const csvContent = [
        headers.join(","),
        ...rows.map((row) =>
          row
            .map((val) => {
              // Escape double quotes and wrap in quotes if value contains comma, quotes, or newlines
              const strVal = String(val === null || val === undefined ? "" : val);
              const escaped = strVal.replace(/"/g, '""');
              if (escaped.includes(",") || escaped.includes('"') || escaped.includes("\n") || escaped.includes("\r")) {
                return `"${escaped}"`;
              }
              return escaped;
            })
            .join(",")
        )
      ].join("\n");

      // Set MIME type depending on format
      let mimeType = "text/csv;charset=utf-8;";
      let extension = "csv";
      
      // Excel XML/CSV support
      if (format === "excel") {
        // Add UTF-8 Byte Order Mark (BOM) to make sure Excel opens special characters correctly
        mimeType = "text/csv;charset=utf-8;\uFEFF";
        extension = "csv";
      }

      const blob = new Blob([format === "excel" ? "\uFEFF" + csvContent : csvContent], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      
      const filterStr = statusFilter === "all" ? "All" : statusFilter.toUpperCase();
      const filename = `BBMP_Reports_Export_${filterStr}_${new Date().toISOString().split("T")[0]}.${extension}`;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success(`Successfully exported ${filteredReports.length} records to ${format.toUpperCase()}! 📊`);
    } catch (err) {
      console.error(err);
      toast.error("An error occurred during data export.");
    }
  };

  const stats = [
    { label: "Open Triage", value: analytics.open, icon: AlertCircle, bg: "bg-red-50 text-red-700 border-red-100" },
    { label: "Active Repair", value: analytics.inProgress, icon: Clock, bg: "bg-amber-50 text-amber-700 border-amber-100" },
    { label: "Resolved", value: analytics.resolved, icon: CheckCircle2, bg: "bg-emerald-50 text-emerald-700 border-emerald-100" },
    { label: "Avg SLA Days", value: `${analytics.avgDays} d`, icon: ShieldCheck, bg: "bg-indigo-50 text-indigo-700 border-indigo-100" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-28 animate-fade-in">
      {/* Saffron Indigo premium gradient header */}
      <header className="bg-gradient-to-br from-indigo-800 via-indigo-950 to-slate-900 text-white px-6 pt-10 pb-16 rounded-b-[40px] shadow-lg relative overflow-hidden">
        <div className="absolute right-[-40px] top-[-40px] w-64 h-64 rounded-full bg-white/5 opacity-10 select-none border-2 border-white/10" />

        <div className="max-w-lg mx-auto flex items-center justify-between relative z-10">
          <div>
            <div className="flex items-center gap-1.5 bg-white/10 backdrop-blur-md rounded-full px-3 py-1 w-fit border border-white/10 mb-2">
              <ShieldCheck size={12} className="stroke-[3] text-emerald-300" />
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300">
                Municipal Authority Panel
              </span>
            </div>
            <h1 className="text-2xl font-black font-display tracking-tight">{userProfile?.displayName}</h1>
            <p className="text-xs text-indigo-200 mt-1 flex items-center gap-1">
              <MapPin size={12} className="text-indigo-400" />
              {userProfile?.defaultWard || "All Bengaluru Wards"}
            </p>
          </div>

          <div className="text-right">
            <span className="text-[9px] font-bold text-indigo-300 uppercase block">Government Sector</span>
            <span className="text-xs font-bold bg-white text-indigo-950 px-3 py-1.5 rounded-xl shadow mt-1 inline-block">
              BBMP Div-B
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Overlapping Stats Grid - Bento Boxes style */}
        <div className="-mt-12 grid grid-cols-2 xs:grid-cols-4 gap-3 relative z-20">
          {stats.map((stat, i) => (
            <div key={i} className={`p-4 rounded-3xl bg-white border border-slate-200 flex flex-col justify-between shadow-md ${stat.bg}`}>
              <stat.icon size={18} className="stroke-[2.5]" />
              <div className="mt-4">
                <span className="text-2xl font-black tracking-tight font-mono leading-none">{stat.value}</span>
                <span className="text-[9px] font-bold text-slate-500 block mt-1 uppercase tracking-wider">
                  {stat.label}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Live Search and Filters panel */}
        <div className="space-y-3">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-3.5 text-slate-400 stroke-[2.5]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search active complaints to modify status..."
              className="w-full pl-10 pr-4 py-3.5 bg-white border border-slate-200 focus:outline-none focus:border-indigo-500 rounded-2xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 tracking-wide transition-colors shadow-sm"
            />
          </div>

          {/* Horizontal status toggle scroll */}
          <div className="flex gap-2 overflow-x-auto scrollbar-hide py-1">
            {[
              { id: "all", label: "Show All Records" },
              { id: "open", label: "🔴 Open Triage" },
              { id: "acknowledged", label: "🔵 Acknowledged" },
              { id: "in_progress", label: "🟡 In Repair" },
              { id: "resolved", label: "🟢 Closed Fixed" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap transition-all border active:scale-95 ${
                  statusFilter === tab.id
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                    : "bg-white hover:bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* High Priority Filter Toggle Switch */}
          <div className="bg-red-50/50 hover:bg-red-50 border border-red-100 rounded-2xl p-3 flex items-center justify-between transition-all duration-200">
            <div className="flex items-center gap-2 text-red-700">
              <span className="text-sm">⚠️</span>
              <span className="text-xs font-bold">Show Immediate Safety Hazards Only</span>
            </div>
            <button
              onClick={() => setShowHighPriorityOnly(!showHighPriorityOnly)}
              className={`w-10 h-6 flex items-center rounded-full p-1 transition-all duration-200 focus:outline-none ${
                showHighPriorityOnly ? "bg-red-600 justify-end" : "bg-slate-200 justify-start"
			  }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-sm block transition-all" />
            </button>
          </div>

          {/* Export Filtered Data block */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-3" id="export-data-card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <span>📊</span>
                  <span>Export Report Records</span>
                </h3>
                <p className="text-[10px] text-slate-500 font-semibold mt-1 leading-normal">
                  Download the current filtered queue of {filteredReports.length} {filteredReports.length === 1 ? "complaint" : "complaints"} for external auditing, reporting, and municipal review.
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => handleExport("csv")}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-[10px] font-black uppercase active:scale-95 transition-all cursor-pointer border border-slate-200"
                id="export-csv-btn"
              >
                <Download size={12} className="stroke-[2.5]" />
                <span>Export CSV</span>
              </button>
              <button
                onClick={() => handleExport("excel")}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-2xl text-[10px] font-black uppercase active:scale-95 transition-all cursor-pointer border border-emerald-200"
                id="export-excel-btn"
              >
                <Download size={12} className="stroke-[2.5]" />
                <span>Export Excel CSV</span>
              </button>
            </div>
          </div>
        </div>

        {/* Action task feed cards */}
        <div className="space-y-4">
          {loading ? (
            <DashboardFeedSkeleton />
          ) : filteredReports.length > 0 ? (
            filteredReports.map((report) => (
              <div
                key={report.id}
                className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4 hover:border-slate-300 transition-all relative overflow-hidden"
              >
                <div className="absolute top-0 right-0 w-16 h-16 bg-slate-50 rounded-bl-[40px] pointer-events-none" />
                
                <div className="flex justify-between items-start gap-3 relative z-10">
                  <div className="min-w-0 flex-1">
                    <span className="text-[9px] font-black uppercase text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full tracking-wider inline-block">
                      {report.category} • {report.id.replace("report_", "ID ")}
                    </span>
                    {report.isHighPriority && (
                      <span className="text-[9px] font-black uppercase text-red-700 bg-red-100/80 border border-red-200 px-2 py-0.5 rounded-full tracking-wider inline-block ml-1.5 animate-pulse">
                        ⚠️ IMMEDIATE HAZARD
                      </span>
                    )}
                    <h4 className="font-bold text-slate-900 text-sm font-display mt-2 leading-snug line-clamp-1">
                      {report.title}
                    </h4>
                    <p className="text-[10px] text-slate-500 mt-1 line-clamp-1 flex items-center gap-0.5 font-medium">
                      <MapPin size={10} className="text-slate-400" />
                      {report.location.address}
                    </p>

                    {report.issueSummary && (
                      <div className="mt-2.5 p-2.5 bg-indigo-50/45 rounded-xl border border-indigo-100/40 text-[10.5px] text-slate-650 flex items-start gap-1.5 leading-relaxed">
                        <span className="text-indigo-500 shrink-0 mt-0.5" title="Parsed by CivicAssistant">
                          <Sparkles size={11} className="stroke-[2.5] fill-indigo-100" />
                        </span>
                        <div>
                          <span className="font-extrabold text-indigo-950 block text-[8px] uppercase tracking-wider mb-0.5">Issue Summary</span>
                          <span className="font-medium text-slate-700">{report.issueSummary}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <ReportStatusIndicator status={report.status} isVerified={report.isVerified} layout="badge" size="sm" className="shrink-0" />
                </div>

                {/* Status action buttons */}
                <div className="flex gap-2 pt-3 border-t border-slate-100 relative z-10">
                  {report.status === "open" && (
                    <button
                      onClick={() => handleAction(report.id, "acknowledged", "Acknowledge Complaint")}
                      className="flex-1 py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-[10px] font-black tracking-wider uppercase border border-blue-100 hover:scale-[1.01] active:scale-98 transition-all"
                    >
                      Acknowledge Report
                    </button>
                  )}

                  {report.status === "acknowledged" && (
                    <button
                      onClick={() => handleAction(report.id, "in_progress", "Start On-Site Repair")}
                      className="flex-1 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl text-[10px] font-black tracking-wider uppercase border border-amber-100 hover:scale-[1.01] active:scale-98 transition-all animate-pulse"
                    >
                      Start Repair Work
                    </button>
                  )}

                  {report.status === "in_progress" && (
                    <button
                      onClick={() => handleAction(report.id, "resolved", "Complete & Clear Fix")}
                      className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black tracking-wider uppercase hover:scale-[1.01] active:scale-98 transition-all shadow-md shadow-emerald-600/15"
                    >
                      ✓ Mark Resolved
                    </button>
                  )}

                  <button
                    onClick={() => navigate(`/report/${report.id}`)}
                    className="px-3 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-[10px] font-bold hover:scale-[1.01] active:scale-98 transition-all"
                  >
                    Details
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center space-y-3">
              <span className="text-4xl block">🎉</span>
              <h4 className="text-sm font-bold text-slate-800 font-display">No complaints in this queue</h4>
              <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto leading-normal">
                Everything is clear! Checked and verified. Select another filter queue to audit or update tickets.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  open: "bg-red-50 text-red-700 border-red-100",
  acknowledged: "bg-blue-50 text-blue-700 border-blue-100",
  in_progress: "bg-amber-50 text-amber-700 border-amber-100",
  resolved: "bg-emerald-50 text-emerald-700 border-emerald-100",
  closed: "bg-slate-100 text-slate-700 border-slate-200",
};
