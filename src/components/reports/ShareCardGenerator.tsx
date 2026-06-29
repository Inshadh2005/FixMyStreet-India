import React, { useState, useRef, useEffect } from "react";
import { Report } from "../../types";
import { CATEGORY_DETAILS } from "./ReportCard";
import { Download, Share2, Palette, Sparkles, Check, Copy, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";

interface ShareCardGeneratorProps {
  report: Report;
  deepLink: string;
}

type CardTheme = "modern_dark" | "clean_light" | "emergency_alert" | "eco_green";

export default function ShareCardGenerator({ report, deepLink }: ShareCardGeneratorProps) {
  const [selectedTheme, setSelectedTheme] = useState<CardTheme>("modern_dark");
  const [exporting, setExporting] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const cat = CATEGORY_DETAILS[report.category] || CATEGORY_DETAILS.other;
  const wardName = report.location.ward ? `Ward ${report.location.ward}` : "Civic Jurisdiction";
  const formattedDate = new Date(report.createdAt).toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  // Theme definition containing gradients, text colors and styles for drawing
  const themes = {
    modern_dark: {
      bgGradient: ["#0f172a", "#1e293b"], // Slate-900 to Slate-800
      textColor: "#f8fafc",
      secondaryText: "#94a3b8",
      accentColor: "#6366f1", // Indigo-500
      cardBg: "rgba(30, 41, 59, 0.7)",
      borderColor: "rgba(255, 255, 255, 0.1)",
      name: "Modern Slate"
    },
    clean_light: {
      bgGradient: ["#f8fafc", "#e2e8f0"], // Slate-50 to Slate-200
      textColor: "#0f172a",
      secondaryText: "#475569",
      accentColor: "#4f46e5", // Indigo-600
      cardBg: "rgba(255, 255, 255, 0.8)",
      borderColor: "rgba(15, 23, 42, 0.08)",
      name: "Clean Light"
    },
    emergency_alert: {
      bgGradient: ["#7f1d1d", "#450a0a"], // Red-900 to Red-950
      textColor: "#fef2f2",
      secondaryText: "#fca5a5",
      accentColor: "#ef4444", // Red-500
      cardBg: "rgba(127, 29, 29, 0.6)",
      borderColor: "rgba(239, 68, 68, 0.3)",
      name: "Emergency Alert"
    },
    eco_green: {
      bgGradient: ["#064e3b", "#022c22"], // Emerald-900 to Emerald-950
      textColor: "#ecfdf5",
      secondaryText: "#a7f3d0",
      accentColor: "#10b981", // Emerald-500
      cardBg: "rgba(6, 78, 59, 0.6)",
      borderColor: "rgba(16, 185, 129, 0.2)",
      name: "Eco Guardian"
    }
  };

  const currentTheme = themes[selectedTheme];

  // Helper function to draw the card onto the canvas
  const drawCard = (): Promise<string | null> => {
    return new Promise((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        resolve(null);
        return;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }

      const width = 800;
      const height = 500;
      canvas.width = width;
      canvas.height = height;

      // Draw background gradient
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, currentTheme.bgGradient[0]);
      gradient.addColorStop(1, currentTheme.bgGradient[1]);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      // Draw elegant decorative grid or background circles
      ctx.strokeStyle = currentTheme.borderColor;
      ctx.lineWidth = 1;
      for (let i = 0; i < width; i += 40) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 100, height);
        ctx.stroke();
      }

      // Draw Outer Rounded Border Box
      ctx.strokeStyle = currentTheme.borderColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(15, 15, width - 30, height - 30);

      // Draw Brand Text Header
      ctx.fillStyle = currentTheme.textColor;
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("📢 FIX MY STREET • COMMUNITY REPORT", 40, 50);

      // Draw Category Indicator Tag top-right
      ctx.fillStyle = currentTheme.cardBg;
      ctx.strokeStyle = currentTheme.borderColor;
      ctx.lineWidth = 1.5;
      
      const tagWidth = 160;
      const tagHeight = 32;
      const tagX = width - tagWidth - 40;
      const tagY = 32;
      
      ctx.beginPath();
      ctx.roundRect?.(tagX, tagY, tagWidth, tagHeight, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = currentTheme.textColor;
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${cat.emoji} ${cat.label.toUpperCase()}`, tagX + tagWidth / 2, tagY + 20);
      ctx.textAlign = "left"; // Reset alignment

      // Main image card container (left side)
      const imgX = 40;
      const imgY = 80;
      const imgW = 320;
      const imgH = 320;

      // Drawing placeholder or report image with crossOrigin logic
      const drawMainContent = (imgLoaded: boolean, imgObj?: HTMLImageElement) => {
        // Draw the image/placeholder rounded frame background
        ctx.fillStyle = currentTheme.cardBg;
        ctx.strokeStyle = currentTheme.borderColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect?.(imgX, imgY, imgW, imgH, 20);
        ctx.fill();
        ctx.stroke();

        if (imgLoaded && imgObj) {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect?.(imgX, imgY, imgW, imgH, 20);
          ctx.clip();
          ctx.drawImage(imgObj, imgX, imgY, imgW, imgH);
          ctx.restore();
        } else {
          // Draw high quality graphic placeholder
          ctx.font = "72px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(cat.emoji, imgX + imgW / 2, imgY + imgH / 2 - 10);

          ctx.fillStyle = currentTheme.secondaryText;
          ctx.font = "bold 13px sans-serif";
          ctx.fillText("INFRASTRUCTURE HAZARD", imgX + imgW / 2, imgY + imgH / 2 + 40);
          ctx.textAlign = "left"; // Reset alignment
        }

        // Draw Right Side - Metadata Info Block
        const infoX = 390;
        
        // Severity Tag Badge
        const isHigh = report.severity === "high";
        const isMedium = report.severity === "medium";
        
        ctx.fillStyle = isHigh ? "rgba(239, 68, 68, 0.2)" : isMedium ? "rgba(245, 158, 11, 0.2)" : "rgba(99, 102, 241, 0.2)";
        ctx.strokeStyle = isHigh ? "rgba(239, 68, 68, 0.4)" : isMedium ? "rgba(245, 158, 11, 0.4)" : "rgba(99, 102, 241, 0.4)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect?.(infoX, 90, 110, 24, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isHigh ? "#f87171" : isMedium ? "#fbbf24" : "#818cf8";
        ctx.font = "bold 9px sans-serif";
        ctx.fillText(`⚠️ ${report.severity.toUpperCase()} URGENCY`, infoX + 10, 105);

        // Status Badge
        ctx.fillStyle = "rgba(16, 185, 129, 0.15)";
        ctx.strokeStyle = "rgba(16, 185, 129, 0.3)";
        ctx.beginPath();
        ctx.roundRect?.(infoX + 125, 90, 105, 24, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#34d399";
        ctx.font = "bold 9px sans-serif";
        ctx.fillText(`STATUS: ${report.status.toUpperCase()}`, infoX + 135, 105);

        // Title text wrapping
        ctx.fillStyle = currentTheme.textColor;
        ctx.font = "bold 24px sans-serif";
        
        const titleText = report.title;
        const maxTitleWidth = 370;
        const words = titleText.split(" ");
        let line = "";
        let y = 150;
        const lineHeight = 30;

        for (let n = 0; n < words.length; n++) {
          const testLine = line + words[n] + " ";
          const metrics = ctx.measureText(testLine);
          if (metrics.width > maxTitleWidth && n > 0) {
            ctx.fillText(line, infoX, y);
            line = words[n] + " ";
            y += lineHeight;
          } else {
            line = testLine;
          }
        }
        ctx.fillText(line, infoX, y);

        // Details container
        const detailBoxY = y + 20;
        ctx.fillStyle = currentTheme.cardBg;
        ctx.strokeStyle = currentTheme.borderColor;
        ctx.beginPath();
        ctx.roundRect?.(infoX, detailBoxY, maxTitleWidth, 110, 14);
        ctx.fill();
        ctx.stroke();

        // Location Info inside Box
        ctx.fillStyle = currentTheme.textColor;
        ctx.font = "bold 11px sans-serif";
        ctx.fillText(`📍 LOCATION`, infoX + 15, detailBoxY + 25);

        ctx.fillStyle = currentTheme.secondaryText;
        ctx.font = "medium 11px sans-serif";
        
        // Wrap location address
        const address = report.location.address;
        let addrLine = "";
        let addrY = detailBoxY + 42;
        const addrWords = address.split(" ");
        for (let n = 0; n < addrWords.length; n++) {
          const testLine = addrLine + addrWords[n] + " ";
          const metrics = ctx.measureText(testLine);
          if (metrics.width > 330 && n > 0) {
            ctx.fillText(addrLine, infoX + 15, addrY);
            addrLine = addrWords[n] + " ";
            addrY += 16;
          } else {
            addrLine = testLine;
          }
        }
        ctx.fillText(addrLine, infoX + 15, addrY);

        // Date and Ward Bottom Info
        ctx.fillStyle = currentTheme.textColor;
        ctx.font = "bold 11px sans-serif";
        ctx.fillText(`🗓️ DATE: ${formattedDate}`, infoX + 15, detailBoxY + 95);
        ctx.fillText(`🏢 JURISDICTION: ${wardName}`, infoX + 180, detailBoxY + 95);

        // Bottom CTA & Support Stats
        ctx.fillStyle = currentTheme.textColor;
        ctx.font = "bold 13px sans-serif";
        ctx.fillText(`👍 ${report.upvotes} Citizens Supported`, infoX, 435);

        ctx.fillStyle = currentTheme.secondaryText;
        ctx.font = "bold 10px sans-serif";
        ctx.fillText("👉 SCAN / VISIT TO SUPPORT AND UPVOTE", infoX, 455);

        // Draw a neat aesthetic QR-Code placeholder / Frame
        ctx.fillStyle = currentTheme.cardBg;
        ctx.strokeStyle = currentTheme.accentColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect?.(width - 95, 410, 55, 55, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = currentTheme.accentColor;
        ctx.font = "bold 7px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("FIX MY", width - 67, 435);
        ctx.fillText("STREET", width - 67, 445);
        ctx.textAlign = "left";

        // Convert canvas to Data URL and resolve
        try {
          const dataUrl = canvas.toDataURL("image/png");
          resolve(dataUrl);
        } catch (e) {
          console.error("Canvas export security restriction:", e);
          resolve(null);
        }
      };

      // Load main issue photo if it exists
      if (report.images && report.images[0]?.url) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          drawMainContent(true, img);
        };
        img.onerror = () => {
          // If image download fails or CORS block triggers, fallback gracefully
          drawMainContent(false);
        };
        img.src = report.images[0].url;
      } else {
        drawMainContent(false);
      }
    });
  };

  const handleDownload = async () => {
    setExporting(true);
    try {
      const dataUrl = await drawCard();
      if (!dataUrl) {
        toast.error("Failed to generate preview card image");
        return;
      }

      // Download trigger
      const link = document.createElement("a");
      link.download = `fixmystreet-issue-${report.id}.png`;
      link.href = dataUrl;
      link.click();
      toast.success("Preview Card downloaded successfully! 📷");
    } catch (err) {
      console.error(err);
      toast.error("Failed to download image card");
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    drawCard();
  }, [selectedTheme, report]);

  const preformattedMessage = `🚨 URGENT CIVIC ISSUE: ${report.title} 🚨
📍 ${report.location.address}
⚡ Upvote & track here: ${deepLink}
#FixMyStreet #CivicAction`;

  return (
    <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-4" id="share-card-generator">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-2 bg-indigo-50 text-indigo-600 rounded-2xl border border-indigo-100/40">
            <Share2 size={15} className="stroke-[2.5]" />
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1">
              <span>Card Generator</span>
              <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 text-[8px] font-black rounded uppercase tracking-wider scale-95">AI-Ready</span>
            </h4>
            <p className="text-[10px] text-slate-500 font-semibold">
              Generate a high-impact social preview card
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Palette size={12} className="text-slate-400" />
          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Style</span>
        </div>
      </div>

      {/* Hidden canvas used exclusively for export drawing */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Theme Picker buttons */}
      <div className="grid grid-cols-4 gap-1.5" id="theme-selectors">
        {(Object.keys(themes) as CardTheme[]).map((themeKey) => {
          const themeInfo = themes[themeKey];
          const isSelected = selectedTheme === themeKey;
          return (
            <button
              key={themeKey}
              onClick={() => setSelectedTheme(themeKey)}
              className={`p-2 rounded-xl text-[9px] font-extrabold uppercase tracking-wider border transition-all cursor-pointer flex flex-col items-center gap-1 ${
                isSelected
                  ? "bg-indigo-50 border-indigo-500 text-indigo-800 shadow-sm shadow-indigo-100"
                  : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-500"
              }`}
              title={themeInfo.name}
            >
              <div 
                className="w-4 h-4 rounded-full border border-white/40 shadow-inner"
                style={{ background: `linear-gradient(135deg, ${themeInfo.bgGradient[0]}, ${themeInfo.bgGradient[1]})` }}
              />
              <span className="text-[8px] truncate max-w-full font-black">{themeInfo.name.split(" ")[1] || themeInfo.name}</span>
            </button>
          );
        })}
      </div>

      {/* Visual live card representation for user feedback */}
      <div 
        className="rounded-2xl p-4.5 border text-white relative overflow-hidden transition-all duration-300 shadow-sm flex flex-col justify-between aspect-[1.6/1] w-full"
        style={{
          background: `linear-gradient(135deg, ${currentTheme.bgGradient[0]}, ${currentTheme.bgGradient[1]})`
        }}
        id="live-preview-share-card"
      >
        {/* Aesthetic Grid overlay */}
        <div className="absolute inset-0 opacity-[0.03] bg-[linear-gradient(to_right,#808080_1px,transparent_1px),linear-gradient(to_bottom,#808080_1px,transparent_1px)] bg-[size:16px_16px] pointer-events-none" />

        <div className="flex justify-between items-start gap-2 z-10">
          <span className="text-[9px] font-black uppercase tracking-wider opacity-90 flex items-center gap-1">
            <span>📢 FIX MY STREET</span>
          </span>
          <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-white/10 border border-white/15">
            {cat.emoji} {cat.label}
          </span>
        </div>

        <div className="space-y-1.5 my-3 z-10">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`px-2 py-0.5 rounded text-[7px] font-black uppercase tracking-wider ${
              report.severity === "high" ? "bg-red-500/20 text-red-300 border border-red-500/30" : report.severity === "medium" ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" : "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
            }`}>
              {report.severity}
            </span>
            <span className="text-[7.5px] font-black uppercase tracking-wider opacity-75">
              • Status: {report.status.replace("_", " ")}
            </span>
          </div>
          <h5 className="text-xs font-black tracking-tight leading-snug line-clamp-2">
            {report.title}
          </h5>
          <p className="text-[8px] opacity-75 font-semibold flex items-center gap-1 truncate">
            <span>📍 {report.location.address}</span>
          </p>
        </div>

        <div className="flex justify-between items-center border-t border-white/10 pt-2 z-10">
          <span className="text-[8.5px] font-black opacity-90">
            👍 {report.upvotes} citizens supported
          </span>
          <span className="text-[7.5px] opacity-60 font-black uppercase tracking-widest">
            FixMyStreetIndia
          </span>
        </div>
      </div>

      {/* Sharing and Export Action Buttons */}
      <div className="flex gap-2">
        <button
          onClick={handleDownload}
          disabled={exporting}
          className="flex-1 py-3 bg-slate-900 hover:bg-slate-950 text-white rounded-2xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-wider shadow-md transition-all active:scale-95 disabled:opacity-75 cursor-pointer border border-transparent"
          id="btn-download-share-card"
        >
          {exporting ? (
            <RefreshCw size={11} className="animate-spin stroke-[2.5]" />
          ) : (
            <Download size={11} className="stroke-[2.5]" />
          )}
          <span>{exporting ? "Generating..." : "Save Card Image"}</span>
        </button>

        <a
          href={`https://api.whatsapp.com/send?text=${encodeURIComponent(preformattedMessage)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="py-3 px-4 bg-[#25D366]/10 hover:bg-[#25D366]/20 border border-[#25D366]/20 text-[#128C7E] rounded-2xl flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 text-center cursor-pointer"
          id="share-generator-whatsapp"
          title="Share direct WhatsApp template"
        >
          <span>💬</span>
          <span>WhatsApp</span>
        </a>

        <a
          href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(preformattedMessage)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="py-3 px-4 bg-sky-50 hover:bg-sky-100 border border-sky-100 text-sky-700 rounded-2xl flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 text-center cursor-pointer"
          id="share-generator-twitter"
          title="Share direct Twitter/X template"
        >
          <span>🐦</span>
          <span>Twitter</span>
        </a>
      </div>
    </div>
  );
}
