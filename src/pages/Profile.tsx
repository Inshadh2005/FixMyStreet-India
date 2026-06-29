import { useState, useEffect } from "react";
import { getReports, updateUserSettings, simulateReportStatus } from "../api";
import { useAuthStore } from "../store/authStore";
import { useLanguageStore, getActiveNativeLanguageConfig } from "../store/languageStore";
import { Report } from "../types";
import CivicScore from "../components/profile/CivicScore";
import ReportCard from "../components/reports/ReportCard";
import { ShieldCheck, Mail, Phone, Settings, Globe, LogOut, Award, Bell, Download, CheckCircle2, Camera, Upload, RefreshCw, X, ShieldAlert, Sparkles, User, FileText, MapPin, Search, Check } from "lucide-react";
import toast from "react-hot-toast";
import { requestPushPermission } from "../components/common/NotificationManager";
import { ReportFeedSkeleton } from "../components/common/Skeletons";
import { jsPDF } from "jspdf";

export default function Profile() {
  const { userProfile, logout, setUserProfile } = useAuthStore();
  const { language, toggleLanguage: storeToggleLanguage } = useLanguageStore();
  const [myReports, setMyReports] = useState<Report[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [activeTab, setActiveTab] = useState<"impact" | "my_reports">("impact");

  // Ward Officer Portal State
  const [wardOfficerMode, setWardOfficerMode] = useState(false);
  const [allReports, setAllReports] = useState<Report[]>([]);
  const [loadingAllReports, setLoadingAllReports] = useState(true);
  const [selectedReportToResolve, setSelectedReportToResolve] = useState<Report | null>(null);
  const [resolutionProofPhoto, setResolutionProofPhoto] = useState<string>("");
  const [resolutionRemarks, setResolutionRemarks] = useState<string>("");
  const [isSubmittingResolution, setIsSubmittingResolution] = useState(false);
  const [officerSearchQuery, setOfficerSearchQuery] = useState("");

  const loadAllReports = async () => {
    setLoadingAllReports(true);
    try {
      const feed = await getReports();
      setAllReports(feed);
    } catch (err) {
      console.error("Failed to load officer portal tickets", err);
    } finally {
      setLoadingAllReports(false);
    }
  };

  useEffect(() => {
    if (wardOfficerMode) {
      loadAllReports();
    }
  }, [wardOfficerMode]);



  useEffect(() => {
    async function loadMyFeed() {
      if (!userProfile) return;
      try {
        const feed = await getReports();
        // Filter reports submitted by current logged-in user
        const filtered = feed.filter((r) => r.reporterId === userProfile.uid);
        setMyReports(filtered);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingReports(false);
      }
    }
    loadMyFeed();
  }, [userProfile]);

  const exportToPDF = () => {
    try {
      const doc = new jsPDF("p", "mm", "a4");
      
      // Brand Colors
      const primaryColor = [79, 70, 229]; // Indigo-600
      const textColor = [15, 23, 42]; // Slate-900
      const grayText = [71, 85, 105]; // Slate-600
      const lightGray = [248, 250, 252]; // Slate-50
      const borderColor = [226, 232, 240]; // Slate-200

      let y = 15;

      // --- Header Banner ---
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(15, y, 180, 28, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("CIVIC VOICE PORTAL — BBMP BANGALORE", 20, y + 8);

      doc.setFontSize(16);
      doc.text("Citizen Civic Impact & Report Summary", 20, y + 18);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text(`Generated on: ${new Date().toLocaleString()}`, 130, y + 8);
      
      y += 36;

      // --- Profile Info / Metadata ---
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("CITIZEN PROFILE INFORMATION", 15, y);
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.line(15, y + 2, 195, y + 2);
      y += 8;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.text("Name:", 15, y);
      doc.setFont("helvetica", "normal");
      doc.text(userProfile.displayName || "N/A", 30, y);

      doc.setFont("helvetica", "bold");
      doc.text("Email:", 110, y);
      doc.setFont("helvetica", "normal");
      doc.text(userProfile.email || "N/A", 125, y);

      y += 6;

      doc.setFont("helvetica", "bold");
      doc.text("Civic Score:", 15, y);
      doc.setFont("helvetica", "normal");
      doc.text(`${userProfile.civicScore || 0} Points`, 38, y);

      doc.setFont("helvetica", "bold");
      doc.text("Role:", 110, y);
      doc.setFont("helvetica", "normal");
      doc.text(userProfile.role === "authority" ? "BBMP Officer" : "Citizen", 125, y);

      y += 12;

      // --- Statistics Summary Row ---
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("SUMMARY STATISTICS", 15, y);
      doc.line(15, y + 2, 195, y + 2);
      y += 8;

      const total = myReports.length;
      const resolved = myReports.filter(r => r.status === "resolved").length;
      const inProgress = myReports.filter(r => r.status === "in_progress").length;
      const pending = myReports.filter(r => r.status === "open").length;
      const priorityCount = myReports.filter(r => r.isHighPriority).length;

      // Render Stats Box
      doc.setFillColor(lightGray[0], lightGray[1], lightGray[2]);
      doc.rect(15, y, 180, 20, "F");
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.rect(15, y, 180, 20, "S");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("Total Filed", 25, y + 7);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(total.toString(), 25, y + 15);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("Resolved", 65, y + 7);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(16, 185, 129); // Green
      doc.text(resolved.toString(), 65, y + 15);

      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("In Progress", 105, y + 7);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(245, 158, 11); // Amber
      doc.text(inProgress.toString(), 105, y + 15);

      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text("High Priority", 150, y + 7);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(239, 68, 68); // Red
      doc.text(priorityCount.toString(), 150, y + 15);

      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      y += 28;

      // --- Filed Complaints Section Header ---
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("DETAILED RECORD OF FILED ISSUES", 15, y);
      doc.line(15, y + 2, 195, y + 2);
      y += 8;

      if (myReports.length === 0) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(10);
        doc.text("No complaints filed by this user.", 15, y);
      } else {
        myReports.forEach((report) => {
          // Calculate dynamic height required for title and description
          const maxTextWidth = 165; // margin left/right are 15, content card has padding
          const titleLines = doc.splitTextToSize(report.title, maxTextWidth);
          const descLines = doc.splitTextToSize(report.description || "No description provided", maxTextWidth);
          
          // Count comments, satisfaction rate
          let satRatingText = "";
          let satFeedbackLines: string[] = [];
          if (report.resolutionSatisfaction) {
            const stars = "★".repeat(report.resolutionSatisfaction.rating) + "☆".repeat(5 - report.resolutionSatisfaction.rating);
            satRatingText = `Satisfaction Rating: ${stars} (${report.resolutionSatisfaction.rating}/5)`;
            if (report.resolutionSatisfaction.feedback) {
              satFeedbackLines = doc.splitTextToSize(`Feedback: "${report.resolutionSatisfaction.feedback}"`, maxTextWidth - 10);
            }
          }

          const titleHeight = titleLines.length * 4;
          const descHeight = descLines.length * 3.5;
          const satHeight = (satRatingText ? 4 : 0) + (satFeedbackLines.length ? satFeedbackLines.length * 3.5 : 0);
          
          // Base padding + metadata spacing
          const cardHeight = 16 + titleHeight + descHeight + satHeight + 8;

          // Check if card fits on page, else addPage
          if (y + cardHeight > 275) {
            doc.addPage();
            y = 20; // reset y on new page
            
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.setTextColor(textColor[0], textColor[1], textColor[2]);
            doc.text("DETAILED RECORD OF FILED ISSUES (CONTINUED)", 15, y);
            doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
            doc.line(15, y + 2, 195, y + 2);
            y += 8;
          }

          // Card box borders & shadows (simulate left border for status colors)
          doc.setFillColor(lightGray[0], lightGray[1], lightGray[2]);
          doc.rect(15, y, 180, cardHeight, "F");
          doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
          doc.rect(15, y, 180, cardHeight, "S");

          // Status Indicator left block
          let statusColor = [239, 68, 68]; // Red (pending)
          if (report.status === "resolved") statusColor = [16, 185, 129]; // Green
          else if (report.status === "in_progress") statusColor = [245, 158, 11]; // Amber

          doc.setFillColor(statusColor[0], statusColor[1], statusColor[2]);
          doc.rect(15, y, 1.5, cardHeight, "F");

          // Report Category & ID Line
          doc.setTextColor(grayText[0], grayText[1], grayText[2]);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(8);
          const dateStr = new Date(report.createdAt).toLocaleDateString();
          doc.text(`[ID: ${report.id.substring(0, 8).toUpperCase()}] — CATEGORY: ${report.category.toUpperCase().replace(/_/g, " ")} — FILED: ${dateStr}`, 19, y + 5);

          // Status badge string on top right
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.5);
          if (report.status === "resolved") {
            doc.setTextColor(16, 185, 129);
            doc.text("RESOLVED", 175, y + 5);
          } else if (report.status === "in_progress") {
            doc.setTextColor(245, 158, 11);
            doc.text("IN PROGRESS", 170, y + 5);
          } else {
            doc.setTextColor(239, 68, 68);
            doc.text("PENDING", 177, y + 5);
          }

          // Title
          doc.setTextColor(textColor[0], textColor[1], textColor[2]);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(9.5);
          let titleY = y + 10;
          titleLines.forEach((line: string) => {
            doc.text(line, 19, titleY);
            titleY += 4;
          });

          // Description
          doc.setTextColor(grayText[0], grayText[1], grayText[2]);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8.5);
          let descY = titleY + 1;
          descLines.forEach((line: string) => {
            doc.text(line, 19, descY);
            descY += 3.5;
          });

          // Satisfaction ratings
          let satY = descY + 2;
          if (satRatingText) {
            doc.setTextColor(245, 158, 11); // Amber for rating
            doc.setFont("helvetica", "bold");
            doc.setFontSize(8);
            doc.text(satRatingText, 19, satY);
            satY += 4;

            if (satFeedbackLines.length) {
              doc.setTextColor(grayText[0], grayText[1], grayText[2]);
              doc.setFont("helvetica", "italic");
              doc.setFontSize(8);
              satFeedbackLines.forEach((line: string) => {
                doc.text(line, 24, satY);
                satY += 3.5;
              });
            }
          }

          // Metadata footer row
          doc.setTextColor(textColor[0], textColor[1], textColor[2]);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.5);
          const priorityStr = report.isHighPriority ? "⚠️ HIGH PRIORITY" : "STANDARD PRIORITY";
          const upvoteStr = `👍 ${report.upvotes} Upvotes`;
          const commentStr = `💬 ${report.commentsCount} Comments`;
          const locationStr = `📍 ${report.location.address}`;
          
          const footerY = y + cardHeight - 3;
          doc.setFont("helvetica", "bold");
          doc.text(priorityStr, 19, footerY);
          doc.setFont("helvetica", "normal");
          doc.text(`${upvoteStr}   |   ${commentStr}   |   ${locationStr.substring(0, 50)}${locationStr.length > 50 ? "..." : ""}`, 55, footerY);

          y += cardHeight + 4;
        });
      }

      doc.save(`BBMP_Complaint_Summary_${userProfile.displayName?.replace(/\s+/g, "_")}.pdf`);
      toast.success("PDF report history exported successfully! 📄");
    } catch (err) {
      console.error("PDF export error:", err);
      toast.error("Failed to export PDF summary. Please try again.");
    }
  };



  const handleToggleNotifications = async () => {
    if (!userProfile) return;
    const nextVal = !userProfile.notificationsEnabled;

    if (nextVal) {
      const granted = await requestPushPermission();
      if (!granted) {
        toast.error("Push notifications blocked by browser. In-app alerts will be active!");
      } else {
        toast.success("Push Alerts Enabled!");
      }
    } else {
      toast.success("Push Alerts Disabled.");
    }

    try {
      const updatedUser = await updateUserSettings({ notificationsEnabled: nextVal });
      setUserProfile(updatedUser);
    } catch (e) {
      toast.error("Failed to update notification preference");
    }
  };

  const PRESET_PROOF_PHOTOS = [
    {
      label: "Road Repaired",
      url: "https://images.unsplash.com/photo-1515162305285-0293e4767cc2?w=600",
      icon: "🛣️"
    },
    {
      label: "Garbage Cleared",
      url: "https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?w=600",
      icon: "🧹"
    },
    {
      label: "Streetlight Repaired",
      url: "https://images.unsplash.com/photo-1542856391-010fb87dcfed?w=600",
      icon: "💡"
    },
    {
      label: "Drainage Fixed",
      url: "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=600",
      icon: "🚰"
    }
  ];

  const handleResolutionPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setResolutionProofPhoto(reader.result as string);
        toast.success("Resolution proof photo attached! 📸");
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitResolution = async () => {
    if (!selectedReportToResolve) return;
    if (!resolutionProofPhoto) {
      toast.error("Please provide or select a Resolution Proof Photo");
      return;
    }

    setIsSubmittingResolution(true);
    try {
      const remarks = resolutionRemarks.trim() || `Civic issue resolved by Ward Officer. Verification proof uploaded.`;
      
      // Use simulateReportStatus to guarantee updates bypass strict session authority rules during demo testing
      await simulateReportStatus(
        selectedReportToResolve.id,
        "resolved",
        remarks,
        resolutionProofPhoto
      );

      toast.success("Ticket status updated to RESOLVED! Community Verification is now active on the main feed. ❇️");

      // Reset state and close modal
      setSelectedReportToResolve(null);
      setResolutionProofPhoto("");
      setResolutionRemarks("");

      // Refresh the reports list
      loadAllReports();
    } catch (err) {
      console.error(err);
      toast.error("Failed to update status. Please try again.");
    } finally {
      setIsSubmittingResolution(false);
    }
  };

  if (!userProfile) return null;

  return (
    <div className="min-h-screen bg-slate-50 pb-28 animate-fade-in">
      {/* Profile Header Details */}
      <div className="bg-white border-b border-slate-205 p-6 pt-10 shadow-[0_2px_12px_rgba(15,23,42,0.02)] max-w-lg mx-auto">
        <div className="flex items-center gap-5">
          <img
            src={userProfile.photoURL || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"}
            alt={userProfile.displayName}
            className="w-16 h-16 rounded-full object-cover border-2 border-indigo-600 shadow-md shadow-indigo-500/10 flex-shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-lg font-black text-slate-900 tracking-tight leading-none font-display">
                {userProfile.displayName}
              </h2>
              {userProfile.role === "authority" && (
                <span className="bg-indigo-100 text-indigo-700 text-[9px] font-black uppercase px-2 py-0.5 rounded-full border border-indigo-200 flex items-center gap-0.5 leading-none">
                  <ShieldCheck size={10} className="stroke-[2.5]" /> BBMP Officer
                </span>
              )}
            </div>
            
            <p className="text-xs text-slate-500 mt-2 flex items-center gap-1 font-medium">
              <Mail size={12} className="text-slate-400" />
              {userProfile.email}
            </p>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1 font-medium">
              <Phone size={12} className="text-slate-400" />
              {userProfile.phone || "No phone added"}
            </p>
          </div>
        </div>

        {/* Setting Switch tabs */}
        <div className="flex border-t border-slate-100 mt-6 pt-3">
          <button
            onClick={() => setActiveTab("impact")}
            className={`flex-1 py-2.5 text-xs font-bold border-b-2 text-center transition-all ${
              activeTab === "impact"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            My Impact Score
          </button>
          <button
            onClick={() => setActiveTab("my_reports")}
            className={`flex-1 py-2.5 text-xs font-bold border-b-2 text-center transition-all ${
              activeTab === "my_reports"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            My Filed Reports ({myReports.length})
          </button>
        </div>
      </div>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Professional Administrative Switcher Card */}
        <div className="bg-slate-900 text-white rounded-3xl p-5 border border-slate-800 shadow-md relative overflow-hidden" id="admin-switcher-card">
          <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/10 to-transparent opacity-50 pointer-events-none" />
          
          <div className="flex items-center justify-between gap-4 relative z-10">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
                <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-400">
                  Administrative Terminal
                </h3>
              </div>
              <h4 className="text-sm font-black text-white mt-1 leading-tight">
                Ward Officer Portal
              </h4>
              <p className="text-[10px] text-slate-400 mt-1 leading-normal font-medium">
                Toggle to view assigned municipal tickets, update resolutions, and upload field completion proofs.
              </p>
            </div>
            
            <button
              onClick={() => {
                setWardOfficerMode(!wardOfficerMode);
                toast.success(
                  !wardOfficerMode 
                    ? "Access Granted: Ward Officer Portal initialized. 🎙️👮" 
                    : "Returned to Citizen Civic Dashboard"
                );
              }}
              className={`px-4 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all duration-300 flex items-center gap-1.5 shrink-0 cursor-pointer ${
                wardOfficerMode
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20 animate-pulse"
                  : "bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700"
              }`}
              id="ward-officer-toggle-btn"
            >
              <ShieldCheck size={14} className={wardOfficerMode ? "animate-bounce" : ""} />
              <span>{wardOfficerMode ? "ACTIVE" : "ENTER"}</span>
            </button>
          </div>
        </div>

        {wardOfficerMode ? (
          <div className="space-y-4 animate-fade-in" id="ward-officer-portal-dashboard">
            {/* Officer Info & Banner */}
            <div className="bg-gradient-to-br from-indigo-950 to-slate-900 text-white p-5 rounded-3xl border border-indigo-900/50 shadow-md relative overflow-hidden">
              <div className="absolute top-0 right-0 p-3 opacity-10">
                <ShieldCheck size={120} />
              </div>
              <div className="relative z-10 space-y-1">
                <span className="bg-indigo-500/30 text-indigo-300 text-[8px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border border-indigo-400/20 inline-block">
                  Authorized Personnel Only
                </span>
                <h3 className="text-sm font-black tracking-tight pt-1 font-display">
                  Ward Officer Action Hub
                </h3>
                <p className="text-[10px] text-slate-300 font-medium leading-normal">
                  Bengaluru Ward 42 (Shantala Nagar) Municipal Dispatch & Active Resolution Desk.
                </p>
                <div className="flex items-center gap-3 pt-3 border-t border-slate-800 text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                  <span className="flex items-center gap-1">
                    <FileText size={12} className="text-indigo-400" />
                    {allReports.filter(r => r.status !== 'resolved').length} Active Tickets
                  </span>
                  <span className="w-1 h-1 rounded-full bg-slate-500" />
                  <span className="flex items-center gap-1">
                    <MapPin size={11} className="text-indigo-400" />
                    BBMP Division
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Search & Refresh Panel */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search assigned tickets by title or ID..."
                  value={officerSearchQuery}
                  onChange={(e) => setOfficerSearchQuery(e.target.value)}
                  className="w-full bg-white border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-2xl pl-10 pr-4 py-3 text-xs font-bold outline-hidden shadow-xs text-slate-800 placeholder-slate-400"
                />
              </div>
              <button
                onClick={loadAllReports}
                disabled={loadingAllReports}
                className="p-3 bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl text-slate-600 active:scale-95 transition-all cursor-pointer shadow-xs shrink-0 flex items-center justify-center"
                title="Refresh Tickets"
              >
                <RefreshCw size={14} className={`stroke-[2.5] ${loadingAllReports ? "animate-spin text-indigo-600" : ""}`} />
              </button>
            </div>

            {/* Assigned Tickets Feed */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Assigned Tickets
                </span>
                <span className="text-[9px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded-md">
                  Priority Sorted
                </span>
              </div>

              {loadingAllReports ? (
                <div className="space-y-3">
                  {[1, 2].map((n) => (
                    <div key={n} className="bg-white rounded-3xl p-5 border border-slate-200 animate-pulse space-y-3">
                      <div className="h-3 bg-slate-100 rounded-md w-1/3" />
                      <div className="h-4 bg-slate-100 rounded-md w-3/4" />
                      <div className="h-10 bg-slate-100 rounded-md w-full" />
                    </div>
                  ))}
                </div>
              ) : (
                (() => {
                  const prioritySorted = allReports
                    .filter(r => r.status !== 'resolved')
                    .sort((a, b) => {
                      const getPriorityScore = (report: Report) => {
                        const localTags = report.tags || (report.aiClassification?.additionalTags || []);
                        const hasCriticalTag = localTags.some(tag => {
                          const norm = tag.toUpperCase().replace(/^#/, '');
                          return norm === "CRITICAL_OVERDUE" || norm === "IMMEDIATE HAZARD";
                        });
                        if (report.severity === 'CRITICAL_OVERDUE' || hasCriticalTag) return 5;
                        if (report.severity === 'critical') return 4;
                        if (report.isHighPriority) return 3;
                        if (report.severity === 'high') return 2;
                        if (report.severity === 'medium') return 1;
                        return 0;
                      };
                      const scoreA = getPriorityScore(a);
                      const scoreB = getPriorityScore(b);
                      if (scoreA !== scoreB) return scoreB - scoreA;
                      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                    })
                    .filter(r => {
                      if (!officerSearchQuery) return true;
                      return (
                        r.title.toLowerCase().includes(officerSearchQuery.toLowerCase()) ||
                        r.id.toLowerCase().includes(officerSearchQuery.toLowerCase()) ||
                        r.category.toLowerCase().includes(officerSearchQuery.toLowerCase())
                      );
                    });

                  if (prioritySorted.length === 0) {
                    return (
                      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3">
                        <span className="text-4xl block">🎉</span>
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">No Pending Assigned Tickets</h4>
                        <p className="text-xs text-slate-400 leading-normal max-w-xs mx-auto">
                          All assigned municipal tickets in your ward are currently resolved. Check back later for new citizen reports!
                        </p>
                      </div>
                    );
                  }

                  return prioritySorted.map((report) => {
                    const localTags = report.tags || (report.aiClassification?.additionalTags || []);
                    const isHighPriorityTag = report.severity === "CRITICAL_OVERDUE" || localTags.some(tag => {
                      const norm = tag.toUpperCase().replace(/^#/, '');
                      return norm === "CRITICAL_OVERDUE" || norm === "IMMEDIATE HAZARD";
                    });

                    return (
                      <div 
                        key={report.id}
                        className={`bg-white rounded-3xl p-5 border shadow-xs space-y-4 transition-all hover:border-slate-300 relative overflow-hidden ${
                          isHighPriorityTag 
                            ? "border-red-400 bg-red-50/10 shadow-[0_0_15px_rgba(239,68,68,0.05)]" 
                            : "border-slate-200"
                        }`}
                      >
                        {isHighPriorityTag && (
                          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-500 to-orange-500 animate-pulse" />
                        )}

                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <span className="text-[9px] font-mono font-bold text-slate-450 uppercase tracking-wider block">
                              ID: {report.id.substring(0, 8).toUpperCase()} • SHANTALA NAGAR
                            </span>
                            <h4 className="text-xs font-black text-slate-900 font-display leading-tight tracking-tight">
                              {report.title}
                            </h4>
                          </div>

                          <div className="flex flex-col items-end shrink-0 gap-1">
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                              report.status === "in_progress"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : report.status === "acknowledged"
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : "bg-slate-50 text-slate-600 border-slate-200"
                            }`}>
                              {report.status.replace("_", " ")}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                          {report.description}
                        </p>

                        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                          <MapPin size={11} className="text-indigo-600" />
                          <span className="truncate">{report.location.address}</span>
                        </div>

                        {/* Interactive Section for Critical tags / Immediate Hazards */}
                        {isHighPriorityTag ? (
                          <div className="bg-red-50/80 border border-red-200/80 rounded-2xl p-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <ShieldAlert size={14} className="text-red-600 shrink-0" />
                              <span className="text-[10px] font-black uppercase tracking-wider text-red-800 truncate">
                                Critical Hazard
                              </span>
                            </div>
                            <button
                              onClick={() => setSelectedReportToResolve(report)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider rounded-xl flex items-center gap-1.5 active:scale-95 transition-all shadow-sm shadow-emerald-500/10 cursor-pointer shrink-0"
                            >
                              <span>Mark as Resolved</span>
                              <CheckCircle2 size={12} className="stroke-[3]" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                              Standard Priority Work Order
                            </span>
                            <button
                              onClick={() => setSelectedReportToResolve(report)}
                              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black uppercase tracking-wider rounded-xl flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                            >
                              <span>Mark as Resolved</span>
                              <CheckCircle2 size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  });
                })()
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {activeTab === "impact" ? (
              <div className="space-y-4">
                <CivicScore 
                  score={userProfile.civicScore} 
                  userBadges={userProfile.badges} 
                  myReports={myReports}
                  reportsCount={userProfile.reportsCount}
                />

                {/* Simple Localization language switcher card */}
                <div className="bg-white rounded-3xl border border-slate-205 p-5 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-slate-400 border-b border-slate-100 pb-2.5">
                    <Settings size={14} className="stroke-[2.5] text-indigo-600" />
                    <span className="text-xs font-bold uppercase tracking-wider block">App Customization</span>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-bold text-slate-800 leading-tight">Translate Language</h4>
                      <p className="text-[10px] text-slate-400 mt-1 leading-normal font-medium">Toggle regional native language translations</p>
                    </div>
                    {(() => {
                      const config = getActiveNativeLanguageConfig();
                      return (
                        <button
                          onClick={() => {
                            const wasEnglish = language === "en";
                            storeToggleLanguage();
                            toast.success(wasEnglish ? config.successMsg : "Language set to English!");
                          }}
                          className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 rounded-xl text-xs font-bold active:scale-95 transition-all bg-slate-50 shrink-0"
                        >
                          <Globe size={12} className="stroke-[2.5]" />
                          {language !== "en" ? `${config.nativeName} Active` : `Set to ${config.nativeName}`}
                        </button>
                      );
                    })()}
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-bold text-slate-800 leading-tight">Push Notifications</h4>
                      <p className="text-[10px] text-slate-400 mt-1 leading-normal font-medium">Receive real-time alerts when report status changes</p>
                    </div>
                    <button
                      onClick={handleToggleNotifications}
                      className={`flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-bold active:scale-95 transition-all shrink-0 ${
                        userProfile.notificationsEnabled
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <Bell size={12} className="stroke-[2.5]" />
                      {userProfile.notificationsEnabled ? "Enabled" : "Disabled"}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-bold text-slate-800 leading-tight">Sign out of profile</h4>
                      <p className="text-[10px] text-slate-400 mt-1 leading-normal font-medium">Logout from current testing session</p>
                    </div>
                    <button
                      onClick={() => {
                        logout();
                        toast.success("Signed out of profile session");
                      }}
                      className="flex items-center gap-1 px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 rounded-xl text-xs font-bold border border-red-100 active:scale-95 transition-all shrink-0"
                    >
                      <LogOut size={12} className="stroke-[2.5]" />
                      Logout
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {loadingReports ? (
                  <ReportFeedSkeleton count={2} />
                ) : myReports.length > 0 ? (
                  <>
                    {/* Export Report History Card Banner */}
                    <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in" id="pdf-export-banner">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                          <span>📄</span>
                          <span>Export Filed Complaints</span>
                        </h3>
                        <p className="text-[10px] text-slate-500 font-semibold mt-1 leading-normal">
                          Download a certified PDF document summarizing your entire local civic engagement and filed issue status.
                        </p>
                      </div>
                      <button
                        onClick={exportToPDF}
                        className="flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-extrabold active:scale-95 transition-all shadow-md shadow-indigo-500/10 shrink-0 w-full sm:w-auto justify-center cursor-pointer"
                        id="export-pdf-btn"
                      >
                        <Download size={13} className="stroke-[2.5]" />
                        <span>Export (PDF)</span>
                      </button>
                    </div>

                    {myReports.map((report) => <ReportCard key={report.id} report={report} />)}
                  </>
                ) : (
                  <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center space-y-3">
                    <span className="text-4xl block">📋</span>
                    <h4 className="text-sm font-bold text-slate-800 font-display">No reports filed yet</h4>
                    <p className="text-xs text-slate-500 mt-1 leading-normal max-w-xs mx-auto">
                      You haven't filed any municipal complaints from this account. Spot a pothole or overflowing garbage? Start reporting!
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Resolution Proof Upload Modal Dialog Overlay */}
      {selectedReportToResolve && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[9999] flex items-end sm:items-center justify-center p-4 overflow-y-auto animate-fade-in" id="resolution-proof-modal">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden flex flex-col max-h-[90vh] sm:max-h-none" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <span className="text-base">❇️</span>
                <div>
                  <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                    Submit Resolution Proof
                  </h3>
                  <p className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
                    ID: {selectedReportToResolve.id.substring(0, 8).toUpperCase()}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => {
                  setSelectedReportToResolve(null);
                  setResolutionProofPhoto("");
                  setResolutionRemarks("");
                }}
                className="p-1.5 bg-white hover:bg-slate-100 rounded-full border border-slate-200 text-slate-500 active:scale-95 transition-all cursor-pointer"
              >
                <X size={14} className="stroke-[2.5]" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Ticket Title
                </span>
                <p className="text-xs font-extrabold text-slate-800 bg-slate-50 p-3 rounded-2xl border border-slate-150">
                  {selectedReportToResolve.title}
                </p>
              </div>

              {/* Upload Proof Area */}
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  1. Resolution Proof Photo <span className="text-red-500">*</span>
                </label>
                
                {resolutionProofPhoto ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-250 aspect-video group">
                    <img 
                      src={resolutionProofPhoto} 
                      alt="Resolution Proof" 
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setResolutionProofPhoto("")}
                      className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-all cursor-pointer"
                    >
                      <X size={14} className="stroke-[2.5]" />
                    </button>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-slate-250 rounded-2xl p-6 text-center space-y-2 bg-slate-50 hover:bg-slate-100 transition-colors relative">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleResolutionPhotoUpload}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center border border-slate-200 mx-auto shadow-xs text-indigo-600">
                      <Camera size={16} />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-xs font-black text-slate-700">Upload Field Proof Photo</p>
                      <p className="text-[9px] text-slate-400 font-bold">PNG, JPG or Camera Capture</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Preset Choice Grid */}
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  OR: Use Testing Presets (Instant Mock)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {PRESET_PROOF_PHOTOS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setResolutionProofPhoto(preset.url);
                        toast.success(`Mock proof loaded: ${preset.label} ✅`);
                      }}
                      className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-all hover:bg-slate-50 active:scale-97 cursor-pointer ${
                        resolutionProofPhoto === preset.url
                          ? "border-indigo-600 bg-indigo-50/20 shadow-xs"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <span className="text-base leading-none">{preset.icon}</span>
                      <div className="min-w-0">
                        <p className="text-[9.5px] font-black text-slate-800 truncate leading-tight">
                          {preset.label}
                        </p>
                        <p className="text-[8px] text-slate-400 font-medium">Click to select</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Notes / Remarks */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  2. Resolution Remarks
                </label>
                <textarea
                  value={resolutionRemarks}
                  onChange={(e) => setResolutionRemarks(e.target.value)}
                  placeholder="Enter resolution notes (e.g. Quick-asphalt filling completed, ward cleared...)"
                  className="w-full bg-white border border-slate-200 rounded-2xl p-3 text-xs font-medium outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 min-h-[70px] text-slate-800 placeholder-slate-400"
                />
              </div>
            </div>

            {/* Modal Footer actions */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedReportToResolve(null);
                  setResolutionProofPhoto("");
                  setResolutionRemarks("");
                }}
                className="flex-1 py-3 border border-slate-200 text-slate-600 rounded-2xl text-xs font-bold hover:bg-slate-100 active:scale-95 transition-all text-center cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitResolution}
                disabled={isSubmittingResolution}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider active:scale-95 transition-all flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/15 cursor-pointer disabled:opacity-50"
              >
                {isSubmittingResolution ? (
                  <>
                    <RefreshCw size={12} className="animate-spin" />
                    <span>Resolving...</span>
                  </>
                ) : (
                  <>
                    <Check size={13} className="stroke-[3]" />
                    <span>Confirm Resolution</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
