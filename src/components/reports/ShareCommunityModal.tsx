import React, { useState, useEffect, useRef } from "react";
import { Report } from "../../types";
import { CATEGORY_DETAILS } from "./ReportCard";
import { X, Download, Share2, ShieldAlert, Sparkles, Check, Copy } from "lucide-react";
import QRCode from "qrcode";
import toast from "react-hot-toast";

interface ShareCommunityModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: Report;
}

export default function ShareCommunityModal({ isOpen, onClose, report }: ShareCommunityModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [generating, setGenerating] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const cat = CATEGORY_DETAILS[report.category] || CATEGORY_DETAILS.other;
  const wardString = report.location.ward ? `Ward ${report.location.ward}` : "Local Ward";
  const deepLink = `${window.location.origin}/report/${report.id}`;

  // Generate QR Code on mount/report change
  useEffect(() => {
    if (!isOpen) return;

    QRCode.toDataURL(deepLink, {
      margin: 1,
      width: 150,
      color: {
        dark: "#0f172a", // Slate-900
        light: "#ffffff"
      }
    })
      .then((url) => {
        setQrCodeUrl(url);
      })
      .catch((err) => {
        console.error("Failed to generate QR code", err);
      });
  }, [isOpen, report.id, deepLink]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(deepLink);
    setCopied(true);
    toast.success("Link copied to clipboard! 📋");
    setTimeout(() => setCopied(false), 2000);
  };

  const drawAndDownloadGraphic = async () => {
    if (generating) return;
    setGenerating(true);

    try {
      const canvas = canvasRef.current;
      if (!canvas) {
        toast.error("Canvas element not ready");
        return;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        toast.error("Failed to get 2D context");
        return;
      }

      // 800x500 high resolution canvas
      canvas.width = 800;
      canvas.height = 500;

      // 1. Draw High-Contrast Dark Slate Background
      ctx.fillStyle = "#0f172a"; // Slate 900
      ctx.fillRect(0, 0, 800, 500);

      // 2. Draw Yellow/Black Safety Chevron Border on top & bottom edge
      const stripeWidth = 20;
      ctx.fillStyle = "#f59e0b"; // Amber-500
      ctx.fillRect(0, 0, 800, 12);
      ctx.fillRect(0, 488, 800, 12);

      ctx.fillStyle = "#000000";
      for (let x = -stripeWidth; x < 800; x += stripeWidth * 2) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + stripeWidth, 0);
        ctx.lineTo(x + stripeWidth + 10, 12);
        ctx.lineTo(x + 10, 12);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x, 488);
        ctx.lineTo(x + stripeWidth, 488);
        ctx.lineTo(x + stripeWidth + 10, 500);
        ctx.lineTo(x + 10, 500);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Draw CRITICAL SAFETY HAZARD Banner
      ctx.fillStyle = "#ef4444"; // Red 500
      ctx.beginPath();
      ctx.roundRect?.(30, 30, 740, 50, 10);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "black 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("⚠️  CRITICAL SAFETY HAZARD ALERT", 400, 62);

      // 4. Draw Inner Card container for text
      ctx.fillStyle = "#1e293b"; // Slate 800
      ctx.strokeStyle = "#334155"; // Slate 700
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect?.(30, 95, 480, 370, 16);
      ctx.fill();
      ctx.stroke();

      // 5. Draw Hazard Category Badge
      ctx.fillStyle = "#ef4444"; // Red bg with white text for category
      ctx.beginPath();
      ctx.roundRect?.(50, 115, 180, 32, 8);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${cat.emoji} ${cat.label.toUpperCase()}`, 140, 135);

      // 6. Draw Title & Description
      ctx.textAlign = "left";
      ctx.fillStyle = "#f8fafc"; // White/Slate 50
      ctx.font = "bold 22px sans-serif";

      const titleWords = report.title.split(" ");
      let titleLine = "";
      let titleY = 185;
      const maxTitleWidth = 440;
      const lineHeight = 28;

      for (let n = 0; n < titleWords.length; n++) {
        const testLine = titleLine + titleWords[n] + " ";
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxTitleWidth && n > 0) {
          ctx.fillText(titleLine, 50, titleY);
          titleLine = titleWords[n] + " ";
          titleY += lineHeight;
        } else {
          titleLine = testLine;
        }
      }
      ctx.fillText(titleLine, 50, titleY);

      // Draw Description
      ctx.fillStyle = "#cbd5e1"; // Slate 300
      ctx.font = "medium 13px sans-serif";
      
      const descWords = (report.description || "").split(" ");
      let descLine = "";
      let descY = titleY + 25;
      const maxDescWidth = 440;
      const descLineHeight = 18;
      let descLinesCount = 0;

      for (let n = 0; n < descWords.length; n++) {
        const testLine = descLine + descWords[n] + " ";
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxDescWidth && n > 0) {
          if (descLinesCount < 4) {
            ctx.fillText(descLine, 50, descY);
            descLine = descWords[n] + " ";
            descY += descLineHeight;
            descLinesCount++;
          } else {
            ctx.fillText(descLine + "...", 50, descY);
            descLine = "";
            break;
          }
        } else {
          descLine = testLine;
        }
      }
      if (descLine && descLinesCount < 5) {
        ctx.fillText(descLine, 50, descY);
      }

      // 7. Draw Location Info & Ward
      ctx.fillStyle = "#475569"; // Slate 600 line divider
      ctx.fillRect(50, 385, 440, 1);

      ctx.fillStyle = "#38bdf8"; // Sky 400
      ctx.font = "bold 13px sans-serif";
      ctx.fillText("📍 LOCATION & WARD", 50, 410);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(`${wardString.toUpperCase()}`, 50, 430);

      ctx.fillStyle = "#94a3b8"; // Slate 400
      ctx.font = "medium 11px sans-serif";
      
      const addressWords = report.location.address.split(" ");
      let addrLine = "";
      let addrY = 448;
      for (let n = 0; n < addressWords.length; n++) {
        const testLine = addrLine + addressWords[n] + " ";
        const metrics = ctx.measureText(testLine);
        if (metrics.width > 440 && n > 0) {
          ctx.fillText(addrLine, 50, addrY);
          addrLine = addressWords[n] + " ";
          addrY += 15;
          break; // only 1 line for address to avoid clutter
        } else {
          addrLine = testLine;
        }
      }
      ctx.fillText(addrLine, 50, addrY);


      // 8. Draw Right Side QR Container
      ctx.fillStyle = "#1e293b"; // Slate 800
      ctx.strokeStyle = "#ef4444"; // Red border to attract attention
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect?.(530, 95, 240, 370, 16);
      ctx.fill();
      ctx.stroke();

      // Help Resolve badge
      ctx.fillStyle = "rgba(239, 68, 68, 0.1)";
      ctx.beginPath();
      ctx.roundRect?.(550, 115, 200, 28, 6);
      ctx.fill();

      ctx.fillStyle = "#ef4444";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SCAN TO UPVOTE & SUPPORT", 650, 132);

      // Render the actual QR Code onto the canvas
      if (qrCodeUrl) {
        const qrImage = new Image();
        qrImage.src = qrCodeUrl;
        await new Promise<void>((res) => {
          qrImage.onload = () => {
            // Draw QR code with nice white margin
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.roundRect?.(565, 165, 170, 170, 12);
            ctx.fill();

            ctx.drawImage(qrImage, 575, 175, 150, 150);
            res();
          };
          qrImage.onerror = () => res();
        });
      }

      // Draw QR Instruction
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("1. Open Camera / Scanner", 650, 365);
      ctx.fillText("2. Scan code to view details", 650, 385);
      ctx.fillText("3. Upvote to speed up SLA!", 650, 405);

      // Support counters bottom
      ctx.fillStyle = "#f59e0b"; // Amber 500
      ctx.font = "bold 13px sans-serif";
      ctx.fillText(`👍 ${report.upvotes} Neighbors Alerts Already`, 650, 442);

      // 9. Trigger download
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = `fixmystreet-hazard-alert-${report.id}.png`;
      link.href = dataUrl;
      link.click();

      toast.success("Community Safety Graphic downloaded successfully! 🚀");
      onClose();
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate download graphic");
    } finally {
      setGenerating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50 transition-all animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="bg-slate-900 border border-slate-800 text-white rounded-3xl w-full max-w-xl overflow-hidden shadow-2xl animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-500">
              <ShieldAlert size={16} className="stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider leading-none">
                Share to Community
              </h3>
              <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                Download a high-contrast flyer for your neighborhood
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
          >
            <X size={16} className="stroke-[2.5]" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-5">
          {/* Virtual Poster Card Preview */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4.5 relative overflow-hidden flex flex-col justify-between aspect-[1.6/1] w-full text-white">
            {/* Checker stripes corner accent */}
            <div className="absolute top-0 inset-x-0 h-1.5 bg-amber-500 bg-[linear-gradient(45deg,#000_25%,transparent_25%,transparent_50%,#000_50%,#000_75%,transparent_75%,transparent)] bg-[size:10px_10px]" />
            
            <div className="flex justify-between items-start gap-2 pt-1.5 z-10">
              <span className="text-[10px] font-black text-red-500 tracking-wider uppercase flex items-center gap-1">
                ⚠️ CRITICAL SAFETY HAZARD ALERT
              </span>
              <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-red-500 text-white border border-red-600">
                {cat.emoji} {cat.label}
              </span>
            </div>

            <div className="my-4 z-10 space-y-1">
              <h5 className="text-xs font-black tracking-tight leading-snug line-clamp-2">
                {report.title}
              </h5>
              <p className="text-[9px] text-slate-300 font-medium line-clamp-1">
                📍 {report.location.address}
              </p>
              <p className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider">
                🏢 Ward: {wardString}
              </p>
            </div>

            <div className="flex justify-between items-center border-t border-slate-800 pt-2.5 z-10">
              <span className="text-[9px] text-amber-500 font-black">
                👍 {report.upvotes} Citizens Alerted
              </span>
              <span className="text-[8px] text-slate-500 font-black uppercase tracking-widest">
                FIX MY STREET INDIA
              </span>
            </div>
          </div>

          {/* Canvas is Hidden but exists to perform drawing on save */}
          <canvas ref={canvasRef} className="hidden" />

          {/* Action Row */}
          <div className="grid grid-cols-2 gap-3.5 pt-1">
            <button
              onClick={handleCopyLink}
              className="py-3 bg-slate-800 hover:bg-slate-750 text-white rounded-2xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 border border-slate-700/50 cursor-pointer"
            >
              {copied ? (
                <Check size={12} className="text-emerald-500 stroke-[2.5]" />
              ) : (
                <Copy size={12} className="stroke-[2.5]" />
              )}
              <span>{copied ? "Copied!" : "Copy Report Link"}</span>
            </button>

            <button
              onClick={drawAndDownloadGraphic}
              disabled={generating}
              className="py-3 bg-red-600 hover:bg-red-700 text-white rounded-2xl flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 cursor-pointer"
            >
              <Download size={12} className="stroke-[2.5]" />
              <span>{generating ? "Generating..." : "Download Flyer"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
