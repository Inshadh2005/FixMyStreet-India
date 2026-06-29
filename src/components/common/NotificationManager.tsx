import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useNotificationStore } from "../../store/notificationStore";
import { Bell, ArrowRight, Zap } from "lucide-react";
import toast from "react-hot-toast";

// Beautiful custom slide-in dark push-notification toast
export const triggerInAppToast = (title: string, body: string, reportId: string, navigate: any) => {
  toast.custom((t) => (
    <div
      className={`${
        t.visible ? "animate-enter" : "animate-leave"
      } max-w-md w-full bg-slate-900 text-white shadow-2xl rounded-3xl pointer-events-auto flex ring-1 ring-black ring-opacity-5 border border-slate-800 overflow-hidden animate-slide-up`}
    >
      <div className="flex-1 w-0 p-4">
        <div className="flex items-start">
          <div className="flex-shrink-0 pt-0.5">
            <div className="h-10 w-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
              <Bell size={20} className="animate-bounce text-white" />
            </div>
          </div>
          <div className="ml-3 flex-1">
            <p className="text-[10px] font-black uppercase tracking-wider text-indigo-400">
              🔔 Status Update
            </p>
            <p className="text-xs font-bold text-white mt-0.5">
              {title}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 font-medium leading-normal">
              {body}
            </p>
          </div>
        </div>
      </div>
      <div className="flex border-l border-slate-800/80">
        <button
          onClick={() => {
            toast.dismiss(t.id);
            navigate(`/report/${reportId}`);
          }}
          className="w-full border-0 bg-transparent px-5 flex items-center justify-center text-xs font-extrabold text-indigo-400 hover:text-indigo-300 active:bg-slate-800/50 focus:outline-none transition-all"
        >
          View <ArrowRight size={13} className="ml-1" />
        </button>
      </div>
    </div>
  ), { duration: 7000 });
};

// Beautiful custom slide-in dark optimized/batched real-time dispatch toast
export const triggerOptimizedBatchedToast = (payload: any, navigate: any) => {
  toast.custom((t) => (
    <div
      className={`${
        t.visible ? "animate-enter" : "animate-leave"
      } max-w-md w-full bg-slate-900 border-2 border-indigo-500 shadow-2xl rounded-3xl pointer-events-auto flex flex-col ring-1 ring-black ring-opacity-5 overflow-hidden animate-slide-up p-4 text-white`}
    >
      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-xl bg-indigo-500/20 text-indigo-400">
            <Zap size={16} className="animate-pulse" />
          </div>
          <div>
            <span className="text-[10px] font-black tracking-wider text-indigo-400 uppercase">
              Real-Time Batch Dispatch
            </span>
            <h4 className="text-xs font-black text-white">
              Emergency Team & Ward Sync
            </h4>
          </div>
        </div>
        <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${
          payload.alertLevel === "CRITICAL" ? "bg-rose-500/20 text-rose-300 border border-rose-500/30" : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
        }`}>
          {payload.alertLevel}
        </span>
      </div>

      <div className="py-3 flex-1">
        <p className="text-[11px] text-slate-300 leading-relaxed font-semibold">
          🚀 <span className="font-bold text-white">Emergency Repair Crew Delta</span> & ward officers successfully synchronized:
        </p>
        
        <div className="mt-2 space-y-1 max-h-[140px] overflow-y-auto">
          {payload.events.map((ev: any) => (
            <div 
              key={ev.reportId} 
              onClick={() => {
                toast.dismiss(t.id);
                navigate(`/report/${ev.reportId}`);
              }}
              className="flex items-center justify-between gap-2 p-1.5 rounded-xl bg-slate-800/40 hover:bg-slate-800 border border-slate-800/50 hover:border-slate-700 cursor-pointer transition-all"
            >
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-bold text-white truncate">
                  #{ev.reportId.slice(-6).toUpperCase()}: {ev.title}
                </p>
                <p className="text-[9px] text-slate-400 truncate">
                  {ev.address.split(",")[0]}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                  ev.flagCount >= 5 ? "bg-rose-950/80 text-rose-400 border border-rose-800/30" : "bg-amber-950/80 text-amber-400 border border-amber-800/30"
                }`}>
                  {ev.flagCount}/5 🚩
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[9px] text-slate-500 font-bold">
        <span>Active Responders Synced: {payload.recipientCount}</span>
        <span>ID: {payload.batchId.slice(-8)}</span>
      </div>
    </div>
  ), { duration: 9000 });
};

// Global helper to request permission safely
export async function requestPushPermission(): Promise<boolean> {
  if (!("Notification" in window)) {
    console.warn("This browser does not support desktop notification");
    return false;
  }

  try {
    const permission = await window.Notification.requestPermission();
    return permission === "granted";
  } catch (err) {
    console.error("Error requesting notification permission:", err);
    return false;
  }
}

export default function NotificationManager() {
  const navigate = useNavigate();
  const { userProfile } = useAuthStore();
  const { notifications, fetchNotifications, addInAppNotification } = useNotificationStore();
  
  // Track IDs we've already notified to avoid duplicate sound/visual alerts
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDone = useRef<boolean>(false);

  // Poll for notifications
  useEffect(() => {
    if (!userProfile) return;

    // Load initial list
    fetchNotifications().then(() => {
      // Mark all pre-existing notifications as already notified on load
      // so we don't spam them with old notifications
      const unread = notifications.filter(n => !n.read);
      unread.forEach(n => {
        notifiedIdsRef.current.add(n.id);
      });
      initialLoadDone.current = true;
    });

    const interval = setInterval(() => {
      fetchNotifications();
    }, 6000); // Poll every 6 seconds

    return () => clearInterval(interval);
  }, [userProfile, fetchNotifications]);

  // Monitor notifications array for newly-fetched unread alerts
  useEffect(() => {
    if (!userProfile || !initialLoadDone.current) return;

    const unread = notifications.filter(n => !n.read);
    
    unread.forEach(notif => {
      if (!notifiedIdsRef.current.has(notif.id)) {
        // Mark as alerted
        notifiedIdsRef.current.add(notif.id);

        // Check if user has enabled notifications
        if (userProfile.notificationsEnabled) {
          // 1. Try Native Browser Push Notification
          if ("Notification" in window && window.Notification.permission === "granted") {
            try {
              new window.Notification(notif.title, {
                body: notif.body,
                tag: notif.id,
                icon: "/favicon.ico"
              });
            } catch (e) {
              console.warn("Native Notification failed (usually due to iframe sandbox):", e);
            }
          }

          // 2. Beautiful In-App Slide Toast Alert (always triggered for iframe compatibility)
          triggerInAppToast(notif.title, notif.body, notif.reportId, navigate);
          
          // Play a sweet custom notification sound
          try {
            const context = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = context.createOscillator();
            const gain = context.createGain();
            osc.connect(gain);
            gain.connect(context.destination);
            
            // Nice double chime
            osc.type = "sine";
            osc.frequency.setValueAtTime(587.33, context.currentTime); // D5
            gain.gain.setValueAtTime(0.08, context.currentTime);
            osc.start();
            
            // Second note
            osc.frequency.setValueAtTime(880, context.currentTime + 0.12); // A5
            gain.gain.setValueAtTime(0.08, context.currentTime + 0.12);
            
            gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.5);
            osc.stop(context.currentTime + 0.5);
          } catch (e) {}
        }
      }
    });
  }, [notifications, userProfile, navigate]);

  // Establish real-time SSE listener for dispute milestones
  useEffect(() => {
    if (!userProfile) return;

    console.log("[NotificationManager] Connecting to real-time dispute event SSE stream...");
    
    // Using EventSource to establish a persistent real-time streaming channel
    const eventSource = new EventSource("/api/stream/dispute-events");

    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        
        if (payload.type === "connected") {
          console.log("[Real-Time SSE] Handshake confirmed:", payload.message);
          return;
        }

        if (payload.isOptimizedPayload) {
          console.log("[Real-Time SSE] Received batched, optimized dispute milestone event:", payload);
          
          // Trigger the beautiful optimized batched toast
          triggerOptimizedBatchedToast(payload, navigate);

          // Play a single high-quality premium chime to represent optimized real-time delivery
          try {
            const context = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = context.createOscillator();
            const gain = context.createGain();
            osc.connect(gain);
            gain.connect(context.destination);
            
            // Premium double electronic chime
            osc.type = "triangle";
            osc.frequency.setValueAtTime(659.25, context.currentTime); // E5
            gain.gain.setValueAtTime(0.06, context.currentTime);
            osc.start();
            
            osc.frequency.setValueAtTime(987.77, context.currentTime + 0.1); // B5
            gain.gain.setValueAtTime(0.06, context.currentTime + 0.1);
            
            gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.45);
            osc.stop(context.currentTime + 0.45);
          } catch (e) {}

          // Refresh notification list to sync the store
          fetchNotifications();
        }
      } catch (err) {
        console.error("[Real-Time SSE] Failed to parse SSE data stream:", err);
      }
    };

    eventSource.onerror = (err) => {
      console.warn("[Real-Time SSE] Stream connection warning (standard fallback active):", err);
    };

    return () => {
      console.log("[NotificationManager] Cleaning up SSE event stream connection.");
      eventSource.close();
    };
  }, [userProfile, navigate, fetchNotifications]);

  return null; // Silent background poller component
}
