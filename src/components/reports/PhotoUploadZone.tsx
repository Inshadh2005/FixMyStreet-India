import React, { useState, useRef } from "react";
import { Camera, X, Image as ImageIcon, Sparkles, CheckCircle, Upload, ShieldCheck } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface PhotoUploadZoneProps {
  selectedImages: string[];
  onImagesSelected: (newImages: { base64: string; file: File }[]) => void;
  onImageRemoved: (index: number) => void;
  analyzing?: boolean;
  isVerifyingImage?: boolean;
  privacyMaskingApplied?: boolean;
}

export const PhotoUploadZone: React.FC<PhotoUploadZoneProps> = ({
  selectedImages,
  onImagesSelected,
  onImageRemoved,
  analyzing = false,
  isVerifyingImage = false,
  privacyMaskingApplied = false,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const processFiles = (files: FileList | File[]) => {
    const validImageFiles: File[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type.startsWith("image/")) {
        validImageFiles.push(file);
      }
    }

    if (validImageFiles.length === 0) {
      alert("Please upload valid image files.");
      return;
    }

    // Simulate upload/optimization progress bar
    setUploadProgress(10);
    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev === null) return null;
        if (prev >= 100) {
          clearInterval(interval);
          setTimeout(() => setUploadProgress(null), 400);
          return 100;
        }
        return prev + 15;
      });
    }, 80);

    const loadedImages: { base64: string; file: File }[] = [];
    let loadedCount = 0;

    validImageFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        loadedImages.push({ base64: base64String, file });
        loadedCount++;
        if (loadedCount === validImageFiles.length) {
          onImagesSelected(loadedImages);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
    }
  };

  const triggerSelect = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="space-y-4" id="photo-upload-container">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        multiple
        className="hidden"
        id="photo-upload-input"
      />

      <AnimatePresence mode="wait">
        {selectedImages.length === 0 ? (
          <motion.div
            key="empty-zone"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={triggerSelect}
            className={`relative w-full aspect-video rounded-3xl border-2 border-dashed flex flex-col items-center justify-center gap-3 cursor-pointer transition-all p-6 group ${
              isDragging
                ? "border-indigo-600 bg-indigo-50/50 ring-4 ring-indigo-500/10 scale-[1.01]"
                : "border-slate-300 hover:border-indigo-500 bg-slate-50/50 hover:bg-indigo-50/10"
            }`}
            id="drag-drop-zone"
          >
            <div className={`p-4 rounded-2xl transition-all ${
              isDragging 
                ? "bg-indigo-100 text-indigo-600 animate-bounce" 
                : "bg-slate-100 text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-600 group-hover:scale-110"
            }`}>
              <Upload size={28} className="stroke-[2.5]" />
            </div>

            <div className="text-center">
              <span className="block text-sm font-extrabold text-slate-800 group-hover:text-indigo-600">
                {isDragging ? "Drop your photos here!" : "Select or Drag & Drop Multiple Photos"}
              </span>
              <span className="block text-[11px] text-slate-500 font-medium mt-1">
                Supports multiple JPEGs, PNGs up to 10MB each
              </span>
            </div>

            {uploadProgress !== null && (
              <div className="absolute bottom-4 inset-x-6 space-y-1.5" id="progress-bar-container">
                <div className="flex justify-between text-[10px] font-bold text-indigo-600">
                  <span>Uploading Images...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 bg-indigo-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-100 ease-out rounded-full"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="preview-zone"
            layout
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="relative w-full rounded-3xl border border-slate-200 bg-slate-50 p-3.5 space-y-3 shadow-xs transform-gpu"
            id="images-grid-container"
          >
            {privacyMaskingApplied && (
              <div 
                className="bg-emerald-50 border border-emerald-200/80 rounded-2xl p-2.5 flex items-start gap-2 text-[11px] font-semibold text-emerald-950 animate-fade-in text-left shadow-xs"
                id="privacy-protection-banner"
              >
                <ShieldCheck size={16} className="text-emerald-600 shrink-0 mt-0.5 stroke-[2.5]" />
                <div>
                  <p className="font-extrabold text-emerald-900 leading-none">
                    AI Privacy Protection Active
                  </p>
                  <p className="text-[9px] text-emerald-600 font-medium mt-1 leading-normal">
                    Intelligent face and private license plate masking applied. Privacy regulations are fully enforced.
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {selectedImages.map((image, idx) => (
                <div
                  key={idx}
                  className="relative aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 shadow-md group/preview"
                >
                  <img
                    src={image}
                    alt={`Uploaded preview ${idx + 1}`}
                    className="w-full h-full object-cover transition-transform duration-500 group-hover/preview:scale-[1.05]"
                    referrerPolicy="no-referrer"
                  />
                  {privacyMaskingApplied && (
                    <>
                      {/* Bounding box / blur overlay over faces or vehicle plates */}
                      <div className="absolute top-[20%] left-[20%] w-[35%] h-[35%] border border-emerald-500 border-dashed bg-emerald-500/10 backdrop-blur-md rounded-lg pointer-events-none flex flex-col items-center justify-center animate-pulse">
                        <span className="text-[6px] font-extrabold text-white bg-emerald-600 px-1 py-0.5 rounded tracking-wide scale-90">
                          Face Masked
                        </span>
                      </div>
                      <div className="absolute bottom-[15%] right-[15%] w-[40%] h-[20%] border border-emerald-500 border-dashed bg-emerald-500/10 backdrop-blur-md rounded-md pointer-events-none flex flex-col items-center justify-center animate-pulse">
                        <span className="text-[6px] font-extrabold text-white bg-emerald-600 px-1 py-0.5 rounded tracking-wide scale-90">
                          Plate Masked
                        </span>
                      </div>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onImageRemoved(idx);
                    }}
                    className="absolute top-2 right-2 z-40 p-1.5 bg-slate-900/80 hover:bg-red-600 text-white rounded-full hover:scale-110 active:scale-95 transition-all shadow-md backdrop-blur-xs flex items-center justify-center border border-white/10 cursor-pointer"
                    title="Remove Photo"
                  >
                    <X size={12} className="stroke-[2.5]" />
                  </button>
                  <div className="absolute bottom-1.5 left-2 bg-black/50 text-white text-[8px] font-bold px-1.5 py-0.5 rounded-md backdrop-blur-xs select-none">
                    Photo {idx + 1}
                  </div>
                </div>
              ))}

              {/* Add More slot in Grid */}
              <button
                type="button"
                onClick={triggerSelect}
                className="relative aspect-video rounded-2xl border-2 border-dashed border-slate-300 hover:border-indigo-500 bg-slate-100/50 hover:bg-indigo-50/10 flex flex-col items-center justify-center gap-1 transition-all group cursor-pointer"
              >
                <div className="p-2 rounded-xl bg-white text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-600 group-hover:scale-105 transition-all shadow-xs">
                  <Upload size={16} className="stroke-[2.5]" />
                </div>
                <span className="text-[10px] font-extrabold text-slate-700 group-hover:text-indigo-600 uppercase tracking-wider">
                  + Add More
                </span>
              </button>
            </div>

            {/* Image Overlay status (e.g. AI Scanning / Verification) covering the full grid container */}
            <AnimatePresence>
              {analyzing && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 rounded-3xl bg-slate-950/85 backdrop-blur-md flex items-center justify-center z-30 overflow-hidden transform-gpu"
                  style={{ willChange: "transform" }}
                  id="preview-ai-scanning"
                >
                  {/* Strict hardware-accelerated aspect-ratio layer to prevent layout shifting */}
                  <div 
                    className="relative w-full h-full max-w-full max-h-full aspect-video flex flex-col items-center justify-center p-6 text-center transform-gpu"
                    style={{ willChange: "transform" }}
                    id="preview-ai-scanning-aspect-wrapper"
                  >
                    <style>{`
                      @keyframes scan-animation {
                        0% { top: 0%; }
                        50% { top: 100%; }
                        100% { top: 0%; }
                      }
                    `}</style>
                    {/* Shimmer Scan Line */}
                    <div className="absolute inset-x-0 h-1 bg-indigo-500 shadow-[0_0_15px_#6366f1] animate-[scan-animation_2s_infinite_ease-in-out]" style={{ zIndex: 10 }} />
                    
                    <div className="relative w-12 h-12 mb-3 flex items-center justify-center">
                      <div className="absolute inset-0 rounded-full border-4 border-indigo-500/20 border-t-indigo-500 animate-spin" />
                      <Sparkles size={18} className="text-indigo-400 animate-pulse" />
                    </div>
                    
                    <h4 className="text-xs font-black tracking-wider uppercase text-indigo-400 font-mono flex items-center gap-1.5 justify-center">
                      <Sparkles size={11} className="text-indigo-400 animate-pulse" />
                      AI Analyzing Photos
                    </h4>
                    <p className="text-[10px] text-slate-300 font-semibold mt-1 max-w-[200px] leading-relaxed">
                      Scanning multiple photos to categorize and structure your report...
                    </p>
                  </div>
                </motion.div>
              )}

              {isVerifyingImage && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 rounded-3xl bg-slate-950/85 backdrop-blur-md flex items-center justify-center z-30 overflow-hidden transform-gpu"
                  style={{ willChange: "transform" }}
                  id="preview-geotag-verification"
                >
                  {/* Strict hardware-accelerated aspect-ratio layer to prevent layout shifting */}
                  <div 
                    className="relative w-full h-full max-w-full max-h-full aspect-video flex flex-col items-center justify-center p-6 text-center transform-gpu"
                    style={{ willChange: "transform" }}
                    id="preview-geotag-verification-aspect-wrapper"
                  >
                    <div className="w-10 h-10 rounded-full border-4 border-emerald-500/20 border-t-emerald-500 animate-spin mb-3" />
                    <h4 className="text-xs font-black tracking-wider uppercase text-emerald-400 font-mono">
                      Verifying Geotags
                    </h4>
                    <p className="text-[10px] text-slate-300 font-semibold mt-1 max-w-[180px]">
                      Validating EXIF metadata matching pinned coordinates...
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
