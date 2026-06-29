import { useState, useEffect } from "react";
import { Download, X } from "lucide-react";

export default function InstallPrompt() {
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    // Check if user has already dismissed or installed the prompt
    const dismissed = localStorage.getItem("install-dismissed");
    if (!dismissed) {
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 5000); // Show after 5 seconds of engagement
      return () => clearTimeout(timer);
    }
  }, []);

  const handleInstall = () => {
    alert("FixMyStreet India is web-ready! To install, tap your browser's share or menu button and select 'Add to Home Screen' 📱");
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    localStorage.setItem("install-dismissed", "true");
    setShowPrompt(false);
  };

  if (!showPrompt) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 bg-slate-900 text-white rounded-2xl p-4 shadow-xl flex items-center gap-3 z-[999] animate-slide-up border border-slate-800">
      <div className="bg-orange-500 p-2.5 rounded-xl flex-shrink-0 text-white shadow-md shadow-orange-500/20">
        <Download size={20} />
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-semibold tracking-tight text-white font-display">Install FixMyStreet</h4>
        <p className="text-xs text-slate-400 truncate">Access instantly right from your home screen</p>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <button
          onClick={handleInstall}
          className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold shadow-md shadow-orange-500/10 active:scale-95 transition-all"
        >
          Install
        </button>
        <button
          onClick={handleDismiss}
          className="p-1 text-slate-400 hover:text-white rounded-lg active:bg-slate-800"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
