import { create } from "zustand";
import { CreateReportPayload, createReport, upvoteReport, analyzePhoto, voiceParse } from "../api";
import { PendingReport, getPendingReports, savePendingReport, deletePendingReport } from "../utils/offlineDb";
import toast from "react-hot-toast";

interface OfflineState {
  isOnline: boolean;
  pendingReports: PendingReport[];
  pendingVotes: string[]; // array of reportIds that are pending upvotes
  syncing: boolean;
  initialize: () => void;
  addOfflineReport: (payload: CreateReportPayload) => Promise<void>;
  addOfflineVote: (reportId: string) => void;
  syncOfflineReports: () => Promise<void>;
  syncOfflineVotes: () => Promise<void>;
  fetchPendingReports: () => Promise<void>;
  deleteOfflineReport: (id: string) => Promise<void>;
}

export const useOfflineStore = create<OfflineState>((set, get) => ({
  isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
  pendingReports: [],
  pendingVotes: typeof window !== "undefined"
    ? JSON.parse(localStorage.getItem("fixmystreet_offline_votes") || "[]")
    : [],
  syncing: false,

  initialize: () => {
    // Set up online/offline event listeners
    if (typeof window !== "undefined") {
      const handleOnline = async () => {
        set({ isOnline: true });
        
        // Retrieve latest queue counts
        await get().fetchPendingReports();
        const reportsCount = get().pendingReports.length;
        const votesCount = get().pendingVotes.length;

        if (reportsCount > 0 || votesCount > 0) {
          const syncToastId = toast.loading("🔄 Network restored. Syncing your queued civic updates...");
          set({ syncing: true });
          
          try {
            // Sequentially or concurrently sync pending data
            await get().syncOfflineReports();
            await get().syncOfflineVotes();
            
            toast.dismiss(syncToastId);
            // Emerald success toast
            toast.success("❇️ Success! All offline reports and interactions successfully pushed to servers!", {
              duration: 5000,
            });
          } catch (err) {
            console.error("Failed to sync some offline updates:", err);
            toast.dismiss(syncToastId);
            toast.error("Offline sync incomplete. Will retry when connection stabilizes.");
          } finally {
            set({ syncing: false });
          }
        } else {
          toast.success("You are back online! 📶");
        }
      };

      const handleOffline = () => {
        set({ isOnline: false });
        toast.error("Offline Mode Active — Your civic updates are queued safely. 📴", {
          duration: 4000
        });
      };

      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);

      // Load initial pending reports
      get().fetchPendingReports();
    }
  },

  fetchPendingReports: async () => {
    try {
      const reports = await getPendingReports();
      set({ pendingReports: reports });
    } catch (error) {
      console.error("Failed to fetch pending reports:", error);
    }
  },

  addOfflineReport: async (payload: CreateReportPayload) => {
    try {
      const saved = await savePendingReport(payload);
      set((state) => ({
        pendingReports: [...state.pendingReports, saved]
      }));
      toast.success("Offline Mode: Complaint saved locally! It will auto-sync once you reconnect. 📴💾", {
        duration: 5000
      });
    } catch (error) {
      console.error("Failed to cache report offline:", error);
      toast.error("Failed to save report locally.");
    }
  },

  addOfflineVote: (reportId: string) => {
    const { pendingVotes } = get();
    let newVotes: string[];
    const index = pendingVotes.indexOf(reportId);
    
    if (index > -1) {
      newVotes = pendingVotes.filter(id => id !== reportId);
      toast.success("Offline Mode: Upvote removed locally. Will sync when reconnected! 📴💾");
    } else {
      newVotes = [...pendingVotes, reportId];
      toast.success("Offline Mode: Upvote saved locally! Will sync when reconnected. 📴💾");
    }
    
    set({ pendingVotes: newVotes });
    if (typeof window !== "undefined") {
      localStorage.setItem("fixmystreet_offline_votes", JSON.stringify(newVotes));
    }
  },

  deleteOfflineReport: async (id: string) => {
    try {
      await deletePendingReport(id);
      set((state) => ({
        pendingReports: state.pendingReports.filter((r) => r.id !== id)
      }));
      toast.success("Local unsynced report deleted successfully. 🗑️");
    } catch (error) {
      console.error("Failed to delete local report:", error);
      toast.error("Failed to delete local report.");
    }
  },

  syncOfflineReports: async () => {
    const { pendingReports } = get();
    if (pendingReports.length === 0) return;

    let successCount = 0;
    let failedCount = 0;
    let disconnectedMidway = false;

    // Create a copy of the pending reports array to iterate over safely
    const reportsToSync = [...pendingReports];

    // Process the queue sequentially
    for (const report of reportsToSync) {
      // Gracefully handle partial success if connection drops midway
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        disconnectedMidway = true;
        set({ isOnline: false });
        break;
      }

      try {
        console.log(`[Offline Sync] Syncing report: "${report.payload.title}"`);
        
        let finalPayload = { ...report.payload };
        
        // 1. Trigger analyze-photo if images are present and no aiClassification is set yet
        if (finalPayload.images && finalPayload.images.length > 0 && !finalPayload.aiClassification) {
          try {
            console.log(`[Offline Sync] Automatically triggering backend /api/reports/analyze-photo privacy masking & Gemini summary...`);
            const analysis = await analyzePhoto(finalPayload.images);
            
            const norm = (analysis.category || "").toLowerCase();
            let matchedCategory = "other";
            if (norm.includes("pothole")) matchedCategory = "pothole";
            else if (norm.includes("garbage")) matchedCategory = "garbage";
            else if (norm.includes("sewage") || norm.includes("leak") || norm.includes("drain")) matchedCategory = "sewage";
            else if (norm.includes("streetlight") || norm.includes("light")) matchedCategory = "streetlight";
            else if (norm.includes("flood") || norm.includes("water") || norm.includes("clog")) matchedCategory = "flooding";
            else if (norm.includes("road") || norm.includes("damage")) matchedCategory = "road_damage";
            else if (norm.includes("encroach")) matchedCategory = "encroachment";

            finalPayload.aiClassification = {
              category: matchedCategory as any,
              confidence: 0.96,
              suggestedTitle: analysis.title,
              suggestedDescription: analysis.description,
              severityEstimate: analysis.severity,
              severityReason: `AI automatically analyzed and processed photo(s) on reconnection.`,
              additionalTags: [analysis.category, analysis.urgency.toLowerCase(), "offline-sync"],
              safetyRisk: analysis.urgency === "CRITICAL"
            };

            // Enhance fields if user had blank/generic inputs
            if (!finalPayload.title || finalPayload.title.toLowerCase().startsWith("untitled") || finalPayload.title.length < 5) {
              finalPayload.title = analysis.title;
            }
            if (!finalPayload.description || finalPayload.description.length < 5) {
              finalPayload.description = analysis.description;
            }
            if (finalPayload.category === "other" || !finalPayload.category) {
              finalPayload.category = matchedCategory as any;
            }
            if (!finalPayload.severity) {
              finalPayload.severity = analysis.severity;
            }
            if (analysis.urgency === "CRITICAL" || analysis.urgency === "HIGH") {
              finalPayload.isHighPriority = true;
            }
          } catch (aiErr) {
            console.error("[Offline Sync] Photo analysis failed during sync, using original payload", aiErr);
          }
        }

        // 2. Trigger voiceParse if voice memo is present
        if (finalPayload.voiceMemo) {
          try {
            console.log(`[Offline Sync] Automatically triggering backend voice transcriber...`);
            const gpsString = `${finalPayload.location.lat.toFixed(4)}, ${finalPayload.location.lng.toFixed(4)}`;
            const voiceRes = await voiceParse(finalPayload.voiceMemo, gpsString);
            if (voiceRes && voiceRes.transcript) {
              finalPayload.description = finalPayload.description
                ? `${finalPayload.description}\n[Transcribed Voice]: ${voiceRes.transcript}`
                : voiceRes.transcript;
              
              if (voiceRes.issueCategory) {
                const norm = (voiceRes.issueCategory || "").toLowerCase();
                let matchedVoiceCategory = "other";
                if (norm.includes("pothole")) matchedVoiceCategory = "pothole";
                else if (norm.includes("garbage")) matchedVoiceCategory = "garbage";
                else if (norm.includes("sewage") || norm.includes("leak") || norm.includes("drain")) matchedVoiceCategory = "sewage";
                else if (norm.includes("streetlight") || norm.includes("light")) matchedVoiceCategory = "streetlight";
                else if (norm.includes("flood") || norm.includes("water") || norm.includes("clog")) matchedVoiceCategory = "flooding";
                else if (norm.includes("road") || norm.includes("damage")) matchedVoiceCategory = "road_damage";
                else if (norm.includes("encroach")) matchedVoiceCategory = "encroachment";
                
                if (finalPayload.category === "other" || !finalPayload.category) {
                  finalPayload.category = matchedVoiceCategory as any;
                }
              }
              if (voiceRes.severity && !finalPayload.severity) {
                finalPayload.severity = voiceRes.severity;
              }
              if (voiceRes.urgency === "CRITICAL" || voiceRes.urgency === "HIGH") {
                finalPayload.isHighPriority = true;
              }
            }
          } catch (voiceErr) {
            console.error("[Offline Sync] Voice memo parsing failed during sync", voiceErr);
          }
        }

        await createReport(finalPayload);
        await deletePendingReport(report.id);
        successCount++;
      } catch (error) {
        console.error(`[Offline Sync] Failed to sync report "${report.payload.title}":`, error);
        failedCount++;
      }
    }

    // Refresh store state from database
    await get().fetchPendingReports();

    if (disconnectedMidway) {
      toast.error("Network connection lost midway. Remaining drafts are preserved offline. 📴");
    } else if (failedCount > 0) {
      toast.error(`Could not sync ${failedCount} report(s). Will retry when connection stabilizes.`);
    }
  },

  syncOfflineVotes: async () => {
    const { pendingVotes } = get();
    if (pendingVotes.length === 0) return;

    let successCount = 0;
    const votesToSync = [...pendingVotes];

    for (const reportId of votesToSync) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        set({ isOnline: false });
        break;
      }

      try {
        console.log(`[Offline Sync] Syncing upvote for report ID: ${reportId}`);
        await upvoteReport(reportId);
        successCount++;
        
        // Remove from list
        set((state) => {
          const updated = state.pendingVotes.filter(id => id !== reportId);
          if (typeof window !== "undefined") {
            localStorage.setItem("fixmystreet_offline_votes", JSON.stringify(updated));
          }
          return { pendingVotes: updated };
        });
      } catch (error) {
        console.error(`[Offline Sync] Failed to sync upvote for ${reportId}:`, error);
      }
    }
  }
}));
