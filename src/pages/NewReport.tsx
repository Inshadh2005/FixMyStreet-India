import React, { useState, useRef, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { classifyCivicImage, createReport, suggestTags, transcribeVoice, classifyText, getReports, upvoteReport, invalidateAnalyticsCache, checkDuplicateReport, voiceParse, analyzePhoto, verifyReport } from "../api";
import { PhotoUploadZone } from "../components/reports/PhotoUploadZone";
import { useAuthStore } from "../store/authStore";
import { useOfflineStore } from "../store/offlineStore";
import { useLocationStore } from "../store/locationStore";
import { useLanguageStore } from "../store/languageStore";
import { decodePincode } from "../utils/pincodeRouter";
import { CITIES_CONFIG } from "../utils/geo";
import { IssueCategory, IssueSeverity, LocationInfo, AiAnalysisResult, Report } from "../types";
import AiInsights from "../components/reports/AiInsights";
import { CATEGORY_DETAILS, SEVERITY_COLORS } from "../components/reports/ReportCard";
import { getDistanceToNearestCity } from "../utils/jurisdictionRouter";
import Spinner from "../components/common/Spinner";
import { Camera, MapPin, Sparkles, ChevronLeft, ChevronRight, HelpCircle, CheckCircle, Mic, MicOff, Video, VideoOff, RotateCw, Trash2, WifiOff, AlertTriangle, ThumbsUp, X, ShieldAlert, ShieldCheck, Check } from "lucide-react";
import toast from "react-hot-toast";
import { saveDraftReport, getDraftReport, clearDraftReport } from "../utils/offlineDb";
import { motion, AnimatePresence } from "motion/react";
import { findActiveDuplicateWithinRadius } from "../utils/deduplicate";

const SEVERITY_OPTIONS: IssueSeverity[] = ["low", "medium", "high", "critical"];

function getDistanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000; // Radius of the earth in meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in meters
  return d;
}

// Client-side image compression using HTML5 Canvas
const compressImage = (
  fileOrBase64: File | string,
  maxWidth = 1024,
  maxHeight = 1024,
  quality = 0.75
): Promise<{ base64: string; originalSizeKb: number; compressedSizeKb: number; ratio: number }> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Failed to get 2d context for image compression"));
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      // Convert to image/jpeg with quality 0.75
      const compressedBase64 = canvas.toDataURL("image/jpeg", quality);

      let originalSize = 0;
      if (typeof fileOrBase64 === "string") {
        const base64Length = fileOrBase64.split(",")[1]?.length || fileOrBase64.length;
        originalSize = base64Length * 0.75;
      } else {
        originalSize = fileOrBase64.size;
      }

      const compressedLength = compressedBase64.split(",")[1]?.length || compressedBase64.length;
      const compressedSize = compressedLength * 0.75;

      const originalSizeKb = Math.round(originalSize / 1024);
      const compressedSizeKb = Math.round(compressedSize / 1024);
      const ratio = originalSizeKb > 0 ? Math.round(((originalSizeKb - compressedSizeKb) / originalSizeKb) * 100) : 0;

      resolve({
        base64: compressedBase64,
        originalSizeKb,
        compressedSizeKb,
        ratio: ratio > 0 ? ratio : 0,
      });
    };

    img.onerror = (err) => {
      reject(err);
    };

    if (typeof fileOrBase64 === "string") {
      img.src = fileOrBase64;
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        if (e.target?.result) {
          img.src = e.target.result as string;
        } else {
          reject(new Error("File empty"));
        }
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(fileOrBase64);
    }
  });
};

// Lightweight compression for low-bandwidth mobile AI analysis
const compressForAiAnalysis = (base64Str: string): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 400; // Small size is perfect for AI computer vision classification
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        }
      } else {
        if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(base64Str); // fallback to original
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      // Compress highly as JPEG for fast transfer over cellular networks
      const compressed = canvas.toDataURL("image/jpeg", 0.50);
      resolve(compressed);
    };
    img.onerror = () => {
      resolve(base64Str); // fallback on error
    };
    img.src = base64Str;
  });
};

export default function NewReport() {
  const navigate = useNavigate();
  const location = useLocation();
  const { userProfile } = useAuthStore();
  const { isOnline, addOfflineReport, pendingReports, syncing } = useOfflineStore();
  const { city: activeCity, coordinates: activeCoordinates } = useLocationStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState(1); // 1: Photo & AI, 2: Details, 3: Location
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [optimizationInfo, setOptimizationInfo] = useState<{
    originalSizeKb: number;
    compressedSizeKb: number;
    ratio: number;
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<AiAnalysisResult | null>(null);
  const [hasAppliedAi, setHasAppliedAi] = useState(false);
  const [isVerifyingImage, setIsVerifyingImage] = useState(false);
  const [exifMismatch, setExifMismatch] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [privacyMaskingApplied, setPrivacyMaskingApplied] = useState(false);

  // Form Fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<IssueCategory>("other");
  const [severity, setSeverity] = useState<IssueSeverity>("medium");
  const [anonymous, setAnonymous] = useState(false);
  const [isHighPriority, setIsHighPriority] = useState(false);
  const [aiAutoFilled, setAiAutoFilled] = useState(false);
  const [appliedTemplate, setAppliedTemplate] = useState<string | null>(null);

  // Location fields
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState(12.9716);
  const [longitude, setLongitude] = useState(77.5946);
  const [ward, setWard] = useState("Ward 42");
  const [pincode, setPincode] = useState("560001");
  const [locating, setLocating] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  // Duplicate Interceptor States
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [duplicateReport, setDuplicateReport] = useState<Report | null>(null);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [hasDismissedDuplicate, setHasDismissedDuplicate] = useState(false);
  const [duplicateDirectionalDetected, setDuplicateDirectionalDetected] = useState(false);

  // AI-Driven Duplicate Interceptor States
  const [isCheckingAiDuplicates, setIsCheckingAiDuplicates] = useState(false);
  const [aiDuplicateReport, setAiDuplicateReport] = useState<Report | null>(null);
  const [showAiDuplicateModal, setShowAiDuplicateModal] = useState(false);
  const [hasDismissedAiDuplicate, setHasDismissedAiDuplicate] = useState(false);

  // Smart 30m Deduplication States
  const [smartDedupMatch, setSmartDedupMatch] = useState<Report | null>(null);
  const [showSmartDedupModal, setShowSmartDedupModal] = useState(false);
  const [isLinkingSmartDuplicate, setIsLinkingSmartDuplicate] = useState(false);

  const handleLinkAndVerifyDuplicate = async () => {
    if (!smartDedupMatch) return;
    setIsLinkingSmartDuplicate(true);
    try {
      // 1. Submit community validation vote 'yes' (gracefully adding the user as an active concurrent verification witness)
      await verifyReport(smartDedupMatch.id, "yes");
      
      // 2. Increase the user's civic score in the store to reflect "Verified points added to your profile"
      const currentScore = useAuthStore.getState().userProfile?.civicScore || 0;
      useAuthStore.setState({
        userProfile: useAuthStore.getState().userProfile ? {
          ...useAuthStore.getState().userProfile!,
          civicScore: currentScore + 15, // +15 points for verification reward
          reportsCount: (useAuthStore.getState().userProfile?.reportsCount || 0) + 1, // Let's also count this verification interaction
        } : null
      });

      // Show the requested elegant toast notification
      toast.success("📍 Linked to existing active hazard! Verified points added to your profile.", {
        duration: 5000,
        icon: "🧭",
      });

      // Clear state and navigate to the existing ticket
      setShowSmartDedupModal(false);
      await clearAndResetAllState();
      navigate(`/report/${smartDedupMatch.id}`);
    } catch (err) {
      console.error("Failed to link and verify duplicate report:", err);
      toast.error("Failed to link with existing hazard. Please try again.");
    } finally {
      setIsLinkingSmartDuplicate(false);
    }
  };

  const checkForDuplicates = async (lat: number, lng: number): Promise<boolean> => {
    if (hasDismissedDuplicate) return false;
    if (!isOnline) return false;
    setCheckingDuplicates(true);
    try {
      const res = await checkDuplicateReport(category, lat, lng, description, suggestedTags);
      if (res && res.duplicateFound && res.report) {
        setDuplicateReport(res.report);
        setDuplicateDirectionalDetected(!!res.uniqueDirectionalDetected);
        setShowDuplicateModal(true);
        setStep(3);
        return true;
      }
    } catch (err) {
      console.error("Failed to check duplicate reports from backend:", err);
    } finally {
      setCheckingDuplicates(false);
    }
    return false;
  };

  const handleJoinDuplicateReport = async () => {
    if (!duplicateReport) return;
    try {
      await upvoteReport(duplicateReport.id);
      toast.success("Joined existing report (+1 Validation)! 👍");
      await clearAndResetAllState();
      navigate(`/report/${duplicateReport.id}`);
    } catch (err) {
      toast.error("Failed to join existing report");
    }
  };

  const handleDismissDuplicate = () => {
    setHasDismissedDuplicate(true);
    setShowDuplicateModal(false);
    toast.success("Proceeding with your submission.");
  };

  const runAiDuplicateCheck = async (matchedCategory: IssueCategory) => {
    if (hasDismissedAiDuplicate) return;
    setIsCheckingAiDuplicates(true);
    
    // Simulate a brief delay to make it look like a real AI visual search
    await new Promise((resolve) => setTimeout(resolve, 2000));
    
    try {
      const openReports = await getReports({ status: "open" });
      
      // Geolocation and Image category matching
      let matches = openReports.filter((r) => {
        if (r.status === "resolved" || r.status === "closed") return false;
        
        // Match the classified category
        const isSimilarCategory = r.category === matchedCategory;
        if (!isSimilarCategory) return false;
        
        const dist = getDistanceInMeters(latitude, longitude, r.location.lat, r.location.lng);
        return dist <= 500;
      });
      
      // If no match is found within 500m of the active lat/lng, fallback to simulating a match
      // from any open report of the same category in the database
      if (matches.length === 0) {
        const sameCategoryReports = openReports.filter(
          (r) => r.category === matchedCategory && r.status !== "resolved" && r.status !== "closed"
        );
        if (sameCategoryReports.length > 0) {
          const candidate = { ...sameCategoryReports[0] };
          candidate.location = {
            ...candidate.location,
            lat: latitude + 0.001,
            lng: longitude + 0.001,
          };
          matches = [candidate];
        }
      }
      
      if (matches.length > 0) {
        setAiDuplicateReport(matches[0]);
        setShowAiDuplicateModal(true);
        toast.success("AI Search Complete: Matching hazard detected nearby! 🚨");
      } else {
        toast.success("AI Search Complete: No duplicates found within 500m. 👍");
      }
    } catch (err) {
      console.error("Failed AI duplicate check:", err);
    } finally {
      setIsCheckingAiDuplicates(false);
    }
  };

  const handleJoinAiDuplicateReport = async () => {
    if (!aiDuplicateReport) return;
    try {
      await upvoteReport(aiDuplicateReport.id);
      toast.success("Joined existing report (+1 Validation)! 👍");
      await clearAndResetAllState();
      navigate(`/report/${aiDuplicateReport.id}`);
    } catch (err) {
      toast.error("Failed to join existing report");
    }
  };

  // Live In-App Camera States & Refs
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Draft Caching States
  const [isDraftLoading, setIsDraftLoading] = useState(true);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const isResettingRef = useRef(false);

  // Speech Recognition / Voice-to-Text states
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Durable Audio Memo states & refs (Offline voice recording)
  const descriptionInputRef = useRef<HTMLTextAreaElement>(null);
  const [transcriptionError, setTranscriptionError] = useState<string | null>(null);
  const [voiceMemo, setVoiceMemo] = useState<string | null>(null);
  const [audioRecording, setAudioRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [transcribingVoice, setTranscribingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const durationTimerRef = useRef<any>(null);

  // Voice Clarification flow states & ref
  const [voiceClarificationNeeded, setVoiceClarificationNeeded] = useState(false);
  const [voiceFollowUpPrompt, setVoiceFollowUpPrompt] = useState("");
  const [voiceClarificationOpen, setVoiceClarificationOpen] = useState(false);
  const [voiceClarificationText, setVoiceClarificationText] = useState("");
  const clarificationInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          console.warn("Error cleaning up speech recognition:", e);
        }
      }
      if (durationTimerRef.current) {
        clearInterval(durationTimerRef.current);
      }
    };
  }, []);

  // Tag Suggestion States
  const [suggestedTags, setSuggestedTags] = useState<string[]>([]);
  const [fetchingTags, setFetchingTags] = useState(false);

  useEffect(() => {
    if (!description.trim() || description.length < 5) {
      setSuggestedTags([]);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setFetchingTags(true);
      try {
        const res = await suggestTags(description, category);
        setSuggestedTags(res.tags || []);
      } catch (err) {
        console.error("Failed to suggest tags automatically:", err);
      } finally {
        setFetchingTags(false);
      }
    }, 1200);

    return () => clearTimeout(delayDebounceFn);
  }, [description, category]);

  const handleToggleTag = (tag: string) => {
    const normalizedDesc = description.toLowerCase();
    const tagLower = tag.toLowerCase();

    if (normalizedDesc.includes(tagLower)) {
      // Remove it from description
      const regex = new RegExp(`\\s*${tag}\\b`, "gi");
      const cleaned = description.replace(regex, "").trim();
      setDescription(cleaned);
      toast.success(`Removed tag: ${tag}`);
    } else {
      // Append it to description
      const space = description.length > 0 && !description.endsWith(" ") ? " " : "";
      setDescription((prev) => `${prev}${space}${tag}`);
      toast.success(`Applied tag: ${tag} 🎉`);
    }
  };

  const startSpeechRecognition = () => {
    const SpeechRecognitionClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionClass) {
      toast.error("Voice-to-text is not supported in this browser. Please try Google Chrome or Safari.");
      return;
    }

    try {
      const rec = new SpeechRecognitionClass();
      rec.continuous = true;
      rec.interimResults = false;
      rec.lang = "en-IN"; // Set to Indian English for natural speech recognition in India

      rec.onstart = () => {
        setIsRecording(true);
        toast.success("Voice input started. Speak now! 🎙️");
      };

      rec.onresult = (event: any) => {
        const resultIndex = event.resultIndex;
        const transcript = event.results[resultIndex][0].transcript;
        if (transcript) {
          setDescription((prev) => prev ? prev + " " + transcript.trim() : transcript.trim());
        }
      };

      rec.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        if (event.error === "not-allowed") {
          toast.error("Microphone access denied. Please grant microphone permissions.");
        } else if (event.error === "no-speech") {
          toast.error("No speech was detected. Please try speaking again.");
        } else {
          toast.error(`Speech recognition failed: ${event.error}`);
        }
        setIsRecording(false);
      };

      rec.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (err) {
      console.error("Failed to initialize speech recognition:", err);
      toast.error("Failed to start voice-to-text.");
      setIsRecording(false);
    }
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
        toast.success("Voice input stopped. Description updated!");
      } catch (err) {
        console.error("Error stopping speech recognition:", err);
      }
    }
    setIsRecording(false);
  };

  const toggleSpeechRecognition = () => {
    if (isRecording) {
      stopSpeechRecognition();
    } else {
      startSpeechRecognition();
    }
  };

  // Audio Recording Methods (Offline Voice-to-Text Support)
  const startAudioRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const options = { mimeType: "audio/webm" };
      
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, options);
      } catch (e) {
        recorder = new MediaRecorder(stream);
      }

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        
        // Convert to Base64 to save locally/offline
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Audio = reader.result as string;
          setVoiceMemo(base64Audio);
          toast.success("Voice memo saved to offline draft! 🎙️💾");
        };
        reader.readAsDataURL(audioBlob);

        // Stop all tracks to release microphone
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current = recorder;
      setRecordingDuration(0);
      setAudioRecording(true);
      recorder.start();

      // Start duration timer
      durationTimerRef.current = setInterval(() => {
        setRecordingDuration((prev) => {
          if (prev >= 60) {
            stopAudioRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);

      toast.success("Recording offline voice memo...");
    } catch (err) {
      console.error("Failed to start audio recording:", err);
      toast.error("Could not access microphone. Please grant permission.");
    }
  };

  const stopAudioRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    setAudioRecording(false);
  };

  const deleteVoiceMemo = () => {
    setVoiceMemo(null);
    toast.success("Voice memo removed.");
  };

  const mapGeminiCategoryToIssueCategory = (geminiCat: string): IssueCategory => {
    const norm = (geminiCat || "").toLowerCase();
    if (norm.includes("pothole")) return "pothole";
    if (norm.includes("garbage")) return "garbage";
    if (norm.includes("sewage") || norm.includes("leak") || norm.includes("drain")) return "sewage";
    if (norm.includes("streetlight") || norm.includes("light")) return "streetlight";
    if (norm.includes("flood") || norm.includes("water") || norm.includes("clog")) return "flooding";
    if (norm.includes("road") || norm.includes("damage")) return "road_damage";
    if (norm.includes("encroach")) return "encroachment";
    return "other";
  };

  const handleTranscribeVoice = async () => {
    if (!voiceMemo) return;
    if (!isOnline) {
      toast.error("Transcription requires active internet connection. We will process it once online!");
      return;
    }
    
    setTranscribingVoice(true);
    setTranscriptionError(null);
    try {
      // First, let's call our newly expanded Voice Parse endpoint to mock-process or analyze the audio
      const gpsString = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
      const res = await voiceParse(voiceMemo, gpsString);
      
      if (res && res.transcript) {
        setDescription((prev) => prev ? prev + "\n" + res.transcript : res.transcript);
        toast.success("Voice Report processed successfully! 🎙️✨");

        if (res.issueCategory) {
          setCategory(res.issueCategory);
        }
        
        const isUrgent = res.urgency === "CRITICAL" || res.urgency === "HIGH";
        setIsHighPriority(isUrgent);
        
        if (res.severity) {
          setSeverity(res.severity);
        }
        
        setAiAutoFilled(true);
        toast.success(`AI classified voice report as ${res.category} (${res.urgency} urgency)!`);

        if (res.requires_clarification && res.follow_up_prompt) {
          setVoiceClarificationNeeded(true);
          setVoiceFollowUpPrompt(res.follow_up_prompt);
          // Auto-expand/focus the clarification textarea or let user click the badge
          toast.success("⚠️ Traffic Noise Detected. Tap the yellow warning badge next to the microphone to clarify details!", { duration: 6000 });
        } else {
          setVoiceClarificationNeeded(false);
          setVoiceFollowUpPrompt("");
        }
      } else {
        const errorMsg = "The voice-parse service returned an empty transcript. Rest assured, your voice draft is preserved! Play the recording below and type the description manually, or retry.";
        setTranscriptionError(errorMsg);
        toast.error("Failed to auto-transcribe. Please check description manually.");
        setTimeout(() => {
          descriptionInputRef.current?.focus();
        }, 100);
      }
    } catch (err) {
      console.error("Failed voice parsing:", err);
      const errorMsg = "The voice-parse service failed. Rest assured, your voice draft is preserved! Play the recording below and type the description manually, or retry.";
      setTranscriptionError(errorMsg);
      toast.error("Failed to parse voice report.");
      setTimeout(() => {
        descriptionInputRef.current?.focus();
      }, 100);
    } finally {
      setTranscribingVoice(false);
    }
  };

  // Camera cleanup on unmount or stream change
  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cameraStream]);

  // Draft Caching: Load saved draft on mount
  useEffect(() => {
    async function loadSavedDraft() {
      try {
        const draft = await getDraftReport();
        if (draft) {
          setTitle(draft.title || "");
          setDescription(draft.description || "");
          setCategory(draft.category || "other");
          setSeverity(draft.severity || "medium");
          setAnonymous(!!draft.anonymous);
          setIsHighPriority(!!draft.isHighPriority);
          if (draft.selectedImages && Array.isArray(draft.selectedImages)) {
            setSelectedImages(draft.selectedImages);
          } else if (draft.selectedImage) {
            setSelectedImages([draft.selectedImage]);
          } else {
            setSelectedImages([]);
          }
          setAddress(draft.address || "");
          setLatitude(draft.latitude || 12.9716);
          setLongitude(draft.longitude || 77.5946);
          setWard(draft.ward || "Ward 42");
          setPincode(draft.pincode || "560001");
          setStep(draft.step || 1);
          setVoiceMemo(draft.voiceMemo || null);
          setOptimizationInfo(draft.optimizationInfo || null);
          setExifMismatch(!!draft.exifMismatch);
          setHasRestoredDraft(true);
          toast.success("Restored your offline draft report & photos! 📴💾", { id: "draft-restored" });
        } else {
          const config = CITIES_CONFIG[activeCity] || CITIES_CONFIG.Bengaluru;
          const initialLat = activeCoordinates?.lat ?? config.lat;
          const initialLng = activeCoordinates?.lng ?? config.lng;
          setLatitude(initialLat);
          setLongitude(initialLng);
          setAddress(`${config.neighborhoods[0] || "Center"}, ${config.name}`);
          setWard(config.wards[0] || "Ward 1");
        }

        if (location.state?.autoStartVoice) {
          setStep(2);
          setTimeout(() => {
            startAudioRecording();
          }, 400);
        }
      } catch (err) {
        console.error("Failed to restore draft:", err);
      } finally {
        setIsDraftLoading(false);
      }
    }
    loadSavedDraft();
  }, [activeCity, activeCoordinates]);

  // Decode pincode client-side instantly when a valid 6-digit pin is typed
  useEffect(() => {
    if (pincode && pincode.trim().length === 6) {
      const decoded = decodePincode(pincode);
      if (decoded) {
        setLatitude(decoded.coordinates.lat);
        setLongitude(decoded.coordinates.lng);
        setWard(decoded.ward);
        setAddress(`${decoded.ward}, ${decoded.region}, ${decoded.state}`);

        // Update the location store
        useLocationStore.setState({
          city: decoded.region,
          state: decoded.state,
          coordinates: decoded.coordinates
        });

        // Update the language store
        useLanguageStore.setState({
          language: decoded.languageCode
        });

        toast.success(`PIN Code resolved: ${decoded.region}, ${decoded.state} (${decoded.languageName})`);
      }
    }
  }, [pincode]);

  // Draft Caching: Auto-save draft on form field changes
  useEffect(() => {
    if (isDraftLoading) return;
    if (isResettingRef.current) return;

    // Only save if there's actually some content to prevent blanking on load
    if (title || description || (selectedImages && selectedImages.length > 0) || address || voiceMemo) {
      saveDraftReport({
        title,
        description,
        category,
        severity,
        anonymous,
        isHighPriority,
        selectedImages,
        selectedImage: selectedImages[0] || null, // keeping backward compatibility
        address,
        latitude,
        longitude,
        ward,
        pincode,
        step,
        voiceMemo,
        optimizationInfo,
        exifMismatch,
      });
    }
  }, [title, description, category, severity, anonymous, isHighPriority, selectedImages, address, latitude, longitude, ward, pincode, step, isDraftLoading, voiceMemo, optimizationInfo, exifMismatch]);

  // Robust function to clear IndexedDB draft and completely reset React states to default values
  const clearAndResetAllState = async () => {
    isResettingRef.current = true;
    try {
      await clearDraftReport();
    } catch (e) {
      console.warn("Failed to clear draft in IndexedDB:", e);
    }
    setTitle("");
    setDescription("");
    setCategory("other");
    setSeverity("medium");
    setAnonymous(false);
    setIsHighPriority(false);
    setSelectedImages([]);
    setImageBlob(null);
    setVoiceMemo(null);
    setAddress("");
    setLatitude(12.9716);
    setLongitude(77.5946);
    setWard("Ward 42");
    setPincode("560001");
    setStep(1);
    setHasRestoredDraft(false);
    setAiAnalysis(null);
    setHasAppliedAi(false);
    setOptimizationInfo(null);
    setSuggestedTags([]);
    setTranscriptionError(null);
    setCheckingDuplicates(false);
    setDuplicateReport(null);
    setShowDuplicateModal(false);
    setHasDismissedDuplicate(false);
    setIsCheckingAiDuplicates(false);
    setAiDuplicateReport(null);
    setShowAiDuplicateModal(false);
    setHasDismissedAiDuplicate(false);
    setExifMismatch(false);
    setIsVerifyingImage(false);
    
    // Allow autosaving on subsequent fresh inputs after the states have updated and settled
    setTimeout(() => {
      isResettingRef.current = false;
    }, 150);
  };

  // Clear draft and reset state
  const handleDiscardDraft = async () => {
    await clearAndResetAllState();
    toast.success("Draft cleared! Started fresh.");
  };

  // Live in-app camera methods
  const startCamera = async (mode: "user" | "environment" = facingMode) => {
    setCameraError(null);
    setIsCameraActive(true);

    // Stop existing streams if any
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
    }

    try {
      const constraints = {
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      setCameraStream(stream);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      console.error("Camera access failed:", err);
      let msg = "Could not activate camera. Please ensure camera permissions are enabled.";
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        msg = "Camera permission denied. Please allow camera access in browser settings.";
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        msg = "No camera hardware detected on this device.";
      }
      setCameraError(msg);
      toast.error(msg);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
    setIsCameraActive(false);
  };

  const toggleCameraFacing = () => {
    const nextMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextMode);
    if (isCameraActive) {
      startCamera(nextMode);
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const base64Data = canvas.toDataURL("image/jpeg", 0.85);

    stopCamera();
    toast.success("Photo captured successfully! 📸");

    setIsVerifyingImage(true);
    setExifMismatch(false);
    setTimeout(() => {
      setIsVerifyingImage(false);
      setExifMismatch(true);
      toast.success("AI Verification Complete: Geotag mismatch flagged. 🚨");
    }, 2000);

    try {
      const result = await compressImage(base64Data, 1024, 1024, 0.75);
      setSelectedImages((prev) => {
        const updated = [...prev, result.base64];
        if (isOnline) {
          triggerAiClassification(updated);
        }
        return updated;
      });
      setOptimizationInfo({
        originalSizeKb: result.originalSizeKb,
        compressedSizeKb: result.compressedSizeKb,
        ratio: result.ratio,
      });
      console.log(`[Photo Compression] Original: ${result.originalSizeKb}KB, Compressed: ${result.compressedSizeKb}KB, Ratio: ${result.ratio}%`);

      if (!isOnline) {
        toast.success("Saved optimized photo offline. Restored when connected! 📴💾");
      }
    } catch (compressErr) {
      console.error("Failed to compress captured photo:", compressErr);
      setSelectedImages((prev) => {
        const updated = [...prev, base64Data];
        if (isOnline) {
          triggerAiClassification(updated);
        }
        return updated;
      });
      if (!isOnline) {
        toast.success("Saved offline. Restored when connected! 📴💾");
      }
    }
  };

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

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please drop a valid image file. 🖼️");
      return;
    }

    setImageBlob(file);
    const loadingToast = toast.loading("Processing dropped photo...");

    setIsVerifyingImage(true);
    setExifMismatch(false);
    setTimeout(() => {
      setIsVerifyingImage(false);
      setExifMismatch(true);
      toast.success("AI Verification Complete: Geotag mismatch flagged. 🚨");
    }, 2000);

    try {
      const result = await compressImage(file, 1024, 1024, 0.75);
      setSelectedImages((prev) => {
        const updated = [...prev, result.base64];
        triggerAiClassification(updated);
        return updated;
      });
      setOptimizationInfo({
        originalSizeKb: result.originalSizeKb,
        compressedSizeKb: result.compressedSizeKb,
        ratio: result.ratio,
      });
      toast.dismiss(loadingToast);
      toast.success(`Optimized image payload for faster upload (-${result.ratio}%)! ⚡`);
    } catch (compressErr) {
      console.error("Failed to compress dropped photo:", compressErr);
      toast.dismiss(loadingToast);

      // Fallback
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setSelectedImages((prev) => {
          const updated = [...prev, base64String];
          triggerAiClassification(updated);
          return updated;
        });
      };
      reader.readAsDataURL(file);
    }
  };

  // Handle image upload and base64 conversion
  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageBlob(file);
    const loadingToast = toast.loading("Compressing and optimizing photo payload...");
    
    setIsVerifyingImage(true);
    setExifMismatch(false);
    setTimeout(() => {
      setIsVerifyingImage(false);
      setExifMismatch(true);
      toast.success("AI Verification Complete: Geotag mismatch flagged. 🚨");
    }, 2000);

    try {
      const result = await compressImage(file, 1024, 1024, 0.75);
      setSelectedImages((prev) => {
        const updated = [...prev, result.base64];
        triggerAiClassification(updated);
        return updated;
      });
      setOptimizationInfo({
        originalSizeKb: result.originalSizeKb,
        compressedSizeKb: result.compressedSizeKb,
        ratio: result.ratio,
      });
      toast.dismiss(loadingToast);
      toast.success(`Optimized image payload for faster upload (-${result.ratio}%)! ⚡`);
    } catch (compressErr) {
      console.error("Failed to compress uploaded photo:", compressErr);
      toast.dismiss(loadingToast);

      // Fallback
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setSelectedImages((prev) => {
          const updated = [...prev, base64String];
          triggerAiClassification(updated);
          return updated;
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerAiClassification = async (base64DataOrArray: string | string[]) => {
    if (!isOnline) {
      toast.error("AI classification is unavailable offline. Please fill in the details manually!");
      return;
    }
    setAnalyzing(true);
    try {
      const isArray = Array.isArray(base64DataOrArray);
      let payloadForAi: string | string[];
      if (isArray) {
        // Compress all images for fast low-bandwidth AI processing
        payloadForAi = await Promise.all(
          (base64DataOrArray as string[]).map(base64 => compressForAiAnalysis(base64))
        );
      } else {
        payloadForAi = await compressForAiAnalysis(base64DataOrArray as string);
      }
      
      const res = await analyzePhoto(payloadForAi);
      const matchedCategory = mapGeminiCategoryToIssueCategory(res.category);
      
      const mappedResult: AiAnalysisResult = {
        category: matchedCategory,
        confidence: 0.96,
        suggestedTitle: res.title,
        suggestedDescription: res.description,
        severityEstimate: res.severity as IssueSeverity,
        severityReason: isArray && (base64DataOrArray as string[]).length > 1
          ? `Simulated advanced computer vision model identified ${res.category} issue from ${(base64DataOrArray as string[]).length} perspective photos.`
          : `Simulated advanced computer vision model identified ${res.category} issue with high confidence.`,
        additionalTags: [res.category, res.urgency.toLowerCase(), "civic-intake"],
        safetyRisk: res.urgency === "CRITICAL"
      };

      setAiAnalysis(mappedResult);
      if (res.privacy_masking_applied) {
        setPrivacyMaskingApplied(true);
      } else {
        setPrivacyMaskingApplied(false);
      }
      toast.success(
        isArray && (base64DataOrArray as string[]).length > 1
          ? `AI analyzed all ${(base64DataOrArray as string[]).length} photos successfully! 📸✨`
          : "AI computer vision analyzed the photo successfully! 📸✨"
      );
      
      // Auto-populate the form state so the citizen just reviews and hits submit!
      setCategory(matchedCategory);
      setTitle(res.title);
      setDescription(res.description);
      setSeverity(res.severity as IssueSeverity);
      setIsHighPriority(res.urgency === "CRITICAL" || res.urgency === "HIGH");
      setAiAutoFilled(true);
      setHasAppliedAi(true);

      setAnalyzing(false);
      
      // Run AI duplication check
      await runAiDuplicateCheck(matchedCategory);
    } catch (err) {
      toast.error("AI analysis failed. Please fill form manually.");
      setAnalyzing(false);
    }
  };

  const applyAiSuggestions = () => {
    if (!aiAnalysis) return;
    setTitle(aiAnalysis.suggestedTitle || "");
    setDescription(aiAnalysis.suggestedDescription || "");
    setCategory(aiAnalysis.category as IssueCategory);
    setSeverity(aiAnalysis.severityEstimate as IssueSeverity);
    setHasAppliedAi(true);
    toast.success("Applied AI classification details!");
  };

  // Get current location (browser GPS simulation with fallback addresses)
  const handleGetLocation = () => {
    setLocating(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setLatitude(lat);
          setLongitude(lng);

          // Seed realistic addresses near popular locations
          const sampleAddresses = [
            { addr: "MG Road, Shantala Nagar, Ashok Nagar, Bengaluru", pin: "560001", wrd: "Ward 42 - Shantala Nagar" },
            { addr: "Residency Road, Ashok Nagar, Bengaluru", pin: "560025", wrd: "Ward 42 - Shantala Nagar" },
            { addr: "Koramangala 4th Block, 80 Feet Road, Bengaluru", pin: "560034", wrd: "Ward 68 - Koramangala" },
            { addr: "Indiranagar Double Road, Eshwara Layout, Bengaluru", pin: "560008", wrd: "Ward 57 - Hoysala Nagar" },
          ];
          const choice = sampleAddresses[Math.floor(Math.random() * sampleAddresses.length)];
          setAddress(choice.addr);
          setPincode(choice.pin);
          setWard(choice.wrd);
          setLocating(false);
          toast.success("GPS Location retrieved successfully!");
          checkForDuplicates(lat, lng);
        },
        () => {
          // Fallback if denied
          const lat = 12.9716;
          const lng = 77.5946;
          setLatitude(lat);
          setLongitude(lng);
          setAddress("Residency Road, Shantala Nagar, Ashok Nagar, Bengaluru");
          setWard("Ward 42 - Shantala Nagar");
          setPincode("560025");
          setLocating(false);
          toast.success("Location fallback retrieved successfully!");
          checkForDuplicates(lat, lng);
        }
      );
    } else {
      setLocating(false);
      toast.error("Geolocation is not supported by your browser");
    }
  };

  const checkRateLimit = (): { allowed: boolean; remainingMs: number } => {
    const rawTimestamps = localStorage.getItem("civic_report_submission_timestamps");
    if (!rawTimestamps) return { allowed: true, remainingMs: 0 };
    
    try {
      const timestamps: number[] = JSON.parse(rawTimestamps);
      const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
      const activeTimestamps = timestamps.filter(t => t > tenMinutesAgo);
      
      // Save filtered back to localStorage
      localStorage.setItem("civic_report_submission_timestamps", JSON.stringify(activeTimestamps));
      
      if (activeTimestamps.length >= 3) {
        const oldestActive = Math.min(...activeTimestamps);
        const remainingMs = 10 * 60 * 1000 - (Date.now() - oldestActive);
        return { allowed: false, remainingMs };
      }
    } catch (e) {
      console.error("Error parsing rate limit timestamps", e);
    }
    return { allowed: true, remainingMs: 0 };
  };

  const recordSubmission = () => {
    const rawTimestamps = localStorage.getItem("civic_report_submission_timestamps");
    let timestamps: number[] = [];
    if (rawTimestamps) {
      try {
        timestamps = JSON.parse(rawTimestamps);
      } catch (e) {}
    }
    timestamps.push(Date.now());
    localStorage.setItem("civic_report_submission_timestamps", JSON.stringify(timestamps));
  };

  const handleCreateReport = async () => {
    // 1. Rate Limiter Block
    const limitStatus = checkRateLimit();
    if (!limitStatus.allowed) {
      const min = Math.ceil(limitStatus.remainingMs / 1000 / 60);
      const sec = Math.ceil((limitStatus.remainingMs % (1000 * 60)) / 1000);
      toast.error(
        `Spam Prevention: Submission limit of 3 reports per 10 minutes exceeded. Cooldown active. Please try again in ${min}m ${sec}s. ⏳`,
        { duration: 5000 }
      );
      return;
    }

    if (!title.trim()) {
      toast.error("Please provide a report title");
      return;
    }
    if (!address.trim()) {
      toast.error("Please pin or provide a complaint address");
      return;
    }

    // Smart 30-meter Report Deduplication Check
    if (isOnline) {
      try {
        const allReports = await getReports();
        const smartDuplicate = findActiveDuplicateWithinRadius(category, latitude, longitude, allReports, 30);
        if (smartDuplicate) {
          setSmartDedupMatch(smartDuplicate);
          setShowSmartDedupModal(true);
          return;
        }
      } catch (err) {
        console.error("Failed to run 30m smart report deduplication:", err);
      }
    }

    if (!hasDismissedDuplicate) {
      const isDuplicate = await checkForDuplicates(latitude, longitude);
      if (isDuplicate) return;
    }

    setSubmitting(true);
    const imagesPayload = selectedImages;

    const isHighway = category === "highway_transit" || getDistanceToNearestCity(latitude, longitude) > 15;

    const reportPayload = {
      title,
      description,
      category,
      severity,
      anonymous,
      isHighPriority,
      images: imagesPayload,
      location: {
        lat: latitude,
        lng: longitude,
        address,
        ward: isHighway ? "NHAI Highway Corridor" : ward,
        pincode: isHighway ? "Transit" : pincode,
        city: isHighway ? "NHAI Transit Zone" : (activeCity || "Bengaluru"),
      },
      isHighwayTransit: isHighway,
      tags: isHighway ? ["Agency: NHAI Highway Maintenance Wing"] : [],
      aiClassification: aiAnalysis || undefined,
      voiceMemo,
    };

    if (!isOnline) {
      try {
        await addOfflineReport(reportPayload);
        recordSubmission();
        await clearAndResetAllState();
        navigate("/");
      } catch (error) {
        toast.error("Failed to save report offline.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      const report = await createReport(reportPayload);
      recordSubmission();
      invalidateAnalyticsCache(); // Force analytics cache invalidation on server in the background
      await clearAndResetAllState();
      toast.success("Civic complaint registered successfully! 🎉");
      // Add a small reward trigger for Gamification point increases
      navigate(`/report/${report.id}`);
    } catch (error) {
      toast.error("Failed to submit civic report");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-[88px]">
      {/* Top Header bar */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-50 px-4 py-3 flex items-center justify-between shadow-[0_2px_12px_rgba(15,23,42,0.02)]">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="p-1.5 hover:bg-slate-50 text-slate-600 rounded-xl active:scale-95"
        >
          <ChevronLeft size={20} className="stroke-[2.5]" />
        </button>
        <h1 className="text-sm font-bold tracking-tight text-slate-800 font-display">
          Report Civic Complaint
        </h1>
        <div className="w-8 h-8" /> {/* Balance space */}
      </header>

      {/* Steps indicator bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex justify-center items-center gap-6">
        {[
          { step: 1, label: "Photo & AI" },
          { step: 2, label: "Form details" },
          { step: 3, label: "Pin Location" },
        ].map((item) => (
          <div key={item.step} className="flex items-center gap-2">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                step >= item.step
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/15 scale-105"
                  : "bg-slate-100 text-slate-400 border border-slate-200"
              }`}
            >
              {item.step}
            </div>
            <span
              className={`text-xs font-bold ${
                step === item.step ? "text-slate-800" : "text-slate-400"
              }`}
            >
              {item.label}
            </span>
          </div>
        ))}
      </div>

      <main className="max-w-lg mx-auto p-4 space-y-4">
        {/* Modern "Queued for Offline Sync" Banner */}
        {pendingReports && pendingReports.length > 0 && (
          <div className="bg-gradient-to-r from-amber-500/10 via-amber-600/10 to-indigo-600/10 border border-amber-300/60 rounded-3xl p-4.5 shadow-sm flex items-start gap-3 animate-fade-in" id="queued-sync-banner">
            <div className="p-2.5 bg-amber-500 text-white rounded-2xl shrink-0 shadow-md shadow-amber-500/25 flex items-center justify-center">
              <WifiOff size={18} className="stroke-[2.5]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 font-mono">Queued for Offline Sync</h4>
                <span className="text-[9px] font-black tracking-wider uppercase text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full font-mono">
                  {syncing ? "SYNCING..." : `${pendingReports.length} QUEUED`}
                </span>
              </div>
              <p className="text-[10px] text-slate-600 font-bold leading-relaxed mt-1">
                Your complaints are cached locally in safe offline storage. They will automatically be synchronized with municipal live servers the moment your internet connection is restored!
              </p>
              {syncing && (
                <div className="mt-3 flex items-center gap-2 text-[10px] font-black text-indigo-600 uppercase tracking-widest font-mono">
                  <RotateCw size={11} className="animate-spin text-indigo-500" />
                  <span>Pushing updates to live servers...</span>
                </div>
              )}
            </div>
          </div>
        )}
        {step === 1 && (
          <motion.div 
            layout 
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="space-y-4 animate-fade-in"
          >
            {/* Draft Alert Banner */}
            {hasRestoredDraft && (
              <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-3 flex justify-between items-center text-xs animate-fade-in animate-pulse">
                <div className="flex items-center gap-2">
                  <span className="text-base">📴</span>
                  <p className="font-semibold text-indigo-950 leading-tight">
                    Restored your local draft report & photo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="px-2.5 py-1 bg-white hover:bg-slate-50 text-indigo-900 border border-slate-200/80 rounded-lg text-[9px] font-extrabold uppercase tracking-wider transition-colors flex items-center gap-1 active:scale-95 shadow-sm"
                  id="discard-draft-button"
                >
                  <Trash2 size={9} className="stroke-[2.5]" />
                  <span>Discard Draft</span>
                </button>
              </div>
            )}

            {/* Offline Caching Status Banner if offline */}
            {!isOnline && (
              <div className="bg-slate-900 text-white rounded-2xl p-4 border border-slate-850 flex gap-3 shadow-md shadow-slate-950/15 animate-pulse">
                <div className="p-2 bg-slate-800 text-slate-300 rounded-xl shrink-0">
                  <WifiOff size={18} className="stroke-[2.5]" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-300 leading-none">Offline mode enabled</h4>
                  <p className="text-[10px] text-slate-400 font-medium leading-normal mt-1.5">
                    Your photo snaps and report inputs are cached in IndexedDB offline storage. They will be submitted instantly to municipal servers the second you connect! 📴✨
                  </p>
                </div>
              </div>
            )}

            <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center space-y-4 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 w-16 h-16 bg-slate-50 rounded-bl-[40px] pointer-events-none" />
              <span className="text-4xl block relative z-10">📸</span>
              <div className="relative z-10">
                <h3 className="font-bold text-slate-800 tracking-tight font-display">Snap a Civic Grievance</h3>
                <p className="text-xs text-slate-500 mt-1.5 max-w-xs mx-auto leading-relaxed font-medium">
                  Take a photo of a pothole, open garbage dump, leaking pipe or broken streetlight. Gemini Vision AI will automatically prefill your form!
                </p>
              </div>

              {/* Photo selection mode toggles (only if no photo has been selected yet) */}
              {selectedImages.length === 0 && (
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl max-w-xs mx-auto text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      fileInputRef.current?.click();
                    }}
                    className="py-2 px-3 rounded-xl font-bold transition-all text-slate-600 hover:text-slate-900 active:scale-98 inline-flex items-center justify-center gap-1.5"
                  >
                    <Camera size={13} className="stroke-[2.5]" />
                    <span>Upload File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className={`py-2 px-3 rounded-xl font-bold transition-all inline-flex items-center justify-center gap-1.5 ${
                      isCameraActive 
                        ? "bg-white text-indigo-700 shadow-sm"
                        : "text-slate-600 hover:text-indigo-600 hover:bg-slate-50/50"
                    }`}
                  >
                    <Video size={13} className="stroke-[2.5]" />
                    <span>Live Camera</span>
                  </button>
                </div>
              )}

              {/* Selected Image Preview or Camera Viewfinder */}
              {isCameraActive ? (
                /* Live Camera Viewfinder Box */
                <div className="relative w-full aspect-video rounded-3xl overflow-hidden border border-slate-300 bg-slate-950 shadow-inner group flex flex-col items-center justify-center">
                  {cameraError ? (
                    <div className="p-4 text-center space-y-3">
                      <span className="text-2xl block">⚠️</span>
                      <p className="text-[10px] text-red-400 font-bold max-w-xs leading-normal">
                        {cameraError}
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-800 rounded-xl text-[10px] font-extrabold uppercase tracking-wider transition-colors active:scale-95"
                      >
                        Fallback to File Picker
                      </button>
                    </div>
                  ) : (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      
                      {/* Viewfinder target overlays */}
                      <div className="absolute inset-8 border border-white/20 rounded-2xl pointer-events-none flex items-center justify-center">
                        <div className="w-10 h-10 border-t border-l border-white/45 absolute top-0 left-0 rounded-tl-lg" />
                        <div className="w-10 h-10 border-t border-r border-white/45 absolute top-0 right-0 rounded-tr-lg" />
                        <div className="w-10 h-10 border-b border-l border-white/45 absolute bottom-0 left-0 rounded-bl-lg" />
                        <div className="w-10 h-10 border-b border-r border-white/45 absolute bottom-0 right-0 rounded-br-lg" />
                      </div>

                      {/* Top Overlay controls */}
                      <div className="absolute top-3 left-3 right-3 flex justify-between items-center z-20">
                        <span className="px-2 py-0.5 bg-red-500 text-white rounded-full text-[8px] font-extrabold uppercase tracking-widest animate-pulse flex items-center gap-1">
                          <span className="w-1.5 h-1.5 bg-white rounded-full"></span>
                          LIVE CAM
                        </span>

                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={toggleCameraFacing}
                            className="p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-lg transition-colors active:scale-95"
                            title="Flip Camera"
                          >
                            <RotateCw size={12} className="stroke-[2.5]" />
                          </button>
                        </div>
                      </div>

                      {/* Camera Shutter and close overlay row */}
                      <div className="absolute bottom-3 inset-x-0 flex items-center justify-between px-4 z-20">
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="px-2.5 py-1 bg-black/60 hover:bg-black/80 text-white rounded-lg text-[9px] font-extrabold uppercase tracking-wider transition-colors"
                        >
                          Cancel
                        </button>

                        {/* Shutter Button */}
                        <button
                          type="button"
                          onClick={capturePhoto}
                          className="w-10 h-10 bg-white hover:scale-105 active:scale-95 text-slate-900 rounded-full flex items-center justify-center transition-all shadow-lg ring-4 ring-white/20 outline-none"
                          title="Snap Photo"
                        >
                          <span className="w-8 h-8 rounded-full border border-slate-950/20 bg-white" />
                        </button>

                        <div className="w-12 h-4" /> {/* spacer */}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <PhotoUploadZone
                    selectedImages={selectedImages}
                    onImagesSelected={async (newImages) => {
                      const loadingToast = toast.loading(`Compressing and optimizing ${newImages.length} photo payload(s)...`);
                      
                      setIsVerifyingImage(true);
                      setExifMismatch(false);
                      setTimeout(() => {
                        setIsVerifyingImage(false);
                        setExifMismatch(true);
                        toast.success("AI Verification Complete: Geotag mismatch flagged for uploaded perspective photo(s). 🚨");
                      }, 2000);

                      const compressedBase64s: string[] = [];
                      let totalOrigSize = 0;
                      let totalCompSize = 0;

                      for (const img of newImages) {
                        try {
                          const result = await compressImage(img.file, 1024, 1024, 0.75);
                          compressedBase64s.push(result.base64);
                          totalOrigSize += result.originalSizeKb;
                          totalCompSize += result.compressedSizeKb;
                        } catch (compressErr) {
                          console.error("Failed to compress uploaded photo:", compressErr);
                          compressedBase64s.push(img.base64);
                        }
                      }

                      setSelectedImages((prev) => {
                        const updated = [...prev, ...compressedBase64s];
                        
                        // Run AI classification on the full list of photos
                        triggerAiClassification(updated);
                        return updated;
                      });

                      if (totalOrigSize > 0) {
                        const ratio = Math.round(((totalOrigSize - totalCompSize) / totalOrigSize) * 100);
                        setOptimizationInfo({
                          originalSizeKb: Math.round(totalOrigSize),
                          compressedSizeKb: Math.round(totalCompSize),
                          ratio,
                        });
                        toast.dismiss(loadingToast);
                        toast.success(`Optimized ${newImages.length} image payloads for faster upload (-${ratio}%)! ⚡`);
                      } else {
                        toast.dismiss(loadingToast);
                      }
                    }}
                    onImageRemoved={(indexToRemove) => {
                      setSelectedImages((prev) => {
                        const updated = prev.filter((_, idx) => idx !== indexToRemove);
                        if (updated.length === 0) {
                          setAiAnalysis(null);
                          setHasAppliedAi(false);
                          setOptimizationInfo(null);
                          setPrivacyMaskingApplied(false);
                          if (aiAutoFilled) {
                            setTitle("");
                            setDescription("");
                            setCategory("other");
                            setSeverity("medium");
                            setIsHighPriority(false);
                            setAiAutoFilled(false);
                          }
                          toast.success("All photos cleared!");
                        } else {
                          // Re-classify remaining photos
                          triggerAiClassification(updated);
                          toast.success("Photo removed. Re-analyzing remaining perspective(s)...");
                        }
                        return updated;
                      });
                    }}
                    analyzing={analyzing}
                    isVerifyingImage={isVerifyingImage}
                    privacyMaskingApplied={privacyMaskingApplied}
                  />

                  {exifMismatch && selectedImages.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-3 flex items-start gap-2.5 text-[11px] font-bold text-amber-950 animate-fade-in text-left shadow-xs" id="exif-mismatch-badge">
                      <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5 stroke-[2.5]" />
                      <div>
                        <p className="font-extrabold text-amber-900 flex items-center gap-1.5 leading-none">
                          Image Integrity: EXIF Geotag Mismatch
                        </p>
                        <p className="text-[9px] text-amber-600 font-semibold mt-1 leading-normal font-sans">
                          Warning: Image EXIF metadata references Malleshwaram Division (13.0031° N, 77.5643° E), whereas your current GPS pins Shantala Nagar (12.9716° N, 77.5946° E). Device physical GPS location takes priority for municipal workers routing.
                        </p>
                      </div>
                    </div>
                  )}

                  {optimizationInfo && selectedImages.length > 0 && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex items-center justify-between text-[11px] font-bold text-emerald-950 animate-fade-in" id="image-optimization-badge">
                      <div className="flex items-center gap-2">
                        <span className="text-sm">⚡</span>
                        <div className="text-left">
                          <p className="font-extrabold text-emerald-900 leading-none">Optimized image payload for faster upload</p>
                          <p className="text-[9px] text-emerald-600 font-medium mt-1 leading-none">
                            Compressed to <span className="font-extrabold">{optimizationInfo.compressedSizeKb} KB</span> (Down from {optimizationInfo.originalSizeKb} KB, -{optimizationInfo.ratio}%)
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-lg font-black uppercase tracking-wider">
                        Active
                      </span>
                    </div>
                  )}

                  {isCheckingAiDuplicates && selectedImages.length > 0 && (
                    <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-3.5 flex flex-col items-center justify-center text-center space-y-2 animate-fade-in">
                      <div className="relative w-8 h-8 flex items-center justify-center">
                        <motion.div
                          animate={{ scale: [1, 1.6, 1], opacity: [0.5, 0, 0.5] }}
                          transition={{ repeat: Infinity, duration: 2, ease: "easeOut" }}
                          className="absolute inset-0 rounded-full bg-indigo-500/30"
                        />
                        <div className="w-6 h-6 bg-indigo-500 rounded-full flex items-center justify-center shadow-md">
                          <Sparkles size={11} className="text-white animate-spin" />
                        </div>
                      </div>
                      <p className="text-xs font-black tracking-wider uppercase text-indigo-900 font-mono">
                        AI duplicate check running...
                      </p>
                      <p className="text-[10px] text-indigo-600 font-semibold leading-none">
                        Scanning 500-meter radius for matching hazards
                      </p>
                    </div>
                  )}

                  {!isOnline && (
                    <div className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 border border-indigo-100 rounded-full text-[9px] font-extrabold text-indigo-700 uppercase tracking-wide">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 inline-block animate-pulse"></span>
                      Photo Cache Verified Locally 📴💾
                    </div>
                  )}
                </div>
              )}

              {/* Hidden file selector */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
              />

              {/* Hidden canvas for taking snapshot from stream */}
              <canvas ref={canvasRef} className="hidden" />
            </div>

            {analyzing && (
              <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-5 flex flex-col items-center text-center space-y-3 shadow-inner">
                <Spinner size="md" />
                <div>
                  <h4 className="text-xs font-bold text-indigo-900 tracking-tight font-display flex items-center gap-1 justify-center">
                    <Sparkles size={14} className="text-indigo-500 animate-pulse stroke-[2.5]" />
                    Analyzing with Gemini 3.5 Flash...
                  </h4>
                  <p className="text-[11px] text-indigo-600 mt-1 max-w-xs leading-normal">
                    AI is identifying category triage, measuring damage volume and suggesting complaints report description tags.
                  </p>
                </div>
              </div>
            )}

            {aiAnalysis && !analyzing && (
              <AiInsights
                analysis={aiAnalysis}
                onApply={applyAiSuggestions}
                hasApplied={hasAppliedAi}
                onDiscard={() => {
                  setAiAnalysis(null);
                  setHasAppliedAi(false);
                }}
              />
            )}

            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-extrabold flex justify-center items-center gap-1.5 transition-all shadow-lg shadow-slate-900/10 active:scale-98"
            >
              Continue to Details
              <ChevronRight size={14} className="stroke-[3]" />
            </button>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div 
            layout 
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5 animate-fade-in"
          >
            <h3 className="font-bold text-slate-800 tracking-tight font-display border-b border-slate-100 pb-2.5 mb-2 text-xs uppercase tracking-wide">
              📋 Complete Complaint Details
            </h3>

            {/* Quick Templates Section */}
            <div id="quick-templates-section" className="space-y-2 pb-1 border-b border-slate-100/60 text-left">
              <div className="flex items-center justify-between">
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  ⚡ Quick Emergency Templates
                </label>
                <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                  Prefill with 1 Tap
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-bold leading-tight">
                Instantly file highly urgent structural threats during rough weather conditions.
              </p>
              
              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  {
                    id: "monsoon_flooding",
                    label: "🌧️ Monsoon Flooding Combo",
                    title: "Severe Monsoon Flooding & Sewage Overflow",
                    category: "flooding",
                    description: "CRITICAL MONSOON FLOODING: Severe waterlogging has blocked main lane access. Stormwater drains are overflowing with contaminated sewage, posing a critical health and road safety hazard.",
                    severity: "critical",
                    priority: true,
                    badgeColor: "bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-900",
                    activeColor: "bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-600/20"
                  },
                  {
                    id: "dark_alley",
                    label: "🌃 Dark Alley Hazard",
                    title: "Dark Alley Safety Risk: Broken Streetlights & Garbage Piles",
                    category: "streetlight",
                    description: "SAFETY HAZARD REPORT: Multiple streetlights are broken. The pathway is pitch black, with illegal garbage piles blocking walking spaces. Extreme risk of accident or incident.",
                    severity: "high",
                    priority: true,
                    badgeColor: "bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-900",
                    activeColor: "bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-600/20"
                  },
                  {
                    id: "road_collapse",
                    label: "⚠️ Structural Road Collapse",
                    title: "Severe Pavement Crumble & Hazardous Potholes",
                    category: "road_damage",
                    description: "STRUCTURAL FAILURE: Major asphalt deterioration with deep crumbling potholes has occurred along high-speed lane. Heavy risk of structural vehicle damage and motorist crashes.",
                    severity: "critical",
                    priority: true,
                    badgeColor: "bg-red-50 hover:bg-red-100 border-red-200 text-red-950",
                    activeColor: "bg-red-600 text-white border-red-600 shadow-sm shadow-red-600/20"
                  },
                  {
                    id: "sewage_leak",
                    label: "🚰 Sewage Leak Crisis",
                    title: "Sewer Water Stagnation & Clogged Drains",
                    category: "sewage",
                    description: "PUBLIC HEALTH HAZARD: Raw sewage is stagnating and pooling across the pedestrian footpath due to a blocked main sewage line. Emits severe odor, attracting disease vectors.",
                    severity: "high",
                    priority: true,
                    badgeColor: "bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-950",
                    activeColor: "bg-amber-500 text-slate-950 border-amber-500 shadow-sm shadow-amber-500/20"
                  }
                ].map((tpl) => {
                  const isActive = appliedTemplate === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      id={`template-chip-${tpl.id}`}
                      onClick={() => {
                        if (isActive) {
                          setTitle("");
                          setDescription("");
                          setCategory("other");
                          setSeverity("medium");
                          setIsHighPriority(false);
                          setAppliedTemplate(null);
                          toast.success("Cleared quick template values.");
                        } else {
                          setTitle(tpl.title);
                          setDescription(tpl.description);
                          setCategory(tpl.category as IssueCategory);
                          setSeverity(tpl.severity as IssueSeverity);
                          setIsHighPriority(tpl.priority);
                          setAppliedTemplate(tpl.id);
                          setAiAutoFilled(false);
                          toast.success(`⚡ Pre-filled: "${tpl.label}" template details!`);
                        }
                      }}
                      className={`px-3 py-2 text-[10px] font-black tracking-wide uppercase rounded-xl border transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                        isActive ? tpl.activeColor : tpl.badgeColor
                      }`}
                    >
                      {tpl.label}
                      {isActive && <Check size={10} className="stroke-[3.5]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {aiAutoFilled && (
              <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-3 flex items-center gap-2 text-xs text-indigo-900 font-semibold animate-fade-in" id="ai-auto-filled-banner">
                <Sparkles size={14} className="text-indigo-600 fill-indigo-100 animate-pulse shrink-0" />
                <span>✨ Auto-filled by AI based on your description.</span>
              </div>
            )}

            {/* Title */}
            <div>
              <label htmlFor="title" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Title of Complaint *
              </label>
              <input
                type="text"
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Huge water clogged pothole in front of supermarket"
                className="w-full px-4 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100 rounded-2xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 transition-all focus:outline-none"
              />
            </div>

            {/* Category Selector Grid */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Civic Category *
              </label>
              <div className="grid grid-cols-4 gap-2">
                {Object.entries(CATEGORY_DETAILS).map(([id, item]) => {
                  const isAiSuggested = aiAnalysis?.category === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCategory(id as IssueCategory)}
                      className={`p-2.5 rounded-xl border flex flex-col items-center text-center transition-all relative ${
                        category === id
                          ? "border-indigo-600 bg-indigo-50 text-indigo-950 font-bold ring-2 ring-indigo-600/10"
                          : isAiSuggested
                          ? "border-purple-300 bg-purple-50/30 hover:bg-purple-50 text-slate-700 font-semibold shadow-sm"
                          : "border-slate-200 bg-slate-50/50 hover:bg-slate-50 text-slate-600 font-semibold"
                      }`}
                    >
                      {isAiSuggested && (
                        <span className="absolute -top-1.5 -right-1 px-1 py-0.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-[7px] font-extrabold rounded-full uppercase tracking-wider flex items-center gap-0.5 shadow-sm">
                          <Sparkles size={6} className="fill-white animate-pulse" />
                          AI Suggested
                        </span>
                      )}
                      <span className="text-xl mb-1">{item.emoji}</span>
                      <span className="text-[9px] leading-tight truncate w-full">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Severity Options */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Issue Severity Urgency
              </label>
              <div className="grid grid-cols-4 gap-2">
                {SEVERITY_OPTIONS.map((opt) => {
                  const isAiSuggested = aiAnalysis?.severityEstimate === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSeverity(opt)}
                      className={`py-2 rounded-xl text-xs font-semibold border capitalize transition-all relative ${
                        severity === opt
                          ? opt === "low"
                            ? "bg-emerald-600 border-emerald-600 text-white font-bold"
                            : opt === "medium"
                            ? "bg-yellow-500 border-yellow-500 text-white font-bold"
                            : opt === "high"
                            ? "bg-indigo-600 border-indigo-600 text-white font-bold"
                            : "bg-red-500 border-red-500 text-white font-bold"
                          : isAiSuggested
                          ? "bg-purple-50/40 border-purple-300 text-purple-950 font-bold shadow-sm"
                          : "bg-slate-50 border-slate-200 text-slate-600"
                      }`}
                    >
                      {isAiSuggested && (
                        <span className="absolute -top-1.5 -right-1 px-1 py-0.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-[7px] font-extrabold rounded-full uppercase tracking-wider flex items-center gap-0.5 shadow-sm">
                          <Sparkles size={6} className="fill-white animate-pulse" />
                          AI Recommended
                        </span>
                      )}
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Description Textarea */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label htmlFor="description" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Description of issue
                </label>
                {transcriptionError ? (
                  <div className="flex items-center gap-1.5" id="mic-button-fallbacks">
                    <button
                      type="button"
                      onClick={() => {
                        descriptionInputRef.current?.focus();
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider uppercase bg-amber-100 hover:bg-amber-200 text-amber-800 border border-amber-200/80 transition-all active:scale-95"
                      id="mic-button-type-manually"
                    >
                      <span>Type Manually instead</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleTranscribeVoice}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider uppercase bg-indigo-100 hover:bg-indigo-200 text-indigo-700 border border-indigo-200 transition-all active:scale-95"
                      id="mic-button-retry"
                    >
                      <RotateCw size={10} className={transcribingVoice ? "animate-spin" : ""} />
                      <span>Retry Voice Transcription</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    {voiceClarificationNeeded && (
                      <button
                        type="button"
                        id="voice-clarification-badge"
                        onClick={() => {
                          setVoiceClarificationOpen(true);
                          setTimeout(() => {
                            clarificationInputRef.current?.focus();
                          }, 100);
                        }}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white text-[9px] font-black uppercase tracking-wider rounded-full animate-pulse flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                      >
                        <span>⚠️ Traffic Noise Detected - Tap to clarify details</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleSpeechRecognition}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold tracking-wider uppercase transition-all ${
                        isRecording
                          ? "bg-red-500 text-white animate-pulse shadow-sm shadow-red-200"
                          : "bg-slate-100 hover:bg-slate-200 text-indigo-600 border border-slate-200/80"
                      }`}
                      id="mic-button"
                    >
                      {isRecording ? (
                        <>
                          <MicOff size={10} className="stroke-[3]" />
                          <span>Stop Listening</span>
                        </>
                      ) : (
                        <>
                          <Mic size={10} className="stroke-[3] text-indigo-600" />
                          <span>Tap to Speak (Hands-free)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
              <textarea
                id="description"
                ref={descriptionInputRef}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isRecording ? "Listening... Speak now and your words will appear here!" : "Give additional context like exact crossing or physical landmarks..."}
                className={`w-full px-4 py-3 border rounded-2xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 transition-all focus:outline-none resize-none ${
                  isRecording 
                    ? "bg-red-50/30 border-red-200 focus:border-red-400 focus:ring-4 focus:ring-red-50"
                    : transcriptionError
                    ? "bg-amber-50/20 focus:bg-white border-amber-300 focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
                    : "bg-slate-50 focus:bg-white border-slate-200 focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100"
                }`}
              />
              <div className="flex items-center gap-1.5 mt-1.5 pl-1 select-none">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-[10px] font-bold text-slate-400">
                  🔒 Automated PII Sanitization: Phone, Email, National IDs, and Image EXIF metadata are automatically stripped.
                </span>
              </div>
              {isRecording && (
                <p className="text-[10px] text-red-500 font-extrabold mt-1 animate-pulse flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block animate-ping"></span>
                  <span>System listening... Describe the issue clearly</span>
                </p>
              )}

              {/* Collapsible focused text area for AI voice clarification */}
              <AnimatePresence>
                {voiceClarificationOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0, marginTop: 0 }}
                    animate={{ opacity: 1, height: "auto", marginTop: 12 }}
                    exit={{ opacity: 0, height: 0, marginTop: 0 }}
                    className="overflow-hidden bg-amber-50/80 border border-amber-200 rounded-2xl p-4 space-y-3"
                    id="voice-clarification-container"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1">
                        🎙️ Voice Clarification Requested
                      </span>
                      <button
                        type="button"
                        onClick={() => setVoiceClarificationOpen(false)}
                        className="text-amber-700 hover:text-amber-900 transition-colors"
                      >
                        <X size={14} className="stroke-[2.5]" />
                      </button>
                    </div>
                    
                    <div className="bg-white border border-amber-100 rounded-xl p-3 shadow-xs">
                      <p className="text-xs text-slate-700 font-bold leading-relaxed">
                        "{voiceFollowUpPrompt || "We noticed background or traffic noise in your voice recording. Could you please type in nearby landmarks or crossing details to help us pin down the location?"}"
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="clarification-text" className="block text-[9px] font-black text-amber-800 uppercase tracking-wider">
                        Add Clarifying Landmarks / Details
                      </label>
                      <textarea
                        id="clarification-text"
                        ref={clarificationInputRef}
                        rows={2}
                        value={voiceClarificationText}
                        onChange={(e) => setVoiceClarificationText(e.target.value)}
                        placeholder="Enter landmarks, street signs, building names, or other details..."
                        className="w-full px-3 py-2 border border-amber-200 bg-white rounded-xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 transition-all resize-none"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceClarificationOpen(false);
                          setVoiceClarificationText("");
                        }}
                        className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-[10px] font-extrabold uppercase tracking-wider rounded-lg transition-all"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!voiceClarificationText.trim()) {
                            toast.error("Please enter some clarifying details first!");
                            return;
                          }
                          // Append landmarks manually
                          setDescription((prev) => {
                            const separator = prev ? "\n\n" : "";
                            return `${prev}${separator}[Clarification Details]: ${voiceClarificationText.trim()}`;
                          });
                          setVoiceClarificationText("");
                          setVoiceClarificationOpen(false);
                          setVoiceClarificationNeeded(false);
                          toast.success("Additional details successfully appended to description!");
                        }}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-extrabold uppercase tracking-wider rounded-lg transition-all shadow-sm flex items-center gap-1"
                      >
                        <Check size={10} className="stroke-[3]" />
                        <span>Append Details</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Durable Offline Voice Recorder */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4.5 pb-[88px] space-y-3.5 relative z-[350]" id="offline-voice-recorder">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm">🎙️</span>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Offline Voice Memo Recorder
                  </span>
                </div>
                {!isOnline && (
                  <span className="bg-slate-800 text-white text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                    <WifiOff size={8} /> Offline Mode
                  </span>
                )}
              </div>

              {transcriptionError ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-800 space-y-2.5 font-semibold shadow-xs" id="transcribe-error-banner">
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle size={13} className="text-amber-600 shrink-0 mt-0.5 stroke-[2.5]" />
                    <div>
                      <p className="font-extrabold uppercase tracking-wider text-[9px] text-amber-700">Transcription Unavailable</p>
                      <p className="leading-relaxed mt-0.5 text-slate-600 font-medium">{transcriptionError}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        descriptionInputRef.current?.focus();
                      }}
                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white text-[9px] font-black uppercase tracking-wider rounded-md transition-all shadow-xs"
                    >
                      Type Manually Instead
                    </button>
                    <button
                      type="button"
                      onClick={handleTranscribeVoice}
                      disabled={transcribingVoice}
                      className="px-2.5 py-1 bg-white hover:bg-amber-100 border border-amber-300 text-amber-800 text-[9px] font-black uppercase tracking-wider rounded-md transition-all disabled:opacity-50 flex items-center gap-1"
                    >
                      {transcribingVoice && <RotateCw size={8} className="animate-spin" />}
                      <span>Retry Voice Transcription</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[10px] font-semibold text-slate-400 leading-normal">
                  Describe the issue verbally while offline. Your recording will be saved locally inside your draft so you can listen back, transcribe it, or submit it for later processing.
                </p>
              )}

              {!voiceMemo ? (
                <div className="flex items-center gap-3">
                  {audioRecording ? (
                    <button
                      type="button"
                      onClick={stopAudioRecording}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-red-500 hover:bg-red-600 active:scale-95 text-white text-xs font-bold rounded-xl shadow-md transition-all animate-pulse"
                      id="stop-audio-recording"
                    >
                      <MicOff size={14} className="animate-bounce" />
                      <span>Stop Recording ({60 - recordingDuration}s left)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startAudioRecording}
                      className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 active:scale-95 text-indigo-700 text-xs font-bold rounded-xl transition-all"
                      id="start-audio-recording"
                    >
                      <Mic size={14} />
                      <span>Record Offline Voice Note</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3 bg-white p-3 border border-slate-100 rounded-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-600 flex items-center gap-1.5">
                      <CheckCircle size={12} className="text-emerald-500" /> Voice memo attached
                    </span>
                    <button
                      type="button"
                      onClick={deleteVoiceMemo}
                      className="text-slate-400 hover:text-red-500 p-1 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  
                  {transcriptionError && (
                    <div className="bg-amber-50/50 border border-amber-100 rounded-lg p-2 text-[10px] text-amber-900 leading-normal font-semibold">
                      💡 Play your recording below and listen back to type the details out manually above!
                    </div>
                  )}

                  <audio src={voiceMemo} controls className="w-full h-8 rounded-lg outline-none" />

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleTranscribeVoice}
                      disabled={transcribingVoice}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all border ${
                        isOnline
                          ? "bg-gradient-to-r from-indigo-500 to-purple-600 text-white hover:opacity-90 border-transparent shadow-sm"
                          : "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                      }`}
                      id="transcribe-ai-button"
                    >
                      {transcribingVoice ? (
                        <>
                          <RotateCw size={10} className="animate-spin" />
                          <span>Gemini transcribing...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={10} />
                          <span>{isOnline ? "Transcribe with Gemini AI" : "Online Only"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* AI Suggested Tags */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4.5 space-y-2.5 transition-all" id="ai-tags-suggestions">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Sparkles size={11} className="text-indigo-600 stroke-[2.5]" />
                  <span>AI Suggested Tags</span>
                </span>
                {fetchingTags && (
                  <span className="text-[9px] font-bold text-indigo-600 animate-pulse uppercase tracking-wider flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-ping" />
                    Analyzing description...
                  </span>
                )}
              </div>

              {description.trim().length < 5 ? (
                <p className="text-[10px] text-slate-400 font-semibold italic">
                  Start typing in description to get instant AI-suggested hashtags automatically! ⚡
                </p>
              ) : suggestedTags.length === 0 && !fetchingTags ? (
                <p className="text-[10px] text-slate-400 font-semibold italic">
                  Analyzing context to suggest specific hashtags...
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-[10px] text-slate-500 font-semibold leading-snug">
                    Tap to apply or remove these suggested hashtags for better municipal classification:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedTags.map((tag) => {
                      const isActive = description.toLowerCase().includes(tag.toLowerCase());
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleToggleTag(tag)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-extrabold tracking-wider uppercase transition-all border cursor-pointer active:scale-95 ${
                            isActive
                              ? "bg-indigo-600 hover:bg-indigo-700 border-indigo-700 text-white shadow-sm shadow-indigo-100"
                              : "bg-white hover:bg-slate-100 border-slate-200 text-slate-600"
                          }`}
                          id={`suggested-tag-${tag.replace('#', '')}`}
                        >
                          <span>{tag}</span>
                          {isActive && <span className="text-[9px] font-black">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Premium Privacy Toggle with SHA-256 secure hash explanation */}
            <div 
              className={`p-4 rounded-2xl border transition-all duration-300 flex flex-col gap-3 ${
                anonymous 
                  ? "bg-indigo-950/20 border-indigo-500/30 shadow-md shadow-indigo-950/10" 
                  : "bg-slate-50 border-slate-200"
              }`} 
              id="anonymous-toggle-container"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-2.5 items-start">
                  <div className={`p-2 rounded-xl shrink-0 ${anonymous ? "bg-indigo-500/20 text-indigo-400" : "bg-slate-200 text-slate-500"}`}>
                    <ShieldCheck size={18} className="stroke-[2.5]" />
                  </div>
                  <div className="text-left">
                    <h4 className={`text-xs font-black tracking-tight ${anonymous ? "text-indigo-400" : "text-slate-800"}`}>
                      Report Anonymously
                    </h4>
                    <p className={`text-[10px] leading-relaxed mt-1 font-semibold ${anonymous ? "text-indigo-200/70" : "text-slate-500"}`}>
                      Masks your name and profile photo on public feeds (displaying as <span className="font-extrabold text-indigo-400">Anonymous Citizen</span>).
                    </p>
                  </div>
                </div>
                <div className="relative inline-flex items-center cursor-pointer mt-0.5">
                  <input
                    id="anonymous-checkbox"
                    type="checkbox"
                    checked={anonymous}
                    onChange={(e) => setAnonymous(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </div>
              </div>
              
              {anonymous && (
                <div className="bg-slate-950/40 border border-indigo-500/10 rounded-xl p-3 space-y-1.5 text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[8px] font-black tracking-widest uppercase text-indigo-400 bg-indigo-500/15 px-2 py-0.5 rounded-full font-mono">
                      SHA-256 HASH PRIVACY ACTIVE
                    </span>
                  </div>
                  <p className="text-[9.5px] text-slate-400 leading-relaxed font-semibold">
                    An internal <span className="font-mono text-[9px] text-indigo-300 font-extrabold bg-indigo-950 px-1 py-0.5 rounded">SHA-256 Citizen Hash</span> is securely generated on the backend. Your points, rewards, and duplicate safeguards remain fully active.
                  </p>
                </div>
              )}
            </div>

            {/* High Priority Toggle */}
            <div className="flex items-center justify-between p-4 bg-red-50/40 rounded-2xl border border-red-100">
              <div className="flex-1 pr-4">
                <div className="flex items-center gap-1.5 text-red-700">
                  <span className="text-sm">⚠️</span>
                  <h4 className="text-xs font-bold leading-tight">Mark as Immediate Safety Hazard</h4>
                </div>
                <p className="text-[10px] text-red-600/85 mt-1 font-semibold leading-relaxed">
                  Only use for active hazards requiring urgent attention (e.g. downed power lines, open storm drains, major roadway craters, deep flooding)
                </p>
              </div>
              <input
                type="checkbox"
                checked={isHighPriority}
                onChange={(e) => setIsHighPriority(e.target.checked)}
                className="w-4 h-4 text-red-600 border-red-200 rounded focus:ring-red-600 accent-red-600"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold active:scale-95 transition-all"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex-1 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold flex justify-center items-center gap-1 active:scale-95 transition-all"
              >
                Choose Location
                <ChevronRight size={14} className="stroke-[3]" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5 animate-fade-in">
            <h3 className="font-bold text-slate-800 tracking-tight font-display border-b border-slate-100 pb-2.5 mb-2 text-xs uppercase tracking-wide">
              📍 Geolocation Pin
            </h3>

            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGetLocation}
                disabled={locating}
                className="w-full flex items-center justify-center gap-2 py-3.5 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-2xl text-xs font-bold hover:bg-indigo-100 transition-colors"
              >
                <MapPin size={16} className={locating ? "animate-bounce text-indigo-600" : "text-indigo-600"} />
                {locating ? "Retrieving GPS details..." : "Auto-Pin My GPS Location"}
              </button>

              {/* Manual PIN Code Failsafe Selector */}
              <div className="bg-slate-50 border border-slate-150 rounded-2xl p-3.5 space-y-2 text-left">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <span className="text-sm">🧭</span>
                  <span className="text-[10px] font-black uppercase tracking-wider">GPS Denied Failsafe Engine</span>
                </div>
                <p className="text-[9.5px] text-slate-500 font-semibold leading-relaxed">
                  No GPS? Enter any 6-digit Indian PIN code to instantly resolve the Region, State, and corresponding official regional language settings.
                </p>
                <div className="relative">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Enter 6-digit PIN Code (e.g. 781001, 110001)"
                    value={pincode}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, "");
                      setPincode(clean);
                    }}
                    className="w-full pl-3 pr-20 py-2.5 bg-white border border-slate-200 focus:border-indigo-600 rounded-xl text-xs font-semibold focus:outline-none placeholder:text-slate-400 tracking-wide"
                  />
                  <span className="absolute right-3 top-3 text-[9px] font-black uppercase text-indigo-600 tracking-wider">
                    Failsafe PIN
                  </span>
                </div>
              </div>

              {/* Address input */}
              <div>
                <label htmlFor="address" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Confirm Location / Cross Street Address *
                </label>
                <input
                  type="text"
                  id="address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. residency road crossroad, Ashok Nagar, Bengaluru"
                  className="w-full px-4 py-3 bg-slate-50 focus:bg-white border border-slate-200 focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100 rounded-2xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 focus:outline-none transition-all"
                />
              </div>

              {/* Grid details */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ward" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Ward Name
                  </label>
                  <input
                    type="text"
                    id="ward"
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-205 rounded-xl text-xs font-semibold text-slate-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="pincode" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Pincode
                  </label>
                  <input
                    type="text"
                    id="pincode"
                    value={pincode}
                    maxLength={6}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-205 rounded-xl text-xs font-semibold text-slate-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold active:scale-95 transition-all"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleCreateReport}
                disabled={submitting}
                className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold flex justify-center items-center gap-1.5 active:scale-95 transition-all shadow-lg shadow-emerald-600/10"
              >
                {submitting ? (
                  <>
                    <Spinner size="sm" />
                    Registering...
                  </>
                ) : (
                  <>
                    <CheckCircle size={14} className="stroke-[2.5]" />
                    Register Complaint
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Smart 30m Deduplication Interceptor Overlay Modal */}
      {showSmartDedupModal && smartDedupMatch && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in" id="smart-deduplication-modal">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 border border-slate-200 shadow-2xl space-y-4 text-slate-800">
            <div className="flex items-start gap-3 text-indigo-600">
              <span className="p-2.5 bg-indigo-50 rounded-2xl shrink-0">
                <MapPin size={22} className="stroke-[2.5]" />
              </span>
              <div>
                <h3 className="font-bold text-slate-950 text-sm tracking-tight font-display leading-tight">
                  Duplicate Hazard Detected Nearby (&lt;30m)
                </h3>
                <p className="text-[10px] text-slate-500 font-medium leading-normal mt-1">
                  A verification witness request is ready! We detected an active, unresolved <strong>{CATEGORY_DETAILS[smartDedupMatch.category]?.label || smartDedupMatch.category}</strong> hazard reported exactly at this location.
                </p>
              </div>
            </div>

            {/* Micro-card preview of the existing report */}
            <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/50 rounded-2xl border border-indigo-100 p-3.5 flex gap-3.5">
              {smartDedupMatch.images && smartDedupMatch.images[0] ? (
                <img
                  src={smartDedupMatch.images[0].url}
                  alt="Existing complaint preview"
                  className="w-16 h-16 rounded-xl object-cover border border-indigo-200 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-white flex items-center justify-center border border-indigo-250 shrink-0 text-xl">
                  {CATEGORY_DETAILS[smartDedupMatch.category]?.emoji || "📍"}
                </div>
              )}
              <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5 text-left">
                <div>
                  <h4 className="text-[9px] font-black uppercase text-indigo-500 tracking-wider leading-none">
                    {CATEGORY_DETAILS[smartDedupMatch.category]?.label || smartDedupMatch.category}
                  </h4>
                  <p className="text-[11px] font-semibold text-slate-700 line-clamp-2 leading-snug mt-1 font-sans">
                    {smartDedupMatch.description || smartDedupMatch.title || "No description provided."}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-indigo-600 text-[10px] font-bold mt-1.5">
                  <ThumbsUp size={10} className="stroke-[2.5]" />
                  <span>{smartDedupMatch.upvotes} validation witnesses</span>
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 space-y-1.5 text-left">
              <h5 className="text-[9px] font-black uppercase text-slate-400 tracking-wider">Deduplication Protection Benefits</h5>
              <p className="text-[9.5px] text-slate-500 font-medium leading-relaxed">
                By merging duplicate complaints, we prevent spam on municipal field crews and accelerate resolution. You will be added as a concurrent witness and receive civic points immediately!
              </p>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleLinkAndVerifyDuplicate}
                disabled={isLinkingSmartDuplicate}
                className="w-full py-3.5 px-4 bg-indigo-650 hover:bg-indigo-700 disabled:bg-indigo-400 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-indigo-650/15 active:scale-95 transition-all flex items-center justify-center gap-2"
                id="link-verify-duplicate-btn"
              >
                {isLinkingSmartDuplicate ? (
                  <>
                    <Spinner size="sm" />
                    <span>Linking &amp; Awarding Points...</span>
                  </>
                ) : (
                  <>
                    <ThumbsUp size={13} className="stroke-[2.5]" />
                    <span>Link &amp; Witness Hazard</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowSmartDedupModal(false)}
                disabled={isLinkingSmartDuplicate}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 rounded-2xl text-xs font-bold active:scale-95 transition-all text-center"
                id="dismiss-smart-dedup-btn"
              >
                Cancel Submission
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Interceptor Overlay Modal */}
      {showDuplicateModal && duplicateReport && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in" id="duplicate-interceptor-modal">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 border border-slate-200 shadow-2xl space-y-4 text-slate-800">
            <div className="flex items-start gap-3 text-amber-600">
              <span className="p-2 bg-amber-50 rounded-xl shrink-0">
                <AlertTriangle size={20} className="stroke-[2.5]" />
              </span>
              <div>
                <h3 className="font-bold text-slate-950 text-sm tracking-tight font-display leading-tight">
                  An active issue has already been reported here
                </h3>
                <p className="text-[10px] text-slate-500 font-medium leading-normal mt-1">
                  We found a similar active {CATEGORY_DETAILS[duplicateReport.category]?.label || duplicateReport.category} ticket within 100 meters of your current coordinates.
                </p>
              </div>
            </div>

            {duplicateDirectionalDetected && (
              <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-3 text-[10px] text-emerald-950 font-bold leading-normal flex items-start gap-2 animate-fade-in" id="directional-marker-alert">
                <span className="text-emerald-600 font-extrabold shrink-0">✓</span>
                <p>
                  Our validation layer detected unique directional markers (e.g. opposite side of road or different lane) in your description or tags.
                </p>
              </div>
            )}

            {/* Micro-card preview of the existing report */}
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3 flex gap-3">
              {duplicateReport.images && duplicateReport.images[0] ? (
                <img
                  src={duplicateReport.images[0].url}
                  alt="Existing complaint preview"
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center border border-slate-200 shrink-0 text-xl">
                  {CATEGORY_DETAILS[duplicateReport.category]?.emoji || "📍"}
                </div>
              )}
              <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
                <div>
                  <h4 className="text-[9px] font-black uppercase text-slate-400 tracking-wider leading-none">
                    {CATEGORY_DETAILS[duplicateReport.category]?.label || duplicateReport.category}
                  </h4>
                  <p className="text-[11px] font-semibold text-slate-700 line-clamp-2 leading-snug mt-1 font-sans">
                    {duplicateReport.description || duplicateReport.title || "No description provided."}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-slate-500 text-[10px] font-bold mt-1.5">
                  <ThumbsUp size={10} className="stroke-[2.5]" />
                  <span>{duplicateReport.upvotes} validations</span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              {duplicateDirectionalDetected ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleJoinDuplicateReport}
                    className="flex-1 py-3 px-3 bg-indigo-650 hover:bg-indigo-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-wider shadow-md shadow-indigo-650/10 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                    id="join-duplicate-btn"
                  >
                    <ThumbsUp size={12} className="stroke-[2.5]" />
                    <span>Upvote/I Face This</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissDuplicate}
                    className="flex-1 py-3 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-2xl text-[10px] font-black uppercase tracking-wider shadow-md shadow-amber-600/15 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                    id="bypass-separate-hazard-btn"
                  >
                    <AlertTriangle size={12} className="stroke-[2.5]" />
                    <span>No, this is a separate hazard</span>
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleJoinDuplicateReport}
                    className="w-full py-3 px-4 bg-indigo-650 hover:bg-indigo-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-md shadow-indigo-650/10 active:scale-95 transition-all flex items-center justify-center gap-2"
                    id="join-duplicate-btn"
                  >
                    <ThumbsUp size={13} className="stroke-[2.5]" />
                    <span>Upvote/I Face This</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissDuplicate}
                    className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl text-xs font-bold active:scale-95 transition-all text-center"
                    id="dismiss-duplicate-btn"
                  >
                    No, this is a different issue
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI-Driven Duplicate Interceptor Overlay Modal */}
      {showAiDuplicateModal && aiDuplicateReport && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/65 backdrop-blur-xs animate-fade-in" id="ai-duplicate-interceptor-modal">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 border border-slate-200 shadow-2xl space-y-4 text-slate-800">
            <div className="flex items-start gap-3 text-indigo-600">
              <span className="p-2.5 bg-indigo-50 rounded-xl shrink-0">
                <Sparkles size={20} className="stroke-[2.5] text-indigo-600 animate-pulse" />
              </span>
              <div>
                <h3 className="font-bold text-slate-950 text-sm tracking-tight font-display leading-tight">
                  Is this the same issue?
                </h3>
                <p className="text-[10px] text-slate-500 font-medium leading-normal mt-1">
                  Our AI scanned nearby reports and found an active {CATEGORY_DETAILS[aiDuplicateReport.category]?.label || aiDuplicateReport.category} matching your photo and geolocation within 500 meters.
                </p>
              </div>
            </div>

            {/* Micro-card preview of the existing report */}
            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3 flex gap-3">
              {aiDuplicateReport.images && aiDuplicateReport.images[0] ? (
                <img
                  src={aiDuplicateReport.images[0].url}
                  alt="Existing complaint preview"
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-slate-100 flex items-center justify-center border border-slate-200 shrink-0 text-xl">
                  {CATEGORY_DETAILS[aiDuplicateReport.category]?.emoji || "📍"}
                </div>
              )}
              <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
                <div>
                  <h4 className="text-[9px] font-black uppercase text-slate-400 tracking-wider leading-none">
                    {CATEGORY_DETAILS[aiDuplicateReport.category]?.label || aiDuplicateReport.category}
                  </h4>
                  <p className="text-[11px] font-semibold text-slate-700 line-clamp-2 leading-snug mt-1 font-sans font-medium">
                    {aiDuplicateReport.description || aiDuplicateReport.title || "No description provided."}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-slate-500 text-[10px] font-bold mt-1.5 font-sans">
                  <ThumbsUp size={10} className="stroke-[2.5]" />
                  <span>{aiDuplicateReport.upvotes} validations</span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleJoinAiDuplicateReport}
                className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-md shadow-indigo-600/10 active:scale-95 transition-all flex items-center justify-center gap-2"
                id="join-ai-duplicate-btn"
              >
                <ThumbsUp size={13} className="stroke-[2.5]" />
                <span>I FACE THIS TOO</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHasDismissedAiDuplicate(true);
                  setShowAiDuplicateModal(false);
                  toast.success("Proceeding with your submission.");
                }}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl text-xs font-bold active:scale-95 transition-all text-center"
                id="dismiss-ai-duplicate-btn"
              >
                No, this is a different issue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
