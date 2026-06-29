import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getReportDetail, upvoteReport, addComment, simulateReportStatus, updateReportPriority, estimateResolutionTime, submitResolutionSatisfaction, submitResolutionVote, invalidateAnalyticsCache } from "../api";
import { Report, Comment, ResolutionEstimate } from "../types";
import { useAuthStore } from "../store/authStore";
import StatusTimeline from "../components/reports/StatusTimeline";
import Spinner from "../components/common/Spinner";
import { CATEGORY_DETAILS, SEVERITY_COLORS, STATUS_COLORS } from "../components/reports/ReportCard";
import ReportStatusIndicator from "../components/reports/ReportStatusIndicator";
import { getWorkOrderInfo } from "../utils/workOrder";
import ShareCardGenerator from "../components/reports/ShareCardGenerator";
import SlaTracker, { getSLAForReport, formatDuration } from "../components/reports/SlaTracker";
import { ChevronLeft, ThumbsUp, MessageSquare, Share2, MapPin, Eye, Clock, ShieldAlert, Sparkles, Send, X, Copy, Check, Star, User, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { useLanguageStore } from "../store/languageStore";
import { useNotificationStore } from "../store/notificationStore";
import { useOfflineStore } from "../store/offlineStore";
import { useLocationStore } from "../store/locationStore";
import { getJurisdictionInfo } from "../utils/jurisdictionRouter";
import { motion, AnimatePresence } from "motion/react";
import ResolutionTimelapse from "../components/reports/ResolutionTimelapse";

export default function ReportDetails() {
  const { t } = useLanguageStore();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { fetchNotifications } = useNotificationStore();
  const { isOnline, addOfflineVote, pendingVotes } = useOfflineStore();
  const { userProfile } = useAuthStore();
  const currentUserId = userProfile?.uid;

  const [report, setReport] = useState<(Report & { comments: Comment[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasVoted, setHasVoted] = useState(false);
  const [showPlusOne, setShowPlusOne] = useState(false);
  const [isResolvedVoting, setIsResolvedVoting] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [commenting, setCommenting] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [showResolutionSandboxForm, setShowResolutionSandboxForm] = useState(false);
  const [selectedResolvedImage, setSelectedResolvedImage] = useState("https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=600");
  const [customResolvedImage, setCustomResolvedImage] = useState("");
  const [resolutionNote, setResolutionNote] = useState("Street repairs completed and area cleared.");

  const [estimate, setEstimate] = useState<ResolutionEstimate | null>(null);
  const [loadingEstimate, setLoadingEstimate] = useState(false);

  const [surveyRating, setSurveyRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [surveyFeedback, setSurveyFeedback] = useState("");
  const [submittingSurvey, setSubmittingSurvey] = useState(false);

  const locState = useLocationStore();
  const { coordinates: storeCoords } = locState;
  const activeCity = locState?.city || "Bengaluru";
  const jur = getJurisdictionInfo(activeCity, storeCoords);
  const reportJur = report
    ? getJurisdictionInfo(report.location?.city || activeCity, report.location, report.category)
    : jur;
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        (error) => {
          console.warn("Could not get current location for verification", error);
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 10000 }
      );
    }
  }, []);

  const getDistanceInMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371000; // Radius of the earth in meters
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const isWithinProximity = (() => {
    if (!report) return false;
    const rLat = report.location?.lat;
    const rLng = report.location?.lng;
    const uLat = userLocation?.lat ?? storeCoords?.lat;
    const uLng = userLocation?.lng ?? storeCoords?.lng;

    if (typeof rLat !== "number" || typeof rLng !== "number") return false;
    if (typeof uLat !== "number" || typeof uLng !== "number") return false;

    const dist = getDistanceInMeters(uLat, uLng, rLat, rLng);
    return dist <= 100;
  })();

  const handleSurveySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || surveyRating === 0) return;
    setSubmittingSurvey(true);
    try {
      const updated = await submitResolutionSatisfaction(id, surveyRating, surveyFeedback);
      setReport(updated as any);
      toast.success("Thank you! Your feedback has been submitted successfully. 🌟");
    } catch (err) {
      toast.error("Failed to submit resolution satisfaction survey.");
    } finally {
      setSubmittingSurvey(false);
    }
  };

  const fetchEstimate = async (reportId: string) => {
    setLoadingEstimate(true);
    try {
      const est = await estimateResolutionTime(reportId);
      setEstimate(est);
    } catch (err) {
      console.error("Failed to fetch resolution estimate:", err);
    } finally {
      setLoadingEstimate(false);
    }
  };

  const triggerSimulation = async (nextStatus: string, customNote?: string, customImage?: string) => {
    if (!id || !report) return;
    setIsSimulating(true);
    try {
      const finalNote = customNote || `Status changed to ${nextStatus.replace("_", " ")} via Notification Sandbox Demo`;
      const updated = await simulateReportStatus(
        id,
        nextStatus,
        finalNote,
        customImage
      );
      setReport({
        ...report,
        status: updated.status,
        statusHistory: updated.statusHistory,
        resolvedImage: updated.resolvedImage,
        resolvedAt: updated.resolvedAt,
      });
      toast.success(`Simulation: Status set to ${nextStatus.replace("_", " ")}!`);
      // Force instant fetch of new status update push notifications!
      try {
        await fetchNotifications();
      } catch (e) {}
    } catch (err) {
      toast.error("Failed to simulate status update");
    } finally {
      setIsSimulating(false);
    }
  };

  const togglePriority = async () => {
    if (!id || !report) return;
    const nextPriority = !report.isHighPriority;
    try {
      const updated = await updateReportPriority(id, nextPriority);
      setReport({
        ...report,
        isHighPriority: updated.isHighPriority,
      });
      if (nextPriority) {
        toast.success("Report marked as High Priority Safety Hazard! ⚠️");
      } else {
        toast.success("Removed High Priority status.");
      }
      // Re-fetch estimate on priority change
      fetchEstimate(id);
    } catch (err) {
      toast.error("Failed to update report priority status.");
    }
  };

  // Deep Link Sharing states
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    async function loadDetail() {
      if (!id) return;
      try {
        const activeCity = useLocationStore.getState().city;
        const data = await getReportDetail(id, activeCity);
        const isVoteQueued = pendingVotes.includes(id);
        const effectiveVoted = isVoteQueued ? !data.hasVoted : !!data.hasVoted;
        const effectiveUpvotes = isVoteQueued ? (data.hasVoted ? data.upvotes - 1 : data.upvotes + 1) : data.upvotes;

        setReport({
          ...data,
          upvotes: effectiveUpvotes,
        });
        setHasVoted(effectiveVoted);
        fetchEstimate(id);
      } catch (err) {
        toast.error("Failed to load complaint details");
      } finally {
        setLoading(false);
      }
    }
    loadDetail();
  }, [id, pendingVotes]);

  const handleUpvote = async () => {
    if (!id || !report) return;

    if (!isOnline) {
      addOfflineVote(report.id);
      
      const nextVoted = !hasVoted;
      setHasVoted(nextVoted);
      setReport({
        ...report,
        upvotes: nextVoted ? report.upvotes + 1 : report.upvotes - 1,
      });
      return;
    }

    try {
      const result = await upvoteReport(id);
      setHasVoted(result.hasVoted);
      setReport({
        ...report,
        upvotes: result.upvotes,
      });
      invalidateAnalyticsCache(); // Invalidate analytics cache in background
      if (result.hasVoted) {
        setShowPlusOne(true);
        setTimeout(() => setShowPlusOne(false), 1200);
        toast.success("Upvoted! +2 impact points for reporter! 👍");
      } else {
        toast.success("Upvote removed");
      }
    } catch (err) {
      toast.error("Failed to toggle upvote");
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !newComment.trim() || !report) return;
    setCommenting(true);
    try {
      const comment = await addComment(id, newComment);
      setReport({
        ...report,
        comments: [...report.comments, comment],
        commentsCount: report.commentsCount + 1,
      });
      setNewComment("");
      toast.success("Comment posted!");
    } catch (err) {
      toast.error("Failed to post comment");
    } finally {
      setCommenting(false);
    }
  };

  const deepLink = window.location.href;
  const wardName = report?.location.ward ? `Ward ${report.location.ward}` : "our community";
  const categoryLabel = report ? (CATEGORY_DETAILS[report.category]?.label || report.category) : "";
  const categoryEmoji = report ? (CATEGORY_DETAILS[report.category]?.emoji || "🚨") : "🚨";

  const preformattedMessage = `🚨 URGENT CIVIC ISSUE IN ${wardName.toUpperCase()} 🚨

📢 Complaint: ${report?.title}
📍 Location: ${report?.location.address}
🏷️ Category: ${categoryEmoji} ${categoryLabel}
⚠️ Urgency: ${report?.severity.toUpperCase()}

Please upvote and share this report so our local ward officers and community can take immediate action!
👉 View and support here: ${deepLink}

#FixMyStreetIndia #CivicAction #CleanIndia`;

  const handleCopyMessage = () => {
    navigator.clipboard.writeText(preformattedMessage);
    setCopiedMessage(true);
    toast.success("Pre-formatted message copied! Paste on social media to share! 📋");
    setTimeout(() => setCopiedMessage(false), 2000);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(deepLink);
    setCopiedLink(true);
    toast.success("Deep link copied to clipboard! 🔗");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleShare = () => {
    setIsShareModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-center p-4">
        <span className="text-5xl block">⚠️</span>
        <h3 className="font-bold text-slate-800 tracking-tight font-display mt-2">Report not found</h3>
        <button
          onClick={() => navigate("/")}
          className="mt-4 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold"
        >
          Back to Home
        </button>
      </div>
    );
  }

  const cat = CATEGORY_DETAILS[report.category] || CATEGORY_DETAILS.other;
  const categoryKey = `category_${report.category}` as any;
  const translatedCategoryLabel = t(categoryKey) !== String(categoryKey) ? t(categoryKey) : cat.label;

  const hasHighPriorityTag = report.tags?.some(tag => {
    const normalized = tag.toUpperCase().replace(/^#/, '');
    return normalized === "CRITICAL_OVERDUE" || normalized === "IMMEDIATE HAZARD";
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-28 animate-fade-in">
      {/* Top Header sticky bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 px-6 py-4 flex items-center justify-between shadow-[0_2px_12px_rgba(15,23,42,0.02)] max-w-lg mx-auto">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-xl active:scale-95 transition-all"
        >
          <ChevronLeft size={20} className="stroke-[2.5]" />
        </button>
        <span className="text-sm font-extrabold tracking-tight text-slate-900 font-display uppercase tracking-wider">
          Complaint: {report.id.replace("report_", "#")}
        </span>
        <div className="w-8 h-8" />
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Full Image Gallery Container (Before & After for Resolved, standard for others) */}
        {report.status === "resolved" ? (
          <div className="space-y-3.5">
            {report.resolvedImage ? (
              <ResolutionTimelapse
                beforeImage={(report.images && report.images[0]?.url) || "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=600"}
                afterImage={report.resolvedImage}
                reportTitle={report.title}
              />
            ) : (
              <div className="grid grid-cols-2 gap-3" id="before-after-block">
                {/* Left Side: Before */}
                <div className="relative rounded-3xl overflow-hidden shadow-sm border border-slate-200 bg-slate-100 aspect-[4/3] flex flex-col justify-between">
                  {report.images && report.images[0] ? (
                    <img
                      src={report.images[0].url}
                      alt="Original complaint (Before)"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-slate-100">
                      <span className="text-3xl mb-1">{cat.emoji}</span>
                      <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider">No original photo</span>
                    </div>
                  )}
                  {/* Before Tag */}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-red-600 text-white shadow-md border border-red-700">
                    Before
                  </span>
                </div>

                {/* Right Side: After / Fixed */}
                <div className="relative rounded-3xl overflow-hidden shadow-sm border border-slate-200 bg-slate-50 aspect-[4/3] flex flex-col justify-between">
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-slate-50 border-2 border-dashed border-slate-200">
                    <span className="text-2xl mb-1">⏳</span>
                    <span className="text-[10px] text-slate-500 font-black leading-tight">
                      Awaiting municipal photo verification.
                    </span>
                    <span className="text-[8px] text-slate-400 font-extrabold mt-1.5 uppercase tracking-widest block">
                      Resolution pending upload
                    </span>
                  </div>
                  {/* Fixed Tag */}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-md border border-emerald-700">
                    Fixed
                  </span>
                </div>
              </div>
            )}

            {/* Quick Status / Severity indicators beneath Before & After */}
            <div className="flex items-center justify-between px-1 flex-wrap gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <ReportStatusIndicator status={report.status} isVerified={report.isVerified} layout="badge" size="sm" className="shadow-sm" />
                {report.status === "resolved" && (() => {
                  const { refTag, team } = getWorkOrderInfo(report.id, report.category, report.location?.ward);
                  return (
                    <div 
                      className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-50/80 border border-emerald-200/60 rounded-md text-[8.5px] font-mono font-bold text-emerald-800 shadow-2xs select-none max-w-[200px] truncate"
                      title={`Official Government Work Order Receipt: ${refTag} | Completed by ${team}`}
                    >
                      <span className="text-emerald-600 font-extrabold shrink-0">🎫 {refTag}</span>
                      <span className="text-emerald-300">|</span>
                      <span className="truncate" title={team}>{team}</span>
                    </div>
                  );
                })()}
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wide border shadow-sm ${SEVERITY_COLORS[report.severity]}`}>
                  {report.severity}
                </span>
              </div>
              {report.resolvedAt && (
                <span className="text-[10px] text-emerald-700 font-black bg-emerald-50 border border-emerald-100 px-3 py-1 rounded-full uppercase tracking-wider">
                  Resolved {new Date(report.resolvedAt).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>
        ) : report.images && report.images[0] ? (
          <div className="relative rounded-3xl overflow-hidden shadow-sm border border-slate-200">
            <img
              src={report.images[0].url}
              alt={report.title}
              className="w-full aspect-[4/3] object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute top-3 right-3 flex items-center gap-1.5 flex-wrap justify-end">
              <ReportStatusIndicator status={report.status} isVerified={report.isVerified} layout="badge" size="sm" className="shadow" />
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wide border shadow ${SEVERITY_COLORS[report.severity]}`}>
                {report.severity}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl bg-white aspect-[4/3] flex flex-col items-center justify-center border border-slate-200 shadow-sm text-center p-6">
            <span className="text-6xl mb-2">{cat.emoji}</span>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">{translatedCategoryLabel}</span>
          </div>
        )}

        {/* High Priority Warning Banner */}
        {report.isHighPriority && (
          <div className="bg-red-50 border border-red-100 rounded-3xl p-5 flex items-start gap-3.5 shadow-sm animate-pulse">
            <span className="text-2xl mt-0.5">⚠️</span>
            <div className="space-y-1">
              <h3 className="text-xs font-black text-red-800 uppercase tracking-wider">High Priority Safety Hazard</h3>
              <p className="text-[10px] text-red-700/90 font-semibold leading-relaxed">
                This report involves an immediate safety risk (e.g. downed wire, active road crater, flooding). Local civic departments have been alerted for priority dispatch.
              </p>
            </div>
          </div>
        )}

        {/* SLA Escalated Warning Banner */}
        {report.isEscalated && (
          <div className="bg-amber-50 border border-red-200 rounded-3xl p-5 flex items-start gap-3.5 shadow-sm animate-pulse">
            <span className="text-2xl mt-0.5">🚨</span>
            <div className="space-y-1">
              <h3 className="text-xs font-black text-red-800 uppercase tracking-wider">SLA OVERDUE: Escalated to {reportJur.officialDesignation}</h3>
              <p className="text-[10px] text-red-700/90 font-semibold leading-relaxed">
                This grievance has exceeded its standard municipal resolution SLA threshold. Responsibility has been automatically escalated to the {reportJur.officialDesignation} and regional executive engineer for immediate intervention.
              </p>
            </div>
          </div>
        )}

        {/* Core Info Details Card */}
        <div className={`rounded-3xl p-6 border shadow-sm space-y-4 ${
          hasHighPriorityTag 
            ? "border-red-400 bg-red-50/30 shadow-[0_0_15px_rgba(239,68,68,0.1)]" 
            : "bg-white border-slate-200"
        }`}>
          <div className="flex items-center gap-1.5 text-indigo-600">
            <span className="text-lg">{cat.emoji}</span>
            <span className="text-[10px] font-black uppercase tracking-wider">{translatedCategoryLabel}</span>
          </div>

          <h2 className="text-lg font-bold tracking-tight text-slate-900 leading-snug font-display flex items-center gap-1.5">
            {hasHighPriorityTag && (
              <AlertTriangle size={18} className="text-red-500 stroke-[2.5] flex-shrink-0" />
            )}
            {report.title}
          </h2>

          {report.status === "resolved" && (() => {
            const { refTag, team } = getWorkOrderInfo(report.id, report.category, report.location?.ward);
            return (
              <div className="bg-emerald-50/30 border-2 border-dashed border-emerald-300 rounded-2xl p-4.5 space-y-3 relative overflow-hidden my-3 shadow-3xs">
                {/* Official watermarked-style background */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-bl-[100px] -mr-8 -mt-8 pointer-events-none flex items-center justify-center text-4xl select-none font-bold opacity-20 rotate-12">
                  ✓
                </div>
                
                <div className="flex items-center justify-between gap-2 border-b border-dashed border-emerald-250 pb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm select-none">🎫</span>
                    <h4 className="text-[10.5px] font-black uppercase tracking-widest text-slate-600">
                      Govt Work Order Receipt
                    </h4>
                  </div>
                  <div className="text-[9px] font-mono font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                    Verified Resolution
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5 text-[10.5px] font-medium text-slate-600 font-sans">
                  <div>
                    <span className="text-[8.5px] text-slate-400 font-extrabold uppercase tracking-wider block mb-0.5">
                      Order Reference
                    </span>
                    <strong className="text-slate-800 font-mono text-[11px] font-extrabold bg-slate-100 px-1.5 py-0.5 rounded border border-slate-250">
                      {refTag}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[8.5px] text-slate-400 font-extrabold uppercase tracking-wider block mb-0.5">
                      Assigned Ward Agency
                    </span>
                    <span className="text-slate-800 font-bold block leading-snug">
                      {reportJur.authorityName}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-[8.5px] text-slate-400 font-extrabold uppercase tracking-wider block mb-0.5">
                      Contractor / Municipal Crew Team
                    </span>
                    <span className="text-emerald-800 font-extrabold bg-emerald-50/80 border border-emerald-100/80 px-2 py-1 rounded-lg block leading-relaxed">
                      🛠️ {team}
                    </span>
                  </div>
                </div>

                <div className="border-t border-dashed border-emerald-250 pt-2.5 flex justify-between items-center text-[9px] text-slate-400 font-mono">
                  <span>MUNICIPAL DESPATCH STATUS: CLOSED SUCCESS</span>
                  <span className="font-extrabold text-emerald-600 uppercase tracking-widest">● AUDITED</span>
                </div>
              </div>
            );
          })()}

          <div className="flex items-center gap-3 bg-slate-50 border border-slate-150 p-3 rounded-2xl" id="details-reporter-profile">
            {report.isAnonymous || report.anonymous ? (
              <div className="w-8 h-8 rounded-full bg-slate-200 border border-slate-300 flex items-center justify-center text-slate-600 shadow-inner select-none" title="Reported Anonymously">
                <User size={14} className="stroke-[2.5]" />
              </div>
            ) : (
              <img
                src={report.reporterPhoto || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"}
                alt={report.reporterName}
                className="w-8 h-8 rounded-full object-cover border border-slate-200"
              />
            )}
            <div className="flex-1 min-w-0">
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-0.5 leading-none">
                Reporter Identity
              </span>
              {report.isAnonymous || report.anonymous ? (
                <span className="inline-flex items-center bg-slate-200 text-slate-700 border border-slate-300 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider leading-none">
                  Anonymous Citizen
                </span>
              ) : (
                <span className="text-xs font-bold text-slate-800 truncate block leading-none">
                  {report.reporterName}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 text-xs text-slate-500 border-t border-b border-slate-100 py-3.5">
            <div className="flex items-start gap-2">
              <MapPin size={14} className="text-slate-400 stroke-[2] mt-0.5" />
              <span className="font-medium">{report.location.address}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock size={14} className="text-slate-400 stroke-[2]" />
              <span className="font-medium">
                Reported on{" "}
                {new Date(report.createdAt).toLocaleDateString("en-IN", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </span>
            </div>
            {report.location.ward && (
              <div className="flex items-center gap-2">
                <ShieldAlert size={14} className="text-slate-400 stroke-[2]" />
                <span className="font-medium">Jurisdiction: <strong className="text-slate-700">{report.location.ward}</strong></span>
              </div>
            )}
          </div>

          {/* Visual Step-by-Step Progress Timeline & SLA Countdown */}
          {(() => {
            const sla = getSLAForReport(report);
            const deadlineAt = new Date(new Date(report.createdAt).getTime() + sla.hours * 60 * 60 * 1000);
            const formattedDeadline = deadlineAt.toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });
            const isResolved = report.status === "resolved" || report.status === "closed";

            return (
              <div className="border-t border-slate-100 pt-4 space-y-4" id="progress-timeline-container">
                <div className="space-y-1">
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">
                    Current Dispatch Status & Progression
                  </span>
                  <ReportStatusIndicator status={report.status} isVerified={report.isVerified} layout="stepper" className="py-2" />
                </div>

                {/* Countdown / Estimated Completion details */}
                <div className={`p-4 rounded-2xl border ${
                  isResolved 
                    ? "bg-emerald-50 border-emerald-100 text-emerald-800" 
                    : report.status === "in_progress"
                    ? "bg-amber-50 border-amber-200 text-amber-800 animate-pulse"
                    : "bg-slate-50 border-slate-200 text-slate-700"
                } flex items-start gap-2.5 text-xs`}>
                  <span className="text-lg mt-0.5">⏱️</span>
                  <div className="space-y-1 flex-1">
                    <div className="font-bold flex items-center justify-between gap-1.5 flex-wrap">
                      <span className="uppercase tracking-wider text-[9px] text-slate-400 font-extrabold">Estimated Turnaround</span>
                      <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-slate-200 text-[9px] font-black uppercase tracking-wide shadow-xs">
                        {cat.label}: {sla.hours} Hours
                      </span>
                    </div>
                    
                    {report.status === "in_progress" ? (
                      <p className="text-[10px] leading-relaxed font-bold text-amber-700 mt-1">
                        🚧 <strong className="font-extrabold text-amber-800">Work in Progress!</strong> Expected resolution by <strong className="font-extrabold text-amber-900">{formattedDeadline}</strong>.
                      </p>
                    ) : isResolved ? (
                      <p className="text-[10px] leading-relaxed font-bold text-emerald-700 mt-1">
                        🎉 <strong className="font-extrabold text-emerald-800">Resolved!</strong> This issue has been verified and fully fixed.
                      </p>
                    ) : (
                      <p className="text-[10px] leading-relaxed font-semibold text-slate-600 mt-1">
                        Expected resolution by <strong className="font-semibold text-slate-800">{formattedDeadline}</strong>. Standard dispatch SLA is active.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {!isOnline && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden shadow-inner relative" id="offline-static-map">
              {/* SVG Map Grid Background */}
              <div className="relative h-44 w-full bg-slate-100 flex flex-col items-center justify-center overflow-hidden">
                {/* Grid Lines */}
                <div className="absolute inset-0 opacity-[0.06] pointer-events-none bg-[linear-gradient(to_right,#000_1px,transparent_1px),linear-gradient(to_bottom,#000_1px,transparent_1px)] bg-[size:24px_24px]" />
                
                {/* Radar Scan Circle */}
                <div className="absolute w-32 h-32 rounded-full border border-indigo-400/20 animate-ping opacity-75 pointer-events-none" />
                <div className="absolute w-16 h-16 rounded-full border border-indigo-500/10 pointer-events-none" />
                
                {/* Mock streets/roads layout to feel like a real stylized minimal map */}
                <svg className="absolute inset-0 w-full h-full text-slate-300 stroke-2 fill-none opacity-30" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <path d="M-10,30 Q30,50 110,20" className="stroke-slate-200 stroke-[3]" />
                  <path d="M20,-10 Q50,60 40,110" className="stroke-slate-200 stroke-[2]" />
                  <path d="M0,75 L100,65" className="stroke-slate-200 stroke-[1.5]" />
                  <circle cx="45" cy="52" r="6" className="fill-indigo-100/40 stroke-indigo-300/40" />
                </svg>

                {/* Map Marker Pin */}
                <div className="relative z-10 flex flex-col items-center">
                  <div className="relative">
                    <div className="absolute -inset-1 bg-red-500 rounded-full blur-sm opacity-50 animate-pulse" />
                    <div className="bg-red-500 text-white p-2 rounded-full shadow-lg border-2 border-white relative">
                      <MapPin size={16} className="fill-white/20 stroke-[2.5]" />
                    </div>
                  </div>
                  {/* Status label under marker */}
                  <div className="mt-2 bg-slate-900/95 text-[9px] text-slate-100 font-bold px-2 py-1 rounded-md shadow-md border border-slate-700 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>GPS FIXED</span>
                  </div>
                </div>

                {/* Corner Tags */}
                <div className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-slate-900/80 backdrop-blur-xs rounded-lg text-[9px] font-black uppercase tracking-wider text-slate-200 border border-slate-700/50 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  Offline Map Placeholder
                </div>

                {/* Coordinates Badge */}
                <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-white/95 border border-slate-200 rounded-lg text-[9px] font-mono font-bold text-slate-600 shadow-xs flex items-center gap-1">
                  <span>LAT: {(report.location.lat ?? 0).toFixed(6)}</span>
                  <span className="text-slate-300">|</span>
                  <span>LNG: {(report.location.lng ?? 0).toFixed(6)}</span>
                </div>
              </div>

              {/* Informative explanation */}
              <div className="p-3 bg-slate-50 border-t border-slate-200/60 flex items-start gap-2">
                <span className="text-[14px] mt-0.5 select-none">📴</span>
                <div className="space-y-0.5">
                  <h5 className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                    Geographic Location Saved
                  </h5>
                  <p className="text-[9.5px] text-slate-500 font-semibold leading-relaxed">
                    This offline static visual outlines the coordinates captured during the original registration for {report.location.ward || "this complaint"}. Fully interactive GIS map data will automatically resume once connection is detected.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Reporter Description
            </span>
            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              {report.description || "No detailed description was provided by the reporter."}
            </p>
          </div>

          {report.governmentResponse && (
            <div className="bg-slate-50/90 border-2 border-slate-200 border-l-4 border-l-amber-500 rounded-3xl p-5 space-y-3.5 shadow-xs relative overflow-hidden mt-2" id="government-response-card">
              <div className="absolute top-0 right-0 w-24 h-24 bg-amber-50 rounded-full blur-2xl opacity-60 pointer-events-none"></div>
              
              <div className="flex items-center justify-between gap-2 flex-wrap relative z-10">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm select-none">🏛️</span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                    Official Administrative Action
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-150 pt-3 relative z-10">
                <p className="text-xs text-slate-800 leading-relaxed font-semibold italic bg-white/45 p-3 rounded-2xl border border-slate-100 shadow-3xs">
                  "{report.governmentResponse.message}"
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-2 border-t border-slate-100 relative z-10">
                <div className="w-8 h-8 rounded-full bg-amber-50 flex items-center justify-center font-extrabold text-xs text-amber-700 border border-amber-200 shadow-inner uppercase">
                  {report.governmentResponse.officerName.slice(0, 2)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h5 className="text-[11px] font-extrabold text-slate-900 leading-none truncate">
                      {report.governmentResponse.officerName}
                    </h5>
                    <div className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100/80 text-amber-900 text-[8px] font-black uppercase tracking-wider border border-amber-250 shadow-3xs">
                      <span className="w-1 h-1 rounded-full bg-amber-600 animate-pulse"></span>
                      Verified Ward Official
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 font-bold mt-1 leading-none truncate">
                    {report.governmentResponse.designation} • <span className="text-slate-400 font-semibold">{report.governmentResponse.department}</span>
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider block">
                    Updated
                  </span>
                  <span className="text-[10px] text-slate-500 font-bold mt-0.5 block">
                    {new Date(report.governmentResponse.updatedAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>
            </div>
          )}

          {report.tags && report.tags.length > 0 && (
            <div className="pt-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                Classification Tags
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {report.tags.map((tag) => {
                  const norm = tag.toUpperCase().replace(/^#/, '');
                  const isCriticalTag = norm === "CRITICAL_OVERDUE" || norm === "IMMEDIATE HAZARD";
                  return (
                    <span 
                      key={tag} 
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold border shadow-2xs ${
                        isCriticalTag 
                          ? "bg-red-100 text-red-700 border-red-200 animate-pulse" 
                          : "bg-indigo-50 text-indigo-750 border-indigo-150"
                      }`}
                    >
                      🏷️ {tag}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {report.voiceMemo && (
            <div className="bg-slate-50 border border-slate-150 rounded-2xl p-3.5 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <span>🎙️ Attached Citizen Voice Note</span>
              </span>
              <audio src={report.voiceMemo} controls className="w-full h-8 rounded-lg outline-none" />
            </div>
          )}

          {/* Community Verification Loop */}
          {report.status === "resolved" && (
            <div className="bg-emerald-50/60 rounded-3xl border border-emerald-100 p-5 space-y-4 animate-fade-in text-slate-800 shadow-sm mt-3">
              <div className="flex items-start gap-3">
                <span className="p-2.5 bg-emerald-100 text-emerald-800 rounded-2xl shrink-0 text-lg">
                  ⚖️
                </span>
                <div className="space-y-0.5">
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-emerald-800 flex items-center gap-1.5">
                    Citizen Verification Vote
                    {!isWithinProximity && (
                      <span className="text-[8px] bg-amber-100 text-amber-850 border border-amber-200 px-1.5 py-0.5 rounded-full font-black animate-pulse">
                        🔒 Proof of Proximity Required
                      </span>
                    )}
                  </h4>
                  <p className="text-sm font-extrabold text-slate-900 leading-snug">
                    Has this civic issue been fully resolved to your satisfaction?
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Marking unresolved triggers an automatic reassignment back to the field officers if 5 unique disputes are raised.
                  </p>
                </div>
              </div>

              <div className="flex gap-3 relative group/verify w-full">
                {/* Proximity Warning Tooltip */}
                {!isWithinProximity && (
                  <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 hidden group-hover/verify:block group-active/verify:block bg-slate-955 text-white text-[10px] font-bold px-3 py-1.5 rounded-xl shadow-xl whitespace-nowrap z-50 pointer-events-none border border-slate-800 tracking-wide text-center">
                    You must be within 100m of this hazard to verify its status.
                    <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-slate-955" />
                  </div>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    if (!isWithinProximity) {
                      toast.error("You must be within 100m of this hazard to verify its status.");
                      return;
                    }
                    if (isResolvedVoting) return;
                    if (!currentUserId) {
                      toast.error("Please login to vote");
                      return;
                    }
                    setIsResolvedVoting(true);
                    try {
                      const res = await submitResolutionVote(report.id, "yes");
                      setReport({ ...report, ...res.report });
                      invalidateAnalyticsCache(); // Invalidate analytics cache in background
                      toast.success("Thank you for verifying! 👍");
                    } catch (err) {
                      toast.error("Failed to submit verification");
                    } finally {
                      setIsResolvedVoting(false);
                    }
                  }}
                  disabled={!isWithinProximity || isResolvedVoting}
                  className={`flex-1 py-3 px-4 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 border ${
                    !isWithinProximity
                      ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50 shadow-none"
                      : currentUserId && report.resolvedVotesYes?.includes(currentUserId)
                      ? "bg-emerald-600 text-white border-emerald-700 shadow-md shadow-emerald-600/15"
                      : "bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50 shadow-sm"
                  }`}
                >
                  <span>👍 Yes, it's fixed</span>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono leading-none ${
                    currentUserId && report.resolvedVotesYes?.includes(currentUserId) ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800 font-extrabold"
                  }`}>
                    {report.resolvedVotesYes?.length || 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!isWithinProximity) {
                      toast.error("You must be within 100m of this hazard to verify its status.");
                      return;
                    }
                    if (isResolvedVoting) return;
                    if (!currentUserId) {
                      toast.error("Please login to vote");
                      return;
                    }
                    if (report.disputedVoters?.includes(currentUserId)) {
                      toast.error("Anti-exploit lock: You have already disputed this ticket in a previous cycle.");
                      return;
                    }
                    setIsResolvedVoting(true);
                    try {
                      const res = await submitResolutionVote(report.id, "no");
                      setReport({ ...report, ...res.report });
                      invalidateAnalyticsCache(); // Invalidate analytics cache in background
                      if (res.reOpened) {
                        toast.error("Dispute threshold reached (5/5)! Re-opened as Citizen Disputed & crew notified! 🚨", { duration: 6000 });
                      } else {
                        toast.success(`Dispute filed! 👎 (${res.report.resolvedVotesNo?.length || 0}/5 Flags)`);
                      }
                    } catch (err: any) {
                      toast.error(err.message || "Failed to submit verification");
                    } finally {
                      setIsResolvedVoting(false);
                    }
                  }}
                  disabled={!isWithinProximity || isResolvedVoting || (!!currentUserId && report.disputedVoters?.includes(currentUserId))}
                  className={`flex-1 py-3 px-4 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 border ${
                    !isWithinProximity
                      ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50 shadow-none"
                      : currentUserId && report.disputedVoters?.includes(currentUserId)
                      ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-80"
                      : currentUserId && report.resolvedVotesNo?.includes(currentUserId)
                      ? "bg-red-600 text-white border-red-700 shadow-md shadow-red-600/15"
                      : "bg-white text-red-700 border-red-200 hover:bg-red-50 shadow-sm"
                  }`}
                >
                  <span>{currentUserId && report.disputedVoters?.includes(currentUserId) ? "🔒 Locked (Voted)" : "👎 No, still broken"}</span>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono leading-none ${
                    currentUserId && report.resolvedVotesNo?.includes(currentUserId) ? "bg-white/20 text-white" : "bg-red-100 text-red-850 font-extrabold"
                  }`}>
                    {report.resolvedVotesNo?.length || 0}/5
                  </span>
                </button>
              </div>

              {currentUserId && report.disputedVoters?.includes(currentUserId) && (
                <p className="text-[10px] text-amber-700 font-bold bg-amber-50 rounded-xl p-2.5 text-center mt-1 leading-normal">
                  🛡️ Anti-Exploit Active: You already voted to dispute this ticket in a previous cycle. Your dispute vote is locked to prevent infinite looping of the ticket status.
                </p>
              )}
            </div>
          )}

          {/* Action Row */}
          <div className={`grid ${report.status === "resolved" ? "grid-cols-2" : "grid-cols-3"} gap-2.5 pt-2`}>
            {report.status !== "resolved" && (
              <div className="relative">
                <button
                  onClick={handleUpvote}
                  className={`w-full py-3 rounded-2xl flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-wider transition-all duration-300 transform hover:scale-[1.03] active:scale-95 border ${
                    hasVoted
                      ? "bg-emerald-600 text-white border-emerald-700 shadow-md shadow-emerald-600/20 hover:bg-emerald-700"
                      : "bg-slate-100 text-slate-750 border-slate-200 hover:bg-slate-200"
                  }`}
                >
                  <ThumbsUp size={13} className={`stroke-[2.5] ${hasVoted ? "fill-white text-white" : ""}`} />
                  <span className="truncate">{hasVoted ? t("flaggedByYou") : t("iFaceThis")}</span>
                  <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono leading-none ${hasVoted ? "bg-white/20 text-white font-extrabold" : "bg-slate-200 text-slate-800 font-extrabold"}`}>
                    {report.upvotes}
                  </span>
                </button>

                <AnimatePresence>
                  {showPlusOne && (
                    <motion.div
                      initial={{ opacity: 0, y: 5, scale: 0.8 }}
                      animate={{ opacity: 1, y: -45, scale: 1.25 }}
                      exit={{ opacity: 0, y: -65 }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                      className="absolute inset-x-0 mx-auto w-max text-emerald-600 font-black text-xs z-30 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full shadow-md flex items-center gap-1 pointer-events-none"
                    >
                      👍 +1
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            <button
              onClick={() => {
                document.getElementById("comment-input")?.focus();
              }}
              className="py-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-2xl flex items-center justify-center gap-1.5 text-xs font-bold"
            >
              <MessageSquare size={14} className="stroke-[2.5]" />
              {report.commentsCount} Comments
            </button>

            <button
              onClick={handleShare}
              className="py-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-2xl flex items-center justify-center gap-1.5 text-xs font-bold"
            >
              <Share2 size={14} className="stroke-[2.5]" />
              Share
            </button>
          </div>

          {report.status !== "resolved" && (
            <div className="mt-2.5 px-3 py-2 flex items-center gap-2 text-[10px] font-black tracking-wider uppercase bg-emerald-50/60 border border-emerald-100 rounded-2xl w-fit shadow-3xs animate-fade-in text-emerald-800" id="verification-authoritative-badge">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Verified by {report.upvotes} {report.upvotes === 1 ? "citizen" : "citizens"}</span>
            </div>
          )}

          {/* Social Media Sharing & Preview Card Generator */}
          <div className="border-t border-slate-100 pt-4 mt-2">
            <ShareCardGenerator report={report} deepLink={deepLink} />
          </div>

          {/* Priority Toggle Button */}
          <div className="border-t border-slate-100 pt-4 mt-2">
            <button
              onClick={togglePriority}
              className={`w-full py-3.5 rounded-2xl flex items-center justify-center gap-2 text-xs font-extrabold transition-all border ${
                report.isHighPriority
                  ? "bg-red-50 hover:bg-red-100 text-red-700 border-red-200 hover:border-red-300 shadow-sm shadow-red-50"
                  : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200 hover:border-slate-300"
              }`}
            >
              <span className="text-sm">⚠️</span>
              {report.isHighPriority ? "Demote / Clear High Priority Hazard" : "Mark as Immediate Safety Hazard"}
            </button>
          </div>
        </div>

        {/* Gemini Vision analysis container */}
        {report.aiClassification && (
          <div className="bg-gradient-to-br from-indigo-50/50 via-purple-50/50 to-pink-50/20 border border-purple-100 rounded-3xl p-5 shadow-sm space-y-2">
            <div className="flex items-center gap-1.5 text-purple-700 mb-1">
              <Sparkles size={16} className="text-purple-500 fill-purple-100 animate-pulse stroke-[2.5]" />
              <h4 className="text-xs font-bold tracking-wider uppercase font-display">Gemini Vision AI Analysis</h4>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-semibold">
              Categorized as <span className="text-purple-700 font-extrabold capitalize">{report.category}</span> with{" "}
              {Math.round(report.aiClassification.confidence * 100)}% confidence rate.
            </p>
            {report.aiClassification.suggestedDescription && (
              <p className="text-[11px] text-slate-500 leading-normal italic">
                "{report.aiClassification.suggestedDescription}"
              </p>
            )}
            {report.aiClassification.safetyRisk && (
              <div className="inline-flex items-center gap-1.5 mt-2 bg-red-100 text-red-800 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border border-red-200 animate-pulse">
                ⚠️ Emergency Risk Checked
              </div>
            )}
          </div>
        )}

        {/* Expected Time to Resolve Container */}
        {(loadingEstimate || estimate) && (
          <div className="bg-gradient-to-br from-emerald-50/50 via-teal-50/50 to-indigo-50/20 border border-emerald-100 rounded-3xl p-5 shadow-sm space-y-3.5 transition-all duration-300">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-emerald-800">
                <Clock size={16} className="text-emerald-600 animate-pulse stroke-[2.5]" />
                <h4 className="text-xs font-black tracking-wider uppercase font-display">Time to Resolve Estimate</h4>
              </div>
              {estimate && (
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                  estimate.confidence === "high"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-200 shadow-sm"
                    : estimate.confidence === "medium"
                    ? "bg-amber-100 text-amber-800 border-amber-200 shadow-sm"
                    : "bg-slate-100 text-slate-800 border-slate-200 shadow-sm"
                }`}>
                  {estimate.confidence} confidence
                </span>
              )}
            </div>

            {loadingEstimate ? (
              <div className="flex flex-col items-center justify-center py-6 space-y-2.5">
                <Spinner size="sm" />
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider animate-pulse">
                  Analyzing historical ward records...
                </span>
              </div>
            ) : estimate ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-black text-emerald-900 font-display">
                    {estimate.estimatedDuration}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700/80 uppercase tracking-wider">
                    Expected Turnaround
                  </span>
                </div>

                {report.status === "resolved" && report.resolvedAt && (
                  <div className="bg-emerald-100/40 rounded-2xl p-3 border border-emerald-200/50 flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wide">Actual Resolution Time:</span>
                    <span className="text-xs font-black text-emerald-900">
                      {(() => {
                        const created = new Date(report.createdAt).getTime();
                        const resolved = new Date(report.resolvedAt).getTime();
                        const diffHours = Math.max(0, (resolved - created) / (1000 * 60 * 60));
                        if (diffHours < 24) {
                          return `${Math.round(diffHours)} Hours`;
                        } else {
                          const days = Math.round((diffHours / 24) * 10) / 10;
                          return `${days} ${days === 1 ? 'Day' : 'Days'}`;
                        }
                      })()}
                    </span>
                  </div>
                )}

                <div className="space-y-1.5 border-t border-emerald-100/60 pt-3">
                  <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider block">
                    AI Analysis Reasoning ({estimate.analyzedReportsCount} historical cases analyzed)
                  </span>
                  <ul className="space-y-1.5">
                    {estimate.reasoning.map((item, idx) => (
                      <li key={idx} className="text-[11px] text-slate-600 font-medium leading-relaxed flex items-start gap-1.5">
                        <span className="text-emerald-500 mt-0.5 select-none">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {estimate.suggestions && estimate.suggestions.length > 0 && (
                  <div className="space-y-1.5 border-t border-emerald-100/60 pt-3">
                    <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      Resolution Acceleration Factors
                    </span>
                    <ul className="space-y-1.5">
                      {estimate.suggestions.map((item, idx) => (
                        <li key={idx} className="text-[11px] text-slate-500 font-semibold italic leading-relaxed flex items-start gap-1.5">
                          <span className="text-emerald-500 mt-0.5 select-none">⚡</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
        
        {/* Visual 'Time to Resolution' SLA Progress Tracker */}
        <SlaTracker report={report} />

        {/* Resolution Timeline Progress Card */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-800 tracking-tight font-display border-b border-slate-100 pb-2.5 text-xs uppercase tracking-wide">
            🚧 Complaint Progression Timeline
          </h3>
          <ReportStatusIndicator status={report.status} isVerified={report.isVerified} layout="stepper" />
          <div className="border-t border-slate-100 pt-4">
            <StatusTimeline history={report.statusHistory} />
          </div>
        </div>

        {/* Resolution Satisfaction Survey (Shown only when status is resolved) */}
        {report.status === "resolved" && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4" id="satisfaction-survey-card">
            <h3 className="font-bold text-slate-800 tracking-tight font-display border-b border-slate-100 pb-2.5 text-xs uppercase tracking-wide flex items-center gap-1.5">
              <span>🌟</span>
              <span>Resolution Satisfaction Survey</span>
            </h3>

            {report.resolutionSatisfaction ? (
              <div className="space-y-3.5">
                <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={18}
                          className={`${
                            star <= report.resolutionSatisfaction!.rating
                              ? "text-amber-400 fill-amber-400"
                              : "text-slate-200"
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-full uppercase tracking-wide border border-emerald-200">
                      Feedback Submitted
                    </span>
                  </div>

                  {report.resolutionSatisfaction.feedback ? (
                    <div className="relative bg-white border border-slate-100 rounded-xl p-3 text-xs text-slate-600 leading-relaxed font-semibold italic shadow-sm">
                      "{report.resolutionSatisfaction.feedback}"
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">No written comments provided.</p>
                  )}

                  <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider text-right">
                    Thank you for rating the quality of this ward fix!
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSurveySubmit} className="space-y-4" id="satisfaction-survey-form">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                    How satisfied are you with the quality of the fix?
                  </label>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Your rating helps evaluate municipal agency performance and contractor quality.
                  </p>
                </div>

                <div className="flex items-center gap-2 py-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      id={`star-rating-btn-${star}`}
                      type="button"
                      onClick={() => setSurveyRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      className="p-1 hover:scale-110 active:scale-95 transition-all focus:outline-none"
                    >
                      <Star
                        size={28}
                        className={`transition-colors stroke-[2] ${
                          star <= (hoverRating || surveyRating)
                            ? "text-amber-400 fill-amber-400 drop-shadow-[0_0_4px_rgba(251,191,36,0.3)]"
                            : "text-slate-300"
                        }`}
                      />
                    </button>
                  ))}
                  {surveyRating > 0 && (
                    <span className="text-xs font-extrabold text-slate-500 ml-2">
                      {surveyRating === 1
                        ? "Terrible 😡"
                        : surveyRating === 2
                        ? "Poor 🙁"
                        : surveyRating === 3
                        ? "Okay 😐"
                        : surveyRating === 4
                        ? "Good 🙂"
                        : "Excellent! 🌟"}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="survey-feedback" className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                    Additional Comments (Optional)
                  </label>
                  <textarea
                    id="survey-feedback"
                    value={surveyFeedback}
                    onChange={(e) => setSurveyFeedback(e.target.value)}
                    placeholder="Tell us if the issue was completely resolved, if there's any leftover debris, or if you have any suggestions..."
                    rows={3}
                    className="w-full px-4 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-600 rounded-2xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 focus:outline-none transition-all resize-none"
                  />
                </div>

                <button
                  type="submit"
                  id="submit-satisfaction-btn"
                  disabled={surveyRating === 0 || submittingSurvey}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-2xl shadow-md font-extrabold text-xs uppercase tracking-wider active:scale-98 transition-all flex items-center justify-center gap-1.5 disabled:shadow-none"
                >
                  {submittingSurvey ? (
                    <>
                      <Spinner size="sm" />
                      <span>Submitting Feedback...</span>
                    </>
                  ) : (
                    <span>Submit Satisfaction Rating</span>
                  )}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Sandbox Simulation for Push Notifications */}
        <div className="bg-indigo-950 text-white rounded-3xl p-5 border border-indigo-900 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-indigo-400">
            <span className="text-base">🛠️</span>
            <span className="text-[10px] font-black uppercase tracking-wider block">Push Notification Sandbox / Test Controls</span>
          </div>
          <p className="text-[10px] text-indigo-200 font-medium leading-normal">
            Bypass officer restrictions to update this complaint's status. If you have notifications enabled in your profile, you will instantly trigger a real-time push notification chime and beautiful banner!
          </p>

          <div className="flex flex-col gap-3">
            <div className="flex gap-2">
              {report.status !== "open" && (
                <button
                  type="button"
                  onClick={() => {
                    setShowResolutionSandboxForm(false);
                    triggerSimulation("open");
                  }}
                  disabled={isSimulating}
                  className="flex-1 py-2 px-2.5 bg-indigo-900 hover:bg-indigo-850 text-indigo-300 border border-indigo-800 rounded-xl text-[10px] font-extrabold uppercase tracking-wide transition-all active:scale-95 disabled:opacity-50"
                >
                  Set to Submitted
                </button>
              )}
              {report.status !== "in_progress" && (
                <button
                  type="button"
                  onClick={() => {
                    setShowResolutionSandboxForm(false);
                    triggerSimulation("in_progress");
                  }}
                  disabled={isSimulating}
                  className="flex-1 py-2 px-2.5 bg-indigo-850 hover:bg-indigo-750 text-indigo-200 border border-indigo-700 rounded-xl text-[10px] font-extrabold uppercase tracking-wide transition-all active:scale-95 disabled:opacity-50"
                >
                  Set to In Progress
                </button>
              )}
              {report.status !== "resolved" && !showResolutionSandboxForm && (
                <button
                  type="button"
                  onClick={() => setShowResolutionSandboxForm(true)}
                  disabled={isSimulating}
                  className="flex-1 py-2 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[10px] font-extrabold uppercase tracking-wide transition-all active:scale-95 disabled:opacity-50"
                  id="sandbox-resolve-trigger-btn"
                >
                  Set to Resolved
                </button>
              )}
            </div>

            {/* Expandable form to enter resolution details and select / insert resolved image proof */}
            {showResolutionSandboxForm && report.status !== "resolved" && (
              <div className="bg-indigo-900/60 border border-indigo-800 rounded-2xl p-4 space-y-3.5 animate-fade-in" id="resolution-proof-form">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest block">🔧 Municipal Proof of Resolution</span>
                  <button 
                    onClick={() => setShowResolutionSandboxForm(false)}
                    className="text-indigo-400 hover:text-white transition-colors"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-indigo-300 uppercase tracking-wide block">
                    Choose Resolution Proof Image
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      {
                        name: "Repaved",
                        url: "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=600",
                        label: "🛣️ Repaved"
                      },
                      {
                        name: "Cleared",
                        url: "https://images.unsplash.com/photo-1618477461853-cf6edfe6f8c5?w=600",
                        label: "🧹 Cleared"
                      },
                      {
                        name: "Fixed Light",
                        url: "https://images.unsplash.com/photo-1517404212728-bc98d258dd50?w=600",
                        label: "💡 Light"
                      },
                      {
                        name: "None",
                        url: "",
                        label: "❌ No Photo"
                      }
                    ].map((opt) => (
                      <button
                        key={opt.name}
                        type="button"
                        onClick={() => {
                          setSelectedResolvedImage(opt.url);
                          if (opt.url) setCustomResolvedImage("");
                        }}
                        className={`py-1.5 rounded-lg text-[9px] font-bold border transition-all truncate text-center ${
                          selectedResolvedImage === opt.url && !customResolvedImage
                            ? "bg-emerald-600 text-white border-emerald-500 shadow-sm"
                            : "bg-indigo-950 text-indigo-300 border-indigo-800 hover:bg-indigo-900"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-indigo-300 uppercase tracking-wide block">
                    Or Enter Custom Image URL
                  </label>
                  <input
                    type="text"
                    value={customResolvedImage}
                    onChange={(e) => {
                      setCustomResolvedImage(e.target.value);
                      setSelectedResolvedImage(e.target.value);
                    }}
                    placeholder="https://example.com/resolved.jpg"
                    className="w-full px-3 py-1.5 bg-indigo-950 border border-indigo-800 focus:border-emerald-500 rounded-xl text-[10px] text-indigo-100 placeholder:text-indigo-400 focus:outline-none transition-all font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[9px] font-bold text-indigo-300 uppercase tracking-wide block">
                    Resolution note (For Citizens)
                  </label>
                  <textarea
                    rows={2}
                    value={resolutionNote}
                    onChange={(e) => setResolutionNote(e.target.value)}
                    placeholder="Describe how the problem was resolved..."
                    className="w-full px-3 py-2 bg-indigo-950 border border-indigo-800 focus:border-emerald-500 rounded-xl text-[10px] text-indigo-100 placeholder:text-indigo-400 focus:outline-none transition-all resize-none font-medium"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowResolutionSandboxForm(false);
                    }}
                    className="flex-1 py-2 px-3 bg-indigo-950 hover:bg-indigo-900 text-indigo-300 border border-indigo-850 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const img = customResolvedImage || selectedResolvedImage;
                      await triggerSimulation("resolved", resolutionNote, img || undefined);
                      setShowResolutionSandboxForm(false);
                    }}
                    disabled={isSimulating}
                    className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-md shadow-emerald-950/40 transition-all flex items-center justify-center gap-1"
                    id="sandbox-confirm-resolve-btn"
                  >
                    {isSimulating ? "Resolving..." : "Submit Resolution Proof"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Comments Section list */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-800 tracking-tight font-display border-b border-slate-100 pb-2.5 text-xs uppercase tracking-wide">
            💬 Citizen Discussions ({report.comments.length})
          </h3>

          <div className="space-y-3.5 max-h-80 overflow-y-auto pr-1">
            {report.comments.map((comment) => (
              <div key={comment.id} className="flex gap-3 text-xs bg-slate-50/50 rounded-2xl p-3.5 border border-slate-100">
                <img
                  src={comment.userPhoto || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"}
                  alt={comment.userName}
                  className="w-8 h-8 rounded-full object-cover border border-slate-150 flex-shrink-0"
                />
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="font-bold text-slate-700">{comment.userName}</span>
                    <span className="text-[9px] text-slate-400">
                      {new Date(comment.createdAt).toLocaleDateString("en-IN", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-normal font-medium">{comment.text}</p>
                </div>
              </div>
            ))}

            {report.comments.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-4">No comments posted yet. Start the conversation!</p>
            )}
          </div>

          <form onSubmit={handleAddComment} className="flex gap-2 items-center pt-2">
            <input
              type="text"
              id="comment-input"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Post a municipal comment or update..."
              className="flex-1 px-4 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-600 rounded-2xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 focus:outline-none transition-all"
            />
            <button
              type="submit"
              disabled={commenting || !newComment.trim()}
              className="p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl shadow-md active:scale-95 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none transition-all flex items-center justify-center flex-shrink-0"
            >
              <Send size={14} className="stroke-[2.5]" />
            </button>
          </form>
        </div>
      </main>

      {/* Custom Share Modal */}
      {isShareModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in" id="share-modal">
          <div className="bg-white rounded-3xl p-6 border border-slate-200 max-w-sm w-full shadow-2xl flex flex-col gap-4 animate-scale-up relative">
            <button
              onClick={() => setIsShareModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
              aria-label="Close share modal"
              id="close-share-modal"
            >
              <X size={18} className="stroke-[2.5]" />
            </button>

            <div>
              <h3 className="font-bold text-slate-900 tracking-tight font-display text-sm uppercase tracking-wide flex items-center gap-1.5">
                <Share2 size={16} className="text-indigo-600 stroke-[2.5]" />
                Share & Amplify Complaint
              </h3>
              <p className="text-[11px] text-slate-500 font-semibold mt-1">
                Help gain local visibility to accelerate government & ward action!
              </p>
            </div>

            {/* Message Preview Container */}
            <div className="space-y-1.5">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                Pre-formatted Post
              </span>
              <div className="relative group">
                <div className="bg-slate-50 border border-slate-200/85 rounded-2xl p-3.5 text-[10px] text-slate-600 font-mono leading-relaxed max-h-36 overflow-y-auto whitespace-pre-wrap select-all">
                  {preformattedMessage}
                </div>
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="absolute bottom-2.5 right-2.5 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[9px] font-extrabold tracking-wider uppercase transition-all flex items-center gap-1 shadow-sm"
                  id="copy-post-button"
                >
                  {copiedMessage ? (
                    <>
                      <Check size={10} className="stroke-[3]" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={10} className="stroke-[3]" />
                      <span>Copy Post</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Social quick share links */}
            <div className="space-y-1.5">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                Direct Share Options
              </span>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`https://api.whatsapp.com/send?text=${encodeURIComponent(preformattedMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-emerald-50 hover:bg-emerald-100 border border-emerald-100 text-emerald-800 rounded-2xl p-3 flex flex-col items-center justify-center gap-1 transition-all text-center group active:scale-95"
                  id="share-whatsapp"
                >
                  <span className="text-xl group-hover:scale-110 transition-transform">💬</span>
                  <span className="text-[10px] font-extrabold tracking-wide uppercase">WhatsApp</span>
                </a>

                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(preformattedMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-slate-900 hover:bg-slate-950 text-white rounded-2xl p-3 flex flex-col items-center justify-center gap-1 transition-all text-center group active:scale-95"
                  id="share-twitter"
                >
                  <span className="text-xl group-hover:scale-110 transition-transform">🐦</span>
                  <span className="text-[10px] font-extrabold tracking-wide uppercase">Twitter / X</span>
                </a>

                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(deepLink)}&text=${encodeURIComponent(preformattedMessage)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-sky-50 hover:bg-sky-100 border border-sky-100 text-sky-800 rounded-2xl p-3 flex flex-col items-center justify-center gap-1 transition-all text-center group active:scale-95"
                  id="share-telegram"
                >
                  <span className="text-xl group-hover:scale-110 transition-transform">✈️</span>
                  <span className="text-[10px] font-extrabold tracking-wide uppercase">Telegram</span>
                </a>

                <button
                  onClick={handleCopyLink}
                  className="bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 text-indigo-800 rounded-2xl p-3 flex flex-col items-center justify-center gap-1 transition-all text-center group active:scale-95"
                  id="share-copy-link"
                >
                  {copiedLink ? (
                    <>
                      <span className="text-xl">✅</span>
                      <span className="text-[10px] font-extrabold tracking-wide uppercase">Copied!</span>
                    </>
                  ) : (
                    <>
                      <span className="text-xl group-hover:scale-110 transition-transform">🔗</span>
                      <span className="text-[10px] font-extrabold tracking-wide uppercase">Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setIsShareModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-[10px] font-extrabold uppercase tracking-wider transition-colors active:scale-95"
                id="close-modal-done"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
