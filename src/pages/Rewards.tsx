import { useState, useEffect } from "react";
import { useAuthStore } from "../store/authStore";
import { motion, AnimatePresence } from "motion/react";
import { 
  Award, 
  ArrowLeft, 
  CheckCircle2, 
  Clock, 
  Download, 
  ExternalLink, 
  Sparkles, 
  Ticket, 
  Coins, 
  Trees, 
  Train, 
  Home, 
  Tag, 
  Copy, 
  Check, 
  AlertTriangle 
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

interface RewardItem {
  id: string;
  title: string;
  ptsCost: number;
  description: string;
  category: "transit" | "ecology" | "rebate";
  tier: "Bronze" | "Silver" | "Gold";
  icon: any;
  provider: string;
  accentClass: string;
  badgeText: string;
  longDesc: string;
}

const REWARDS_LIST: RewardItem[] = [
  {
    id: "metro_pass",
    title: "🚇 Namma Metro Ride Discount Pass",
    ptsCost: 150,
    description: "Get 50% discount on your next 5 Metro rides across Bengaluru.",
    category: "transit",
    tier: "Silver",
    icon: Train,
    provider: "BMRCL (Bengaluru Metro)",
    accentClass: "from-blue-500 to-indigo-600 shadow-blue-500/10",
    badgeText: "Most Popular",
    longDesc: "Encouraging green transit! This digital transit voucher integrates with the Namma Metro QR ticket system to apply a 50% fare reduction directly to your next five trips. Thank you for keeping cars off the road!"
  },
  {
    id: "native_tree",
    title: "🌳 Sponsor a Native Tree Sapling in Your Ward",
    ptsCost: 100,
    description: "BBMP Parks Division will plant a Honge or Neem sapling with your name tag.",
    category: "ecology",
    tier: "Bronze",
    icon: Trees,
    provider: "BBMP Green Ward Initiative",
    accentClass: "from-emerald-500 to-teal-600 shadow-emerald-500/10",
    badgeText: "Green Impact",
    longDesc: "Sponsor urban reforestation in your ward! BBMP horticulturists will plant a robust native sapling in local green belts. You will receive GPS coordinates and a digital certificate, plus your name will be displayed on the physical tree guard."
  },
  {
    id: "tax_rebate",
    title: "🏠 Municipal Property Tax Rebate Digital Voucher",
    ptsCost: 1000,
    description: "Apply a flat ₹1,500 rebate code to your next annual property tax filing.",
    category: "rebate",
    tier: "Gold",
    icon: Home,
    provider: "Karnataka Revenue Department",
    accentClass: "from-purple-500 to-indigo-700 shadow-purple-500/10",
    badgeText: "High Value",
    longDesc: "Your exceptional civic contributions directly reduce your administrative dues. This high-tier financial voucher generates a certified rebate token compatible with the BBMP online property tax portal, instantly deducting ₹1,500."
  }
];

interface ClaimedVoucher {
  voucherId: string;
  claimCode: string;
  claimedAt: string;
  rewardId: string;
  rewardTitle: string;
  rewardCost: number;
}

export default function Rewards() {
  const navigate = useNavigate();
  const { userProfile } = useAuthStore();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [selectedReward, setSelectedReward] = useState<RewardItem | null>(null);
  const [isConfirming, setIsConfirming] = useState<boolean>(false);
  const [claimedVouchers, setClaimedVouchers] = useState<ClaimedVoucher[]>([]);
  const [latestVoucher, setLatestVoucher] = useState<ClaimedVoucher | null>(null);

  const walletBalance = userProfile?.civicScore ?? 0;

  // Load claimed vouchers from local persistence
  useEffect(() => {
    const cached = localStorage.getItem("civic_claimed_vouchers");
    if (cached) {
      try {
        setClaimedVouchers(JSON.parse(cached));
      } catch (e) {
        console.error("Failed to load claims history", e);
      }
    }
  }, []);

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success("Voucher code copied to clipboard! 📋");
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleInitiateRedeem = (reward: RewardItem) => {
    if (walletBalance < reward.ptsCost) {
      toast.error(`Insufficient Balance! You need ${reward.ptsCost - walletBalance} more PTS to redeem this reward.`);
      return;
    }
    setSelectedReward(reward);
    setIsConfirming(true);
  };

  const handleFinalizeRedemption = () => {
    if (!selectedReward || !userProfile) return;

    const finalBalance = walletBalance - selectedReward.ptsCost;
    
    // Generate secure mock claim details
    const randomHex = Math.random().toString(16).substr(2, 8).toUpperCase();
    const claimCode = `CIV-${selectedReward.category.toUpperCase()}-${randomHex}`;
    
    const newVoucher: ClaimedVoucher = {
      voucherId: `CLAIM-${Date.now()}`,
      claimCode,
      claimedAt: new Date().toISOString(),
      rewardId: selectedReward.id,
      rewardTitle: selectedReward.title,
      rewardCost: selectedReward.ptsCost
    };

    const updatedHistory = [newVoucher, ...claimedVouchers];
    setClaimedVouchers(updatedHistory);
    localStorage.setItem("civic_claimed_vouchers", JSON.stringify(updatedHistory));

    // Deduct points from useAuthStore
    useAuthStore.setState({
      userProfile: {
        ...userProfile,
        civicScore: finalBalance
      }
    });

    setLatestVoucher(newVoucher);
    setIsConfirming(false);
    toast.success("Voucher unlocked successfully! 🎉");
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-28 animate-fade-in" id="rewards-marketplace-page">
      {/* Premium Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-4 sticky top-0 z-50 shadow-[0_2px_12px_rgba(15,23,42,0.02)]">
        <div className="flex items-center justify-between max-w-lg mx-auto w-full">
          <button 
            onClick={() => navigate(-1)}
            className="flex items-center gap-1 bg-slate-50 hover:bg-slate-100 p-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer active:scale-95 transition-all"
            id="rewards-back-btn"
          >
            <ArrowLeft size={14} className="stroke-[2.5]" />
            <span>Back</span>
          </button>
          
          <div className="flex items-center gap-1.5 shrink-0" id="rewards-brand-logo">
            <span className="text-xl">🎁</span>
            <span className="text-base font-black tracking-tight text-slate-900 font-display">
              Civic Rewards
            </span>
          </div>

          <div className="w-10" /> {/* Spacer to center title */}
        </div>
      </div>

      <main className="max-w-lg mx-auto p-4 space-y-6">
        {/* Dynamic Balance Showcase */}
        <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl relative overflow-hidden border border-slate-800">
          <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 rounded-bl-[120px] -mr-8 -mt-8 pointer-events-none" />
          
          <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1.5 text-left">
              <span className="bg-indigo-500/20 text-indigo-300 text-[9px] font-black tracking-widest uppercase px-3 py-1 rounded-full border border-indigo-500/20 inline-block">
                Active Wallet Balance
              </span>
              <h3 className="text-sm font-black text-slate-400 mt-2">
                Logged in as <span className="text-white">{userProfile?.displayName || "Citizen Reporter"}</span>
              </h3>
              <p className="text-xs text-slate-400">
                Earned via hazard deduplication and community validations.
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10 text-right min-w-[120px] shrink-0 self-stretch sm:self-auto flex flex-col justify-center">
              <div className="text-2xl font-black font-mono text-amber-300 flex items-center justify-end gap-1.5">
                <Coins size={20} className="text-amber-300 fill-amber-300/10" />
                <span>{walletBalance}</span>
              </div>
              <span className="text-[9px] text-indigo-200 font-extrabold uppercase tracking-wider block mt-1">
                CIVIC POINTS
              </span>
            </div>
          </div>
        </div>

        {/* Section Title */}
        <div className="flex items-center justify-between px-1">
          <div className="text-left">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
              Redeemable Vouchers
            </h4>
            <p className="text-[10px] text-slate-500 font-bold mt-0.5">
              Unlock community privileges and local savings
            </p>
          </div>
          <span className="text-[9px] font-mono bg-indigo-50 text-indigo-700 font-extrabold px-2 py-1 rounded-md uppercase tracking-wider">
            Verified Municipal Partners
          </span>
        </div>

        {/* Rewards Grid Layout */}
        <div className="grid grid-cols-1 gap-4" id="rewards-cards-grid">
          {REWARDS_LIST.map((reward) => {
            const IconComponent = reward.icon;
            const canAfford = walletBalance >= reward.ptsCost;
            
            return (
              <div 
                key={reward.id}
                className="bg-white rounded-3xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all flex flex-col overflow-hidden text-left"
                id={`reward-card-${reward.id}`}
              >
                {/* Visual Accent Top Bar */}
                <div className={`h-1.5 bg-gradient-to-r ${reward.accentClass}`} />

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  {/* Category & Tier Badges */}
                  <div className="flex items-center justify-between">
                    <span className="text-[8.5px] font-black uppercase tracking-widest bg-slate-100 text-slate-500 border border-slate-200/60 px-2.5 py-1 rounded-lg">
                      {reward.provider}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[8px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full border border-indigo-100">
                        {reward.tier} Tier
                      </span>
                      {reward.badgeText && (
                        <span className="text-[8px] font-black uppercase tracking-wider bg-rose-50 text-rose-600 px-2 py-0.5 rounded-full border border-rose-100">
                          {reward.badgeText}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Icon & Title */}
                  <div className="flex gap-4">
                    <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${reward.accentClass} text-white flex items-center justify-center shrink-0`}>
                      <IconComponent size={24} className="stroke-[2]" />
                    </div>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <h4 className="text-sm font-black text-slate-900 leading-snug">
                        {reward.title}
                      </h4>
                      <p className="text-xs text-slate-500 font-medium leading-relaxed">
                        {reward.description}
                      </p>
                    </div>
                  </div>

                  {/* Expandable info block */}
                  <p className="text-[10px] text-slate-400 font-medium leading-normal bg-slate-50 p-3 rounded-2xl border border-slate-100">
                    {reward.longDesc}
                  </p>

                  {/* Cost & Action Button */}
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 gap-4">
                    <div className="text-left">
                      <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest block leading-none">Price</span>
                      <span className="text-lg font-black font-mono text-slate-800 flex items-center gap-1 mt-1 leading-none">
                        {reward.ptsCost} <span className="text-[9px] font-bold text-slate-400">PTS</span>
                      </span>
                    </div>

                    <button
                      onClick={() => handleInitiateRedeem(reward)}
                      className={`px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center gap-1.5 ${
                        canAfford 
                          ? "bg-slate-900 text-white hover:bg-slate-850 active:scale-95" 
                          : "bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed"
                      }`}
                      id={`redeem-btn-${reward.id}`}
                    >
                      <Ticket size={14} className="stroke-[2.5]" />
                      <span>Redeem Voucher</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Claims History Panel */}
        {claimedVouchers.length > 0 && (
          <div className="space-y-3 pt-2" id="claims-history-panel">
            <div className="flex items-center gap-2 px-1 text-left">
              <Clock size={12} className="text-slate-400" />
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Claims History & Active Codes</span>
            </div>

            <div className="space-y-3">
              {claimedVouchers.map((voucher) => (
                <div 
                  key={voucher.voucherId} 
                  className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm text-left relative overflow-hidden"
                >
                  <div className="flex justify-between items-start gap-4 mb-2">
                    <div className="min-w-0">
                      <h5 className="text-xs font-black text-slate-800 truncate">{voucher.rewardTitle}</h5>
                      <p className="text-[8.5px] text-slate-400 font-semibold mt-0.5 font-mono">
                        Claimed {new Date(voucher.claimedAt).toLocaleDateString()} at {new Date(voucher.claimedAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </p>
                    </div>
                    <span className="text-[8px] font-extrabold uppercase bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-100 leading-none">
                      Active Code
                    </span>
                  </div>

                  <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-2.5 flex items-center justify-between gap-3 font-mono">
                    <span className="text-[11px] font-black text-slate-700 select-all tracking-wider">{voucher.claimCode}</span>
                    <button 
                      onClick={() => handleCopyCode(voucher.claimCode)}
                      className="p-1.5 hover:bg-slate-200 text-slate-500 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
                      title="Copy claim code"
                    >
                      {copiedCode === voucher.claimCode ? <Check size={12} className="text-emerald-600 stroke-[3]" /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Redemption Confirmation Modal */}
      <AnimatePresence>
        {isConfirming && selectedReward && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[9999] flex items-end sm:items-center justify-center p-4">
            <motion.div 
              initial={{ y: "100%", opacity: 0.5 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0.5 }}
              className="bg-white rounded-t-[32px] sm:rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden flex flex-col p-6 text-left"
              id="confirm-redemption-modal"
            >
              <div className="flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-center text-amber-600">
                  <AlertTriangle size={18} className="stroke-[2.5]" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">Confirm Redemption</h4>
                  <p className="text-[9.5px] text-slate-400 font-bold mt-0.5 uppercase tracking-wide">Points Deduction authorization</p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-150 rounded-2xl p-4 space-y-3 mb-6">
                <div className="flex justify-between text-xs text-slate-600 font-medium">
                  <span>Selected Priviledge</span>
                  <span className="font-extrabold text-slate-800">{selectedReward.title.split(" ").slice(1).join(" ")}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600 font-medium">
                  <span>Voucher Cost</span>
                  <span className="font-mono font-black text-rose-650">-{selectedReward.ptsCost} PTS</span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between text-xs font-black text-slate-800">
                  <span>Remaining Balance</span>
                  <span className="font-mono text-emerald-600">{walletBalance - selectedReward.ptsCost} PTS</span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setIsConfirming(false)}
                  className="flex-1 py-3 border border-slate-200 hover:bg-slate-50 rounded-xl text-xs font-bold text-slate-500 active:scale-95 transition-all cursor-pointer text-center"
                >
                  Cancel
                </button>
                <button
                  onClick={handleFinalizeRedemption}
                  className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-wider active:scale-95 transition-all cursor-pointer text-center shadow-md shadow-indigo-600/15"
                  id="confirm-redeem-final"
                >
                  Unlock Code
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Official Claim Confirmation Receipt Modal */}
      <AnimatePresence>
        {latestVoucher && (
          <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl border border-slate-150 w-full max-w-sm overflow-hidden flex flex-col text-left"
              id="claims-receipt-modal"
            >
              {/* Receipt Top Banner */}
              <div className="bg-emerald-600 text-white p-5 text-center space-y-1">
                <div className="mx-auto w-10 h-10 bg-white/20 rounded-full flex items-center justify-center mb-1 text-white">
                  <CheckCircle2 size={24} className="stroke-[3]" />
                </div>
                <h4 className="text-xs font-black uppercase tracking-widest text-emerald-100">Claim Unlocked</h4>
                <h3 className="text-base font-black font-display">BBMP Civic Rewards Pass</h3>
              </div>

              {/* Receipt Core Details */}
              <div className="p-6 space-y-6 relative">
                {/* Visual side cutouts for ticket look */}
                <div className="absolute top-0 left-[-8px] w-4 h-4 bg-slate-900/70 rounded-full" />
                <div className="absolute top-0 right-[-8px] w-4 h-4 bg-slate-900/70 rounded-full" />

                <div className="space-y-4">
                  <div className="text-center pb-4 border-b border-dashed border-slate-200">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">Reward Item</span>
                    <h5 className="text-sm font-black text-slate-800 mt-1">{latestVoucher.rewardTitle}</h5>
                  </div>

                  <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-xs">
                    <div>
                      <span className="text-[8px] font-black text-slate-400 uppercase tracking-wider block">Receipt ID</span>
                      <span className="font-mono font-bold text-slate-800 mt-0.5 block truncate">{latestVoucher.voucherId}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[8px] font-black text-slate-400 uppercase tracking-wider block">Claim Date</span>
                      <span className="font-bold text-slate-800 mt-0.5 block">{new Date(latestVoucher.claimedAt).toLocaleDateString()}</span>
                    </div>
                    <div>
                      <span className="text-[8px] font-black text-slate-400 uppercase tracking-wider block">Authorized Signee</span>
                      <span className="font-bold text-slate-800 mt-0.5 block truncate">{userProfile?.displayName || "Rahul Sharma"}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[8px] font-black text-slate-400 uppercase tracking-wider block">Points Spent</span>
                      <span className="font-mono font-black text-slate-800 mt-0.5 block">-{latestVoucher.rewardCost} PTS</span>
                    </div>
                  </div>
                </div>

                {/* Simulated Barcode Pattern */}
                <div className="space-y-2 pt-4 border-t border-dashed border-slate-200 text-center">
                  <span className="text-[8px] font-black text-slate-400 uppercase tracking-wider block mb-2">Claim Code & Scan Slip</span>
                  
                  {/* barcode stripes */}
                  <div className="h-10 bg-slate-900 rounded-xs flex items-stretch justify-around overflow-hidden px-3" title="Mock Barcode">
                    <div className="w-1 bg-white" />
                    <div className="w-2.5 bg-white" />
                    <div className="w-1.5 bg-white" />
                    <div className="w-0.5 bg-white" />
                    <div className="w-2 bg-white" />
                    <div className="w-1.5 bg-white" />
                    <div className="w-0.5 bg-white" />
                    <div className="w-3 bg-white" />
                    <div className="w-1.5 bg-white" />
                    <div className="w-2 bg-white" />
                    <div className="w-1 bg-white" />
                    <div className="w-2.5 bg-white" />
                    <div className="w-0.5 bg-white" />
                    <div className="w-1 bg-white" />
                  </div>
                  
                  <span className="text-xs font-mono font-black text-slate-700 tracking-widest block select-all">
                    {latestVoucher.claimCode}
                  </span>
                </div>
              </div>

              {/* Receipt Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-2">
                <button
                  onClick={() => handleCopyCode(latestVoucher.claimCode)}
                  className="flex-1 py-2.5 border border-slate-200 hover:bg-slate-100 rounded-xl text-[10px] font-black uppercase tracking-wider text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy size={12} />
                  <span>Copy Code</span>
                </button>
                <button
                  onClick={() => setLatestVoucher(null)}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-850 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Close Receipt</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
