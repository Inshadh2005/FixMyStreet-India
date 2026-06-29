import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { MapPin, ThumbsUp, ThumbsDown, MessageCircle, Eye, AlertTriangle, User, ChevronDown, Clock, Share2, Shield } from "lucide-react";
import { Report } from "../../types";
import ReportStatusIndicator from "./ReportStatusIndicator";
import { getWorkOrderInfo } from "../../utils/workOrder";
import { getJurisdictionInfo } from "../../utils/jurisdictionRouter";
import { getSLAForReport } from "./SlaTracker";
import SlaCountdownBar from "./SlaCountdownBar";
import { upvoteReport, submitResolutionVote, invalidateAnalyticsCache, verifyReport } from "../../api";
import { useAuthStore } from "../../store/authStore";
import { useOfflineStore } from "../../store/offlineStore";
import { useLanguageStore } from "../../store/languageStore";
import { useLocationStore } from "../../store/locationStore";
import toast from "react-hot-toast";
import ResolutionTimelapse from "./ResolutionTimelapse";
import ShareCommunityModal from "./ShareCommunityModal";

export const CATEGORY_DETAILS: Record<string, { emoji: string; label: string }> = {
  pothole: { emoji: "🕳️", label: "Pothole" },
  garbage: { emoji: "🗑️", label: "Garbage Dump" },
   streetlight: { emoji: "💡", label: "Streetlight" },
  flooding: { emoji: "🌊", label: "Flooding" },
  road_damage: { emoji: "🚧", label: "Road Damage" },
  sewage: { emoji: "🚰", label: "Sewage Leak" },
  encroachment: { emoji: "🏗️", label: "Encroachment" },
  highway_transit: { emoji: "🛣️", label: "National Highways & Transit Corridors" },
  other: { emoji: "📋", label: "Other Civic Issue" },
};

export const SEVERITY_COLORS = {
  low: "bg-emerald-50 text-emerald-700 border-emerald-100",
  medium: "bg-amber-50 text-amber-700 border-amber-100",
  high: "bg-indigo-50 text-indigo-700 border-indigo-100",
  critical: "bg-red-50 text-red-700 border-red-100 animate-pulse",
  CRITICAL_OVERDUE: "bg-red-100 text-red-950 border-red-300 font-extrabold animate-pulse",
};

export const STATUS_COLORS = {
  open: "bg-red-50/70 text-red-700 border-red-100",
  acknowledged: "bg-blue-50/70 text-blue-700 border-blue-100",
  in_progress: "bg-amber-50/70 text-amber-700 border-amber-100",
  resolved: "bg-emerald-50/70 text-emerald-700 border-emerald-100",
  closed: "bg-slate-100 text-slate-700 border-slate-200",
};

export interface ReportCardProps {
  report: Report;
  key?: any;
}

export default function ReportCard({ report }: ReportCardProps) {
  const { t } = useLanguageStore();
  const cat = CATEGORY_DETAILS[report.category] || CATEGORY_DETAILS.other;
  const categoryKey = `category_${report.category}` as any;
  const translatedCategoryLabel = report.categoryLabel || (t(categoryKey) !== String(categoryKey) ? t(categoryKey) : cat.label);
  const { userProfile } = useAuthStore();
  const currentUserId = userProfile?.uid;
  const { isOnline, addOfflineVote, pendingVotes } = useOfflineStore();

  const [localUpvotes, setLocalUpvotes] = useState(report.upvotes);
  const [localHasVoted, setLocalHasVoted] = useState(!!report.hasVoted);
  const [isVoting, setIsVoting] = useState(false);

  const locState = useLocationStore();
  const { coordinates: storeCoords } = locState;
  const activeCity = locState?.city || "Bengaluru";
  const jur = getJurisdictionInfo(activeCity, storeCoords);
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
    const rLat = report.location?.lat;
    const rLng = report.location?.lng;
    const uLat = userLocation?.lat ?? storeCoords?.lat;
    const uLng = userLocation?.lng ?? storeCoords?.lng;

    if (typeof rLat !== "number" || typeof rLng !== "number") return false;
    if (typeof uLat !== "number" || typeof uLng !== "number") return false;

    const dist = getDistanceInMeters(uLat, uLng, rLat, rLng);
    return dist <= 100;
  })();

  const [resolvedVotesYes, setResolvedVotesYes] = useState<string[]>(report.resolvedVotesYes || []);
  const [resolvedVotesNo, setResolvedVotesNo] = useState<string[]>(report.resolvedVotesNo || []);
  const [disputedVoters, setDisputedVoters] = useState<string[]>(report.disputedVoters || []);
  const [isResolvedVoting, setIsResolvedVoting] = useState(false);
  const [localStatus, setLocalStatus] = useState(report.status);
  const [localTags, setLocalTags] = useState<string[]>(report.tags || []);
  const [isTimelineExpanded, setIsTimelineExpanded] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [validationVotes, setValidationVotes] = useState<any[]>(report.validationVotes || []);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    const isVoteQueued = pendingVotes.includes(report.id);
    setLocalHasVoted(isVoteQueued ? !report.hasVoted : !!report.hasVoted);
    setLocalUpvotes(isVoteQueued ? (report.hasVoted ? report.upvotes - 1 : report.upvotes + 1) : report.upvotes);
    setResolvedVotesYes(report.resolvedVotesYes || []);
    setResolvedVotesNo(report.resolvedVotesNo || []);
    setDisputedVoters(report.disputedVoters || []);
    setLocalStatus(report.status);
    setLocalTags(report.tags || []);
    setValidationVotes(report.validationVotes || []);
  }, [report.upvotes, report.hasVoted, report.resolvedVotesYes, report.resolvedVotesNo, report.disputedVoters, report.status, report.tags, report.validationVotes, pendingVotes, isOnline]);

  const handleVoteClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isVoting) return;

    if (!isOnline) {
      addOfflineVote(report.id);
      return;
    }

    setIsVoting(true);
    try {
      const result = await upvoteReport(report.id);
      setLocalUpvotes(result.upvotes);
      setLocalHasVoted(result.hasVoted);
      invalidateAnalyticsCache(); // Invalidate analytics cache in background
      toast.success(result.hasVoted ? "Upvoted! +2 impact points for reporter! 👍" : "Upvote removed");
    } catch (err) {
      toast.error("Failed to toggle upvote");
    } finally {
      setIsVoting(false);
    }
  };

  const handleVerifyClick = async (e: React.MouseEvent, vote: "yes" | "no") => {
    e.preventDefault();
    e.stopPropagation();
    if (isVerifying) return;

    if (!currentUserId) {
      toast.error("Please sign in to verify local hazards! 🔐");
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyReport(report.id, vote);
      setLocalStatus(result.status);
      setLocalUpvotes(result.upvotes);
      setValidationVotes(result.validationVotes);
      
      if (result.status === "⚠️ Flagged for Local Audit" && localStatus !== "⚠️ Flagged for Local Audit") {
        toast.success("🚨 Automated: Flagged for Local Audit after receiving 3 consecutive 'No' validation flags!");
      } else {
        toast.success(vote === "yes" ? "Validation registered: Hazard confirmed! 👍" : "Validation registered: Flagged as resolved/false! 👎");
      }
      
      await invalidateAnalyticsCache().catch(() => {});
    } catch (error: any) {
      toast.error(error.message || "Failed to register validation vote");
    } finally {
      setIsVerifying(false);
    }
  };

  const formatTimelineDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }) + " • " + date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } catch (e) {
      return dateString;
    }
  };

  const isHighPriorityTag = localTags.some(tag => {
    const normalized = tag.toUpperCase().replace(/^#/, '');
    return normalized === "CRITICAL_OVERDUE" || normalized === "IMMEDIATE HAZARD";
  });

  return (
    <Link to={`/report/${report.id}`} className="block">
      <div className={`rounded-3xl p-6 shadow-sm hover:shadow-md transition-all duration-200 animate-fade-in relative overflow-hidden border ${
        isHighPriorityTag
          ? "border-red-400 bg-red-50/30 shadow-[0_0_15px_rgba(239,68,68,0.1)] hover:border-red-500"
          : report.isEscalated 
            ? "border-red-300 shadow-[0_0_15px_rgba(239,68,68,0.15)] bg-gradient-to-br from-white to-red-50/10" 
            : "border-slate-200 hover:border-slate-300 bg-white"
      }`}>
        {/* Subtle top-right bento corner accent */}
        <div className="absolute top-0 right-0 w-16 h-16 bg-slate-50 rounded-bl-[40px] -mr-4 -mt-4 -z-0"></div>
        
        {/* Card Header with Reporter Photo, Status and Severity */}
        <div className="flex items-center justify-between mb-4 relative z-10">
          <div className="flex items-center gap-2">
            {report.isAnonymous || report.anonymous ? (
              <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shadow-inner select-none" title="Reported Anonymously">
                <User size={14} className="stroke-[2.5]" />
              </div>
            ) : (
              <img
                src={report.reporterPhoto || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150"}
                alt={report.reporterName}
                className="w-8 h-8 rounded-full object-cover border border-slate-200"
              />
            )}
            <div className="flex flex-col gap-0.5">
              {report.isAnonymous || report.anonymous ? (
                <span className="inline-flex items-center bg-slate-100 text-slate-700 border border-slate-200 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider leading-none self-start">
                  Anonymous Citizen
                </span>
              ) : (
                <span className="text-xs font-bold text-slate-800 truncate max-w-[120px] leading-none">
                  {report.reporterName}
                </span>
              )}
              <span className="text-[10px] text-slate-400 font-medium leading-none">
                {new Date(report.createdAt).toLocaleDateString("en-IN", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            <ReportStatusIndicator status={localStatus} isVerified={report.isVerified} layout="badge" size="sm" />
            {localStatus === "resolved" && (() => {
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
            <span className={`px-2.5 py-1 rounded-full text-[9px] font-bold border uppercase tracking-wider ${SEVERITY_COLORS[report.severity]}`}>
              {report.severity}
            </span>
          </div>
        </div>

        {/* Card Content - Title, Category Emoji & Description */}
        <div className="flex gap-4 mb-4 relative z-10">
          {!(localStatus === "resolved" && report.resolvedImage) && (
            report.images && report.images[0] ? (
              <img
                src={report.images[0].url}
                alt={report.title}
                className="w-20 h-20 rounded-2xl object-cover border border-slate-200 flex-shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-indigo-50/50 flex items-center justify-center border border-indigo-100/50 flex-shrink-0 text-3xl">
                {cat.emoji}
              </div>
            )
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-1 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-full text-[9px] font-bold">
                <span className="w-1 h-1 rounded-full bg-indigo-600"></span> {translatedCategoryLabel}
              </span>
              {report.isHighPriority && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-[9px] font-extrabold border border-red-200 animate-pulse">
                  ⚠️ IMMEDIATE HAZARD
                </span>
              )}
              {report.isEscalated && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500/10 text-red-700 rounded-full text-[9px] font-black border border-red-200 animate-pulse">
                  🚨 SLA OVERDUE: Escalated to {jur.officialDesignation}
                </span>
              )}
              {localTags && localTags.map((tag) => {
                const norm = tag.toUpperCase().replace(/^#/, '');
                const isCriticalTag = norm === "CRITICAL_OVERDUE" || norm === "IMMEDIATE HAZARD";
                return (
                  <span 
                    key={tag} 
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                      isCriticalTag 
                        ? "bg-red-100 text-red-700 border-red-200 animate-pulse" 
                        : "bg-indigo-50 text-indigo-600 border-indigo-100"
                    }`}
                  >
                    {tag}
                  </span>
                );
              })}
            </div>
            <h3 className="font-bold text-slate-850 text-sm tracking-tight leading-snug line-clamp-1 mb-1 font-display flex items-center gap-1.5">
              {isHighPriorityTag && (
                <AlertTriangle size={14} className="text-red-500 stroke-[2.5] flex-shrink-0" />
              )}
              {report.title}
            </h3>
            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
              {report.description}
            </p>
          </div>
        </div>

        {/* Resolution Timelapse Slider */}
        {localStatus === "resolved" && report.resolvedImage && (
          <ResolutionTimelapse
            beforeImage={(report.images && report.images[0]?.url) || "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=600"}
            afterImage={report.resolvedImage}
            reportTitle={report.title}
          />
        )}

        {/* Community Verification Loop */}
        {localStatus === "resolved" && (
          <div 
            className="mb-4 p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100/70 flex flex-col gap-3 relative z-10 text-slate-800"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            <div className="flex flex-col">
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-800 leading-none flex items-center gap-1">
                Community Verification Active
                {!isWithinProximity && (
                  <span className="text-[8px] bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-full font-black animate-pulse">
                    🔒 Proof of Proximity Required
                  </span>
                )}
              </span>
              <p className="text-[11px] font-extrabold text-slate-900 mt-1">
                Has this civic issue been fully resolved to your satisfaction?
              </p>
            </div>
            
            <div className="flex items-center gap-2 relative group/verify w-full">
              {/* Proximity Warning Tooltip */}
              {!isWithinProximity && (
                <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 hidden group-hover/verify:block group-active/verify:block bg-slate-950 text-white text-[10px] font-bold px-3 py-1.5 rounded-xl shadow-xl whitespace-nowrap z-50 pointer-events-none border border-slate-800 tracking-wide text-center">
                  You must be within 100m of this hazard to verify its status.
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-slate-950" />
                </div>
              )}

              <button
                type="button"
                onClick={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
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
                    setResolvedVotesYes(res.report.resolvedVotesYes || []);
                    setResolvedVotesNo(res.report.resolvedVotesNo || []);
                    setLocalStatus(res.report.status);
                    if (res.report.tags) setLocalTags(res.report.tags);
                    invalidateAnalyticsCache(); // Invalidate analytics cache in background
                    toast.success("Thank you for verifying! 👍");
                  } catch (err) {
                    toast.error("Failed to submit verification");
                  } finally {
                    setIsResolvedVoting(false);
                  }
                }}
                disabled={!isWithinProximity || isResolvedVoting}
                className={`flex-1 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 border ${
                  !isWithinProximity
                    ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50"
                    : currentUserId && resolvedVotesYes.includes(currentUserId)
                    ? "bg-emerald-600 text-white border-emerald-700 shadow-sm"
                    : "bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                }`}
              >
                <span>👍 Yes, it's fixed</span>
                <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono leading-none ${
                  currentUserId && resolvedVotesYes.includes(currentUserId) ? "bg-white/20 text-white" : "bg-emerald-50 text-emerald-800 font-extrabold"
                }`}>
                  {resolvedVotesYes.length}
                </span>
              </button>

              <button
                type="button"
                onClick={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!isWithinProximity) {
                    toast.error("You must be within 100m of this hazard to verify its status.");
                    return;
                  }
                  if (isResolvedVoting) return;
                  if (!currentUserId) {
                    toast.error("Please login to vote");
                    return;
                  }
                  if (disputedVoters.includes(currentUserId)) {
                    toast.error("Anti-exploit lock: You have already disputed this ticket in a previous cycle.");
                    return;
                  }
                  setIsResolvedVoting(true);
                  try {
                    const res = await submitResolutionVote(report.id, "no");
                    setResolvedVotesYes(res.report.resolvedVotesYes || []);
                    setResolvedVotesNo(res.report.resolvedVotesNo || []);
                    setDisputedVoters(res.report.disputedVoters || []);
                    setLocalStatus(res.report.status);
                    if (res.report.tags) setLocalTags(res.report.tags);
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
                disabled={!isWithinProximity || isResolvedVoting || (!!currentUserId && disputedVoters.includes(currentUserId))}
                className={`flex-1 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 border ${
                  !isWithinProximity
                    ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50"
                    : currentUserId && disputedVoters.includes(currentUserId)
                    ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-80"
                    : currentUserId && resolvedVotesNo.includes(currentUserId)
                    ? "bg-red-600 text-white border-red-700 shadow-sm"
                    : "bg-white text-red-700 border-red-200 hover:bg-red-50"
                }`}
              >
                <span>{currentUserId && disputedVoters.includes(currentUserId) ? "🔒 Locked (Voted)" : "👎 No, still broken"}</span>
                <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono leading-none ${
                  currentUserId && resolvedVotesNo.includes(currentUserId) ? "bg-white/20 text-white" : "bg-red-50 text-red-850 font-extrabold"
                }`}>
                  {resolvedVotesNo.length}/5
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Card Footer - Location & Stats */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 relative z-10 gap-2">
          <div className="flex items-center gap-1 text-slate-500 min-w-0 max-w-[40%]">
            <MapPin size={12} className="text-slate-400 flex-shrink-0" />
            <span className="text-[11px] truncate font-medium text-slate-500">
              {report.location.address}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {localStatus !== "resolved" && localStatus !== "closed" ? (
              <div className="flex items-center gap-1.5">
                {/* Yes, I see this hazard */}
                {(() => {
                  const hasVotedYes = validationVotes.some((v: any) => v.userId === currentUserId && v.vote === "yes");
                  const yesCount = validationVotes.filter((v: any) => v.vote === "yes").length;
                  return (
                    <button
                      onClick={(e) => handleVerifyClick(e, "yes")}
                      disabled={isVerifying}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all duration-300 transform hover:scale-[1.03] active:scale-95 shadow-xs cursor-pointer ${
                        hasVotedYes
                          ? "bg-emerald-600 text-white border border-emerald-700 shadow-md shadow-emerald-600/20"
                          : "bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-200"
                      }`}
                      id={`report-card-verify-yes-${report.id}`}
                      title="Yes, I see this hazard (Confirm active status)"
                    >
                      <ThumbsUp size={10} className={`stroke-[2.5] ${hasVotedYes ? "fill-white text-white" : ""}`} />
                      <span>{hasVotedYes ? "Confirmed By You" : "Yes, I see this"}</span>
                      <span className={`px-1 py-0.5 rounded text-[8px] font-mono leading-none ${hasVotedYes ? "bg-white/20 text-white font-extrabold" : "bg-slate-200 text-slate-800 font-extrabold"}`}>
                        {Math.max(yesCount, localHasVoted ? 1 : 0)}
                      </span>
                    </button>
                  );
                })()}

                {/* No, this is fixed/false */}
                {(() => {
                  const hasVotedNo = validationVotes.some((v: any) => v.userId === currentUserId && v.vote === "no");
                  const noCount = validationVotes.filter((v: any) => v.vote === "no").length;
                  return (
                    <button
                      onClick={(e) => handleVerifyClick(e, "no")}
                      disabled={isVerifying}
                      className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all duration-300 transform hover:scale-[1.03] active:scale-95 shadow-xs cursor-pointer ${
                        hasVotedNo
                          ? "bg-rose-600 text-white border border-rose-700 shadow-md shadow-rose-600/20"
                          : "bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-800 border border-slate-200 hover:border-rose-200"
                      }`}
                      id={`report-card-verify-no-${report.id}`}
                      title="No, this is fixed or false (Flag as spam/fixed)"
                    >
                      <ThumbsDown size={10} className={`stroke-[2.5] ${hasVotedNo ? "fill-white text-white" : ""}`} />
                      <span>{hasVotedNo ? "Flagged By You" : "No, this is fixed/false"}</span>
                      <span className={`px-1 py-0.5 rounded text-[8px] font-mono leading-none ${hasVotedNo ? "bg-white/20 text-white font-extrabold" : "bg-slate-200 text-slate-800 font-extrabold"}`}>
                        {noCount}
                      </span>
                    </button>
                  );
                })()}
              </div>
            ) : null}

            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsShareOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all duration-300 transform hover:scale-[1.03] active:scale-95 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
              id={`report-card-share-community-${report.id}`}
              title="Share dynamic safety hazard flyer with QR code to neighbors"
            >
              <Share2 size={11} className="stroke-[2.5]" />
              <span>Share</span>
            </button>

            <div className="flex items-center gap-2 text-slate-400">
              <span className="flex items-center gap-0.5 text-[11px] font-semibold text-slate-500" title="Comments">
                <MessageCircle size={11} className="stroke-[2.5]" />
                {report.commentsCount}
              </span>
              <span className="flex items-center gap-0.5 text-[11px] font-semibold text-slate-500" title="Views">
                <Eye size={11} className="stroke-[2.5]" />
                {report.viewsCount}
              </span>
            </div>
          </div>
        </div>

        {/* Government tracking seal badge for CPGRAMS FORWARDED state */}
        {localStatus === "FORWARDED TO CPGRAMS PORTAL" && (
          <div 
            className="mt-4 bg-gradient-to-br from-indigo-650 to-indigo-850 text-white border border-indigo-700 rounded-2xl p-4 shadow-sm flex items-center gap-3.5 relative overflow-hidden" 
            id={`cpgrams-card-seal-${report.id}`}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            <div className="absolute right-0 bottom-0 opacity-10 select-none pointer-events-none transform translate-x-2 translate-y-2">
              <Shield size={100} className="stroke-[1.5]" />
            </div>
            <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0 text-base shadow-inner">
              🇮🇳
            </div>
            <div className="space-y-0.5 min-w-0 flex-1 text-left">
              <span className="inline-flex items-center gap-1 text-[8px] font-black uppercase tracking-widest text-indigo-200">
                GOVT OF INDIA SEAL • CPGRAMS ESCALATION
              </span>
              <h4 className="text-[11px] font-black tracking-tight leading-none">
                National Accountability Tracker
              </h4>
              <div className="flex items-center gap-1 mt-1 bg-white/10 px-2 py-0.5 rounded-md border border-white/10 w-fit">
                <span className="font-mono text-[9px] font-black tracking-widest text-indigo-50 select-all">
                  CPGRAMS-GOI-2026-{report.id.slice(-5).toUpperCase()}
                </span>
              </div>
              <p className="text-[8.5px] text-indigo-100 font-medium leading-tight mt-1">
                Centralized oversight triggered due to unresolved municipal SLA.
              </p>
            </div>
          </div>
        )}

        {/* Track Escalation Timeline Accordion for CRITICAL_OVERDUE & ASSIGNED TO WARD OFFICER */}
        {(() => {
          const isCriticalOverdue = report.severity === "CRITICAL_OVERDUE" || report.isEscalated || localTags.some(t => t.toUpperCase().replace(/^#/, '') === "CRITICAL_OVERDUE");
          const isAssignedToWardOfficer = report.status === "acknowledged" || report.status === "in_progress" || report.isVerified;
          
          if (!isCriticalOverdue && !isAssignedToWardOfficer) return null;

          const assignedHistory = report.statusHistory?.find(
            (h) => h.status === "acknowledged" || h.status === "in_progress"
          );
          const assignedDate = assignedHistory?.timestamp || new Date(new Date(report.createdAt).getTime() + 12 * 60 * 60 * 1000).toISOString();

          const slaHours = getSLAForReport(report).hours;
          const escalationDate = new Date(new Date(report.createdAt).getTime() + slaHours * 60 * 60 * 1000).toISOString();

          return (
            <div 
              className="mt-4 border-t border-slate-100 pt-4 relative z-10" 
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
            >
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setIsTimelineExpanded(!isTimelineExpanded);
                }}
                className="flex items-center justify-between w-full text-slate-700 hover:text-indigo-900 transition-colors focus:outline-none"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <Clock size={13} className="stroke-[2.5] text-slate-500" />
                  <span>Track Escalation Timeline</span>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-xl text-[10px] font-bold transition-all border border-slate-250">
                  <span>{isTimelineExpanded ? "Hide" : "Track"}</span>
                  <ChevronDown size={11} className={`stroke-[2.5] transition-transform duration-200 ${isTimelineExpanded ? "rotate-180" : ""}`} />
                </div>
              </button>

              {isTimelineExpanded && (
                <div className="mt-4 pl-3.5 relative border-l border-dashed border-slate-200 ml-2 space-y-4 animate-fade-in text-left">
                  {/* Step 1: Report Filed */}
                  <div className="relative">
                    {/* Timeline Dot */}
                    <div className="absolute -left-[20.5px] top-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100"></div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 leading-none">
                        <span>Report Filed</span>
                        <span className="text-[8px] bg-emerald-50 text-emerald-700 border border-emerald-100 px-1 py-0.5 rounded font-black uppercase tracking-wider">Completed</span>
                      </h4>
                      <p className="text-[10px] text-slate-400 font-semibold mt-1">
                        {formatTimelineDate(report.createdAt)}
                      </p>
                    </div>
                  </div>

                  {/* Step 2: Assigned to Ward Officer */}
                  <div className="relative">
                    {/* Timeline Dot */}
                    <div className="absolute -left-[20.5px] top-1 w-2.5 h-2.5 rounded-full bg-blue-500 ring-4 ring-blue-100"></div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 leading-none">
                        <span>Assigned to {jur.shortName} {jur.subdivisionLabel} Officer</span>
                        <span className="text-[8px] bg-blue-50 text-blue-700 border border-blue-100 px-1 py-0.5 rounded font-black uppercase tracking-wider">Completed</span>
                      </h4>
                      <p className="text-[10px] text-slate-400 font-semibold mt-1">
                        {formatTimelineDate(assignedDate)}
                      </p>
                    </div>
                  </div>

                  {/* Step 3: SLA Breached / Escalated to Escalation Designation */}
                  <div className="relative">
                    {/* Timeline Dot */}
                    <div className={`absolute -left-[20.5px] top-1 w-2.5 h-2.5 rounded-full ${
                      isCriticalOverdue 
                        ? 'bg-red-500 ring-4 ring-red-100 animate-pulse' 
                        : 'bg-slate-300 ring-4 ring-slate-100'
                    }`}></div>
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 leading-none">
                        <span>SLA Breached / Escalated to {jur.officialDesignation}</span>
                        <span className={`text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider border ${
                          isCriticalOverdue 
                            ? "bg-red-100 text-red-700 border-red-200 animate-pulse font-extrabold" 
                            : "bg-slate-50 text-slate-400 border-slate-200"
                        }`}>
                          {isCriticalOverdue ? "SLA Breached" : "Pending SLA"}
                        </span>
                      </h4>
                      <div className="mt-1.5">
                        <SlaCountdownBar report={report} showDetails={false} />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Hazard warning flag if AI safetyRisk detected */}
        {report.aiClassification?.safetyRisk && (
          <div className="mt-3 bg-red-50/50 rounded-xl py-1.5 px-3 border border-red-100 flex items-center gap-2 relative z-10">
            <AlertTriangle size={12} className="text-red-500 stroke-[2.5]" />
            <span className="text-[10px] text-red-700 font-bold uppercase tracking-wider">{t("safetyHazard")}</span>
          </div>
        )}

        <ShareCommunityModal isOpen={isShareOpen} onClose={() => setIsShareOpen(false)} report={report} />
      </div>
    </Link>
  );
}
