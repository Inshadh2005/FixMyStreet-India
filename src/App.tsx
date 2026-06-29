import { useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useAuthStore } from "./store/authStore";
import { useOfflineStore } from "./store/offlineStore";
import { useLocationStore } from "./store/locationStore";
import { WifiOff, RefreshCw } from "lucide-react";

// Pages
import Login from "./pages/Login";
import Home from "./pages/Home";
import NewReport from "./pages/NewReport";
import ReportDetails from "./pages/ReportDetails";
import Explore from "./pages/Explore";
import Profile from "./pages/Profile";
import Dashboard from "./pages/Dashboard";
import Stats from "./pages/Stats";
import Rewards from "./pages/Rewards";

// Components
import BottomNav from "./components/common/BottomNav";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import InstallPrompt from "./components/common/InstallPrompt";
import Spinner from "./components/common/Spinner";
import NotificationManager from "./components/common/NotificationManager";
import CivicAssistant from "./components/common/CivicAssistant";
import CivicNotificationTray from "./components/common/CivicNotificationTray";
import LocationBar from "./components/common/LocationBar";

export default function App() {
  const { user, loading, initialize } = useAuthStore();
  const { isOnline, pendingReports, syncing, initialize: initializeOffline } = useOfflineStore();
  const { initializeLocation } = useLocationStore();

  useEffect(() => {
    initialize();
    initializeOffline();
    initializeLocation();
  }, [initialize, initializeOffline, initializeLocation]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-16">
      {/* Dynamic Connection/Sync Status Bar */}
      {!isOnline && (
        <div className="bg-amber-500 text-amber-950 px-4 py-2.5 text-xs font-black tracking-wide flex items-center justify-center gap-2 sticky top-0 z-[1000] border-b border-amber-600/30 shadow-md animate-fade-in" id="offline-mode-banner">
          <WifiOff size={14} className="stroke-[2.5] text-amber-950 animate-pulse" />
          <span>Offline Mode Active — Your civic updates are queued safely</span>
        </div>
      )}

      {isOnline && pendingReports.length > 0 && (
        <div className="bg-indigo-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 sticky top-0 z-[1000] shadow-md animate-pulse">
          <RefreshCw size={14} className="animate-spin" />
          <span>Syncing {pendingReports.length} locally saved complaint(s) to civic server...</span>
        </div>
      )}

      {/* Conditionally render dynamic location bar for active sessions */}
      {user && <LocationBar />}

      <Routes>
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Home />
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route
          path="/new-report"
          element={
            <ProtectedRoute>
              <NewReport />
            </ProtectedRoute>
          }
        />
        <Route
          path="/report/:id"
          element={
            <ProtectedRoute>
              <ReportDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="/explore"
          element={
            <ProtectedRoute>
              <Explore />
            </ProtectedRoute>
          }
        />
        <Route
          path="/analytics"
          element={
            <ProtectedRoute>
              <Stats />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute requiredRole="authority">
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rewards"
          element={
            <ProtectedRoute>
              <Rewards />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Persistent global layout helpers */}
      {user && <BottomNav />}
      {user && <InstallPrompt />}
      {user && <NotificationManager />}
      {user && <CivicAssistant />}
      {user && <CivicNotificationTray />}
    </div>
  );
}
