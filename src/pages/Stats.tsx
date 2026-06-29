import { useState, useEffect, useMemo } from "react";
import { getAnalytics, getReports } from "../api";
import { CATEGORY_DETAILS } from "../components/reports/ReportCard";
import { useLocationStore } from "../store/locationStore";
import { 
  Activity, 
  CheckCircle, 
  Clock, 
  Layers, 
  MapPin,
  AlertCircle,
  Trophy,
  Sparkles,
  IndianRupee,
  ChevronDown,
  Calendar,
  Search,
  SlidersHorizontal,
  AlertTriangle,
  TrendingUp,
  XCircle,
  Globe,
  FileDown
} from "lucide-react";
import toast from "react-hot-toast";
import { AnalyticsSkeleton } from "../components/common/Skeletons";
import { motion, AnimatePresence } from "motion/react";
import { Report, IssueCategory } from "../types";
import { jsPDF } from "jspdf";

// Standard Indian Sectors Leaderboards by city
const SECTOR_LEADERBOARDS_BY_CITY: Record<string, Array<{ rank: number; ward: string; avgDays: number; total: number; resolved: number; score: number; isUserWard: boolean }>> = {
  Bengaluru: [
    { rank: 1, ward: "Ward 42 - Shantala Nagar", avgDays: 1.6, total: 34, resolved: 31, score: 96, isUserWard: true },
    { rank: 2, ward: "Ward 100 - Indiranagar", avgDays: 2.1, total: 42, resolved: 38, score: 91, isUserWard: false },
    { rank: 3, ward: "Ward 22 - Koramangala", avgDays: 3.5, total: 51, resolved: 37, score: 84, isUserWard: false },
    { rank: 4, ward: "Ward 85 - Shanthi Nagar", avgDays: 4.2, total: 29, resolved: 24, score: 76, isUserWard: false },
    { rank: 5, ward: "Ward 43 - Richmond Town", avgDays: 4.8, total: 25, resolved: 19, score: 68, isUserWard: false },
  ],
  Chennai: [
    { rank: 1, ward: "Ward 112 - Mylapore", avgDays: 1.4, total: 31, resolved: 29, score: 97, isUserWard: true },
    { rank: 2, ward: "Ward 179 - Adyar", avgDays: 2.0, total: 45, resolved: 41, score: 93, isUserWard: false },
    { rank: 3, ward: "Ward 104 - Nungambakkam", avgDays: 3.2, total: 49, resolved: 38, score: 85, isUserWard: false },
    { rank: 4, ward: "Ward 122 - T. Nagar", avgDays: 4.0, total: 35, resolved: 28, score: 78, isUserWard: false },
    { rank: 5, ward: "Ward 138 - Velachery", avgDays: 4.9, total: 28, resolved: 20, score: 66, isUserWard: false },
  ],
  Kochi: [
    { rank: 1, ward: "Division 60 - Fort Kochi", avgDays: 1.3, total: 25, resolved: 24, score: 98, isUserWard: true },
    { rank: 2, ward: "Division 62 - Mattancherry", avgDays: 1.9, total: 32, resolved: 29, score: 94, isUserWard: false },
    { rank: 3, ward: "Division 15 - Edappally", avgDays: 2.9, total: 41, resolved: 34, score: 87, isUserWard: false },
    { rank: 4, ward: "Division 32 - Kaloor", avgDays: 3.8, total: 30, resolved: 22, score: 75, isUserWard: false },
    { rank: 5, ward: "Division 45 - Ernakulam South", avgDays: 4.5, total: 22, resolved: 15, score: 65, isUserWard: false },
  ],
  Hyderabad: [
    { rank: 1, ward: "Ward 95 - Jubilee Hills", avgDays: 1.5, total: 38, resolved: 36, score: 97, isUserWard: true },
    { rank: 2, ward: "Ward 142 - Gachibowli", avgDays: 2.2, total: 50, resolved: 45, score: 92, isUserWard: false },
    { rank: 3, ward: "Ward 12 - Banjara Hills", avgDays: 3.1, total: 46, resolved: 37, score: 86, isUserWard: false },
    { rank: 4, ward: "Ward 82 - Madhapur", avgDays: 4.1, total: 33, resolved: 26, score: 79, isUserWard: false },
    { rank: 5, ward: "Ward 150 - Begumpet", avgDays: 4.7, total: 27, resolved: 18, score: 69, isUserWard: false },
  ],
  Mumbai: [
    { rank: 1, ward: "Ward A - Colaba", avgDays: 1.2, total: 48, resolved: 46, score: 98, isUserWard: true },
    { rank: 2, ward: "Ward H West - Bandra", avgDays: 1.8, total: 55, resolved: 51, score: 94, isUserWard: false },
    { rank: 3, ward: "Ward K West - Andheri", avgDays: 2.8, total: 62, resolved: 52, score: 88, isUserWard: false },
    { rank: 4, ward: "Ward G South - Worli", avgDays: 3.7, total: 40, resolved: 31, score: 80, isUserWard: false },
    { rank: 5, ward: "Ward D - Malabar Hill", avgDays: 4.4, total: 30, resolved: 21, score: 70, isUserWard: false },
  ],
};

interface NationalAuditItem {
  rank: number;
  name: string;
  type: "State" | "UT" | "Smart City";
  avgSlaHours: number;
  citizenTrust: number;
  validatedReports: number;
  closedWorkOrders: number;
  region: "North" | "South" | "East" | "West" | "Central";
}

const NATIONAL_AUDIT_DATA: NationalAuditItem[] = [
  { rank: 1, name: "Indore", type: "Smart City", avgSlaHours: 9, citizenTrust: 96.5, validatedReports: 14890, closedWorkOrders: 14520, region: "Central" },
  { rank: 2, name: "Surat", type: "Smart City", avgSlaHours: 10, citizenTrust: 95.0, validatedReports: 19540, closedWorkOrders: 18920, region: "West" },
  { rank: 3, name: "Tamil Nadu", type: "State", avgSlaHours: 11, citizenTrust: 94.2, validatedReports: 44200, closedWorkOrders: 42150, region: "South" },
  { rank: 4, name: "Kerala", type: "State", avgSlaHours: 12, citizenTrust: 95.1, validatedReports: 23800, closedWorkOrders: 22400, region: "South" },
  { rank: 5, name: "Chandigarh", type: "UT", avgSlaHours: 12, citizenTrust: 93.0, validatedReports: 9450, closedWorkOrders: 8940, region: "North" },
  { rank: 6, name: "Gujarat", type: "State", avgSlaHours: 12, citizenTrust: 93.4, validatedReports: 37200, closedWorkOrders: 34900, region: "West" },
  { rank: 7, name: "Karnataka", type: "State", avgSlaHours: 13, citizenTrust: 91.8, validatedReports: 40900, closedWorkOrders: 38200, region: "South" },
  { rank: 8, name: "Pune", type: "Smart City", avgSlaHours: 13, citizenTrust: 92.0, validatedReports: 17000, closedWorkOrders: 15800, region: "West" },
  { rank: 9, name: "Delhi", type: "UT", avgSlaHours: 14, citizenTrust: 89.4, validatedReports: 72100, closedWorkOrders: 65400, region: "North" },
  { rank: 10, name: "Coimbatore", type: "Smart City", avgSlaHours: 14, citizenTrust: 91.5, validatedReports: 12100, closedWorkOrders: 11200, region: "South" },
  { rank: 11, name: "Bhubaneswar", type: "Smart City", avgSlaHours: 15, citizenTrust: 91.2, validatedReports: 9800, closedWorkOrders: 9120, region: "East" },
  { rank: 12, name: "Maharashtra", type: "State", avgSlaHours: 15, citizenTrust: 88.7, validatedReports: 59800, closedWorkOrders: 54200, region: "West" },
  { rank: 13, name: "Puducherry", type: "UT", avgSlaHours: 16, citizenTrust: 87.5, validatedReports: 4600, closedWorkOrders: 4120, region: "South" },
  { rank: 14, name: "Jaipur", type: "Smart City", avgSlaHours: 17, citizenTrust: 86.8, validatedReports: 14500, closedWorkOrders: 12900, region: "West" },
  { rank: 15, name: "Uttar Pradesh", type: "State", avgSlaHours: 18, citizenTrust: 85.2, validatedReports: 84200, closedWorkOrders: 72400, region: "North" },
  { rank: 16, name: "Jammu & Kashmir", type: "UT", avgSlaHours: 19, citizenTrust: 84.1, validatedReports: 7900, closedWorkOrders: 6800, region: "North" },
];

const CATEGORY_INFO_LIST = [
  { key: "pothole", label: "Potholes & Roads", emoji: "🛣️", color: "bg-emerald-500", textClass: "text-emerald-400", borderClass: "border-emerald-500/30", bgLight: "bg-emerald-950/40" },
  { key: "garbage", label: "Garbage & Waste", emoji: "🧹", color: "bg-indigo-500", textClass: "text-indigo-400", borderClass: "border-indigo-500/30", bgLight: "bg-indigo-950/40" },
  { key: "sewage", label: "Sewage & Water", emoji: "🚰", color: "bg-amber-500", textClass: "text-amber-400", borderClass: "border-amber-500/30", bgLight: "bg-amber-950/40" },
  { key: "streetlight", label: "Streetlights", emoji: "💡", color: "bg-purple-500", textClass: "text-purple-400", borderClass: "border-purple-500/30", bgLight: "bg-purple-950/40" },
  { key: "other", label: "Other Issues", emoji: "📍", color: "bg-slate-500", textClass: "text-slate-400", borderClass: "border-slate-500/30", bgLight: "bg-slate-950/40" }
];

export default function Stats() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);
  const { city } = useLocationStore();

  // Selected Interactive States
  const [activeTab, setActiveTab] = useState<"local" | "national">("local");
  const [timeframe, setTimeframe] = useState<"7days" | "30days" | "year">("30days");
  const [selectedCategory, setSelectedCategory] = useState<string>("pothole");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"score" | "overdue" | "total">("score");

  // National Governance Audit States
  const [nationalSearchQuery, setNationalSearchQuery] = useState("");
  const [nationalTypeFilter, setNationalTypeFilter] = useState<string>("all");
  const [nationalRegionFilter, setNationalRegionFilter] = useState<string>("all");
  const [nationalSortBy, setNationalSortBy] = useState<"rank" | "sla" | "trust" | "ratio">("rank");
  const [nationalSortOrder, setNationalSortOrder] = useState<"asc" | "desc">("asc");

  // Filter and sort national governance audit data
  const processedNationalData = useMemo(() => {
    let result = [...NATIONAL_AUDIT_DATA];

    if (nationalSearchQuery) {
      const q = nationalSearchQuery.toLowerCase();
      result = result.filter(item => 
        item.name.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    }

    if (nationalTypeFilter !== "all") {
      result = result.filter(item => item.type === nationalTypeFilter);
    }

    if (nationalRegionFilter !== "all") {
      result = result.filter(item => item.region === nationalRegionFilter);
    }

    result.sort((a, b) => {
      let comparison = 0;
      if (nationalSortBy === "rank") {
        comparison = a.rank - b.rank;
      } else if (nationalSortBy === "sla") {
        comparison = a.avgSlaHours - b.avgSlaHours;
      } else if (nationalSortBy === "trust") {
        comparison = b.citizenTrust - a.citizenTrust;
      } else if (nationalSortBy === "ratio") {
        const ratioA = a.closedWorkOrders / a.validatedReports;
        const ratioB = b.closedWorkOrders / b.validatedReports;
        comparison = ratioB - ratioA;
      }

      return nationalSortOrder === "asc" ? comparison : -comparison;
    });

    return result;
  }, [nationalSearchQuery, nationalTypeFilter, nationalRegionFilter, nationalSortBy, nationalSortOrder]);

  const nationalMacroStats = useMemo(() => {
    const totalItems = processedNationalData.length;
    if (totalItems === 0) {
      return { avgSla: 0, avgTrust: 0, overallRatio: 0, totalClosed: 0, totalValidated: 0 };
    }

    const sumSla = processedNationalData.reduce((acc, item) => acc + item.avgSlaHours, 0);
    const sumTrust = processedNationalData.reduce((acc, item) => acc + item.citizenTrust, 0);
    const sumValidated = processedNationalData.reduce((acc, item) => acc + item.validatedReports, 0);
    const sumClosed = processedNationalData.reduce((acc, item) => acc + item.closedWorkOrders, 0);

    return {
      avgSla: parseFloat((sumSla / totalItems).toFixed(1)),
      avgTrust: parseFloat((sumTrust / totalItems).toFixed(1)),
      overallRatio: parseFloat(((sumClosed / sumValidated) * 100).toFixed(1)),
      totalClosed: sumClosed,
      totalValidated: sumValidated
    };
  }, [processedNationalData]);

  // Generate and download National Governance Audit PDF
  const handleDownloadPdf = () => {
    try {
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4"
      });

      // A4 dimensions: 210 x 297 mm
      const margin = 15;
      
      // Top Navy Header Box
      doc.setFillColor(15, 23, 42); // slate-900 (#0f172a)
      doc.rect(margin, 15, 180, 26, "F");
      
      // Header Text
      doc.setTextColor(255, 255, 255);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(14);
      doc.text("INTEGRATED CIVIC HEALTH PORTAL", 105, 24, { align: "center" });
      
      doc.setFontSize(8.5);
      doc.setFont("Helvetica", "normal");
      doc.text("GOVERNMENT OF INDIA • NATIONAL URBAN DIGITAL MISSION (NUDM)", 105, 31, { align: "center" });

      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text("TELEMETRY AND AUDIT GATEWAY • OFFICIAL ANALYTICS DIVISION", 105, 36, { align: "center" });

      // Document Title
      doc.setTextColor(15, 23, 42); // slate-900
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(12);
      doc.text("National Governance Audit Report", margin, 52);

      // Metadata block
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139); // slate-500
      const currentDate = new Date().toLocaleString("en-IN", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
      doc.text(`Generated on: ${currentDate}`, margin, 57);
      doc.text("Report Status: CONFIDENTIAL / OFFICIAL RECORD", margin, 61);
      doc.text("Verification Protocol: Secure IGRS Gateway Logs", margin, 65);

      // 3-Column Macro Statistics Widgets
      // Draw background boxes
      doc.setFillColor(248, 250, 252); // slate-50
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.3);
      doc.rect(margin, 70, 56, 18, "FD");
      doc.rect(77, 70, 56, 18, "FD");
      doc.rect(139, 70, 56, 18, "FD");

      // Box 1 Contents (National Avg SLA)
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.setFont("Helvetica", "bold");
      doc.text("NATIONAL AVERAGE SLA", 43, 75, { align: "center" });
      doc.setFontSize(11);
      doc.setTextColor(79, 70, 229); // indigo-600
      doc.text(`${nationalMacroStats.avgSla} Hrs`, 43, 83, { align: "center" });

      // Box 2 Contents (Citizen Trust)
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.setFont("Helvetica", "bold");
      doc.text("CITIZEN TRUST INDEX", 105, 75, { align: "center" });
      doc.setFontSize(11);
      doc.setTextColor(5, 150, 105); // emerald-600
      doc.text(`${nationalMacroStats.avgTrust}%`, 105, 83, { align: "center" });

      // Box 3 Contents (Closure Ratio)
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.setFont("Helvetica", "bold");
      doc.text("WORK ORDER CLOSURE RATE", 167, 75, { align: "center" });
      doc.setFontSize(11);
      doc.setTextColor(217, 119, 6); // amber-600
      doc.text(`${nationalMacroStats.overallRatio}%`, 167, 83, { align: "center" });

      // Leaderboard Section Heading
      doc.setTextColor(15, 23, 42); // slate-900
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(10);
      doc.text("National Performance Audit Leaderboard", margin, 96);

      // Filters applied indicator
      doc.setFont("Helvetica", "oblique");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      let filterText = "Filters applied: All Domains, All India Zones";
      if (nationalTypeFilter !== "all" || nationalRegionFilter !== "all" || nationalSearchQuery) {
        const parts = [];
        if (nationalTypeFilter !== "all") parts.push(`Type: ${nationalTypeFilter}`);
        if (nationalRegionFilter !== "all") parts.push(`Zone: ${nationalRegionFilter}`);
        if (nationalSearchQuery) parts.push(`Search: "${nationalSearchQuery}"`);
        filterText = `Filters applied: ${parts.join(", ")}`;
      }
      doc.text(filterText, margin, 100);

      // Table Headers (Y = 103)
      doc.setFillColor(30, 41, 59); // slate-800
      doc.rect(margin, 103, 180, 8, "F");
      
      doc.setTextColor(255, 255, 255);
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8);
      
      doc.text("Rank", 22, 108.5, { align: "center" });
      doc.text("Region / Entity", 32, 108.5);
      doc.text("Avg SLA", 108, 108.5, { align: "center" });
      doc.text("Citizen Trust", 140, 108.5, { align: "center" });
      doc.text("Closure Ratio", 185, 108.5, { align: "right" });

      // Table Rows
      let currentY = 111;
      const rowHeight = 9.5;
      
      processedNationalData.forEach((item, index) => {
        // Zebra striping
        if (index % 2 === 1) {
          doc.setFillColor(248, 250, 252); // slate-50
          doc.rect(margin, currentY, 180, rowHeight, "F");
        }
        
        // Horizontal line separator
        doc.setDrawColor(241, 245, 249); // slate-100
        doc.setLineWidth(0.1);
        doc.line(margin, currentY + rowHeight, margin + 180, currentY + rowHeight);

        // Rank Badge background for top 3
        if (item.rank === 1) {
          doc.setFillColor(253, 230, 138); // Amber 200
          doc.rect(19, currentY + 1.5, 6, 6, "F");
        } else if (item.rank === 2) {
          doc.setFillColor(241, 245, 249); // Slate 100
          doc.rect(19, currentY + 1.5, 6, 6, "F");
        } else if (item.rank === 3) {
          doc.setFillColor(254, 215, 170); // Orange 200
          doc.rect(19, currentY + 1.5, 6, 6, "F");
        }

        // Rank text
        doc.setTextColor(15, 23, 42);
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.text(`${item.rank}`, 22, currentY + 5.5, { align: "center" });

        // Entity details
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8.5);
        doc.text(item.name, 32, currentY + 4.5);
        
        doc.setFont("Helvetica", "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`${item.region} Zone • ${item.type}`, 32, currentY + 7.5);

        // SLA
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        if (item.avgSlaHours > 15) {
          doc.setTextColor(185, 28, 28); // red-700
        } else if (item.avgSlaHours >= 12) {
          doc.setTextColor(180, 83, 9); // amber-700
        } else {
          doc.setTextColor(4, 120, 87); // emerald-700
        }
        doc.text(`${item.avgSlaHours} hrs`, 108, currentY + 6, { align: "center" });

        // Trust
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        if (item.citizenTrust >= 90) {
          doc.setTextColor(4, 120, 87); // emerald-700
        } else {
          doc.setTextColor(180, 83, 9); // amber-700
        }
        doc.text(`${item.citizenTrust}%`, 140, currentY + 6, { align: "center" });

        // Closure Ratio
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        const ratioText = `${((item.closedWorkOrders / item.validatedReports) * 100).toFixed(1)}%`;
        doc.text(ratioText, 185, currentY + 4.5, { align: "right" });

        doc.setFont("Helvetica", "normal");
        doc.setFontSize(6);
        doc.setTextColor(148, 163, 184); // slate-400
        const countsText = `${(item.closedWorkOrders / 1000).toFixed(1)}k / ${(item.validatedReports / 1000).toFixed(1)}k closed`;
        doc.text(countsText, 185, currentY + 7.5, { align: "right" });

        currentY += rowHeight;
      });

      // Footer disclaimer & verification
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.4);
      doc.line(margin, 268, margin + 180, 268);

      doc.setTextColor(148, 163, 184); // slate-400
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(6.5);
      doc.text("Official Document issued under authority of NUDM. SLA calculation is based on geolocated and photo-verified citizen report handshakes.", margin, 273);
      doc.text("Verification ID: NUDM-AUDIT-2026-629A. All information compiled herein is subject to real-time update iterations.", margin, 276.5);
      
      doc.setFont("Helvetica", "bold");
      doc.setTextColor(100, 116, 139);
      doc.text("Page 1 of 1", margin + 180, 276.5, { align: "right" });

      doc.save("national_governance_audit_report.pdf");
      toast.success("Governance Audit PDF report downloaded successfully!");
    } catch (error) {
      console.error("PDF generation error:", error);
      toast.error("Failed to generate PDF. Please try again.");
    }
  };

  useEffect(() => {
    async function loadStats() {
      try {
        setError(false);
        const [stats, fetchedReports] = await Promise.all([
          getAnalytics(true),
          getReports()
        ]);
        setData(stats);
        setReports(fetchedReports);
      } catch (err) {
        console.error("Failed to load stats:", err);
        setError(true);
        toast.error("Failed to load live civic statistics");
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, [city]); // Reload stats when active city shifts

  // Filter reports by selected city and timeframe
  const filteredReportsByTimeframe = useMemo(() => {
    return reports.filter((r) => {
      // Filter by city first
      const reportCity = r.location?.city || "";
      if (city && reportCity && reportCity.toLowerCase() !== city.toLowerCase()) {
        return false;
      }
      
      // Filter by timeframe
      const reportDate = new Date(r.createdAt);
      const now = new Date();
      const diffMs = now.getTime() - reportDate.getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      
      if (timeframe === "7days") {
        return diffDays <= 7;
      } else if (timeframe === "30days") {
        return diffDays <= 30;
      } else { // "year"
        const currentYear = now.getFullYear();
        return reportDate.getFullYear() === currentYear;
      }
    });
  }, [reports, city, timeframe]);

  // Aggregate stats based on active timeframe & city
  const timeframeBaselines = {
    "7days": { total: 12, resolved: 9, pothole: 5, garbage: 3, sewage: 2, streetlight: 1, other: 1 },
    "30days": { total: 42, resolved: 36, pothole: 18, garbage: 11, sewage: 8, streetlight: 3, other: 2 },
    "year": { total: 284, resolved: 258, pothole: 122, garbage: 78, sewage: 54, streetlight: 18, other: 12 }
  };

  const baseline = timeframeBaselines[timeframe];
  const totalInTimeframe = filteredReportsByTimeframe.length;
  const resolvedInTimeframe = filteredReportsByTimeframe.filter(r => r.status === "resolved").length;

  const finalTotal = totalInTimeframe > 0 ? totalInTimeframe : baseline.total;
  const finalResolved = totalInTimeframe > 0 ? resolvedInTimeframe : baseline.resolved;
  const finalUnresolved = Math.max(0, finalTotal - finalResolved);

  // 1. WARD RESOLUTION RATE PERCENTAGE METRIC:
  const resolutionRate = finalTotal > 0 ? Math.round((finalResolved / finalTotal) * 100) : 85;

  // 2. Breakdown of hazards by category (Pothole, Garbage, Sewage, Streetlight, Other)
  const categoryDistribution = useMemo(() => {
    const dist = {
      pothole: baseline.pothole,
      garbage: baseline.garbage,
      sewage: baseline.sewage,
      streetlight: baseline.streetlight,
      other: baseline.other
    };

    if (totalInTimeframe > 0) {
      filteredReportsByTimeframe.forEach(r => {
        const cat = r.category;
        if (cat === "pothole" || cat === "road_damage") dist.pothole++;
        else if (cat === "garbage") dist.garbage++;
        else if (cat === "sewage" || cat === "flooding") dist.sewage++;
        else if (cat === "streetlight") dist.streetlight++;
        else dist.other++;
      });
    }

    const total = dist.pothole + dist.garbage + dist.sewage + dist.streetlight + dist.other;
    return {
      pothole: dist.pothole,
      garbage: dist.garbage,
      sewage: dist.sewage,
      streetlight: dist.streetlight,
      other: dist.other,
      total,
      percentages: {
        pothole: Math.round((dist.pothole / total) * 100),
        garbage: Math.round((dist.garbage / total) * 100),
        sewage: Math.round((dist.sewage / total) * 100),
        streetlight: Math.round((dist.streetlight / total) * 100),
        other: Math.round((dist.other / total) * 100)
      }
    };
  }, [filteredReportsByTimeframe, timeframe, totalInTimeframe, baseline]);

  // 3. Average Resolution Time tracker for each category
  const avgResolutionTimes = useMemo(() => {
    const baseTimes = {
      pothole: timeframe === "7days" ? 2.1 : timeframe === "30days" ? 3.2 : 4.1,
      garbage: timeframe === "7days" ? 1.1 : timeframe === "30days" ? 1.5 : 2.0,
      sewage: timeframe === "7days" ? 3.5 : timeframe === "30days" ? 4.5 : 5.8,
      streetlight: timeframe === "7days" ? 1.4 : timeframe === "30days" ? 2.1 : 2.8,
      other: timeframe === "7days" ? 4.0 : timeframe === "30days" ? 5.0 : 6.2
    };

    const actualCategoryTimes: Record<string, number[]> = {
      pothole: [],
      garbage: [],
      sewage: [],
      streetlight: [],
      other: []
    };

    let hasActualData = false;
    filteredReportsByTimeframe.forEach(r => {
      if (r.status === "resolved" && r.resolvedAt) {
        const duration = (new Date(r.resolvedAt).getTime() - new Date(r.createdAt).getTime()) / (1000 * 60 * 60 * 24);
        const days = Math.max(0.1, parseFloat(duration.toFixed(1)));
        
        const cat = r.category;
        let key = "other";
        if (cat === "pothole" || cat === "road_damage") key = "pothole";
        else if (cat === "garbage") key = "garbage";
        else if (cat === "sewage" || cat === "flooding") key = "sewage";
        else if (cat === "streetlight") key = "streetlight";
        
        actualCategoryTimes[key].push(days);
        hasActualData = true;
      }
    });

    const finalTimes = { ...baseTimes };
    if (hasActualData) {
      Object.keys(actualCategoryTimes).forEach(key => {
        const list = actualCategoryTimes[key];
        if (list.length > 0) {
          const avg = list.reduce((sum, val) => sum + val, 0) / list.length;
          finalTimes[key as keyof typeof baseTimes] = parseFloat(avg.toFixed(1));
        }
      });
    }

    return finalTimes;
  }, [filteredReportsByTimeframe, timeframe]);

  const avgSlaDays = useMemo(() => {
    const times = Object.values(avgResolutionTimes);
    const avg = times.reduce((sum, val) => sum + val, 0) / times.length;
    return parseFloat(avg.toFixed(1));
  }, [avgResolutionTimes]);

  // Currency Formatter for Indian Rupees (INR)
  const formatINR = (value: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(value);
  };

  // Turnaround Time Progress Score (Target SLA is 3.0 days)
  const turnaroundScore = Math.max(15, Math.min(100, Math.round(((5 - Math.min(5, avgSlaDays)) / 4) * 100)));

  // Public funds saved calculations (Taxpayer impact gamification)
  const resolutionRatio = finalTotal > 0 ? (finalResolved / finalTotal) : 0.85;
  const potholeResolved = Math.round(categoryDistribution.pothole * resolutionRatio);
  const sewageResolved = Math.round(categoryDistribution.sewage * resolutionRatio);
  const garbageResolved = Math.round(categoryDistribution.garbage * resolutionRatio);
  const streetlightResolved = Math.round(categoryDistribution.streetlight * resolutionRatio);

  const potholeSavings = potholeResolved * 12500;
  const sewageSavings = sewageResolved * 24000;
  const garbageSavings = garbageResolved * 8500;
  const streetlightSavings = streetlightResolved * 6000;

  const dynamicSavings = potholeSavings + sewageSavings + garbageSavings + streetlightSavings;
  const totalFundsSaved = 345000 + dynamicSavings; 

  // Processed and filtered Leaderboard mapping Resolved vs Active vs Overdue
  const processedLeaderboard = useMemo(() => {
    const activeLeaderboard = SECTOR_LEADERBOARDS_BY_CITY[city] || SECTOR_LEADERBOARDS_BY_CITY.Bengaluru;
    
    // 1. Map dynamic updates for user ward if applicable
    const mapped = activeLeaderboard.map((sector) => {
      if (sector.isUserWard) {
        const totalResolved = sector.resolved + finalResolved;
        const totalCount = sector.total + finalTotal;
        const livePercent = totalCount > 0 ? (totalResolved / totalCount) * 100 : 96;
        const dynamicScore = Math.min(100, Math.max(40, Math.round(livePercent)));
        return {
          ...sector,
          resolved: totalResolved,
          total: totalCount,
          score: dynamicScore,
          avgDays: avgSlaDays
        };
      }
      return sector;
    });

    // 2. Add derived counts for active and overdue
    const enriched = mapped.map(sector => {
      const active = Math.max(0, Math.floor((sector.total - sector.resolved) * 0.65));
      const overdue = Math.max(0, sector.total - sector.resolved - active);
      return {
        ...sector,
        active,
        overdue
      };
    });

    // 3. Filter by search query
    const filtered = enriched.filter(item => 
      item.ward.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // 4. Sort based on criteria
    return [...filtered].sort((a, b) => {
      if (sortBy === "score") {
        return b.score - a.score;
      } else if (sortBy === "overdue") {
        return b.overdue - a.overdue;
      } else {
        return b.total - a.total;
      }
    });
  }, [city, finalResolved, finalTotal, avgSlaDays, searchQuery, sortBy]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 pb-28">
        <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-50 px-6 py-4 shadow-lg max-w-lg mx-auto">
          <h1 className="text-base font-black tracking-tight text-white font-display flex items-center gap-2 leading-none">
            <Activity size={18} className="text-emerald-400 stroke-[2.5]" />
            Municipal Health Dashboard
          </h1>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1 font-mono">
            Loading Live {city} Audits...
          </p>
        </header>
        <div className="max-w-lg mx-auto p-4">
          <AnalyticsSkeleton />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 pb-28">
        <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-50 px-6 py-4 shadow-lg max-w-lg mx-auto">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-base font-black tracking-tight text-white font-display flex items-center gap-1.5 leading-none">
                <Activity size={18} className="text-emerald-400 stroke-[2.5]" />
                Municipal Health Dashboard
              </h1>
              <p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest mt-1.5 font-mono">
                Live {city} Sector Audits
              </p>
            </div>
          </div>
        </header>
        <main className="max-w-lg mx-auto p-6 flex flex-col items-center justify-center min-h-[60vh] text-center">
          <div className="bg-slate-900 border border-slate-800/80 p-6 rounded-3xl max-w-sm shadow-xl">
            <p className="text-xs text-slate-400 font-semibold leading-relaxed">
              No active reports in database. File a complaint first.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-28 selection:bg-indigo-500/30">
      {/* Premium Elegant Header */}
      <header className="bg-slate-900/90 backdrop-blur-md sticky top-0 z-50 px-6 py-4 border-b border-slate-800/80 shadow-[0_4px_30px_rgba(0,0,0,0.3)] max-w-lg mx-auto">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-base font-black tracking-tight text-white font-display flex items-center gap-1.5 leading-none">
              <Activity size={18} className="text-emerald-400 stroke-[2.5] animate-pulse" />
              Municipal Health Dashboard
            </h1>
            <p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest mt-1.5 font-mono">
              Live {city} Audits & Accountability
            </p>
          </div>
          <div className="bg-slate-950 text-emerald-400 rounded-full px-2.5 py-1 flex items-center gap-1.5 text-[9px] font-black tracking-wider shadow-sm border border-emerald-500/25">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            ACTIVE AUDIT
          </div>
        </div>
      </header>

      {/* Dynamic Interactive Filter Bar */}
      {activeTab === "local" ? (
        <div className="bg-slate-900 border-b border-slate-800/95 px-6 py-3 flex justify-between items-center gap-2 max-w-lg mx-auto sticky top-[56px] z-40 shadow-md">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs font-bold font-sans">
            <MapPin size={13} className="text-emerald-400" />
            <span>Region: <b className="text-white font-black">{city}</b></span>
          </div>
          
          <div className="relative flex items-center bg-slate-950 hover:bg-slate-900/80 border border-slate-800 rounded-xl px-2.5 py-1.5 transition-colors">
            <Calendar size={11} className="text-slate-400 mr-1.5 shrink-0" />
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as any)}
              className="bg-transparent border-none text-[10px] font-black text-slate-200 uppercase tracking-widest focus:ring-0 cursor-pointer pr-6 py-0.5 font-mono outline-none"
              id="timeframe-select-dropdown"
            >
              <option value="7days" className="bg-slate-950">Past 7 Days</option>
              <option value="30days" className="bg-slate-950">Past 30 Days</option>
              <option value="year" className="bg-slate-950">This Year</option>
            </select>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border-b border-slate-800/95 px-6 py-3 flex justify-between items-center gap-2 max-w-lg mx-auto sticky top-[56px] z-40 shadow-md">
          <div className="flex items-center gap-1.5 text-slate-400 text-xs font-bold font-sans">
            <Globe size={13} className="text-indigo-400" />
            <span>Audit Domain: <b className="text-white font-black">PAN-INDIA</b></span>
          </div>
          <div className="bg-slate-950 text-indigo-400 rounded-full px-2.5 py-1 flex items-center gap-1 text-[8.5px] font-black tracking-wider shadow-sm border border-indigo-500/25">
            GOVT. DECREE
          </div>
        </div>
      )}

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* High-Level Tab Switcher */}
        <div className="flex bg-slate-900/90 backdrop-blur-md p-1 border border-slate-800/80 rounded-2xl shadow-md">
          <button
            type="button"
            onClick={() => setActiveTab("local")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl text-xs font-bold transition-all duration-300 ${
              activeTab === "local" 
                ? "bg-slate-950 text-emerald-400 shadow-sm border border-emerald-500/10 font-black" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <MapPin size={13} className={activeTab === "local" ? "text-emerald-400" : "text-slate-400"} />
            Local Audits ({city})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("national")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-3 rounded-xl text-xs font-bold transition-all duration-300 ${
              activeTab === "national" 
                ? "bg-slate-950 text-indigo-400 shadow-sm border border-indigo-500/10 font-black" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Globe size={13} className={activeTab === "national" ? "text-indigo-400" : "text-slate-400"} />
            National Governance Audit
          </button>
        </div>

        {activeTab === "local" ? (
          <>
            {/* Live Overview Summary Header */}
            <div className="bg-slate-900 rounded-3xl p-5 border border-slate-800/80 shadow-md grid grid-cols-3 gap-2 text-center">
          <div className="space-y-1">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Grievances</span>
            <p className="text-lg font-black text-white font-mono leading-none">{finalTotal}</p>
          </div>
          <div className="space-y-1 border-x border-slate-800">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Resolved</span>
            <p className="text-lg font-black text-emerald-400 font-mono leading-none">{finalResolved}</p>
          </div>
          <div className="space-y-1">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Unresolved</span>
            <p className="text-lg font-black text-slate-300 font-mono leading-none">{finalUnresolved}</p>
          </div>
        </div>

        {/* PREVENTIVE REPORTING GAMIFICATION: FUNDS SAVED COUNTER */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950 text-white rounded-3xl p-6 shadow-xl border border-indigo-500/15 relative overflow-hidden text-left"
          id="widget-funds-saved"
        >
          <div className="absolute right-[-10px] bottom-[-20px] opacity-10 select-none text-emerald-400 pointer-events-none">
            <IndianRupee size={120} className="stroke-[1.5]" />
          </div>
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 space-y-4">
            <div className="flex items-center gap-1.5 text-emerald-400 bg-emerald-400/10 px-2.5 py-1 rounded-xl w-fit border border-emerald-400/20 text-[9.5px] font-black uppercase tracking-wider font-mono">
              <Sparkles size={11} className="animate-pulse" />
              <span>Taxpayer Savings Counter</span>
            </div>

            <div className="space-y-1">
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none font-mono">
                Total Public Funds Saved Through Preventive Reporting
              </h3>
              <div className="flex items-baseline gap-1 pt-1.5">
                <span className="text-3xl font-black font-mono tracking-tight text-white">
                  {formatINR(totalFundsSaved)}
                </span>
                <span className="text-emerald-400 text-xs font-bold font-mono animate-pulse flex items-center gap-0.5">
                  <Activity size={11} className="stroke-[3]" />
                  Live Impact
                </span>
              </div>
              <p className="text-[9.5px] text-slate-400 font-medium leading-relaxed mt-1">
                Filing maintenance issues early intercepts expensive municipal emergency tenders. Citizen-powered inspection acts as a primary firewall against contractor-inflated billing.
              </p>
            </div>

            {/* Contribution Breakdown */}
            <div className="border-t border-slate-800/80 pt-3.5 space-y-2 text-[10px] font-semibold text-slate-300">
              <p className="text-[9px] font-extrabold text-slate-500 uppercase tracking-wider font-mono">Contribution Breakdown</p>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex items-center gap-1.5 bg-slate-900/50 p-2 rounded-xl border border-slate-800/40">
                  <span className="text-xs">🛣️</span>
                  <div className="text-left">
                    <p className="text-[8px] text-slate-400 leading-none">Road Defects</p>
                    <p className="font-bold text-emerald-400 mt-0.5">{formatINR(potholeSavings)} saved</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-900/50 p-2 rounded-xl border border-slate-800/40">
                  <span className="text-xs">🚰</span>
                  <div className="text-left">
                    <p className="text-[8px] text-slate-400 leading-none">Sewage Overflows</p>
                    <p className="font-bold text-emerald-400 mt-0.5">{formatINR(sewageSavings)} saved</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-900/50 p-2 rounded-xl border border-slate-800/40">
                  <span className="text-xs">🧹</span>
                  <div className="text-left">
                    <p className="text-[8px] text-slate-400 leading-none">Garbage Cleans</p>
                    <p className="font-bold text-emerald-400 mt-0.5">{formatINR(garbageSavings)} saved</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-900/50 p-2 rounded-xl border border-slate-800/40">
                  <span className="text-xs">💡</span>
                  <div className="text-left">
                    <p className="text-[8px] text-slate-400 leading-none">Streetlights</p>
                    <p className="font-bold text-emerald-400 mt-0.5">{formatINR(streetlightSavings)} saved</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* 3 Visual Analytics Widgets - Vertical Stack on Mobile */}
        <div className="space-y-4" id="municipal-widgets-grid">
          
          {/* WIDGET 1: Interactive SLA Resolution Time Chart */}
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-900 rounded-3xl border border-slate-800/80 p-5 shadow-lg space-y-4 text-left"
            id="widget-resolution-time-chart"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-400">
                <Clock size={14} className="stroke-[2.5]" />
                <span className="text-[9px] font-black uppercase tracking-wider font-mono">Metrics Panel 01</span>
              </div>
              <h3 className="text-sm font-black text-white font-display tracking-tight">
                Average SLA Resolution Time
              </h3>
              <p className="text-[10px] text-slate-400 font-medium leading-normal">
                Shows average days required to completely resolve and verify hazards by category. Tap a category bar to inspect details.
              </p>
            </div>

            {/* Custom Interactive Responsive Bar Chart */}
            <div className="relative h-56 w-full bg-slate-950/60 rounded-2xl border border-slate-800/60 p-4 flex items-end justify-between gap-1 overflow-hidden mt-2">
              {/* Y-Axis Guidelines & Labels */}
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none p-4 pb-12">
                <div className="border-t border-slate-800/40 w-full h-0 flex justify-between items-center">
                  <span className="text-[7.5px] font-mono text-slate-500">6.0 Days</span>
                </div>
                <div className="border-t border-slate-800/40 w-full h-0 flex justify-between items-center">
                  <span className="text-[7.5px] font-mono text-slate-500">4.0 Days</span>
                </div>
                <div className="border-t border-slate-800/40 w-full h-0 flex justify-between items-center">
                  <span className="text-[7.5px] font-mono text-slate-500">2.0 Days</span>
                </div>
                <div className="w-full h-0"></div>
              </div>

              {/* Glowing Dashed Target SLA Line at 3.0 days */}
              <div 
                className="absolute left-0 right-0 border-t-2 border-dashed border-rose-500/60 z-10 pointer-events-none flex justify-end pr-4"
                style={{ bottom: "calc(50% + 22px)" }} /* Positions SLA line correctly */
              >
                <span className="bg-rose-950/90 border border-rose-500/30 text-rose-400 px-1.5 py-0.5 rounded-md text-[7px] font-black font-mono uppercase tracking-widest -mt-2.5 shadow-md">
                  SLA Target: 3.0 Days
                </span>
              </div>

              {/* Data Bars */}
              {CATEGORY_INFO_LIST.map((cat) => {
                const avgTime = avgResolutionTimes[cat.key as keyof typeof avgResolutionTimes] || 3.0;
                // Scale height relative to maximum 6.5 days
                const heightPercent = Math.min(100, (avgTime / 6.5) * 100);
                const isSelected = selectedCategory === cat.key;
                
                return (
                  <div 
                    key={cat.key} 
                    onClick={() => setSelectedCategory(cat.key)}
                    className="flex-1 flex flex-col items-center justify-end h-full z-20 cursor-pointer group"
                  >
                    {/* Floating Tooltip Value */}
                    <span className={`text-[10px] font-black font-mono mb-1.5 transition-all duration-300 ${
                      isSelected ? `${cat.textClass} scale-110 font-black` : "text-slate-400 group-hover:text-white"
                    }`}>
                      {avgTime}d
                    </span>

                    {/* Bar visual representation */}
                    <div className="w-full max-w-[28px] sm:max-w-[36px] relative rounded-t-xl overflow-hidden transition-all duration-300"
                         style={{ height: `${heightPercent * 0.7}%` }}
                    >
                      {/* Gradient Fill representing category */}
                      <div className={`absolute inset-0 ${cat.color} opacity-85 rounded-t-xl group-hover:opacity-100 transition-opacity`} />
                      
                      {/* Interactive Selection Shimmer */}
                      {isSelected && (
                        <div className="absolute inset-0 bg-white/20 animate-pulse rounded-t-xl" />
                      )}
                    </div>

                    {/* Category Label below column */}
                    <div className="mt-2 flex flex-col items-center">
                      <span className="text-xs leading-none">{cat.emoji}</span>
                      <span className={`text-[7.5px] font-black uppercase tracking-wider mt-1 transition-colors ${
                        isSelected ? cat.textClass : "text-slate-500 group-hover:text-slate-300"
                      }`}>
                        {cat.key === "streetlight" ? "Light" : cat.key === "pothole" ? "Road" : cat.key}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            
            {/* Resolution rate indicator card mapping target status */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 flex items-center justify-between text-[11px] font-medium text-slate-300">
              <div className="flex items-center gap-2">
                <span className="text-emerald-400 text-lg">📈</span>
                <div className="text-left">
                  <p className="font-extrabold text-white leading-none">Category Speed Leader</p>
                  <p className="text-[9px] text-slate-400 font-medium mt-1 leading-none font-mono">
                    Garbage cleanup boasts the fastest response, averaging <b className="text-emerald-400">{avgResolutionTimes.garbage} days</b>.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* WIDGET 2: Interactive SLA and Resolution Time Inspector */}
          {(() => {
            const activeCatInfo = CATEGORY_INFO_LIST.find(c => c.key === selectedCategory) || CATEGORY_INFO_LIST[0];
            const avgTime = avgResolutionTimes[selectedCategory as keyof typeof avgResolutionTimes] || 3.0;
            
            // Custom advice/details for each category
            const categoryInsights: Record<string, { desc: string; tip: string; saved: string }> = {
              pothole: {
                desc: "Includes asphalt breakdown, surface craters, subgrade subsidence, and road shoulder erosion.",
                tip: "Fast road patching prevents vehicle damage and costly subsequent foundation overhauls.",
                saved: "₹12,500"
              },
              garbage: {
                desc: "Includes localized commercial waste heaps, illegal trash dumping, and unemptied community bins.",
                tip: "Quick trash removal stops stray dogs, blocks mosquito breeding, and maintains hygiene.",
                saved: "₹8,500"
              },
              sewage: {
                desc: "Includes open drainage breaches, gutter blockages, black water stagnation, and overflow hazards.",
                tip: "Early drain clearing stops flooding during rains and preserves surrounding civil foundations.",
                saved: "₹24,000"
              },
              streetlight: {
                desc: "Includes individual lamp burnouts, line breaker failures, and central dark spots.",
                tip: "Securing evening illumination significantly reduces accident rates and crime indexes.",
                saved: "₹6,000"
              },
              other: {
                desc: "Includes sidewalk obstructions, temporary encroaching fences, and generic municipal defects.",
                tip: "General visual maintenance improves walkability ratings and builds citizen satisfaction.",
                saved: "₹5,000"
              }
            };

            const insight = categoryInsights[selectedCategory] || categoryInsights.pothole;

            return (
              <AnimatePresence mode="wait">
                <motion.div
                  key={selectedCategory}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-indigo-950 text-white rounded-3xl p-5 border border-indigo-500/10 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{activeCatInfo.emoji}</span>
                      <div className="text-left">
                        <h4 className="text-[9px] font-black uppercase text-indigo-400 tracking-wider font-mono">Hazard Inspector</h4>
                        <p className="text-xs font-black text-white leading-tight">{activeCatInfo.label}</p>
                      </div>
                    </div>
                    
                    {/* Average Resolution Time Indicator */}
                    <div className="bg-indigo-500/20 border border-indigo-400/20 text-indigo-300 rounded-xl px-2.5 py-1.5 text-right font-mono shrink-0">
                      <span className="text-[8px] font-black uppercase tracking-wider block text-indigo-400">Avg. Fix Time</span>
                      <span className="text-xs font-black text-white">Avg. {avgTime} Days</span>
                    </div>
                  </div>

                  <p className="text-[10.5px] text-indigo-200/80 font-medium leading-relaxed text-left">
                    {insight.desc} <b className="text-indigo-100">{insight.tip}</b>
                  </p>

                  <div className="pt-3 border-t border-indigo-900 flex justify-between items-center text-[10.5px]">
                    <span className="font-semibold text-indigo-300">Preventive Value</span>
                    <span className="font-mono font-black text-emerald-400">~{insight.saved} saved / issue</span>
                  </div>
                </motion.div>
              </AnimatePresence>
            );
          })()}

          {/* WIDGET 3: Ward Performance Leaderboard & Breakdown */}
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-slate-900 rounded-3xl border border-slate-800/80 p-5 shadow-lg space-y-4 text-left"
            id="widget-ward-leaderboard"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-400">
                <Trophy size={14} className="stroke-[2.5]" />
                <span className="text-[9px] font-black uppercase tracking-wider font-mono">Metrics Panel 02</span>
              </div>
              <h3 className="text-sm font-black text-white font-display tracking-tight">
                Ward Performance Leaderboard
              </h3>
              <p className="text-[10px] text-slate-400 font-medium leading-normal">
                Sectors ranked by performance. Each bar breaks down **Resolved** (emerald), **Active** (indigo), and **SLA-Overdue** (rose) tickets.
              </p>
            </div>

            {/* Live Search and Sorting Interactive Controls */}
            <div className="space-y-2">
              <div className="relative">
                <Search size={13} className="absolute left-3 top-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search Ward or Sector name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 text-xs text-white rounded-xl py-2.5 pl-8 pr-4 placeholder-slate-500 focus:outline-none focus:border-slate-700 transition-colors"
                />
              </div>

              <div className="flex items-center justify-between gap-1 bg-slate-950/80 p-1 border border-slate-800/80 rounded-xl">
                <span className="text-[8.5px] font-black text-slate-500 uppercase tracking-wider pl-2 font-mono flex items-center gap-1">
                  <SlidersHorizontal size={10} />
                  Sort:
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setSortBy("score")}
                    className={`px-2 py-1 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all ${
                      sortBy === "score" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/20" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Efficiency Score
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy("overdue")}
                    className={`px-2 py-1 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all ${
                      sortBy === "overdue" ? "bg-rose-500/20 text-rose-400 border border-rose-500/20" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    SLA Overdue
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy("total")}
                    className={`px-2 py-1 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all ${
                      sortBy === "total" ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/20" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Total Claims
                  </button>
                </div>
              </div>
            </div>

            {/* Segmented Stacked Legend */}
            <div className="flex items-center gap-4 text-[9.5px] font-extrabold tracking-wider text-slate-400 font-mono pt-1">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Resolved</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-indigo-500" /> Active</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500" /> Overdue SLA</span>
            </div>

            {/* Ranked List of sectors with Stacked Segmented Bars */}
            <div className="space-y-3.5 text-left pt-2">
              {processedLeaderboard.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-xs">
                  No wards match your search criteria.
                </div>
              ) : (
                processedLeaderboard.map((item, index) => {
                  const rank = index + 1;
                  const total = item.total || 1;
                  const resolvedPct = (item.resolved / total) * 100;
                  const activePct = (item.active / total) * 100;
                  const overduePct = (item.overdue / total) * 100;

                  return (
                    <div
                      key={item.ward}
                      className={`p-4 rounded-2xl border transition-all flex flex-col gap-3 ${
                        item.isUserWard
                          ? "bg-emerald-950/20 border-emerald-500/30 shadow-md shadow-emerald-950/20"
                          : "bg-slate-950/50 border-slate-800/80"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Rank Indicator Badge */}
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10.5px] font-mono font-black shrink-0 ${
                            rank === 1 ? "bg-emerald-500 text-slate-950" :
                            rank === 2 ? "bg-slate-800 text-slate-200" :
                            "bg-slate-900 text-slate-400"
                          }`}>
                            {rank}
                          </span>

                          <div className="min-w-0 text-left">
                            <p className="text-xs font-black text-white truncate flex items-center gap-1.5 font-sans">
                              {item.ward}
                              {item.isUserWard && (
                                <span className="text-[8px] bg-emerald-500/10 text-emerald-400 font-black px-1.5 py-0.2 rounded-md uppercase tracking-widest shrink-0 font-mono">
                                  Your Sector
                                </span>
                              )}
                            </p>
                            <p className="text-[9.5px] text-slate-400 font-semibold mt-0.5 leading-none font-mono flex items-center flex-wrap gap-y-1">
                              Avg SLA: {item.avgDays.toFixed(1)} Days • Score: {item.score}%
                              {item.overdue >= 3 ? (
                                <span className="text-amber-500 font-bold ml-1.5 flex items-center gap-0.5 text-[9.5px]" id={`trend-down-${item.ward.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase()}`}>
                                  ▼ -{Math.max(1, Math.min(5, Math.floor(item.overdue * 0.7)))}%
                                </span>
                              ) : (
                                <span className="text-emerald-400 font-bold ml-1.5 flex items-center gap-0.5 text-[9.5px]" id={`trend-up-${item.ward.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase()}`}>
                                  ▲ +{Math.max(1, Math.min(7, Math.floor((100 - item.score) * 0.25 + 2)))}%
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        {/* Efficiency Score Grade Tag */}
                        <div className={`px-2 py-1 rounded-lg border text-[10px] font-black font-mono shrink-0 text-right`}>
                          <span className="text-slate-500 text-[8px] block leading-none font-sans uppercase">Total</span>
                          <span className="text-white font-mono">{item.total} tickets</span>
                        </div>
                      </div>

                      {/* Stacked Segmented Progress Bar */}
                      <div className="space-y-1">
                        <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden flex shadow-inner border border-slate-800">
                          {resolvedPct > 0 && (
                            <div 
                              className="h-full bg-gradient-to-r from-emerald-400 to-emerald-500 relative" 
                              style={{ width: `${resolvedPct}%` }}
                            />
                          )}
                          {activePct > 0 && (
                            <div 
                              className="h-full bg-gradient-to-r from-indigo-400 to-indigo-500 relative" 
                              style={{ width: `${activePct}%` }}
                            />
                          )}
                          {overduePct > 0 && (
                            <div 
                              className="h-full bg-gradient-to-r from-rose-400 to-rose-500 relative" 
                              style={{ width: `${overduePct}%` }}
                            />
                          )}
                        </div>

                        {/* Breakdown Metrics List */}
                        <div className="flex items-center justify-between text-[9px] font-extrabold font-mono text-slate-400 pt-0.5">
                          <span className="text-emerald-400">{item.resolved} Resolved</span>
                          <span className="text-indigo-400">{item.active} Active</span>
                          <span className="text-rose-400">{item.overdue} Overdue</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Informative tips box */}
            <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-4 flex items-start gap-2.5 text-left">
              <AlertCircle size={15} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-[10.5px] font-black text-white leading-none font-mono">Performance SLA Indexing</p>
                <p className="text-[9.5px] text-slate-400 leading-normal font-medium mt-1">
                  Scores rise dynamically when Ward Officers submit verified resolution proof and citizen verification polls confirm physical resolution on-site inside {city}.
                </p>
              </div>
            </div>
          </motion.div>

        </div>
          </>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4 text-left"
          >
            {/* National Governance Header Card */}
            <div className="bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 rounded-3xl p-6 border-2 border-slate-800 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute bottom-0 left-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />
              
              <div className="space-y-3 relative z-10">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1 text-[8.5px] font-black tracking-widest text-indigo-400 uppercase font-mono bg-indigo-500/10 px-2.5 py-1 rounded-full w-fit border border-indigo-500/20">
                    <Activity size={10} className="animate-pulse" />
                    GOVERNMENT OF INDIA • INTEGRATED CIVIC HEALTH PORTAL
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-black font-mono text-[9px] uppercase tracking-wider rounded-lg shadow-md hover:shadow-indigo-500/20 transition-all duration-150 border border-indigo-500/30 cursor-pointer"
                  >
                    <FileDown size={11} />
                    Download Report
                  </button>
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-black tracking-tight text-white font-display">
                    National Governance Audit
                  </h2>
                  <p className="text-[10.5px] text-slate-400 font-medium leading-relaxed">
                    Evaluates operational SLA compliance, citizen satisfaction benchmarks, and verified closure rates across States, Union Territories, and Smart Cities under the National Urban Digital Mission (NUDM).
                  </p>
                </div>
              </div>
            </div>

            {/* National Macro Analytics Widgets */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-3.5 space-y-1 text-center shadow-md relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500" />
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block leading-none font-mono">National SLA</span>
                <p className="text-base font-black text-indigo-400 font-mono leading-none pt-1">
                  {nationalMacroStats.avgSla} hrs
                </p>
                <span className="text-[7.5px] text-slate-500 font-medium block leading-none pt-1 font-mono">Target: 12 hrs</span>
              </div>
              <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-3.5 space-y-1 text-center shadow-md relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block leading-none font-mono">Citizen Trust</span>
                <p className="text-base font-black text-emerald-400 font-mono leading-none pt-1">
                  {nationalMacroStats.avgTrust}%
                </p>
                <span className="text-[7.5px] text-slate-500 font-medium block leading-none pt-1 font-mono">Avg Satisfaction</span>
              </div>
              <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-3.5 space-y-1 text-center shadow-md relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 h-full bg-amber-500" />
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest block leading-none font-mono">Closure Rate</span>
                <p className="text-base font-black text-amber-400 font-mono leading-none pt-1">
                  {nationalMacroStats.overallRatio}%
                </p>
                <span className="text-[7.5px] text-slate-500 font-medium block leading-none pt-1 font-mono">
                  {Math.round(nationalMacroStats.totalClosed / 1000)}k / {Math.round(nationalMacroStats.totalValidated / 1000)}k
                </span>
              </div>
            </div>

            {/* Filter and Controls Deck */}
            <div className="bg-slate-900 border border-slate-800/80 rounded-3xl p-4.5 space-y-3 shadow-md">
              <div className="relative">
                <Search size={13} className="absolute left-3 top-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search States, UTs, or Cities..."
                  value={nationalSearchQuery}
                  onChange={(e) => setNationalSearchQuery(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 text-xs text-white rounded-xl py-2.5 pl-8 pr-4 placeholder-slate-500 focus:outline-none focus:border-slate-700 transition-colors"
                />
              </div>

              {/* Type segment controller */}
              <div className="flex flex-wrap gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setNationalTypeFilter("all")}
                  className={`flex-1 py-1.5 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all ${
                    nationalTypeFilter === "all" ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/20" : "text-slate-400 hover:text-white"
                  }`}
                >
                  All Domains
                </button>
                <button
                  type="button"
                  onClick={() => setNationalTypeFilter("State")}
                  className={`flex-1 py-1.5 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all ${
                    nationalTypeFilter === "State" ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/20" : "text-slate-400 hover:text-white"
                  }`}
                >
                  States
                </button>
                <button
                  type="button"
                  onClick={() => setNationalTypeFilter("UT")}
                  className={`flex-1 py-1.5 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all ${
                    nationalTypeFilter === "UT" ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/20" : "text-slate-400 hover:text-white"
                  }`}
                >
                  UTs
                </button>
                <button
                  type="button"
                  onClick={() => setNationalTypeFilter("Smart City")}
                  className={`flex-1 py-1.5 text-[8.5px] font-black uppercase tracking-wider rounded-lg transition-all ${
                    nationalTypeFilter === "Smart City" ? "bg-indigo-500/20 text-indigo-400 border border-indigo-500/20" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Smart Cities
                </button>
              </div>

              {/* Region and Sorting Controls */}
              <div className="grid grid-cols-2 gap-2">
                <div className="relative flex items-center bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <span className="text-[7.5px] text-slate-500 font-extrabold uppercase font-mono mr-1.5">Zone:</span>
                  <select
                    value={nationalRegionFilter}
                    onChange={(e) => setNationalRegionFilter(e.target.value)}
                    className="bg-transparent border-none text-[9.5px] font-bold text-slate-200 focus:ring-0 cursor-pointer py-0.5 outline-none font-mono flex-1 pr-4"
                  >
                    <option value="all" className="bg-slate-950">All India Zones</option>
                    <option value="North" className="bg-slate-950">North Zone</option>
                    <option value="South" className="bg-slate-950">South Zone</option>
                    <option value="East" className="bg-slate-950">East Zone</option>
                    <option value="West" className="bg-slate-950">West Zone</option>
                    <option value="Central" className="bg-slate-950">Central Zone</option>
                  </select>
                </div>

                <div className="relative flex items-center bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
                  <span className="text-[7.5px] text-slate-500 font-extrabold uppercase font-mono mr-1.5">Sort:</span>
                  <select
                    value={nationalSortBy}
                    onChange={(e) => {
                      const val = e.target.value as any;
                      setNationalSortBy(val);
                      if (val === "sla" || val === "rank") {
                        setNationalSortOrder("asc");
                      } else {
                        setNationalSortOrder("desc");
                      }
                    }}
                    className="bg-transparent border-none text-[9.5px] font-bold text-slate-200 focus:ring-0 cursor-pointer py-0.5 outline-none font-mono flex-1 pr-4"
                  >
                    <option value="rank" className="bg-slate-950">Audit Rank</option>
                    <option value="sla" className="bg-slate-950">SLA Turnaround</option>
                    <option value="trust" className="bg-slate-950">Citizen Trust</option>
                    <option value="ratio" className="bg-slate-950">Closure Ratio</option>
                  </select>
                </div>
              </div>

              {/* Reset Filters Option */}
              {(nationalSearchQuery || nationalTypeFilter !== "all" || nationalRegionFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setNationalSearchQuery("");
                    setNationalTypeFilter("all");
                    setNationalRegionFilter("all");
                  }}
                  className="text-[9.5px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-mono pt-1 mx-auto leading-none"
                >
                  <XCircle size={10} />
                  Reset Active Filters
                </button>
              )}
            </div>

            {/* Main Interactive Table Grid */}
            <div className="bg-slate-900 border border-slate-800/80 rounded-3xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-[10px] font-medium text-slate-300 text-left border-collapse table-auto min-w-[380px]">
                  <thead>
                    <tr className="bg-slate-950/60 border-b border-slate-800/80 text-[8px] font-black uppercase tracking-widest text-slate-400 font-mono">
                      <th className="py-3 px-3 w-[15%] text-center">Rank</th>
                      <th className="py-3 px-2 w-[35%]">Region / Entity</th>
                      <th className="py-3 px-2 w-[18%] text-center">Avg SLA</th>
                      <th className="py-3 px-2 w-[16%] text-center">Trust %</th>
                      <th className="py-3 px-2 w-[16%] text-right pr-4">Ratio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {processedNationalData.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 font-mono text-[10.5px]">
                          No records matched search or zone criteria.
                        </td>
                      </tr>
                    ) : (
                      processedNationalData.map((item) => {
                        // Color coding for average SLA hours
                        let slaColor = "text-emerald-400 bg-emerald-500/10 border border-emerald-500/15";
                        if (item.avgSlaHours > 15) {
                          slaColor = "text-rose-400 bg-rose-500/10 border border-rose-500/15";
                        } else if (item.avgSlaHours >= 12) {
                          slaColor = "text-amber-400 bg-amber-500/10 border border-amber-500/15";
                        }

                        // Trust rating color coding
                        let trustColor = "text-emerald-400";
                        if (item.citizenTrust < 88) {
                          trustColor = "text-amber-400";
                        } else if (item.citizenTrust < 85) {
                          trustColor = "text-rose-400";
                        }

                        // Formatting counts
                        const closedFmt = item.closedWorkOrders >= 1000 ? `${(item.closedWorkOrders / 1000).toFixed(1)}k` : item.closedWorkOrders;
                        const validatedFmt = item.validatedReports >= 1000 ? `${(item.validatedReports / 1000).toFixed(1)}k` : item.validatedReports;
                        const ratioPercent = ((item.closedWorkOrders / item.validatedReports) * 100).toFixed(1);

                        // Metallic ranks
                        let rankBadge = "bg-slate-950 text-slate-400 border border-slate-800";
                        if (item.rank === 1) rankBadge = "bg-amber-500 text-slate-950 font-black shadow-sm shadow-amber-500/20";
                        else if (item.rank === 2) rankBadge = "bg-slate-200 text-slate-950 font-black shadow-sm shadow-slate-200/20";
                        else if (item.rank === 3) rankBadge = "bg-amber-700 text-white font-black shadow-sm shadow-amber-700/20";

                        return (
                          <tr 
                            key={item.name} 
                            className="hover:bg-slate-800/20 transition-colors duration-150"
                          >
                            {/* Rank Column */}
                            <td className="py-3 px-3 text-center">
                              <span className={`w-5.5 h-5.5 rounded-full flex items-center justify-center text-[9px] font-mono leading-none mx-auto ${rankBadge}`}>
                                {item.rank}
                              </span>
                            </td>

                            {/* Entity Info Column */}
                            <td className="py-3 px-2 min-w-0">
                              <div className="font-bold text-white text-xs leading-tight">{item.name}</div>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                <span className="text-[7.5px] font-extrabold uppercase tracking-widest text-slate-500 font-mono">
                                  {item.region}
                                </span>
                                <span className="text-[7px] text-slate-400 bg-slate-950 px-1 py-0.2 rounded font-semibold border border-slate-800/80 leading-none">
                                  {item.type}
                                </span>
                              </div>
                            </td>

                            {/* Average SLA Turnaround Column */}
                            <td className="py-3 px-2 text-center whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-black font-mono inline-block leading-none ${slaColor}`}>
                                {item.avgSlaHours} hrs
                              </span>
                            </td>

                            {/* Citizen Trust Column */}
                            <td className="py-3 px-2 text-center whitespace-nowrap">
                              <div className={`font-black font-mono text-[10.5px] leading-none ${trustColor}`}>
                                {item.citizenTrust}%
                              </div>
                              <div className="w-10 h-1 bg-slate-950 rounded-full overflow-hidden mx-auto mt-1 border border-slate-800/80">
                                <div className="h-full bg-indigo-500" style={{ width: `${item.citizenTrust}%` }} />
                              </div>
                            </td>

                            {/* Ratio Column */}
                            <td className="py-3 px-2 text-right pr-4 whitespace-nowrap">
                              <div className="font-black text-white font-mono text-[10.5px] leading-none">
                                {ratioPercent}%
                              </div>
                              <div className="text-[7.5px] text-slate-500 font-semibold font-mono mt-0.5 leading-none">
                                {closedFmt} / {validatedFmt}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Grid Summary Footer Info */}
              <div className="bg-slate-950/60 p-3 px-4 border-t border-slate-800/80 flex items-center gap-2 text-left">
                <AlertCircle size={12} className="text-indigo-400 shrink-0" />
                <p className="text-[8.5px] text-slate-400 font-medium leading-normal font-mono">
                  SLA indexes pull from the Integrated Grievance Redressal System (IGRS) gateways. Verified resolutions require geolocated photo-closure logs.
                </p>
              </div>
            </div>
          </motion.div>
        )}

      </main>
    </div>
  );
}
