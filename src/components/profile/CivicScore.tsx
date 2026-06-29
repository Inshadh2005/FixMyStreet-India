import React from "react";
import { Trophy, Shield, HelpCircle, Award, Star, Check, Lock, Sparkles, ThumbsUp, Flame, AlertCircle } from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";

export interface BadgeDetail {
  id: string;
  emoji: string;
  label: string;
  desc: string;
}

export const BADGE_DETAILS: BadgeDetail[] = [
  { id: "first_report", emoji: "🎯", label: "First Report", desc: "Submitted your first civic report" },
  { id: "verified_citizen", emoji: "✅", label: "Verified", desc: "Phone or Google ID fully verified" },
  { id: "community_hero", emoji: "🦸", label: "Hero Reporter", desc: "Received 10+ community upvotes" },
  { id: "resolver", emoji: "🔧", label: "Super Resolver", desc: "Had 3+ reports resolved by authorities" },
  { id: "ai_helper", emoji: "🤖", label: "AI Confirmer", desc: "Cooperated with AI suggestions 5 times" },
  { id: "streak_7", emoji: "🔥", label: "7-Day Streak", desc: "Consistent active community updates" },
  { id: "ward_champion", emoji: "🏆", label: "Ward Champion", desc: "Top active civic voice in local ward" },
  { id: "garbage_buster", emoji: "🗑️", label: "Garbage Buster", desc: "Active reports in waste cleanup" },
  { id: "safety_first", emoji: "🚨", label: "Safety First", desc: "Flagged serious hazards successfully" },
  { id: "legendary", emoji: "👑", label: "Civic Legend", desc: "Passed 1000+ points threshold" },

  // Tiered Badges: Pothole Patrol
  { id: "pothole_patrol_1", emoji: "🕳️", label: "Pothole Patrol I", desc: "Reported 1 pothole or road damage issue." },
  { id: "pothole_patrol_2", emoji: "🛠️", label: "Pothole Patrol II", desc: "Reported 3 potholes or road damage issues." },
  { id: "pothole_patrol_3", emoji: "🏗️", label: "Pothole Patrol Master", desc: "Reported 5+ potholes or road damage issues." },

  // Tiered Badges: Street Guardian
  { id: "street_guardian_1", emoji: "🛡️", label: "Street Guardian I", desc: "Filed your first neighborhood civic complaint." },
  { id: "street_guardian_2", emoji: "🏰", label: "Street Guardian Pro", desc: "Filed 5 neighborhood civic reports." },
  { id: "street_guardian_3", emoji: "⚜️", label: "Street Guardian Legend", desc: "Filed 10+ neighborhood civic reports." },

  // Tiered Badges: SLA Enforcer
  { id: "sla_enforcer_1", emoji: "⚖️", label: "SLA Enforcer I", desc: "Upvoted/Validated 1 civic report or duplicate ticket." },
  { id: "sla_enforcer_2", emoji: "⚡", label: "SLA Enforcer Pro", desc: "Upvoted/Validated 5 civic reports or duplicates." },
  { id: "sla_enforcer_3", emoji: "💥", label: "SLA Enforcer Supreme", desc: "Upvoted/Validated 10+ reports or duplicates." },
];

export const LEVELS = [
  { min: 0, max: 99, label: "Civic Newcomer", gradient: "from-slate-600 to-slate-800", nextLabel: "Active Citizen" },
  { min: 100, max: 299, label: "Active Citizen", gradient: "from-indigo-600 to-indigo-850", nextLabel: "Community Voice" },
  { min: 300, max: 599, label: "Community Voice", gradient: "from-teal-600 to-emerald-700", nextLabel: "Civic Champion" },
  { min: 600, max: 999, label: "Civic Champion", gradient: "from-violet-600 to-purple-700", nextLabel: "Civic Legend" },
  { min: 1000, max: Infinity, label: "Civic Legend", gradient: "from-indigo-900 via-purple-950 to-slate-900", nextLabel: "Maximum Level" },
];

interface CivicScoreProps {
  score: number;
  userBadges: string[];
  myReports?: any[];
  reportsCount?: number;
}

export default function CivicScore({ score, userBadges, myReports = [], reportsCount = 0 }: CivicScoreProps) {
  const navigate = useNavigate();
  const { userProfile } = useAuthStore();
  const [selectedMetric, setSelectedMetric] = React.useState<"neighbors" | "escalations" | "cleanliness" | null>(null);

  const currentLevel = LEVELS.find((l) => score >= l.min && score <= l.max) || LEVELS[0];
  const nextLevelIndex = LEVELS.indexOf(currentLevel) + 1;
  const nextLevel = nextLevelIndex < LEVELS.length ? LEVELS[nextLevelIndex] : null;

  const progressPercent = nextLevel
    ? Math.min(100, Math.max(0, ((score - currentLevel.min) / (nextLevel.min - currentLevel.min)) * 100))
    : 100;

  // Impact Metrics: ESTIMATED CITIZENS HELPED
  const totalUpvotes = myReports.reduce((sum, r) => sum + (r.upvotes || 0), 0);
  const totalViews = myReports.reduce((sum, r) => sum + (r.viewsCount || 0), 0);
  const totalResolved = myReports.filter(r => r.status === "resolved").length;

  const baseEstimate = (reportsCount * 15) + (totalResolved * 150) + Math.max(0, (score - reportsCount * 10) * 10);
  const estimatedHelped = Math.max(baseEstimate, (totalUpvotes * 10) + totalViews + (totalResolved * 150));

  // Count reports details for dynamic milestones
  const actualReportsCount = reportsCount || myReports.length;
  const potholesCount = myReports.filter(r => r.category === "pothole" || r.category === "road_damage").length;
  const upvotesCastCount = userProfile?.upvotesCount || userBadges.filter(b => b.startsWith("sla_enforcer_")).length * 3 || 0;

  // Dynamic calculations for the Impact Scorecard
  const neighborsProtected = myReports.reduce((sum, r) => {
    const upvoteFactor = (r.upvotes || 0) * 12;
    let priorityFactor = 15;
    if (r.severity === "critical") priorityFactor = 85;
    else if (r.severity === "high" || r.isHighPriority) priorityFactor = 50;
    else if (r.severity === "medium") priorityFactor = 30;
    const resolvedBonus = r.status === "resolved" ? 100 : 0;
    return sum + upvoteFactor + priorityFactor + resolvedBonus;
  }, 0) || (score > 0 ? score * 5 : 45);

  const escalationsTriggered = myReports.filter(r => 
    r.status === "in_progress" || 
    r.status === "resolved" || 
    r.isEscalated || 
    r.isHighPriority || 
    r.commentsCount > 0
  ).length || (score > 100 ? Math.floor(score / 80) : 0);

  const cleanlinessMultiplier = Math.min(5.0, 1.0 + (totalResolved * 0.40) + (myReports.filter(r => r.status !== "resolved").length * 0.15) + (upvotesCastCount * 0.05));

  // Let's build the interactive Milestones tracks
  const milestoneTracks = [
    {
      id: "pothole_patrol",
      title: "Pothole Patrol",
      icon: "🕳️",
      description: "Submit reports of road damage or potholes",
      current: potholesCount,
      tiers: [
        { level: 1, target: 1, badgeId: "pothole_patrol_1", label: "Pothole Patrol I", emoji: "🕳️" },
        { level: 2, target: 3, badgeId: "pothole_patrol_2", label: "Pothole Patrol II", emoji: "🛠️" },
        { level: 3, target: 5, badgeId: "pothole_patrol_3", label: "Pothole Patrol Master", emoji: "🏗️" }
      ]
    },
    {
      id: "street_guardian",
      title: "Street Guardian",
      icon: "🛡️",
      description: "File any neighborhood civic reports",
      current: actualReportsCount,
      tiers: [
        { level: 1, target: 1, badgeId: "street_guardian_1", label: "Street Guardian I", emoji: "🛡️" },
        { level: 2, target: 5, badgeId: "street_guardian_2", label: "Street Guardian Pro", emoji: "🏰" },
        { level: 3, target: 10, badgeId: "street_guardian_3", label: "Street Guardian Legend", emoji: "⚜️" }
      ]
    },
    {
      id: "sla_enforcer",
      title: "SLA Enforcer",
      icon: "⚡",
      description: "Upvote duplicate issues to speed up civic action",
      current: upvotesCastCount,
      tiers: [
        { level: 1, target: 1, badgeId: "sla_enforcer_1", label: "SLA Enforcer I", emoji: "⚖️" },
        { level: 2, target: 5, badgeId: "sla_enforcer_2", label: "SLA Enforcer Pro", emoji: "⚡" },
        { level: 3, target: 10, badgeId: "sla_enforcer_3", label: "SLA Enforcer Supreme", emoji: "💥" }
      ]
    }
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Score Gradient Card */}
      <div className={`bg-gradient-to-br ${currentLevel.gradient} rounded-3xl p-6 text-white shadow-lg relative overflow-hidden`}>
        <div className="absolute right-[-20px] bottom-[-20px] text-white/10 opacity-30 select-none">
          <Trophy size={160} className="stroke-[1.5]" />
        </div>

        <div className="relative z-10 space-y-4">
          <div className="flex justify-between items-start gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/70 block">
                FixMyStreet Points
              </span>
              <h2 className="text-3xl font-black tracking-tight mt-1 font-display flex items-baseline gap-1">
                <span>{score}</span>
                <span className="text-xs font-bold text-white/80">PTS</span>
              </h2>
              <div className="flex items-center gap-1.5 mt-2 bg-white/20 backdrop-blur-md rounded-full px-2.5 py-1 w-fit">
                <Shield size={11} className="stroke-[2.5]" />
                <span className="text-[10px] font-bold">{currentLevel.label}</span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] font-bold uppercase tracking-widest text-white/70 block">
                Estimated Citizens Helped
              </span>
              <h2 className="text-2xl font-black tracking-tight mt-1 font-display text-emerald-300">
                👤 {estimatedHelped.toLocaleString()}
              </h2>
              <span className="text-[9px] text-white/60 font-semibold block mt-1.5 uppercase tracking-wide">
                1 upvote = 10 neighbors alerted
              </span>
            </div>
          </div>

          {/* Level Progress Bar */}
          <div className="pt-2 border-t border-white/10 flex flex-col gap-3">
            <div>
              <div className="flex justify-between text-[10px] font-bold text-white/80 mb-1.5">
                <span>{currentLevel.label}</span>
                <span>{nextLevel ? `${nextLevel.min} pts for ${nextLevel.label}` : "Maximum Level Reach!"}</span>
              </div>
              <div className="h-2 w-full bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white rounded-full transition-all duration-1000 ease-out shadow-sm"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
            
            <button
              onClick={() => navigate("/rewards")}
              className="mt-1 w-full bg-white/15 hover:bg-white/25 border border-white/15 text-white py-2 px-3 rounded-2xl text-[10px] font-black uppercase tracking-wider transition-all duration-200 cursor-pointer text-center flex items-center justify-center gap-1.5 active:scale-95 shadow-sm"
              id="civic-score-rewards-btn"
            >
              <span>🎁</span> Open Civic Rewards Marketplace
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Impact Scorecard */}
      <div id="impact-scorecard" className="bg-white rounded-3xl border border-slate-200/85 p-5 shadow-xs space-y-4 text-left">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-indigo-50 rounded-xl border border-indigo-100 flex items-center justify-center text-indigo-600">
              <Sparkles size={14} className="stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider leading-none">
                Interactive Impact Scorecard
              </h3>
              <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 leading-none">
                Click any metric below to analyze calculated contributions
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {/* Neighbors Protected Card */}
          <button
            id="scorecard-neighbors-btn"
            onClick={() => setSelectedMetric(selectedMetric === "neighbors" ? null : "neighbors")}
            className={`p-3.5 rounded-2xl border transition-all text-left flex flex-col justify-between h-28 relative overflow-hidden group cursor-pointer ${
              selectedMetric === "neighbors"
                ? "bg-indigo-50/70 border-indigo-200 shadow-sm"
                : "bg-slate-50/50 border-slate-100 hover:bg-slate-50 hover:border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-lg">🛡️</span>
              <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md ${
                selectedMetric === "neighbors" ? "bg-indigo-200/50 text-indigo-800" : "bg-slate-200/40 text-slate-500"
              }`}>
                Safe
              </span>
            </div>
            <div className="mt-2 min-w-0">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Neighbors Guarded</span>
              <span className="text-sm font-black font-mono text-slate-800 mt-1 block">
                {neighborsProtected.toLocaleString()}
              </span>
            </div>
          </button>

          {/* Escalations Card */}
          <button
            id="scorecard-escalations-btn"
            onClick={() => setSelectedMetric(selectedMetric === "escalations" ? null : "escalations")}
            className={`p-3.5 rounded-2xl border transition-all text-left flex flex-col justify-between h-28 relative overflow-hidden group cursor-pointer ${
              selectedMetric === "escalations"
                ? "bg-amber-50/70 border-amber-200 shadow-sm"
                : "bg-slate-50/50 border-slate-100 hover:bg-slate-50 hover:border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-lg">⚡</span>
              <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md ${
                selectedMetric === "escalations" ? "bg-amber-200/50 text-amber-850" : "bg-slate-200/40 text-slate-500"
              }`}>
                Escalated
              </span>
            </div>
            <div className="mt-2 min-w-0">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Escalations</span>
              <span className="text-sm font-black font-mono text-slate-800 mt-1 block">
                {escalationsTriggered}
              </span>
            </div>
          </button>

          {/* Cleanliness Card */}
          <button
            id="scorecard-cleanliness-btn"
            onClick={() => setSelectedMetric(selectedMetric === "cleanliness" ? null : "cleanliness")}
            className={`p-3.5 rounded-2xl border transition-all text-left flex flex-col justify-between h-28 relative overflow-hidden group cursor-pointer ${
              selectedMetric === "cleanliness"
                ? "bg-emerald-50/70 border-emerald-200 shadow-sm"
                : "bg-slate-50/50 border-slate-100 hover:bg-slate-50 hover:border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-lg">🧹</span>
              <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md ${
                selectedMetric === "cleanliness" ? "bg-emerald-200/50 text-emerald-800" : "bg-slate-200/40 text-slate-500"
              }`}>
                Clean
              </span>
            </div>
            <div className="mt-2 min-w-0">
              <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Clean Multiplier</span>
              <span className="text-sm font-black font-mono text-slate-800 mt-1 block">
                {cleanlinessMultiplier.toFixed(2)}x
              </span>
            </div>
          </button>
        </div>

        {/* Selected Metric Details Breakdown Panel */}
        <AnimatePresence mode="wait">
          {selectedMetric && (
            <motion.div
              id="scorecard-details-panel"
              initial={{ opacity: 0, height: 0, y: -10 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -10 }}
              className="bg-slate-50 border border-slate-200/65 rounded-2xl p-4 overflow-hidden relative"
            >
              {selectedMetric === "neighbors" && (
                <div className="space-y-3.5">
                  <div className="flex justify-between items-center">
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                      <span>🛡️ Neighbors Protected Model</span>
                    </h4>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Active Guard Area</span>
                  </div>

                  <p className="text-[11px] text-slate-500 font-semibold leading-relaxed">
                    Estimates how many citizens are safeguarded from public hazard exposure based on critical priority reports and warning upvotes.
                  </p>

                  <div className="space-y-2 text-[11px] font-bold text-slate-750 bg-white border border-slate-100 rounded-xl p-3">
                    <div className="flex justify-between items-center border-b border-slate-150/40 pb-2">
                      <span className="text-slate-400 font-medium">Community Alert Factor</span>
                      <span className="font-mono text-indigo-600">+{totalUpvotes * 12} <span className="text-[9px] text-slate-400 font-bold">(12/upvote)</span></span>
                    </div>
                    <div className="flex justify-between items-center border-b border-slate-150/40 pb-2">
                      <span className="text-slate-400 font-medium">SLA Resolution Bonus</span>
                      <span className="font-mono text-indigo-600">+{totalResolved * 100} <span className="text-[9px] text-slate-400 font-bold">(100/closed)</span></span>
                    </div>
                    <div className="flex justify-between items-center pb-0.5">
                      <span className="text-slate-400 font-medium">Severity Priority Factor</span>
                      <span className="font-mono text-indigo-600">+{myReports.reduce((sum, r) => sum + (r.severity === "critical" ? 85 : r.severity === "high" || r.isHighPriority ? 50 : r.severity === "medium" ? 30 : 15), 0)}</span>
                    </div>
                  </div>

                  <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-2.5 text-[10px] text-indigo-950 flex items-start gap-2 font-bold leading-normal">
                    <span className="text-sm">💡</span>
                    <div>
                      <span className="text-indigo-600 font-black">Pro Tip: </span>
                      Validate and upvote duplicate reports in your local Ward to instantly expand your community defense radius.
                    </div>
                  </div>
                </div>
              )}

              {selectedMetric === "escalations" && (
                <div className="space-y-3.5">
                  <div className="flex justify-between items-center">
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                      <span>⚡ Successful Escalations Model</span>
                    </h4>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">SLA Engagement</span>
                  </div>

                  <p className="text-[11px] text-slate-500 font-semibold leading-relaxed">
                    Tracks active tickets that triggered executive division response, on-site GPS check-ins, or official comment logs.
                  </p>

                  <div className="space-y-2 text-[11px] font-bold text-slate-750 bg-white border border-slate-100 rounded-xl p-3">
                    <div className="flex justify-between items-center border-b border-slate-150/40 pb-2">
                      <span className="text-slate-400 font-medium">Field Crew Mobilizations</span>
                      <span className="font-mono text-amber-750">{myReports.filter(r => r.status === "in_progress").length} in-progress</span>
                    </div>
                    <div className="flex justify-between items-center border-b border-slate-150/40 pb-2">
                      <span className="text-slate-400 font-medium">Official Feedback Received</span>
                      <span className="font-mono text-amber-750">{myReports.filter(r => r.commentsCount > 0).length} tickets with comments</span>
                    </div>
                    <div className="flex justify-between items-center pb-0.5">
                      <span className="text-slate-400 font-medium">Completed Ward Restorations</span>
                      <span className="font-mono text-amber-750">{totalResolved} resolved</span>
                    </div>
                  </div>

                  <div className="bg-amber-50/50 border border-amber-200/60 rounded-xl p-2.5 text-[10px] text-amber-950 flex items-start gap-2 font-bold leading-normal">
                    <span className="text-sm">💡</span>
                    <div>
                      <span className="text-amber-700 font-black">Pro Tip: </span>
                      Attach high-quality images and clear descriptions to get fast official classifications and prompt field dispatch.
                    </div>
                  </div>
                </div>
              )}

              {selectedMetric === "cleanliness" && (
                <div className="space-y-3.5">
                  <div className="flex justify-between items-center">
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                      <span>🧹 Ward Cleanliness Multiplier</span>
                    </h4>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Multiplier Level</span>
                  </div>

                  <p className="text-[11px] text-slate-500 font-semibold leading-relaxed">
                    Measures your local cleanliness and environmental sanitation index. Calculated as a dynamic multiplier on standard activities.
                  </p>

                  <div className="space-y-2 text-[11px] font-bold text-slate-750 bg-white border border-slate-100 rounded-xl p-3">
                    <div className="flex justify-between items-center border-b border-slate-150/40 pb-2">
                      <span className="text-slate-400 font-medium">Resolved Ward Issues</span>
                      <span className="font-mono text-emerald-700">+{(totalResolved * 0.40).toFixed(2)}x <span className="text-[9px] text-slate-400 font-bold">(+0.4x each)</span></span>
                    </div>
                    <div className="flex justify-between items-center border-b border-slate-150/40 pb-2">
                      <span className="text-slate-400 font-medium">Active Sanitation Filings</span>
                      <span className="font-mono text-emerald-700">+{(myReports.filter(r => r.status !== 'resolved').length * 0.15).toFixed(2)}x <span className="text-[9px] text-slate-400 font-bold">(+0.15x each)</span></span>
                    </div>
                    <div className="flex justify-between items-center pb-0.5">
                      <span className="text-slate-400 font-medium">SLA Verification Factor</span>
                      <span className="font-mono text-emerald-700">+{(upvotesCastCount * 0.05).toFixed(2)}x <span className="text-[9px] text-slate-400 font-bold">(+0.05x each)</span></span>
                    </div>
                  </div>

                  <div className="bg-emerald-50/50 border border-emerald-150 rounded-xl p-2.5 text-[10px] text-emerald-950 flex items-start gap-2 font-bold leading-normal">
                    <span className="text-sm">💡</span>
                    <div>
                      <span className="text-emerald-700 font-black">Pro Tip: </span>
                      File garbage piling and water stagnation reports to actively boost your Ward's multiplier up to the 5.0x cap.
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Profile Milestones System */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4 text-left">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-indigo-50 rounded-xl border border-indigo-100 flex items-center justify-center text-indigo-600">
              <Award size={14} className="stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider leading-none">
                Civic Milestones Tracks
              </h3>
              <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-0.5 leading-none">
                File reports & validate duplicates to rank up
              </p>
            </div>
          </div>
          <div className="bg-amber-50 text-amber-800 border border-amber-200/50 rounded-full px-2 py-0.5 text-[8px] font-black uppercase tracking-wider flex items-center gap-1">
            <Sparkles size={8} className="fill-amber-500 animate-pulse text-amber-500" />
            <span>Badge Tiers</span>
          </div>
        </div>

        <div className="space-y-4">
          {milestoneTracks.map((track) => {
            return (
              <div key={track.id} className="p-3 bg-slate-50/50 border border-slate-100 rounded-2xl">
                {/* Track Header */}
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2">
                    <span className="text-xl leading-none select-none">{track.icon}</span>
                    <div>
                      <h4 className="text-[11px] font-black text-slate-800 leading-none">{track.title}</h4>
                      <p className="text-[8.5px] font-semibold text-slate-400 mt-1">{track.description}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-black font-mono text-indigo-600">{track.current}</span>
                    <span className="text-[8px] font-bold text-slate-400 block mt-0.5 uppercase tracking-wide">Count</span>
                  </div>
                </div>

                {/* Tier Milestones Progress Step Bar */}
                <div className="mt-3.5 space-y-2">
                  <div className="flex justify-between items-center px-1">
                    {track.tiers.map((tier, idx) => {
                      const isUnlocked = track.current >= tier.target || userBadges.includes(tier.badgeId);
                      return (
                        <div key={tier.badgeId} className="flex flex-col items-center relative group">
                          {/* Circle indicator */}
                          <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all shadow-xs ${
                            isUnlocked 
                              ? "bg-amber-400 border-amber-500 text-amber-950" 
                              : "bg-white border-slate-200 text-slate-400"
                          }`}>
                            {isUnlocked ? (
                              <Star size={11} className="fill-amber-950 stroke-[2]" />
                            ) : (
                              <span className="text-[9px] font-black">{tier.target}</span>
                            )}
                          </div>
                          
                          <span className={`text-[8px] font-black mt-1 ${isUnlocked ? "text-indigo-900" : "text-slate-400"}`}>
                            Lvl {tier.level}
                          </span>

                          {/* Hover Tooltip card */}
                          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 scale-0 group-hover:scale-100 transition-all duration-150 bg-slate-900 text-white text-[9px] p-2.5 rounded-xl shadow-xl border border-slate-800 w-36 font-semibold leading-relaxed z-50 text-center pointer-events-none">
                            <span className="text-amber-400 font-black block text-[10px] mb-0.5">{tier.label} {tier.emoji}</span>
                            Requires {tier.target} {track.id === "sla_enforcer" ? "upvotes cast" : track.id === "pothole_patrol" ? "road reports" : "total reports"}.
                            <span className="block mt-1 font-bold text-[8px] uppercase tracking-wider text-slate-400">
                              {isUnlocked ? "🟢 UNLOCKED" : `⏳ PROGRESS: ${track.current}/${tier.target}`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Horizontal Connector Line */}
                  <div className="relative w-full h-1 bg-slate-200 rounded-full mt-[-24px] z-0">
                    <div 
                      className="absolute left-0 top-0 h-full bg-gradient-to-r from-amber-400 to-indigo-500 rounded-full transition-all duration-500"
                      style={{ 
                        width: track.current >= track.tiers[2].target 
                          ? "100%" 
                          : track.current >= track.tiers[1].target 
                            ? "50%" 
                            : track.current >= track.tiers[0].target 
                              ? "10%" 
                              : "0%" 
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Point Multipliers Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs text-left">
        <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-3">Civic Activity Points System</h3>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-slate-500 font-medium">📸 Submit Report</span>
            <span className="font-bold text-indigo-600">+10 pts</span>
          </div>
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-slate-500 font-medium">👍 Receive Upvote</span>
            <span className="font-bold text-indigo-600">+2 pts</span>
          </div>
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-slate-500 font-medium">✅ Issue Resolved</span>
            <span className="font-bold text-indigo-600">+25 pts</span>
          </div>
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-slate-500 font-medium">🗳️ Upvote Ticket</span>
            <span className="font-bold text-indigo-600">+5 pts</span>
          </div>
        </div>
      </div>

      {/* Badges Collection Grid */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs text-left">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">
            Unlocked Badges ({userBadges.length}/{BADGE_DETAILS.length})
          </h3>
        </div>

        <div className="grid grid-cols-2 xs:grid-cols-3 gap-3">
          {BADGE_DETAILS.map((badge) => {
            const hasBadge = userBadges.includes(badge.id);
            return (
              <div
                key={badge.id}
                className={`p-3.5 rounded-2xl border flex flex-col items-center text-center transition-all duration-300 relative group ${
                  hasBadge
                    ? "bg-indigo-50/40 border-indigo-150 text-indigo-900"
                    : "bg-slate-50/30 border-slate-100 text-slate-400 opacity-50"
                }`}
              >
                <span className={`text-2xl mb-1.5 transition-transform ${hasBadge ? "scale-110" : "grayscale"}`}>
                  {badge.emoji}
                </span>
                <span className="text-[10px] font-black leading-tight font-display">{badge.label}</span>
                <span className="text-[8px] text-slate-400 font-bold leading-tight mt-1 line-clamp-2">
                  {badge.desc}
                </span>

                {/* Tooltip */}
                <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 scale-0 group-hover:scale-100 transition-all duration-150 bg-slate-900 text-white text-[9px] p-2 rounded-lg shadow-lg border border-slate-800 w-36 font-semibold leading-relaxed z-50 text-center pointer-events-none">
                  {hasBadge ? "Earned!" : "Locked: "}{badge.desc}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
