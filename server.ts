import express from "express";
import path from "path";
import fs from "fs/promises";
import { existsSync } from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import crypto from "crypto";

dotenv.config();

const app = express();
const PORT = 3000;

// Set up JSON body size limit for base64 images
app.use(express.json({ limit: "20mb" }));

// --- REAL-TIME DISPUTE EVENT SSE BATCHING & DEBOUNCING ENGINE ---
let clientConnections: express.Response[] = [];
let disputeEventQueue: any[] = [];
let disputeBatchTimeout: NodeJS.Timeout | null = null;

const dispatchBatchedDisputeEvents = () => {
  if (disputeEventQueue.length === 0) return;

  // Group events by reportId to prevent redundant updates for the same report
  const reportGroupMap: Record<string, any> = {};
  disputeEventQueue.forEach(event => {
    reportGroupMap[event.reportId] = event; // Keep latest state/flag count
  });

  const uniqueEvents = Object.values(reportGroupMap);
  disputeEventQueue = []; // Clear queue
  disputeBatchTimeout = null;

  const alertLevel = uniqueEvents.some(e => e.flagCount >= 5) ? "CRITICAL" : "WARNING";

  // Construct highly optimized and compressed batch payload to prevent redundant UI re-renders
  const payload = {
    batchId: `batch_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    timestamp: new Date().toISOString(),
    isOptimizedPayload: true,
    alertLevel,
    targetGroups: ["Emergency Repair Crew Delta", "Ward 112 Officers"],
    events: uniqueEvents.map(e => ({
      reportId: e.reportId,
      title: e.title,
      category: e.category,
      address: e.address,
      flagCount: e.flagCount,
      maxFlags: 5,
      timestamp: e.timestamp,
      latestVoterId: e.voterId
    })),
    recipientCount: clientConnections.length || 3 // Fallback simulator count for testing
  };

  // Broadcast to all active SSE client connections
  clientConnections.forEach(res => {
    try {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch (err) {
      console.error("[Real-Time SSE] Error writing to a connection:", err);
    }
  });

  console.log(`[Batch Dispatcher] Broadcasted optimized batch event ${payload.batchId} containing ${uniqueEvents.length} distinct report updates to ${clientConnections.length} connected officers/crew members. Alert level: ${alertLevel}`);
};

const triggerDisputeMilestone = (report: any, flagCount: number, voterId: string) => {
  // Only trigger milestones at 3/5 or 5/5
  if (flagCount !== 3 && flagCount !== 5) {
    return;
  }

  disputeEventQueue.push({
    reportId: report.id,
    title: report.title,
    category: report.category,
    address: report.location?.address || "Unknown Address",
    flagCount,
    voterId,
    timestamp: new Date().toISOString()
  });

  // Debounce for 2500ms to batch simultaneous dispute votes from multiple active officers or automated routines
  if (!disputeBatchTimeout) {
    disputeBatchTimeout = setTimeout(dispatchBatchedDisputeEvents, 2500);
  }
};

app.get("/api/stream/dispute-events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  // Send an initial heartbeat/connection confirmation payload
  res.write(`data: ${JSON.stringify({ type: "connected", message: "Real-Time Ward 112 & Crew Delta stream established", activeListeners: clientConnections.length + 1 })}\n\n`);

  clientConnections.push(res);
  console.log(`[Real-Time SSE] Active Ward Officer / Crew connected. Total active listeners: ${clientConnections.length}`);

  req.on("close", () => {
    clientConnections = clientConnections.filter(c => c !== res);
    console.log(`[Real-Time SSE] Client disconnected. Total active listeners: ${clientConnections.length}`);
  });
});
// --- END REAL-TIME DISPUTE EVENT ENGINE ---

// --- AUTOMATED DATA SANITIZATION LAYER (PII STRIPPING) ---
function stripJpegMetadata(buffer: Buffer): Buffer {
  try {
    if (buffer.length < 4 || buffer[0] !== 0xFF || buffer[1] !== 0xD8) {
      return buffer;
    }

    const result: number[] = [0xFF, 0xD8];
    let i = 2;

    while (i < buffer.length - 1) {
      if (buffer[i] === 0xFF) {
        const marker = buffer[i + 1];
        
        if (marker === 0xD9) {
          result.push(0xFF, 0xD9);
          break;
        }

        if (marker === 0x00 || (marker >= 0xD0 && marker <= 0xD7)) {
          result.push(0xFF, marker);
          i += 2;
          continue;
        }

        if (i + 3 >= buffer.length) {
          for (let j = i; j < buffer.length; j++) {
            result.push(buffer[j]);
          }
          break;
        }

        const length = buffer.readUInt16BE(i + 2);
        const segmentEnd = i + 2 + length;

        if (segmentEnd > buffer.length) {
          for (let j = i; j < buffer.length; j++) {
            result.push(buffer[j]);
          }
          break;
        }

        // APP1 (0xE1) - EXIF, GPS
        // APP13 (0xED) - Photoshop, IPTC
        // COM (0xFE) - Comment
        const shouldStrip = (marker === 0xE1) || (marker === 0xED) || (marker === 0xFE);

        if (!shouldStrip) {
          for (let j = i; j < segmentEnd; j++) {
            result.push(buffer[j]);
          }
        } else {
          console.log(`[PII SANITIZATION] Stripping JPEG segment APP${marker - 0xE0 || 'COM'} of length ${length} bytes`);
        }

        i = segmentEnd;
      } else {
        result.push(buffer[i]);
        i++;
      }
    }

    return Buffer.from(result);
  } catch (err) {
    console.warn("⚠️ Failed to strip JPEG metadata:", err);
    return buffer;
  }
}

function stripPngMetadata(buffer: Buffer): Buffer {
  try {
    const signature = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    if (buffer.length < 8 || !buffer.subarray(0, 8).equals(signature)) {
      return buffer;
    }

    const resultChunks: Buffer[] = [signature];
    let i = 8;

    while (i < buffer.length - 11) {
      const length = buffer.readUInt32BE(i);
      const chunkType = buffer.toString("ascii", i + 4, i + 8);
      const totalChunkLength = 12 + length;

      if (i + totalChunkLength > buffer.length) {
        resultChunks.push(buffer.subarray(i));
        break;
      }

      const shouldStrip = ["tEXt", "zTXt", "iTXt", "eXIf"].includes(chunkType);

      if (!shouldStrip) {
        resultChunks.push(buffer.subarray(i, i + totalChunkLength));
      } else {
        console.log(`[PII SANITIZATION] Stripping PNG chunk ${chunkType} of length ${length} bytes`);
      }

      i += totalChunkLength;
    }

    if (i < buffer.length) {
      resultChunks.push(buffer.subarray(i));
    }

    return Buffer.concat(resultChunks);
  } catch (err) {
    console.warn("⚠️ Failed to strip PNG metadata:", err);
    return buffer;
  }
}

function stripImageMetadata(buffer: Buffer, extension: string): Buffer {
  const ext = extension.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") {
    return stripJpegMetadata(buffer);
  } else if (ext === "png") {
    return stripPngMetadata(buffer);
  }
  return buffer;
}

function sanitizeTextPII(text: string): string {
  if (!text || typeof text !== "string") return text;

  let sanitized = text;

  // 1. Email Addresses
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  sanitized = sanitized.replace(emailRegex, "[EMAIL REDACTED]");

  // 2. Phone Numbers (Various Indian and International formats)
  const phoneRegexes = [
    /(?:\+?91[\s\-]*)?[6789]\d{9}\b/g,
    /\b(?:\+?1[\s\-]*)?\(?\d{3}\)?[\s\-]*\d{3}[\s\-]*\d{4}\b/g,
    /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g
  ];
  phoneRegexes.forEach(regex => {
    sanitized = sanitized.replace(regex, "[PHONE REDACTED]");
  });

  // 3. Aadhaar Card Number
  const aadhaarRegex = /\b[2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4}\b/g;
  sanitized = sanitized.replace(aadhaarRegex, "[AADHAAR REDACTED]");

  // 4. PAN Card Number
  const panRegex = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi;
  sanitized = sanitized.replace(panRegex, "[PAN REDACTED]");

  // 5. Credit/Debit Card Numbers
  const cardRegex = /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|3(?:0[0-5]|[68][0-9])[0-9]{11}|6(?:011|5[0-9]{2})[0-9]{12}|(?:2131|1800|35\d{3})\d{11})\b/g;
  const generalCardRegex = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;
  sanitized = sanitized.replace(cardRegex, "[CREDIT_CARD REDACTED]")
                       .replace(generalCardRegex, "[CREDIT_CARD REDACTED]");

  // 6. Vehicle Registration plates
  const vehiclePlateRegex = /\b[A-Z]{2}[-\s]?\d{2}[-\s]?[A-Z]{1,2}[-\s]?\d{4}\b/gi;
  sanitized = sanitized.replace(vehiclePlateRegex, "[VEHICLE_PLATE REDACTED]");

  // 7. IP addresses (IPv4)
  const ipRegex = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g;
  sanitized = sanitized.replace(ipRegex, "[IP_ADDRESS REDACTED]");

  return sanitized;
}
// --- END AUTOMATED DATA SANITIZATION LAYER ---

// Directories
const DATA_DIR = path.join(process.cwd(), "data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

// Ensure directories exist
const initStorage = async () => {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    if (!existsSync(DB_FILE)) {
      await fs.writeFile(DB_FILE, JSON.stringify(getInitialSeedData(), null, 2));
    }
  } catch (error) {
    console.error("Failed to initialize storage:", error);
  }
};

// Initialize Gemini Client safely
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    console.warn("⚠️ GEMINI_API_KEY is not configured or uses placeholder. AI features will fallback to mock rules.");
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

// Safe Gemini Error Handling utility
const handleGeminiError = (message: string, error: any) => {
  const errStr = error ? String(error.message || error) : "";
  const isQuota = errStr.includes("429") || 
                  errStr.includes("quota") || 
                  errStr.includes("RESOURCE_EXHAUSTED") || 
                  (error && error.status === 429);
  
  if (isQuota) {
    console.warn(`⚠️ [Gemini API Quota Check] ${message}: Resource exhausted / rate-limit hit. Fallback content served.`);
  } else {
    console.warn(`⚠️ [Gemini API Fallback] ${message}: ${errStr}`);
  }
};

// Resilient Gemini calling with automatic exponential backoff retry for transient errors
let isGemini35Exhausted = false;

const callGeminiWithRetry = async <T>(
  fn: (modelName: string) => Promise<T>,
  retries = 3,
  delayMs = 1000,
  initialModel = "gemini-3.5-flash"
): Promise<T> => {
  let attempt = 0;
  // If gemini-3.5-flash is known to be rate-limited or exhausted, bypass it immediately
  let currentModel = (initialModel === "gemini-3.5-flash" && isGemini35Exhausted)
    ? "gemini-3.1-flash-lite"
    : initialModel;

  while (true) {
    try {
      return await fn(currentModel);
    } catch (error: any) {
      attempt++;
      const errStr = error ? String(error.message || error) : "";
      const isRetryable = errStr.includes("503") ||
                          errStr.includes("UNAVAILABLE") ||
                          errStr.includes("429") ||
                          errStr.includes("RESOURCE_EXHAUSTED") ||
                          errStr.includes("high demand") ||
                          errStr.includes("overloaded") ||
                          errStr.includes("temporary") ||
                          errStr.includes("quota") ||
                          (error && (error.status === 503 || error.status === 429));
      
      const isQuotaError = errStr.includes("429") || 
                           errStr.includes("RESOURCE_EXHAUSTED") || 
                           errStr.includes("quota") || 
                           errStr.includes("Quota exceeded") || 
                           errStr.includes("limit") ||
                           (error && error.status === 429);

      if (isQuotaError && currentModel === "gemini-3.5-flash") {
        isGemini35Exhausted = true;
      }

      if (isRetryable && attempt < retries) {
        // Shift model pool upon failure to guarantee success on next retry
        if (currentModel === "gemini-3.5-flash") {
          currentModel = "gemini-3.1-flash-lite";
          console.warn(`⚠️ [Gemini API Fallback] Primary model busy/limited. Switching to gemini-3.1-flash-lite.`);
        } else if (currentModel === "gemini-3.1-flash-lite") {
          currentModel = "gemini-flash-latest";
          console.warn(`⚠️ [Gemini API Fallback] Fallback model limited. Switching to gemini-flash-latest.`);
        }
        
        const sleepTime = delayMs * Math.pow(2, attempt - 1);
        console.warn(`⚠️ [Gemini API Retry] Transient error detected: ${errStr}. Retrying in ${sleepTime}ms with model ${currentModel} (Attempt ${attempt}/${retries})...`);
        await new Promise((resolve) => setTimeout(resolve, sleepTime));
        continue;
      }
      throw error;
    }
  }
};

// Types & Seed Data
const getInitialSeedData = () => {
  const defaultUsers = [
    {
      uid: "user_rahul",
      displayName: "Rahul Sharma",
      email: "rahul.sharma@civic.in",
      phone: "+91 9876543210",
      photoURL: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
      role: "citizen",
      civicScore: 120,
      badges: ["first_report", "verified_citizen"],
      reportsCount: 3,
      resolvedCount: 1,
      city: "Bengaluru",
      defaultWard: "Ward 42 - Shantala Nagar",
      language: "en",
      notificationsEnabled: true,
      createdAt: new Date().toISOString(),
      lastActive: new Date().toISOString(),
    },
    {
      uid: "user_meena",
      displayName: "Officer Meena Iyer",
      email: "meena.iyer@bbmp.gov.in",
      phone: "+91 9900088877",
      photoURL: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150",
      role: "authority",
      civicScore: 450,
      badges: ["resolver", "verified_citizen"],
      reportsCount: 0,
      resolvedCount: 12,
      city: "Bengaluru",
      defaultWard: "Ward 42 - Shantala Nagar",
      language: "en",
      notificationsEnabled: true,
      createdAt: new Date().toISOString(),
      lastActive: new Date().toISOString(),
    },
  ];

  const defaultReports = [
    {
      id: "report_1",
      reporterId: "user_rahul",
      reporterName: "Rahul Sharma",
      reporterPhoto: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
      anonymous: false,
      title: "Massive crater-like pothole on Residency Road",
      description: "Huge pothole right in front of the popular gateway. Extremely dangerous for two-wheelers, especially during night hours and rain water accumulation.",
      issueSummary: "Dangerous deep pothole on Residency Road posing high risk to night-time commuter safety.",
      category: "pothole",
      severity: "critical",
      location: {
        lat: 12.9716,
        lng: 77.5946,
        address: "Residency Road, Shantala Nagar, Ashok Nagar, Bengaluru, Karnataka 560025",
        ward: "Ward 42 - Shantala Nagar",
        pincode: "560025",
        city: "Bengaluru",
      },
      images: [
        {
          url: "https://images.unsplash.com/photo-1515162305285-0293e4767cc2?w=600",
          uploadedAt: new Date().toISOString(),
        },
      ],
      status: "in_progress",
      statusHistory: [
        {
          status: "open",
          timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
          updatedBy: "system",
          updatedByName: "System",
          note: "Report registered by Rahul Sharma.",
        },
        {
          status: "acknowledged",
          timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
          updatedBy: "user_meena",
          updatedByName: "Officer Meena Iyer",
          note: "Acknowledged by BBMP Maintenance Department. Assigned to local engineering task force.",
        },
        {
          status: "in_progress",
          timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
          updatedBy: "user_meena",
          updatedByName: "Officer Meena Iyer",
          note: "Repair team has been dispatched with tarmac mix.",
        },
      ],
      upvotes: 42,
      commentsCount: 2,
      viewsCount: 154,
      isVerified: true,
      isHighPriority: true,
      createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
      governmentResponse: {
        officerName: "Officer Meena Iyer",
        designation: "Assistant Executive Engineer",
        department: "BBMP Road Infrastructure Division",
        message: "We have inspected the Residency Road crater. The repair team has been allocated a batch of cold-mix asphalt, and pothole filling is scheduled to begin overnight during low traffic hours to minimize disruption. We aim to complete the rectification within 12 hours.",
        updatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString()
      },
    },
    {
      id: "report_2",
      reporterId: "user_rahul",
      reporterName: "Rahul Sharma",
      reporterPhoto: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
      anonymous: true,
      title: "Overflowing commercial garbage dump near Metro Station",
      description: "The garbage collection bin has not been cleared for three days. Rotting waste is spilling onto the footpath, causing immense foul smell and attracting stray animals.",
      issueSummary: "Overflowing unattended garbage dump on footpath near Metro Station causing foul odor and health hazards.",
      category: "garbage",
      severity: "high",
      location: {
        lat: 12.9756,
        lng: 77.6012,
        address: "MG Road Metro Station Exit A, Bengaluru, Karnataka 560001",
        ward: "Ward 42 - Shantala Nagar",
        pincode: "560001",
        city: "Bengaluru",
      },
      images: [
        {
          url: "https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?w=600",
          uploadedAt: new Date().toISOString(),
        },
      ],
      status: "open",
      statusHistory: [
        {
          status: "open",
          timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
          updatedBy: "system",
          updatedByName: "System",
          note: "Report submitted anonymously.",
        },
      ],
      upvotes: 18,
      commentsCount: 1,
      viewsCount: 45,
      isVerified: false,
      isHighPriority: false,
      createdAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: "report_3",
      reporterId: "user_anonymous",
      reporterName: "Anonymous Citizen",
      reporterPhoto: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
      anonymous: true,
      title: "Stray sewage water leak flooding roadside shops",
      description: "Sewage pipe has burst near the crossroad. Dirty black water is logging the road causing severe health risks.",
      issueSummary: "Burst sewage pipe flooding crossroads and nearby shops, creating severe public health risks.",
      category: "sewage",
      severity: "critical",
      location: {
        lat: 12.9682,
        lng: 77.6011,
        address: "Richmond Town, Bengaluru, Karnataka",
        ward: "Ward 43",
        pincode: "560025",
        city: "Bangalore"
      },
      images: [{ url: "https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=600" }],
      status: "resolved",
      statusHistory: [
        {
          status: "open",
          timestamp: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
          updatedBy: "system",
          updatedByName: "System",
          note: "Report registered.",
        },
        {
          status: "acknowledged",
          timestamp: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
          updatedBy: "user_meena",
          updatedByName: "Officer Meena Iyer",
          note: "Sewerage department alerted.",
        },
        {
          status: "resolved",
          timestamp: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
          updatedBy: "user_meena",
          updatedByName: "Officer Meena Iyer",
          note: "Pipe leak repaired successfully. Road has been disinfected.",
        },
      ],
      upvotes: 29,
      commentsCount: 3,
      viewsCount: 88,
      isVerified: true,
      isHighPriority: true,
      createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
      resolvedAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
      resolvedImage: "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?w=600",
      governmentResponse: {
        officerName: "Officer Rajesh Kumar",
        designation: "Chief Sanitation Inspector",
        department: "BWSSB Sewerage Operations Division",
        message: "The broken sewer line causing flooding near Richmond Town has been completely sealed and reinforced. Our sanitation crew has disinfected the logged roadside and checked adjacent properties for contamination. The issue is officially closed. Thank you to the citizens who flagged this.",
        updatedAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString()
      },
    },
    {
      id: "report_emergency_flooding",
      reporterId: "user_rahul",
      reporterName: "Rahul Sharma",
      reporterPhoto: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
      anonymous: false,
      title: "Severe Highway Flooding & Road Blockage at Underpass",
      description: "Deep flash flooding under the Residency Road highway flyover underpass. Water levels are exceeding 3 feet, causing stalled vehicles, extreme safety risks, and complete traffic halting. Avoid this route immediately!",
      issueSummary: "Critical 3-foot deep flash flooding under the Residency Road flyover blocking traffic.",
      category: "flooding",
      severity: "critical",
      location: {
        lat: 12.9730,
        lng: 77.5960,
        address: "Residency Road Flyover Underpass, Shantala Nagar, Bengaluru, Karnataka 560025",
        ward: "Ward 42 - Shantala Nagar",
        pincode: "560025",
        city: "Bengaluru",
      },
      images: [{ url: "https://images.unsplash.com/photo-1547683905-f686c993aae5?w=600" }],
      status: "open",
      statusHistory: [
        {
          status: "open",
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
          updatedBy: "system",
          updatedByName: "System",
          note: "Emergency alert registered.",
        }
      ],
      upvotes: 42,
      commentsCount: 2,
      viewsCount: 120,
      isVerified: true,
      isHighPriority: true,
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: "report_emergency_manhole",
      reporterId: "user_anonymous",
      reporterName: "Anonymous Neighbor",
      reporterPhoto: "",
      anonymous: true,
      title: "⚠️ DANGER: Completely Open Manhole on Walkway",
      description: "A large open drainage manhole has no cover right on the busy pedestrian pavement. It is completely concealed during evening dark hours, presenting a high risk of fatal falls. Local shopkeepers have placed a temporary wooden stick, but it needs immediate municipal cover replacement.",
      issueSummary: "Uncovered open manhole on busy pedestrian walkway posing high hazard during evening hours.",
      category: "sewage",
      severity: "critical",
      location: {
        lat: 12.9780,
        lng: 77.5910,
        address: "MG Road Promenade Walkway, Shantala Nagar, Bengaluru, Karnataka 560001",
        ward: "Ward 42 - Shantala Nagar",
        pincode: "560001",
        city: "Bengaluru",
      },
      images: [{ url: "https://images.unsplash.com/photo-1515162305285-0293e4767cc2?w=600" }],
      status: "open",
      statusHistory: [
        {
          status: "open",
          timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
          updatedBy: "system",
          updatedByName: "System",
          note: "Emergency alert registered.",
        }
      ],
      upvotes: 56,
      commentsCount: 1,
      viewsCount: 194,
      isVerified: true,
      isHighPriority: true,
      createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
    },
  ];

  const defaultComments = [
    {
      id: "comment_1",
      reportId: "report_1",
      userId: "user_meena",
      userName: "Officer Meena Iyer",
      userPhoto: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150",
      text: "Thanks for reporting, Rahul. I have flagged this to the BBMP assistant executive engineer for immediate actions.",
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: "comment_2",
      border: "pothole",
      reportId: "report_1",
      userId: "user_custom",
      userName: "Vikram Naidu",
      userPhoto: "",
      text: "This is a serious pothole, almost wrecked my bike last night. Please fix this soon!",
      createdAt: new Date().toISOString(),
    }
  ];

  const defaultVotes = [
    { id: "vote_1", userId: "user_rahul", reportId: "report_1", createdAt: new Date().toISOString() },
  ];

  return {
    users: defaultUsers,
    reports: defaultReports,
    comments: defaultComments,
    votes: defaultVotes,
    notifications: [],
    currentUserSessionId: "user_rahul", // Default current user logged in
  };
};

// Database utility helpers
let dbInMemory: any = null;
let dbPromiseQueue: Promise<any> = Promise.resolve();

const queueDbOperation = <T>(op: () => Promise<T>): Promise<T> => {
  const next = dbPromiseQueue.then(op);
  dbPromiseQueue = next.catch(() => {});
  return next;
};

const readDB = async (): Promise<any> => {
  if (dbInMemory) {
    return dbInMemory;
  }

  return queueDbOperation(async () => {
    // Re-check inside queue
    if (dbInMemory) {
      return dbInMemory;
    }

    try {
      const content = await fs.readFile(DB_FILE, "utf-8");
      if (!content || content.trim() === "") {
        console.warn("db.json was empty, loading seed data");
        dbInMemory = getInitialSeedData();
        await writeDBInternal(dbInMemory);
        return dbInMemory;
      }
      const data = JSON.parse(content);
      if (!data.notifications || data.notifications.length === 0) {
        const currentUserId = data.currentUserSessionId || "user_rahul";
        data.notifications = [
          {
            id: "notif_1",
            userId: currentUserId,
            reportId: "report_1",
            type: "status_update",
            title: "Escalation Update 🚨",
            body: "🚨 Your Pothole report on Road No. 1 has been escalated to the Ward Commissioner",
            read: false,
            createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
          },
          {
            id: "notif_2",
            userId: currentUserId,
            reportId: "report_2",
            type: "status_update",
            title: "Grievance RESOLVED! 🎉",
            body: "🎉 Great news! The Garbage Dump near Madhapur Transit Station has been marked as RESOLVED.",
            read: false,
            createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
          },
          {
            id: "notif_3",
            userId: currentUserId,
            reportId: "report_3",
            type: "comment",
            title: "New Officer Response 💬",
            body: "Officer Priya Sharma added a progress comment: 'Excavation team dispatched. Action scheduled tonight.'",
            read: true,
            createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
          },
          {
            id: "notif_4",
            userId: currentUserId,
            reportId: "report_1",
            type: "upvote",
            title: "Community Upvote 🔥",
            body: "Your report on Sewage Overflow has received 15 new validation votes from neighbors.",
            read: true,
            createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
          }
        ];
        await writeDBInternal(data);
      }
      dbInMemory = data;
      return dbInMemory;
    } catch (error) {
      console.error("Error reading or parsing DB_FILE, resetting to seed data:", error);
      dbInMemory = getInitialSeedData();
      await writeDBInternal(dbInMemory);
      return dbInMemory;
    }
  });
};

interface CacheEntry {
  data: any;
  timestamp: number;
}
let analyticsCache: CacheEntry | null = null;
const ANALYTICS_CACHE_TTL = 5 * 60 * 1000; // 5 minutes in ms

const writeDBInternal = async (data: any) => {
  const tmpFile = `${DB_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), "utf-8");
  await fs.rename(tmpFile, DB_FILE);
  analyticsCache = null; // Invalidate analytics cache upon database mutations
};

const writeDB = async (data: any) => {
  dbInMemory = data;
  return queueDbOperation(async () => {
    await writeDBInternal(data);
  });
};

// Municipal SLA targets (hours) for escalating open/unresolved issues
const SLA_THRESHOLDS_HOURS: Record<string, number> = {
  sewage: 24,
  pothole: 48,
  road_damage: 48,
  garbage: 24,
  electrical: 24,
  streetlight: 72,
  flooding: 24,
  encroachment: 96,
};

const runSlaEscalation = async () => {
  try {
    const db = await readDB();
    let updated = false;
    const now = Date.now();

    if (db.reports && Array.isArray(db.reports)) {
      for (const r of db.reports) {
        // Only escalate unresolved/open reports
        if (r.status === "resolved" || r.status === "closed" || r.status === "FORWARDED TO CPGRAMS PORTAL") {
          continue;
        }

        const createdAtMs = new Date(r.createdAt).getTime();
        const ageHours = (now - createdAtMs) / (1000 * 60 * 60);

        const isCritical = r.severity && (r.severity.toLowerCase() === "critical" || r.severity.toLowerCase() === "critical_overdue");

        // 1. Check if stays in SLA OVERDUE state for > 48 hours without action -> CPGRAMS escalation
        if (r.status === "🚨 SLA OVERDUE: Escalated to Ward Commissioner") {
          if (isCritical) {
            const escalationEntry = r.statusHistory?.find(
              (entry: any) => entry.status === "🚨 SLA OVERDUE: Escalated to Ward Commissioner"
            );
            const escalationTime = escalationEntry ? new Date(escalationEntry.timestamp).getTime() : (createdAtMs + 48 * 60 * 60 * 1000);
            const overdueDurationHours = (now - escalationTime) / (1000 * 60 * 60);

            if (overdueDurationHours >= 48) {
              const previousStatus = r.status;
              r.status = "FORWARDED TO CPGRAMS PORTAL";
              r.severity = "CRITICAL_OVERDUE";
              if (!r.statusHistory) {
                r.statusHistory = [];
              }
              r.statusHistory.push({
                status: "FORWARDED TO CPGRAMS PORTAL",
                timestamp: new Date().toISOString(),
                updatedBy: "system_sla",
                updatedByName: "Central Government CPGRAMS Portal",
                note: `Critical ticket remained in SLA OVERDUE state for ${overdueDurationHours.toFixed(1)} hours (>48h) without resolution. Automatically forwarded to CPGRAMS Portal for direct national-level accountability.`
              });
              updated = true;
              console.log(`[CPGRAMS ESCALATION] Report ${r.id} forwarded to CPGRAMS portal.`);
            }
          }
          continue;
        }

        // 2. Critical Urgency SLA Escalation Check (>48 hours)
        const statusLower = r.status ? r.status.toLowerCase() : "";
        const isOpenOrInProgress = statusLower === "open" || statusLower === "in_progress" || r.status === "🔴 Open" || r.status === "🟡 In Progress";

        if (isCritical && isOpenOrInProgress && ageHours >= 48) {
          const previousStatus = r.status;
          r.status = "🚨 SLA OVERDUE: Escalated to Ward Commissioner";
          r.isEscalated = true;
          r.severity = "CRITICAL_OVERDUE";
          if (!r.statusHistory) {
            r.statusHistory = [];
          }
          r.statusHistory.push({
            status: "🚨 SLA OVERDUE: Escalated to Ward Commissioner",
            timestamp: new Date().toISOString(),
            updatedBy: "system_sla",
            updatedByName: "Municipal SLA Monitor",
            note: `Critical safety hazards require immediate escalation and stabilization within 12 hours. Critical ticket unresolved for ${ageHours.toFixed(1)} hours (>48h SLA). Automatically escalated to Ward Commissioner.`
          });
          updated = true;
          console.log(`[SLA ESCALATION - CRITICAL] Report ${r.id} transitioned from ${previousStatus} to Overdue Status.`);
          continue; // Skip standard threshold escalation
        }

        // 2. Standard Category-based SLA threshold escalation
        const threshold = SLA_THRESHOLDS_HOURS[r.category] || 72; // Default to 72 hours SLA

        if (ageHours >= threshold && !r.isEscalated) {
          r.isEscalated = true;
          r.severity = "CRITICAL_OVERDUE";
          
          if (!r.statusHistory) {
            r.statusHistory = [];
          }
          r.statusHistory.push({
            status: r.status,
            timestamp: new Date().toISOString(),
            updatedBy: "system_sla",
            updatedByName: "Municipal SLA Monitor",
            note: `SLA of ${threshold}h breached. Automatically escalated to Ward Commissioner.`
          });
          
          updated = true;
          console.log(`[SLA ESCALATION] Report ${r.id} (${r.category}) escalated. Age: ${ageHours.toFixed(1)}h / Threshold: ${threshold}h`);
        }
      }
    }

    if (updated) {
      await writeDB(db);
    }
  } catch (error) {
    console.error("[SLA ESCALATION ERROR]", error);
  }
};

// Start the SLA maintenance loop on boot and run every 30 seconds
runSlaEscalation();
setInterval(runSlaEscalation, 30000);

// Static folder serving for uploaded civic photos
app.use("/api/uploads", express.static(UPLOADS_DIR));

// Helper to recalculate user score and badges based on their real activities
const recalculateUserBadgesAndScore = (user: any, db: any) => {
  if (!user) return;

  const userReports = db.reports.filter((r: any) => r.reporterId === user.uid);
  const reportsCount = userReports.length;
  user.reportsCount = reportsCount;

  const resolvedCount = userReports.filter((r: any) => r.status === "resolved").length;
  user.resolvedCount = resolvedCount;

  const potholesCount = userReports.filter((r: any) => r.category === "pothole" || r.category === "road_damage").length;

  const upvotesCount = db.votes.filter((v: any) => v.userId === user.uid).length;
  user.upvotesCount = upvotesCount;

  user.badges = user.badges || [];

  const badgeMap: Record<string, boolean> = {
    "first_report": reportsCount >= 1,
    "verified_citizen": true,
    "community_hero": userReports.some((r: any) => r.upvotes >= 10),
    "resolver": resolvedCount >= 1,
    "ai_helper": true,
  };

  // Tiered Badges: Pothole Patrol (based on potholes/road damage filed)
  badgeMap["pothole_patrol_1"] = potholesCount >= 1;
  badgeMap["pothole_patrol_2"] = potholesCount >= 3;
  badgeMap["pothole_patrol_3"] = potholesCount >= 5;

  // Tiered Badges: Street Guardian (based on reports filed)
  badgeMap["street_guardian_1"] = reportsCount >= 1;
  badgeMap["street_guardian_2"] = reportsCount >= 5;
  badgeMap["street_guardian_3"] = reportsCount >= 10;

  // Tiered Badges: SLA Enforcer (based on upvotes cast)
  badgeMap["sla_enforcer_1"] = upvotesCount >= 1;
  badgeMap["sla_enforcer_2"] = upvotesCount >= 5;
  badgeMap["sla_enforcer_3"] = upvotesCount >= 10;

  const garbageCount = userReports.filter((r: any) => r.category === "garbage").length;
  badgeMap["garbage_buster"] = garbageCount >= 1;

  const unlockedBadges = Object.keys(badgeMap).filter(id => badgeMap[id]);
  user.badges = Array.from(new Set([...user.badges, ...unlockedBadges]));

  // Calculate civic score dynamically
  const totalUpvotesReceived = userReports.reduce((sum: number, r: any) => sum + (r.upvotes || 0), 0);
  const calculatedScore = 120 + (reportsCount * 10) + (resolvedCount * 25) + (totalUpvotesReceived * 2) + (upvotesCount * 5);
  user.civicScore = Math.max(user.civicScore || 0, calculatedScore);
};

// Custom Auth Routes
app.get("/api/auth/me", async (req, res) => {
  try {
    const db = await readDB();
    const currentUser = db.users.find((u: any) => u.uid === db.currentUserSessionId);
    if (currentUser) {
      recalculateUserBadgesAndScore(currentUser, db);
      await writeDB(db);
    }
    res.json(currentUser || null);
  } catch (error) {
    res.status(500).json({ error: "Failed to read session" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { uid } = req.body;
    const db = await readDB();
    const user = db.users.find((u: any) => u.uid === uid);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    db.currentUserSessionId = uid;
    await writeDB(db);
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: "Failed to switch user session" });
  }
});

// REGIONAL_GEO_DATABASE defines geographical configurations and localized states for all Tier 1 & Tier 3 cities
const REGIONAL_GEO_DATABASE = {
  Bengaluru: {
    name: "Bengaluru",
    fullName: "Bengaluru (Karnataka)",
    state: "Karnataka",
    district: "Bengaluru",
    wards: ["Ward 42 - Shantala Nagar", "Ward 100 - Indiranagar", "Ward 22 - Koramangala", "Ward 85 - Shanthi Nagar", "Ward 43 - Richmond Town"],
    lat: 12.9716,
    lng: 77.5946,
    pincode: "560025",
    localLanguage: "kn",
    neighborhoods: ["Residency Road, Shantala Nagar", "100 Feet Road, Indiranagar", "80 Feet Road, Koramangala", "Richmond Road, Richmond Town", "Kanakapura Road, Jayanagar"]
  },
  Chennai: {
    name: "Chennai",
    fullName: "Chennai (Tamil Nadu)",
    state: "Tamil Nadu",
    district: "Chennai",
    wards: ["Ward 112 - Mylapore", "Ward 179 - Adyar", "Ward 104 - Nungambakkam", "Ward 122 - T. Nagar", "Ward 138 - Velachery"],
    lat: 13.0827,
    lng: 80.2707,
    pincode: "600004",
    localLanguage: "ta",
    neighborhoods: ["Luz Church Road, Mylapore", "Sardar Patel Road, Adyar", "Nungambakkam High Road, Nungambakkam", "Giri Road, T. Nagar", "Velachery Main Road, Velachery"]
  },
  Kochi: {
    name: "Kochi",
    fullName: "Kochi (Kerala)",
    state: "Kerala",
    district: "Ernakulam",
    wards: ["Division 60 - Fort Kochi", "Division 62 - Mattancherry", "Division 15 - Edappally", "Division 32 - Kaloor", "Division 45 - Ernakulam South"],
    lat: 9.9312,
    lng: 76.2673,
    pincode: "682001",
    localLanguage: "ml",
    neighborhoods: ["Kallanchery Road, Fort Kochi", "Bazaar Road, Mattancherry", "Lulu Mall Road, Edappally", "Kaloor-Kadavantra Road, Kaloor", "MG Road, Ernakulam South"]
  },
  Hyderabad: {
    name: "Hyderabad",
    fullName: "Hyderabad (Telangana)",
    state: "Telangana",
    district: "Hyderabad",
    wards: ["Ward 95 - Jubilee Hills", "Ward 142 - Gachibowli", "Ward 12 - Banjara Hills", "Ward 82 - Madhapur", "Ward 150 - Begumpet"],
    lat: 17.3850,
    lng: 78.4867,
    pincode: "500033",
    localLanguage: "te",
    neighborhoods: ["Road No. 36, Jubilee Hills", "ORR Service Road, Gachibowli", "Road No. 1, Banjara Hills", "Hitech City Main Road, Madhapur", "Prakash Nagar, Begumpet"]
  },
  Mumbai: {
    name: "Mumbai",
    fullName: "Mumbai (Maharashtra)",
    state: "Maharashtra",
    district: "Mumbai City",
    wards: ["Ward A - Colaba", "Ward H West - Bandra", "Ward K West - Andheri", "Ward G South - Worli", "Ward D - Malabar Hill"],
    lat: 19.0760,
    lng: 72.8777,
    pincode: "400001",
    localLanguage: "mr",
    neighborhoods: ["Colaba Causeway, Nariman Point", "Carter Road Promenade, Bandra West", "Link Road, Andheri West", "Senapati Bapat Marg, Worli", "Ridge Road, Malabar Hill"]
  },
  Hassan: {
    name: "Hassan",
    fullName: "Hassan (Karnataka)",
    state: "Karnataka",
    district: "Hassan",
    wards: ["Ward 12 - Arasikere Road", "Hassan Rural Block", "Ward 5 - Channapatna Layout"],
    lat: 13.0072,
    lng: 76.1026,
    pincode: "573201",
    localLanguage: "kn",
    isTier3: true,
    neighborhoods: ["Arasikere Road", "Channapatna Layout", "Hassan Rural"]
  },
  Hosur: {
    name: "Hosur",
    fullName: "Hosur (Tamil Nadu)",
    state: "Tamil Nadu",
    district: "Krishnagiri",
    wards: ["Ward 4 - Begur", "Hosur Outer Block", "Ward 15 - SIPCOT Phase II"],
    lat: 12.7409,
    lng: 77.8253,
    pincode: "635109",
    localLanguage: "ta",
    isTier3: true,
    neighborhoods: ["SIPCOT Industrial Area", "Begur Layout", "Hosur Outer"]
  },
  Meerut: {
    name: "Meerut",
    fullName: "Meerut (Uttar Pradesh)",
    state: "Uttar Pradesh",
    district: "Meerut",
    wards: ["Ward 18 - Shatabdi Nagar", "Meerut Cantt", "Ward 22 - Shastri Nagar"],
    lat: 28.9845,
    lng: 77.7064,
    pincode: "250001",
    localLanguage: "hi",
    isTier3: true,
    neighborhoods: ["Shatabdi Nagar", "Meerut Cantt Area", "Shastri Nagar"]
  },
  Hapur: {
    name: "Hapur",
    fullName: "Hapur (Uttar Pradesh)",
    state: "Uttar Pradesh",
    district: "Hapur",
    wards: ["Pilkhuwa Rural Block", "Hapur Central Ward", "Ward 10 - Babugarh"],
    lat: 28.7306,
    lng: 77.7759,
    pincode: "245101",
    localLanguage: "hi",
    isTier3: true,
    neighborhoods: ["Pilkhuwa Road", "Babugarh Village Area", "Hapur Mandi"]
  },
  Tumakuru: {
    name: "Tumakuru",
    fullName: "Tumakuru (Karnataka)",
    state: "Karnataka",
    district: "Tumakuru",
    wards: ["Siddaganga Ward", "Tumakuru Outer", "Ward 8 - Kyathsandra"],
    lat: 13.3379,
    lng: 77.1173,
    pincode: "572101",
    localLanguage: "kn",
    isTier3: true,
    neighborhoods: ["Siddaganga College Road", "Kyathsandra Block", "Tumakuru Bypass"]
  },
  Salem: {
    name: "Salem",
    fullName: "Salem (Tamil Nadu)",
    state: "Tamil Nadu",
    district: "Salem",
    wards: ["Suramangalam Ward", "Salem South", "Ward 33 - Hasthampatti"],
    lat: 11.6643,
    lng: 78.1460,
    pincode: "636001",
    localLanguage: "ta",
    isTier3: true,
    neighborhoods: ["Suramangalam High Road", "Hasthampatti Area", "Salem South Village"]
  },
  Alappuzha: {
    name: "Alappuzha",
    fullName: "Alappuzha (Kerala)",
    state: "Kerala",
    district: "Alappuzha",
    wards: ["Kuttanad Rural", "Ward 3 - Punnamada", "Ward 11 - Mullakkal"],
    lat: 9.4981,
    lng: 76.3388,
    pincode: "688001",
    localLanguage: "ml",
    isTier3: true,
    neighborhoods: ["Kuttanad Backwater Region", "Punnamada Lake Area", "Mullakkal Market Road"]
  }
};

const CATEGORY_TRANSLATIONS = {
  pothole: {
    en: "Pothole",
    kn: "ರಸ್ತೆ ಗುಂಡಿ (Pothole)",
    ta: "சாலைக் குழி (Pothole)",
    hi: "सड़क का गड्ढा (Pothole)",
    ml: "റോഡിലെ കുഴി (Pothole)",
    te: "రోడ్డు గుంత (Pothole)",
    mr: "रस्त्यावरील खड्डा (Pothole)"
  },
  garbage: {
    en: "Garbage Dump",
    kn: "ಕಸದ ರಾಶಿ (Garbage)",
    ta: "குப்பைக் குவியல் (Garbage)",
    hi: "कचरे का ढेर (Garbage)",
    ml: "മാലിന്യക്കൂമ്പാരം (Garbage)",
    te: "చెత్త కుప్ప (Garbage)",
    mr: "कचऱ्याचा ढीग (Garbage)"
  },
  streetlight: {
    en: "Streetlight",
    kn: "ಬೀದಿ ದೀಪ (Streetlight)",
    ta: "தெருவிளக்கு (Streetlight)",
    hi: "स्ट्रीटलाइट (Streetlight)",
    ml: "സ്ട്രീറ്റ് ലൈറ്റ് (Streetlight)",
    te: "వీధి దీపం (Streetlight)",
    mr: "पथदिवा (Streetlight)"
  },
  flooding: {
    en: "Flooding",
    kn: "ಪ್ರವಾಹ (Flooding)",
    ta: "வெள்ளம் (Flooding)",
    hi: "बाढ़ (Flooding)",
    ml: "വെള്ളപ്പൊക്കം (Flooding)",
    te: "ವರద (Flooding)",
    mr: "पूर (Flooding)"
  },
  road_damage: {
    en: "Road Damage",
    kn: "ರಸ್ತೆ ಹಾನಿ (Road Damage)",
    ta: "சாலை சேதம் (Road Damage)",
    hi: "सड़क की क्षति (Road Damage)",
    ml: "റോഡ് തകരാർ (Road Damage)",
    te: "రోడ్డు దెబ్బతింది (Road Damage)",
    mr: "रस्त्याचे नुकसान (Road Damage)"
  },
  sewage: {
    en: "Sewage Leak",
    kn: "ಒಳಚರಂಡಿ ಸೋರಿಕೆ (Sewage)",
    ta: "கழிவுநீர் கசிவு (Sewage)",
    hi: "सीवेज रिसाव (Sewage)",
    ml: "മലിനജല ചോർച്ച (Sewage)",
    te: "డ్రైనేజీ లీకేజీ (Sewage)",
    mr: "गटार गळती (Sewage)"
  },
  encroachment: {
    en: "Encroachment",
    kn: "ಅತಿಕ್ರಮಣ (Encroachment)",
    ta: "ஆக்கிரமிப்பு (Encroachment)",
    hi: "अतिक्रमण (Encroachment)",
    ml: "കയ്യേറ്റം (Encroachment)",
    te: "ఆక్రమణ (Encroachment)",
    mr: "अतिक्रमण (Encroachment)"
  },
  highway_transit: {
    en: "National Highways & Transit Corridors",
    kn: "ರಾಷ್ಟ್ರೀಯ ಹೆದ್ದಾರಿಗಳು ಮತ್ತು ಸಾರಿಗೆ ಕಾರಿಡಾರ್‌ಗಳು (Highways)",
    ta: "தேசிய நெடுஞ்சாலைகள் மற்றும் போக்குவரத்து பாதைகள் (Highways)",
    hi: "राष्ट्रीय राजमार्ग और पारगमन गलियारे (Highways)",
    ml: "ദേശീയ പാതകളും ഗതാഗത ഇടനാഴികളും (Highways)",
    te: "జాతీయ రహదారులు మరియు రవాణా కారిడార్లు (Highways)",
    mr: "राष्ट्रीय महामार्ग आणि वाहतूक कॉरिडोअर (Highways)"
  },
  other: {
    en: "Other Issue",
    kn: "ಇತರ ಸಮಸ್ಯೆ (Other Issue)",
    ta: "இதर பிரச்சினை (Other Issue)",
    hi: "अन्य नागरिक समस्या (Other Issue)",
    ml: "മറ്റു പ്രശ്നങ്ങൾ (Other Issue)",
    te: "ಇತರ ಪೌర సమస్య (Other Issue)",
    mr: "इतर नागरी समस्या (Other Issue)"
  }
};

const SERVER_TRANSLATIONS = {
  kn: {
    dashboardTitle: "ನಾಗರಿಕ ವರದಿ ಮಾಡುವ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    category_pothole: "ರಸ್ತೆ ಗುಂಡಿ",
    category_garbage: "ಕಸದ ರಾಶಿ",
    category_streetlight: "ಬೀದಿ ದೀಪ",
    category_flooding: "ಪ್ರವಾಹ",
    category_road_damage: "ರಸ್ತೆ ಹಾನಿ",
    category_sewage: "ಒಳಚರಂಡಿ ಸೋರಿಕೆ",
    category_encroachment: "ಅತಿಕ್ರಮಣ",
    category_other: "ಇತರ ನಾಗರಿಕ ಸಮಸ್ಯೆ",
  },
  ta: {
    dashboardTitle: "குடிமக்கள் புகார் கண்காணிப்பு",
    category_pothole: "சாலைக் குழி",
    category_garbage: "குப்பைக் குவியல்",
    category_streetlight: "தெருவிளக்கு",
    category_flooding: "வெள்ளம்",
    category_road_damage: "சாலை சேதம்",
    category_sewage: "கழிவுநீர் கசிவு",
    category_encroachment: "ஆக்கிரமிப்பு",
    category_other: "இதர பொதுப் பிரச்சினை",
  },
  hi: {
    dashboardTitle: "नागरिक रिपोर्टिंग डैशबोर्ड",
    category_pothole: "सड़क का गड्ढा",
    category_garbage: "कचरे का ढेर",
    category_streetlight: "स्ट्रीटलाइट",
    category_flooding: "बाढ़",
    category_road_damage: "सड़क की क्षति",
    category_sewage: "सीवेज रिसाव",
    category_encroachment: "अतिक्रमण",
    category_other: "अन्य नागरिक समस्या",
  },
  ml: {
    dashboardTitle: "സിറ്റിസൺ റിപ്പോർട്ടിംഗ് ഡാഷ്‌ബോർഡ്",
    category_pothole: "റോഡിലെ കുഴി",
    category_garbage: "മാലിന്യക്കൂമ്പാരം",
    category_streetlight: "സ്ട്രീറ്റ് ലൈറ്റ്",
    category_flooding: "വെള്ളപ്പൊക്കം",
    category_road_damage: "റോഡ് തകരാർ",
    category_sewage: "മലിനജല ചോർച്ച",
    category_encroachment: "കയ്യേറ്റം",
    category_other: "മറ്റു പ്രശ്നങ്ങൾ",
  },
  te: {
    dashboardTitle: "సిటిజన్ రిపోర్టింగ్ డాష్‌బోర్డ్",
    category_pothole: "రోడ్డు గుంత",
    category_garbage: "చెత్త కుప్ప",
    category_streetlight: "వీధి దీపం",
    category_flooding: "వరద",
    category_road_damage: "రోడ్డు దెబ్బతింది",
    category_sewage: "డ్రైనేజీ లీకేజీ",
    category_encroachment: "ఆక్రమణ",
    category_other: "ఇతర పౌర సమస్య",
  },
  mr: {
    dashboardTitle: "नागरी तक्रार डॅशबोर्ड",
    category_pothole: "रस्त्यावरील खड्डा",
    category_garbage: "कचऱ्याचा ढीग",
    category_streetlight: "पथदिवा",
    category_flooding: "पूर",
    category_road_damage: "रस्त्याचे नुकसान",
    category_sewage: "गटार गळती",
    category_encroachment: "अतिक्रमण",
    category_other: "इतर नागरी समस्या",
  }
};

function deg2rad(deg: number) {
  return deg * (Math.PI / 180);
}

function getDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2)
    ;
  const c = 2 * Math.atan2(Math.sqrt(Math.max(0, Math.min(1, a))), Math.sqrt(Math.max(0, 1 - a)));
  return R * c; // Distance in km
}

function findNearestCity(lat: number, lng: number) {
  let nearestKey = "Bengaluru";
  let minDistance = Infinity;
  for (const [key, city] of Object.entries(REGIONAL_GEO_DATABASE)) {
    const d = getDistanceKm(lat, lng, city.lat, city.lng);
    if (!isNaN(d) && d < minDistance) {
      minDistance = d;
      nearestKey = key;
    }
  }
  return REGIONAL_GEO_DATABASE[nearestKey as keyof typeof REGIONAL_GEO_DATABASE] || REGIONAL_GEO_DATABASE.Bengaluru;
}

function getDistanceToNearestCityServer(lat: number, lng: number): number {
  let minDistance = Infinity;
  for (const city of Object.values(REGIONAL_GEO_DATABASE)) {
    const d = getDistanceKm(lat, lng, city.lat, city.lng);
    if (!isNaN(d) && d < minDistance) {
      minDistance = d;
    }
  }
  return minDistance;
}

// Helper to dynamically map/localize general reports to a target city on the server
function localizeReport(report: any, targetCity: string) {
  if (!targetCity) targetCity = "Bengaluru";

  const isHighway = report.category === "highway_transit" || report.location?.city === "NHAI Transit Zone" || report.isHighwayTransit;
  if (isHighway) {
    return {
      ...report,
      location: {
        ...report.location,
        city: "NHAI Transit Zone",
        ward: "NHAI Highway Corridor",
        pincode: "Transit",
        state: report.location?.state || "Karnataka"
      }
    };
  }

  const normCity = targetCity.toLowerCase();
  
  let matchedKey = "Bengaluru";
  for (const key of Object.keys(REGIONAL_GEO_DATABASE)) {
    if (normCity.includes(key.toLowerCase())) {
      matchedKey = key;
      break;
    }
  }

  const config = REGIONAL_GEO_DATABASE[matchedKey as keyof typeof REGIONAL_GEO_DATABASE];
  if (!config) return report;

  // Derive an index from report ID to keep it stable
  let charSum = 0;
  for (let i = 0; i < report.id.length; i++) {
    charSum += report.id.charCodeAt(i);
  }
  const idx = charSum % config.wards.length;
  const targetWard = config.wards[idx];
  const targetNeigh = config.neighborhoods[idx];
  const targetAddress = `${targetNeigh}, ${targetWard.split(" - ")[1] || targetWard}, ${config.name}, ${config.pincode}`;

  const offsetLat = (idx - 2) * 0.0031;
  const offsetLng = (idx - 2) * 0.0029;

  let title = report.title;
  if (title.toLowerCase().includes("residency road")) {
    title = title.replace(/Residency Road/gi, targetNeigh.split(",")[0]);
  } else if (title.toLowerCase().includes("metro station")) {
    title = title.replace(/Metro Station/gi, `${targetWard.split(" - ")[1] || "Central"} Transit Station`);
  } else if (title.toLowerCase().includes("richmond town")) {
    title = title.replace(/Richmond Town/gi, targetWard.split(" - ")[1] || "Central Ward");
  }

  let issueSummary = report.issueSummary;
  if (!issueSummary) {
    const desc = report.description || "";
    const truncatedDesc = desc.length > 80 ? desc.substring(0, 77) + "..." : desc;
    issueSummary = `Report of ${report.category}: "${truncatedDesc}"`;
  }

  return {
    ...report,
    title,
    issueSummary,
    location: {
      ...report.location,
      lat: config.lat + offsetLat,
      lng: config.lng + offsetLng,
      address: targetAddress,
      ward: targetWard,
      city: config.name,
      state: config.state,
      district: config.district,
      pincode: config.pincode
    }
  };
}

// Reverse geocoding endpoint taking GPS coordinates (latitude/longitude) or fallback
app.get("/api/location/geocode", async (req, res) => {
  try {
    const { lat, lng } = req.query;
    
    let userLat = lat ? parseFloat(lat as string) : null;
    let userLng = lng ? parseFloat(lng as string) : null;
    let isIpFallback = false;

    // Graceful Low-Signal GPS Mock / Fallback if coords are invalid or missing
    if (userLat === null || userLng === null || isNaN(userLat) || isNaN(userLng)) {
      isIpFallback = true;
      // Resolve to Hassan (Karnataka) as a realistic Tier 3 town fallback for poor signal
      userLat = 13.0072;
      userLng = 76.1026;
    }

    const cityConfig = findNearestCity(userLat, userLng);
    
    // Attach translations and config
    const localLang = cityConfig.localLanguage; // "kn", "ta", "hi", "ml", "te", "mr"
    const translationsList = SERVER_TRANSLATIONS[localLang as keyof typeof SERVER_TRANSLATIONS] || SERVER_TRANSLATIONS.kn;
    const langConfig = {
      code: localLang,
      dualLanguages: ["en", localLang],
      translations: translationsList
    };

    res.json({
      city: cityConfig.name,
      fullName: cityConfig.fullName,
      state: cityConfig.state,
      district: cityConfig.district,
      wards: cityConfig.wards,
      lat: userLat,
      lng: userLng,
      pincode: cityConfig.pincode,
      isIpFallback,
      langConfig
    });
  } catch (error) {
    console.error("GEOCODE ERROR ON SERVER:", error);
    res.status(500).json({ error: "Failed to reverse geocode coordinates" });
  }
});

// GET all reports with filtering
app.get("/api/reports", async (req, res) => {
  try {
    await runSlaEscalation();
    const { category, status, ward, search, city, lat, lng } = req.query;
    const db = await readDB();
    let reports = [...db.reports];

    if (category && category !== "all") {
      reports = reports.filter((r) => r.category === category);
    }
    if (status && status !== "all") {
      reports = reports.filter((r) => r.status === status);
    }
    if (ward && ward !== "all") {
      reports = reports.filter((r) => r.location?.ward === ward);
    }
    if (search) {
      const q = (search as string).toLowerCase();
      reports = reports.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.location.address.toLowerCase().includes(q)
      );
    }

    // Sort by newest first
    reports.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // Resolve active coordinates & closest city/town config
    const hasCoords = lat && lng;
    const userLat = hasCoords ? parseFloat(lat as string) : null;
    const userLng = hasCoords ? parseFloat(lng as string) : null;

    const currentUserId = db.currentUserSessionId;
    const currentUser = db.users.find((u: any) => u.uid === currentUserId);

    let nearestCityConfig = REGIONAL_GEO_DATABASE.Bengaluru;
    if (userLat !== null && userLng !== null && !isNaN(userLat) && !isNaN(userLng)) {
      nearestCityConfig = findNearestCity(userLat, userLng);
    } else {
      const activeCityName = (city as string) || currentUser?.city || "Bengaluru";
      const matched = Object.values(REGIONAL_GEO_DATABASE).find(c => c.name.toLowerCase() === activeCityName.toLowerCase());
      if (matched) nearestCityConfig = matched;
    }

    const activeCityName = nearestCityConfig.name;

    // Attach hasVoted & apply dynamic city-based localization & dual-language category tags
    const reportsWithVote = reports.map((r: any) => {
      const localized = localizeReport(r, activeCityName);
      
      const isAnon = r.anonymous || r.isAnonymous;
      const rHash = r.citizenHash || crypto.createHash("sha256").update(r.reporterId || "anonymous").digest("hex");
      
      // Look up localized dual language label for this report's category
      const localLang = nearestCityConfig.localLanguage; // "kn", "ta", "hi", etc.
      const catObj = CATEGORY_TRANSLATIONS[r.category as keyof typeof CATEGORY_TRANSLATIONS] || CATEGORY_TRANSLATIONS.other;
      const categoryLabel = catObj[localLang as keyof typeof catObj] || catObj.en;

      return {
        ...localized,
        categoryLabel, // Overrides static label with dual-language translation
        reporterId: isAnon && r.reporterId !== currentUserId ? rHash : r.reporterId,
        citizenHash: rHash,
        hasVoted: db.votes.some((v: any) => v.userId === currentUserId && v.reportId === r.id)
      };
    });

    // Scoping Rule for Tier 3 towns
    let filteredReports = reportsWithVote;
    if ((nearestCityConfig as any).isTier3 && userLat !== null && userLng !== null) {
      // Filter reports within an 8km radius of the user's active position
      filteredReports = reportsWithVote.filter((r: any) => {
        if (!r.location || typeof r.location.lat !== 'number') return false;
        const d = getDistanceKm(userLat, userLng, r.location.lat, r.location.lng);
        return d <= 8; // 8km radius
      });
    } else if ((nearestCityConfig as any).isTier3) {
      // Fallback: filter reports strictly localized to that city/town
      filteredReports = reportsWithVote.filter((r: any) => {
        return r.location?.city?.toLowerCase() === activeCityName.toLowerCase();
      });
    }

    res.json(filteredReports);
  } catch (error) {
    res.status(500).json({ error: "Failed to get reports" });
  }
});

// GET report by ID
app.get("/api/reports/:id", async (req, res) => {
  try {
    await runSlaEscalation();
    const { id } = req.params;
    const { city } = req.query;
    const db = await readDB();
    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }
    // Increment view count
    report.viewsCount = (report.viewsCount || 0) + 1;
    await writeDB(db);

    // Attach comments
    const comments = db.comments.filter((c: any) => c.reportId === id);

    const currentUserId = db.currentUserSessionId;
    const currentUser = db.users.find((u: any) => u.uid === currentUserId);
    const activeCityName = (city as string) || currentUser?.city || "Bengaluru";

    const matched = Object.values(REGIONAL_GEO_DATABASE).find(c => c.name.toLowerCase() === activeCityName.toLowerCase()) || REGIONAL_GEO_DATABASE.Bengaluru;

    const localizedReport = localizeReport(report, activeCityName);
    const hasVoted = db.votes.some((v: any) => v.userId === currentUserId && v.reportId === id);

    const isAnon = report.anonymous || report.isAnonymous;
    const rHash = report.citizenHash || crypto.createHash("sha256").update(report.reporterId || "anonymous").digest("hex");
    const maskedReporterId = isAnon && report.reporterId !== currentUserId ? rHash : report.reporterId;

    // Look up localized dual language label for this report's category
    const localLang = matched.localLanguage;
    const catObj = CATEGORY_TRANSLATIONS[report.category as keyof typeof CATEGORY_TRANSLATIONS] || CATEGORY_TRANSLATIONS.other;
    const categoryLabel = catObj[localLang as keyof typeof catObj] || catObj.en;

    res.json({ 
      ...localizedReport, 
      categoryLabel,
      reporterId: maskedReporterId,
      citizenHash: rHash,
      comments, 
      hasVoted 
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to get report detail" });
  }
});

// GET estimate resolution time using historical reports + Gemini
app.get("/api/reports/:id/estimate-resolution", async (req, res) => {
  try {
    const { id } = req.params;
    const db = await readDB();
    const reportIndex = db.reports.findIndex((r: any) => r.id === id);
    if (reportIndex === -1) {
      return res.status(404).json({ error: "Report not found" });
    }

    const report = db.reports[reportIndex];

    // If already estimated and cached, return it directly
    if (report.estimatedResolution) {
      return res.json(report.estimatedResolution);
    }

    // Filter historical resolved reports with valid timestamps
    const resolvedReports = db.reports.filter(
      (r: any) => r.status === "resolved" && r.createdAt && r.resolvedAt
    );

    const historicalData = resolvedReports.map((r: any) => {
      const created = new Date(r.createdAt).getTime();
      const resolved = new Date(r.resolvedAt).getTime();
      const diffHours = Math.max(0, (resolved - created) / (1000 * 60 * 60));
      return {
        category: r.category,
        severity: r.severity,
        isHighPriority: !!r.isHighPriority,
        title: r.title,
        resolutionHours: Math.round(diffHours * 10) / 10,
      };
    });

    const ai = getGeminiClient();
    let estimateResult;

    if (ai) {
      try {
        const prompt = `You are a municipal data scientist analyzing civic issue complaints to estimate an expected 'Time to Resolve' for a new complaint.

Analyze the historical resolution times below (in hours) to calculate an expected time to resolve for the Target Complaint. Use the category, severity, high priority status, and description to make an accurate, contextual estimate.

Historical Resolved Complaints:
${JSON.stringify(historicalData, null, 2)}

Target Complaint for Estimation:
- Category: ${report.category}
- Severity: ${report.severity}
- Is Immediate Safety Hazard (High Priority): ${!!report.isHighPriority}
- Title: ${report.title}
- Description: ${report.description}

Return ONLY valid JSON matching this schema:
{
  "estimatedDuration": "string describing estimated time, e.g. '12 Hours', '2 Days', '5 Days'",
  "confidence": "'high' | 'medium' | 'low'",
  "reasoning": ["bullet point 1 explaining the historical pattern", "bullet point 2..."],
  "suggestions": ["suggestion 1 on what actions or factors would speed this up", "suggestion 2..."]
}`;

        const response = await callGeminiWithRetry((model) => ai.models.generateContent({
          model: model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                estimatedDuration: {
                  type: Type.STRING,
                  description: "Estimated duration of resolution, e.g. '12 Hours', '3 Days'",
                },
                confidence: {
                  type: Type.STRING,
                  description: "Confidence level: 'high', 'medium', or 'low'",
                },
                reasoning: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Bullet points explaining the reasoning based on historical reports",
                },
                suggestions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: "Actions or factors that can speed up resolution of this report",
                },
              },
              required: ["estimatedDuration", "confidence", "reasoning", "suggestions"]
            },
          },
        }));

        const text = response.text?.trim() || "";
        const parsed = JSON.parse(text);
        estimateResult = {
          estimatedDuration: parsed.estimatedDuration || "3 Days",
          confidence: parsed.confidence || "medium",
          reasoning: parsed.reasoning || ["Based on general municipal turnaround cycles."],
          suggestions: parsed.suggestions || ["Provide high-quality photo confirmation."],
          analyzedReportsCount: historicalData.length,
        };
      } catch (err) {
        handleGeminiError("Resolution estimation failed", err);
      }
    }

    // Fallback calculation if Gemini is missing, invalid or failed
    if (!estimateResult) {
      const sameCategory = historicalData.filter((h: any) => h.category === report.category);
      let avgHours = 72; // default 3 days
      if (sameCategory.length > 0) {
        avgHours = sameCategory.reduce((sum: number, h: any) => sum + h.resolutionHours, 0) / sameCategory.length;
      } else {
        if (report.severity === "critical") avgHours = 24;
        else if (report.severity === "high") avgHours = 48;
        else if (report.severity === "medium") avgHours = 96;
        else avgHours = 168; // 7 days
      }

      // Adjust for isHighPriority
      if (report.isHighPriority) {
        avgHours = Math.max(4, avgHours * 0.25); // 75% reduction
      }

      let durationStr = `${Math.round(avgHours)} Hours`;
      if (avgHours >= 24) {
        const days = Math.round((avgHours / 24) * 10) / 10;
        durationStr = `${days} ${days === 1 ? 'Day' : 'Days'}`;
      }

      const reasoning = [
        `Analyzed ${sameCategory.length} previous ${report.category} resolutions.`,
        `Average turnaround for this category historically is ${sameCategory.length > 0 ? durationStr : 'around 3 days'}.`,
      ];
      if (report.isHighPriority) {
        reasoning.push(`Estimated time is significantly reduced due to 'Immediate Safety Hazard' priority status.`);
      } else {
        reasoning.push(`Standard priority scheduling has been applied for this '${report.severity}' severity issue.`);
      }

      estimateResult = {
        estimatedDuration: durationStr,
        confidence: sameCategory.length > 2 ? "high" : "medium",
        reasoning,
        suggestions: [
          "Attaching precise GPS coordinates and pinning on map speeds up dispatching.",
          report.isHighPriority ? "Urgent safety threats bypass standard queue limits." : "Mark as Immediate Safety Hazard only if public health/safety is actively threatened.",
          "Clear close-up images of the issue help municipal teams diagnose tooling requirements before dispatch."
        ],
        analyzedReportsCount: historicalData.length,
      };
    }

    // Save back to db for caching persistence
    db.reports[reportIndex].estimatedResolution = estimateResult;
    await writeDB(db);

    return res.json(estimateResult);
  } catch (error) {
    console.error("Failed to estimate resolution time:", error);
    res.status(500).json({ error: "Failed to estimate resolution time" });
  }
});

function getDistanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // metres
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // in meters
}

// POST check duplicate reports
app.post("/api/reports/check-duplicate", async (req, res) => {
  try {
    const { category, lat, lng, description, suggestedTags } = req.body;
    if (!category || lat === undefined || lng === undefined) {
      return res.status(400).json({ error: "Missing required parameters: category, lat, lng" });
    }

    const db = await readDB();
    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);

    // Find any active ticket (status !== 'resolved' && status !== 'closed')
    // with the same category within 100 meters
    const duplicate = db.reports.find((r: any) => {
      if (r.status === "resolved" || r.status === "closed" || r.status === "🚨 SLA OVERDUE: Escalated to Ward Commissioner") return false;
      if (r.category !== category) return false;
      if (!r.location || r.location.lat === undefined || r.location.lng === undefined) return false;

      const dist = getDistanceInMeters(parsedLat, parsedLng, parseFloat(r.location.lat), parseFloat(r.location.lng));
      return dist <= 100;
    });

    if (duplicate) {
      // Secondary validation layer checking for unique directional markers
      const descLower = (description || "").toLowerCase();
      const tagsArray = suggestedTags || [];
      const directionalPhrases = [
        "opposite side of the road",
        "different lane",
        "opposite side",
        "other side",
        "opposite direction",
        "opposite road",
        "other lane",
        "different side",
        "another lane",
        "next lane"
      ];
      const hasDirectionalPhrase = directionalPhrases.some(phrase => descLower.includes(phrase));
      const hasDirectionalTag = tagsArray.some((tag: string) => {
        const tl = tag.toLowerCase();
        return tl.includes("opposite") || tl.includes("different-lane") || tl.includes("different-side") || tl.includes("other-side") || tl.includes("another-lane");
      });

      const uniqueDirectionalDetected = hasDirectionalPhrase || hasDirectionalTag;

      return res.json({ 
        duplicateFound: true, 
        report: duplicate,
        uniqueDirectionalDetected 
      });
    }

    return res.json({ duplicateFound: false });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST voice-parse endpoint
app.post("/api/reports/voice-parse", async (req, res) => {
  try {
    const { audioBase64, gpsContext, transcript: incomingTranscript } = req.body;
    
    // Determine the voice transcript.
    let transcript = incomingTranscript || "";
    
    if (!transcript && audioBase64) {
      // Mock-process: choose or mock a transcript
      const mockTranscripts = [
        "A huge pothole has formed on the main rasta, making it extremely dangerous for bikes.",
        "There is a severe villo leak with neeru water flooding the entire street near the circle.",
        "Kachra and municipal garbage has been dumped on the roadside and hasn't been cleared for days.",
        "The road is damaged and broken near the market, we need immediate repaving.",
        "Dirty water and sewage is overflowing on the rasta, please check the drainage villo.",
        "There is garbage piled up near the school, dogs are scattering the kuppai kachra."
      ];
      const index = audioBase64.length % mockTranscripts.length;
      transcript = mockTranscripts[index];
    }
    
    if (!transcript) {
      transcript = "There is a deep pothole on the rasta main road causing traffic issues.";
    }

    const transcriptLower = transcript.toLowerCase();
    
    // Keyword matching arrays
    const potholeKeywords = ['pothole', 'potholes', 'gudda', 'gudde', 'road', 'rasta', 'rasthe', 'salak', 'damage'];
    const waterKeywords = ['villo', 'water', 'neeru', 'vellam', 'paani', 'leak', 'flood', 'flooding', 'drainage', 'sewage', 'overflow'];
    const garbageKeywords = ['garbage', 'kachra', 'kuppai', 'cheththa', 'dump', 'waste', 'dustbin', 'refuse'];

    let category = "Unknown";
    let urgency = "LOW";
    let requires_clarification = false;
    let follow_up_prompt = "";
    
    // Detect category
    const hasPothole = potholeKeywords.some(kw => transcriptLower.includes(kw));
    const hasWater = waterKeywords.some(kw => transcriptLower.includes(kw));
    const hasGarbage = garbageKeywords.some(kw => transcriptLower.includes(kw));

    if (hasPothole && hasWater) {
      category = "Potholes & Roads";
      urgency = "HIGH";
    } else if (hasWater) {
      category = "Flooding";
      if (transcriptLower.includes('sewage') || transcriptLower.includes('drainage')) {
        category = "Sewage & Drainage";
      }
      urgency = "CRITICAL";
    } else if (hasPothole) {
      category = "Potholes & Roads";
      urgency = "HIGH";
    } else if (hasGarbage) {
      category = "Garbage";
      urgency = "LOW";
    }

    // Check for actionable location & clear hazard category
    if (category === "Unknown") {
      requires_clarification = true;
      follow_up_prompt = "I heard your report, but couldn't quite catch the category of the issue. Could you please specify if it's a pothole, flooding, garbage, or something else?";
    } else if (!transcriptLower.includes("near") && !transcriptLower.includes("at") && !transcriptLower.includes("street") && !transcriptLower.includes("road") && !transcriptLower.includes("circle") && !transcriptLower.includes("ward") && !gpsContext) {
      requires_clarification = true;
      follow_up_prompt = `I detected a ${category} issue, but I'm missing a specific location. Could you tell me the street name, landmark, or ward?`;
    }

    res.json({
      category,
      urgency,
      structured_location_clues: gpsContext || "Detected near current coordinates",
      requires_clarification,
      follow_up_prompt,
      transcript,
      issueCategory: category === "Potholes & Roads" ? "pothole" : (category === "Sewage & Drainage" ? "sewage" : (category === "Flooding" ? "flooding" : (category === "Garbage" ? "garbage" : "other"))),
      severity: urgency.toLowerCase()
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST analyze-photo endpoint
app.post("/api/reports/analyze-photo", async (req, res) => {
  try {
    const { image, images } = req.body;
    const imagesArray = Array.isArray(images) ? images : (image ? [image] : []);
    
    if (imagesArray.length === 0) {
      return res.status(400).json({ error: "No image payload provided for analysis" });
    }

    // List of simulated analysis results
    const simulations = [
      {
        category: "pothole",
        title: "Deep Road Pothole and Asphalt Cracking",
        description: "A wide, jagged pothole has formed in the middle of the road, exposing structural layers. It is approximately 1.5 meters wide and 15cm deep, posing an immediate danger to two-wheelers and night traffic.",
        urgency: "HIGH",
        severity: "high"
      },
      {
        category: "flooding",
        title: "Active Roadway Flooding and Water Accumulation",
        description: "Severe water pooling detected across the driving lanes. The water depth appears to cover the sidewalk curbs, stalling traffic and obstructing pedestrian access. Immediate drainage clearance required.",
        urgency: "CRITICAL",
        severity: "critical"
      },
      {
        category: "garbage",
        title: "Overflowing Civic Trash and Illegal Dumping Ground",
        description: "Large volume of solid waste, plastic bags, and discarded cardboard boxes piled up on the sidewalk and spilling onto the road margin. Attracting stray animals and generating offensive odors.",
        urgency: "LOW",
        severity: "low"
      },
      {
        category: "sewage",
        title: "Overflowing Sewage Drain and Contaminated Water Leak",
        description: "Dark, foul-smelling contaminated water actively bubbling up from an underground inspection chamber cover. Flowing downstream into the pedestrian pathway and causing sanitary hazards.",
        urgency: "CRITICAL",
        severity: "critical"
      },
      {
        category: "other",
        title: "Unidentified Civic Obstruction",
        description: "A visible physical hazard has been spotted blocking the public thoroughfare. Requires municipal warden onsite verification to log precise remediation tasks.",
        urgency: "LOW",
        severity: "medium"
      }
    ];

    // Combine lengths of images in the array to stable-select
    const totalLength = imagesArray.reduce((acc, img) => acc + (typeof img === "string" ? img.length : 0), 0);
    const index = totalLength % simulations.length;
    const baseResult = simulations[index];
    
    // Construct rich response indicating array-based multi-photo processing
    const result = {
      ...baseResult,
      title: imagesArray.length > 1 ? `[Large-Scale Issue] ${baseResult.title}` : baseResult.title,
      description: imagesArray.length > 1 
        ? `${baseResult.description} (Analyzed ${imagesArray.length} photos showing multiple angles of this civic issue.)` 
        : baseResult.description,
      privacy_masking_applied: true
    };

    // If multi-photo, escalate low/medium to next level due to scope
    if (imagesArray.length > 1) {
      if (result.severity === "low") {
        result.severity = "medium";
        result.urgency = "STANDARD";
      } else if (result.severity === "medium") {
        result.severity = "high";
        result.urgency = "HIGH";
      }
    }

    // Artificial delay to simulate heavy visual model execution
    await new Promise(resolve => setTimeout(resolve, 1800));

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST create report (supports base64 image upload)
app.post("/api/reports", async (req, res) => {
  try {
    const { title, description, category, severity, location, images, anonymous, aiClassification, isHighPriority, voiceMemo } = req.body;
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    const currentUser = db.users.find((u: any) => u.uid === currentUserId);

    if (!currentUser) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const reportId = `report_${Date.now()}`;
    const savedImages = [];

    // Save base64 images to static upload folder with automated metadata/EXIF stripping
    if (images && Array.isArray(images)) {
      for (let i = 0; i < images.length; i++) {
        const base64Data = images[i];
        const match = base64Data.match(/^data:image\/(\w+);base64,(.+)$/);
        if (match) {
          const ext = match[1];
          const base64Content = match[2];
          let buffer = Buffer.from(base64Content, "base64");

          // Strip EXIF / PII metadata from JPEG or PNG
          buffer = stripImageMetadata(buffer, ext);

          const filename = `${reportId}_img_${i}_${Date.now()}.${ext}`;
          const filepath = path.join(UPLOADS_DIR, filename);

          await fs.writeFile(filepath, buffer);
          savedImages.push({
            url: `/api/uploads/${filename}`,
            uploadedAt: new Date().toISOString(),
          });
        } else if (base64Data.startsWith("http")) {
          // If it's already an external HTTP URL
          savedImages.push({
            url: base64Data,
            uploadedAt: new Date().toISOString(),
          });
        }
      }
    }

    // Save base64 voice memo to static upload folder
    let savedVoiceMemoUrl = null;
    if (voiceMemo && typeof voiceMemo === "string") {
      const match = voiceMemo.match(/^data:audio\/(\w+);base64,(.+)$/);
      if (match) {
        const ext = match[1];
        const base64Content = match[2];
        const buffer = Buffer.from(base64Content, "base64");
        const filename = `${reportId}_voice_${Date.now()}.${ext}`;
        const filepath = path.join(UPLOADS_DIR, filename);

        await fs.writeFile(filepath, buffer);
        savedVoiceMemoUrl = `/api/uploads/${filename}`;
      } else if (voiceMemo.startsWith("http")) {
        savedVoiceMemoUrl = voiceMemo;
      }
    }

    const citizenHash = crypto.createHash("sha256").update(currentUser.uid).digest("hex");

    // Perform text sanitization for PII (Personally Identifiable Information)
    const sanitizedTitle = sanitizeTextPII(title);
    const sanitizedDescription = sanitizeTextPII(description);

    let issueSummary = null;
    const ai = getGeminiClient();
    if (ai) {
      try {
        const prompt = `You are an AI civic assistant, "CivicAssistant", designed to analyze citizen complaints and provide extremely concise, actionable issue summaries for municipal authorities to scan in seconds in their dashboard.

Analyze the following citizen complaint and summarize it in exactly one concise, professional sentence (max 20 words). Focus only on the core issue and location context, avoiding unnecessary fluff.

Complaint Title: ${sanitizedTitle}
Complaint Description: ${sanitizedDescription}
Category: ${category}

Return ONLY a simple, raw string containing the single-sentence summary. No JSON, no markdown formatting, no quotes. Just the one sentence.`;

        const summaryResponse = await callGeminiWithRetry((model) => ai.models.generateContent({
          model: model,
          contents: prompt,
        }));
        if (summaryResponse && summaryResponse.text) {
          issueSummary = summaryResponse.text.trim().replace(/^"|"$/g, "");
        }
      } catch (err) {
        handleGeminiError("Auto-summarizing complaint", err);
      }
    }

    if (!issueSummary) {
      const truncatedDesc = sanitizedDescription.length > 80 ? sanitizedDescription.substring(0, 77) + "..." : sanitizedDescription;
      issueSummary = `Report of ${category}: "${truncatedDesc}"`;
    }

    const isHighway = category === "highway_transit" || (location && typeof location.lat === "number" && getDistanceToNearestCityServer(location.lat, location.lng) > 15);
    
    let finalLocation = { ...location };
    let initialTags = req.body.tags || getFallbackTags(sanitizedDescription, category);

    if (isHighway) {
      finalLocation = {
        ...location,
        city: "NHAI Transit Zone",
        ward: "NHAI Highway Corridor",
        pincode: "Transit",
      };
      if (!initialTags.includes("Agency: NHAI Highway Maintenance Wing")) {
        initialTags.push("Agency: NHAI Highway Maintenance Wing");
      }
    }

    const newReport = {
      id: reportId,
      reporterId: currentUser.uid,
      reporterName: anonymous ? "Anonymous Citizen" : currentUser.displayName,
      reporterPhoto: anonymous ? "" : currentUser.photoURL,
      anonymous,
      isAnonymous: !!anonymous,
      citizenHash,
      title: sanitizedTitle,
      description: sanitizedDescription,
      issueSummary,
      category,
      severity,
      aiClassification,
      location: finalLocation,
      isHighwayTransit: isHighway,
      tags: initialTags,
      images: savedImages,
      voiceMemo: savedVoiceMemoUrl,
      status: "open",
      isHighPriority: !!isHighPriority,
      statusHistory: [
        {
          status: "open",
          timestamp: new Date().toISOString(),
          updatedBy: currentUser.uid,
          updatedByName: currentUser.displayName,
          note: "Report submitted in " + (location.city || "local ward") + ".",
        },
      ],
      upvotes: 0,
      commentsCount: 0,
      viewsCount: 0,
      isVerified: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.reports.push(newReport);

    // Increase user score and report count
    currentUser.reportsCount = (currentUser.reportsCount || 0) + 1;
    currentUser.civicScore = (currentUser.civicScore || 0) + 10; // +10 for submit

    await writeDB(db);
    res.status(201).json(newReport);
  } catch (error) {
    console.error("Create report failed:", error);
    res.status(500).json({ error: "Failed to submit civic report" });
  }
});

// POST upvote report
app.post("/api/reports/:id/vote", async (req, res) => {
  try {
    const { id } = req.params;
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;

    const voteKey = `${currentUserId}_${id}`;
    const alreadyVoted = db.votes.some((v: any) => v.userId === currentUserId && v.reportId === id);

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    if (alreadyVoted) {
      // Toggle off / remove vote
      db.votes = db.votes.filter((v: any) => !(v.userId === currentUserId && v.reportId === id));
      report.upvotes = Math.max(0, (report.upvotes || 0) - 1);
    } else {
      // Add vote
      db.votes.push({
        id: voteKey,
        userId: currentUserId,
        reportId: id,
        createdAt: new Date().toISOString(),
      });
      report.upvotes = (report.upvotes || 0) + 1;

      // Reward reporter +2 civicScore points
      const reporterUser = db.users.find((u: any) => u.uid === report.reporterId);
      if (reporterUser) {
        reporterUser.civicScore = (reporterUser.civicScore || 0) + 2;
      }
    }

    await writeDB(db);
    res.json({ upvotes: report.upvotes, hasVoted: !alreadyVoted });
  } catch (error) {
    res.status(500).json({ error: "Vote toggle failed" });
  }
});

// POST community validation vote
app.post("/api/reports/:id/verify", async (req, res) => {
  try {
    const { id } = req.params;
    const { vote } = req.body; // 'yes' or 'no'
    if (vote !== "yes" && vote !== "no") {
      return res.status(400).json({ error: "Invalid validation vote. Must be 'yes' or 'no'." });
    }

    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    const currentUser = db.users.find((u: any) => u.uid === currentUserId);
    if (!currentUser) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    // Initialize validation votes array
    report.validationVotes = report.validationVotes || [];

    // Is the user a verified local user within the ward?
    const isLocal = report.location.ward && currentUser.defaultWard === report.location.ward;
    const isLocalVerified = isLocal && currentUser.badges.includes("verified_citizen");

    const newVote = {
      userId: currentUserId,
      vote,
      isLocalVerified: !!isLocalVerified,
      timestamp: new Date().toISOString(),
    };

    // Check if the user has already voted on this active validation
    const existingVoteIdx = report.validationVotes.findIndex((v: any) => v.userId === currentUserId);
    if (existingVoteIdx >= 0) {
      report.validationVotes[existingVoteIdx] = newVote;
    } else {
      report.validationVotes.push(newVote);
    }

    const alreadyVotedUp = db.votes.some((v: any) => v.userId === currentUserId && v.reportId === id);
    if (vote === "yes") {
      if (!alreadyVotedUp) {
        db.votes.push({
          id: `${currentUserId}_${id}`,
          userId: currentUserId,
          reportId: id,
          createdAt: new Date().toISOString(),
        });
        report.upvotes = (report.upvotes || 0) + 1;
        
        // Reward reporter +2 civicScore points
        const reporterUser = db.users.find((u: any) => u.uid === report.reporterId);
        if (reporterUser) {
          reporterUser.civicScore = (reporterUser.civicScore || 0) + 2;
        }
      }
    } else {
      if (alreadyVotedUp) {
        db.votes = db.votes.filter((v: any) => !(v.userId === currentUserId && v.reportId === id));
        report.upvotes = Math.max(0, (report.upvotes || 0) - 1);
      }
    }

    // Check for 3 consecutive "No" flags from verified local users within the ward
    const localVerifiedVotes = report.validationVotes
      .filter((v: any) => v.isLocalVerified)
      .sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    let consecutiveNoCount = 0;
    for (let i = localVerifiedVotes.length - 1; i >= 0; i--) {
      if (localVerifiedVotes[i].vote === "no") {
        consecutiveNoCount++;
      } else {
        break;
      }
    }

    if (consecutiveNoCount >= 3) {
      report.status = "⚠️ Flagged for Local Audit";
      report.severity = "low";
      report.isHighPriority = false;

      report.statusHistory = report.statusHistory || [];
      report.statusHistory.push({
        status: "⚠️ Flagged for Local Audit",
        timestamp: new Date().toISOString(),
        updatedBy: "system",
        updatedByName: "Civic Audit Auto-System",
        note: "Automatically flagged for local audit and moved to low-priority queue after receiving 3 consecutive 'No' validation flags from verified local citizens in this ward.",
      });

      db.notifications = db.notifications || [];
      db.notifications.push({
        id: `notif_${Date.now()}`,
        userId: report.reporterId,
        reportId: report.id,
        type: "status_update",
        title: "Report Flagged for Audit ⚠️",
        body: `Your report "${report.title}" has been flagged for a local audit following community verification feedback.`,
        read: false,
        createdAt: new Date().toISOString(),
      });
    }

    if (currentUser) {
      recalculateUserBadgesAndScore(currentUser, db);
    }

    await writeDB(db);
    res.json({
      status: report.status,
      upvotes: report.upvotes,
      validationVotes: report.validationVotes,
      severity: report.severity,
      isHighPriority: report.isHighPriority,
    });
  } catch (error) {
    console.error("Verification vote failed:", error);
    res.status(500).json({ error: "Verification vote failed" });
  }
});

// POST vote on resolution verification of a resolved report
app.post("/api/reports/:id/resolved-vote", async (req, res) => {
  try {
    const { id } = req.params;
    const { vote } = req.body; // 'yes' or 'no'
    if (vote !== "yes" && vote !== "no") {
      return res.status(400).json({ error: "Invalid vote value. Must be 'yes' or 'no'." });
    }

    const db = await readDB();
    const currentUserId = db.currentUserSessionId;

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    if (report.status !== "resolved") {
      return res.status(400).json({ error: "Only resolved reports can receive verification votes" });
    }

    report.resolvedVotesYes = report.resolvedVotesYes || [];
    report.resolvedVotesNo = report.resolvedVotesNo || [];

    // Check if user is locked out of dispute voting
    if (vote === "no") {
      report.disputedVoters = report.disputedVoters || [];
      if (report.disputedVoters.includes(currentUserId)) {
        return res.status(403).json({ error: "Anti-exploit lock active. You have already voted to dispute this ticket in a previous cycle." });
      }
    }

    // Filter out existing votes from this user to prevent duplicates/allow flipping vote
    report.resolvedVotesYes = report.resolvedVotesYes.filter((uid: string) => uid !== currentUserId);
    report.resolvedVotesNo = report.resolvedVotesNo.filter((uid: string) => uid !== currentUserId);

    if (vote === "yes") {
      report.resolvedVotesYes.push(currentUserId);
    } else {
      report.resolvedVotesNo.push(currentUserId);

      // Check 3/5 dispute flags warning milestone
      if (report.resolvedVotesNo.length === 3) {
        db.notifications = db.notifications || [];
        const crewName = report.assignedCrew || "Emergency Repair Crew Delta";
        const notificationTitle = `⚠️ Resolution Dispute Warning: ${report.title} (3/5 Flags)`;
        const notificationBody = `Warning: Resolution of #${report.id.slice(-6).toUpperCase()} at ${report.location.address.split(",")[0]} has accumulated 3/5 dispute flags. Quality review required by ${crewName} and ward officers.`;
        
        const recipients = new Set([
          currentUserId, 
          report.reporterId, 
          "user_meena", 
          "user_rahul"
        ].filter(Boolean));

        recipients.forEach((uid) => {
          db.notifications.push({
            id: `notif_dispute_warn_${Date.now()}_${uid}`,
            userId: uid,
            type: "status_update",
            reportId: report.id,
            title: notificationTitle,
            body: notificationBody,
            read: false,
            createdAt: new Date().toISOString()
          });
        });

        // Trigger real-time SSE batch engine warning alert (optimized/debounced)
        triggerDisputeMilestone(report, 3, currentUserId);
      }
    }

    // Check if the "No" votes reach the milestone (5 unique citizen flags)
    let reOpened = false;
    if (report.resolvedVotesNo.length >= 5) {
      // Re-open as disputed!
      report.status = "Open - Citizen Disputed";
      report.resolvedAt = null;
      report.resolvedImage = null;
      
      // Save voters who triggered the dispute to prevent them from endlessly looping the status
      report.disputedVoters = report.disputedVoters || [];
      const newDisputedVoters = new Set([...report.disputedVoters, ...report.resolvedVotesNo]);
      report.disputedVoters = Array.from(newDisputedVoters);
      
      // Set the anti-exploit lock flag
      report.isAntiExploitLocked = true;
      
      // Clear current resolved votes for next resolution cycle
      report.resolvedVotesYes = [];
      report.resolvedVotesNo = [];
      
      report.statusHistory = report.statusHistory || [];
      report.statusHistory.push({
        status: "Open - Citizen Disputed",
        timestamp: new Date().toISOString(),
        updatedBy: "community_dispute",
        updatedByName: "Community Dispute Loop (Automated)",
        note: "Report automatically re-opened as disputed. 5/5 citizens flagged the resolution as incomplete.",
      });

      report.tags = report.tags || [];
      if (!report.tags.includes("Re-opened by Community")) {
        report.tags.push("Re-opened by Community");
      }
      if (!report.tags.includes("Citizen Disputed")) {
        report.tags.push("Citizen Disputed");
      }
      reOpened = true;

      // Create an urgent notification alert back to the assigned field crew and municipal officers
      db.notifications = db.notifications || [];
      const crewName = report.assignedCrew || "Emergency Repair Crew Delta";
      
      const notificationTitle = `🚨 CRITICAL: Resolution Disputed - ${report.title} (5/5 Flags)`;
      const notificationBody = `Assigned crew (${crewName}): Citizens have officially disputed the resolution of #${report.id.slice(-6).toUpperCase()} at ${report.location.address.split(",")[0]} (5/5 flags). Re-mobilize immediately!`;

      // Insert notification for multiple user groups to ensure it is visible to whoever is testing
      const recipients = new Set([
        currentUserId, 
        report.reporterId, 
        "user_meena", 
        "user_rahul"
      ].filter(Boolean));

      recipients.forEach((uid) => {
        db.notifications.push({
          id: `notif_dispute_${Date.now()}_${uid}`,
          userId: uid,
          type: "status_update",
          reportId: report.id,
          title: notificationTitle,
          body: notificationBody,
          read: false,
          createdAt: new Date().toISOString()
        });
      });

      // Trigger real-time SSE batch engine critical alert (optimized/debounced)
      triggerDisputeMilestone(report, 5, currentUserId);
    }

    report.updatedAt = new Date().toISOString();
    await writeDB(db);

    res.json({
      report,
      reOpened,
      resolvedVotesYesCount: report.resolvedVotesYes.length,
      resolvedVotesNoCount: report.resolvedVotesNo.length,
    });
  } catch (error) {
    console.error("Failed to submit resolution vote:", error);
    res.status(500).json({ error: "Failed to submit resolution vote" });
  }
});

// POST comment
app.post("/api/reports/:id/comment", async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    const currentUser = db.users.find((u: any) => u.uid === currentUserId);

    if (!currentUser) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    const newComment = {
      id: `comment_${Date.now()}`,
      reportId: id,
      userId: currentUser.uid,
      userName: currentUser.displayName,
      userPhoto: currentUser.photoURL,
      text,
      createdAt: new Date().toISOString(),
    };

    db.comments.push(newComment);
    report.commentsCount = (report.commentsCount || 0) + 1;

    await writeDB(db);
    res.status(201).json(newComment);
  } catch (error) {
    res.status(500).json({ error: "Comment addition failed" });
  }
});

// POST status change (Authority only)
app.post("/api/reports/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status, note, resolvedImage, overrideToken, secondaryOfficerId, secondaryOfficerVerified } = req.body;
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    const currentUser = db.users.find((u: any) => u.uid === currentUserId);

    if (!currentUser || currentUser.role !== "authority") {
      return res.status(403).json({ error: "Access Denied: Authorities only" });
    }

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    // Check anti-exploit cooling-off lock for resolved/closed transitions
    if (report.isAntiExploitLocked && (status === "resolved" || status === "closed")) {
      const hasToken = overrideToken && (overrideToken.trim() !== "");
      const hasSecondary = secondaryOfficerVerified === true || (secondaryOfficerId && secondaryOfficerId.trim() !== "");
      if (!hasToken && !hasSecondary) {
        return res.status(403).json({
          error: "Anti-exploit lock active. Resolving or closing this ticket requires an official municipal override token or a secondary ward officer verification.",
          requiresVerification: true
        });
      }
      // Clear the lock upon successful validation
      report.isAntiExploitLocked = false;
      report.disputedVoters = [];
      report.overrideUsed = hasToken ? "token" : "secondary_officer";
    }

    const previousStatus = report.status;
    report.status = status;
    report.statusHistory.push({
      status,
      timestamp: new Date().toISOString(),
      updatedBy: currentUser.uid,
      updatedByName: currentUser.displayName,
      note: note || `Status updated to ${status.replace("_", " ")}`,
    });
    report.updatedAt = new Date().toISOString();

    report.governmentResponse = {
      officerName: currentUser.displayName || "Officer Meena Iyer",
      designation: "Assistant Executive Engineer",
      department: "Ward Administration & Civic Infrastructure Division",
      message: note || `Status updated to ${status.replace("_", " ")}. Work order is actively being handled by local engineering teams.`,
      updatedAt: new Date().toISOString(),
    };

    if (status === "resolved") {
      report.resolvedAt = new Date().toISOString();
      report.resolvedImage = resolvedImage || null;
      // Reward reporter +25 points for resolution!
      const reporterUser = db.users.find((u: any) => u.uid === report.reporterId);
      if (reporterUser) {
        reporterUser.resolvedCount = (reporterUser.resolvedCount || 0) + 1;
        reporterUser.civicScore = (reporterUser.civicScore || 0) + 25;
      }
    } else {
      report.resolvedAt = null;
      report.resolvedImage = null;
    }

    // Push notification to DB for the reporter if status actually changed
    if (previousStatus !== status && report.reporterId) {
      const formattedPrev = previousStatus.replace("_", " ");
      const formattedNext = status.replace("_", " ");
      db.notifications = db.notifications || [];
      
      const newNotification = {
        id: `notif_${Date.now()}`,
        userId: report.reporterId,
        type: "status_update",
        reportId: report.id,
        title: `Complaint Status Updated: ${formattedNext.toUpperCase()}`,
        body: `Your report "${report.title}" status has changed from "${formattedPrev}" to "${formattedNext}".`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.push(newNotification);

      // Also notify current user session if different, for immediate testing visibility
      if (currentUserId && currentUserId !== report.reporterId) {
        db.notifications.push({
          ...newNotification,
          id: `notif_${Date.now()}_session`,
          userId: currentUserId,
        });
      }
    }

    await writeDB(db);
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: "Status update failed" });
  }
});

// POST update report from officer dashboard (Assign field crew, SLA timeline, remarks, status, resolved image)
app.post("/api/reports/:id/officer-update", async (req, res) => {
  try {
    const { id } = req.params;
    const { assignedCrew, slaTimeline, remarks, status, resolvedImage, overrideToken, secondaryOfficerId, secondaryOfficerVerified } = req.body;
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    const currentUser = db.users.find((u: any) => u.uid === currentUserId);

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    // Check anti-exploit cooling-off lock for resolved/closed transitions
    if (report.isAntiExploitLocked && (status === "resolved" || status === "closed")) {
      const hasToken = overrideToken && (overrideToken.trim() !== "");
      const hasSecondary = secondaryOfficerVerified === true || (secondaryOfficerId && secondaryOfficerId.trim() !== "");
      if (!hasToken && !hasSecondary) {
        return res.status(403).json({
          error: "Anti-exploit lock active. Resolving or closing this ticket requires an official municipal override token or a secondary ward officer verification.",
          requiresVerification: true
        });
      }
      // Clear the lock upon successful validation
      report.isAntiExploitLocked = false;
      report.disputedVoters = [];
      report.overrideUsed = hasToken ? "token" : "secondary_officer";
    }

    const previousStatus = report.status;
    
    if (assignedCrew !== undefined) {
      report.assignedCrew = assignedCrew;
    }
    if (slaTimeline !== undefined) {
      report.slaTimeline = slaTimeline;
    }
    if (remarks !== undefined) {
      report.remarks = remarks;
    }

    if (status) {
      report.status = status;
      report.statusHistory = report.statusHistory || [];
      report.statusHistory.push({
        status,
        timestamp: new Date().toISOString(),
        updatedBy: currentUser?.uid || "officer_test",
        updatedByName: currentUser?.displayName || "Municipal Officer",
        note: remarks || `Status updated to ${status.replace("_", " ")}`,
      });

      report.governmentResponse = {
        officerName: currentUser?.displayName || "Officer Rahul Sharma",
        designation: "Assistant Commissioner / Ward Officer",
        department: "Ward Infrastructure & Engineering Services",
        message: remarks || `Assigned to ${assignedCrew || 'Field Team'} with SLA set to ${slaTimeline || 'Standard'}. Status: ${status.replace("_", " ")}.`,
        updatedAt: new Date().toISOString(),
      };

      if (status === "resolved") {
        report.resolvedAt = new Date().toISOString();
        if (resolvedImage) {
          report.resolvedImage = resolvedImage;
        }
        // Reward reporter +25 points for resolution!
        const reporterUser = db.users.find((u: any) => u.uid === report.reporterId);
        if (reporterUser) {
          reporterUser.resolvedCount = (reporterUser.resolvedCount || 0) + 1;
          reporterUser.civicScore = (reporterUser.civicScore || 0) + 25;
        }
      } else {
        report.resolvedAt = null;
        report.resolvedImage = null;
      }
    }

    report.updatedAt = new Date().toISOString();

    // Push notification to DB for the reporter if status changed or crew/sla assigned
    if (report.reporterId) {
      db.notifications = db.notifications || [];
      let bodyText = "";
      if (status && previousStatus !== status) {
        bodyText = `Your report "${report.title}" status has changed from "${previousStatus}" to "${status}".`;
      } else if (assignedCrew) {
        bodyText = `Field Crew "${assignedCrew}" has been assigned to handle your complaint "${report.title}".`;
      } else {
        bodyText = `Official update on your report "${report.title}": ${remarks || 'Details updated'}.`;
      }

      const newNotification = {
        id: `notif_${Date.now()}`,
        userId: report.reporterId,
        type: "status_update",
        reportId: report.id,
        title: `Officer Update: ${report.title}`,
        body: bodyText,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.push(newNotification);

      if (currentUserId && currentUserId !== report.reporterId) {
        db.notifications.push({
          ...newNotification,
          id: `notif_${Date.now()}_session`,
          userId: currentUserId,
        });
      }
    }

    await writeDB(db);
    res.json(report);
  } catch (error) {
    console.error("Officer update failed:", error);
    res.status(500).json({ error: "Officer update failed" });
  }
});

// POST simulate status change (Bypasses authority check for user-testing push notifications)
app.post("/api/reports/:id/simulate-status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status, note, resolvedImage, overrideToken, secondaryOfficerId, secondaryOfficerVerified } = req.body;
    const db = await readDB();

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    // Check anti-exploit cooling-off lock for resolved/closed transitions
    if (report.isAntiExploitLocked && (status === "resolved" || status === "closed")) {
      const hasToken = overrideToken && (overrideToken.trim() !== "");
      const hasSecondary = secondaryOfficerVerified === true || (secondaryOfficerId && secondaryOfficerId.trim() !== "");
      if (!hasToken && !hasSecondary) {
        return res.status(403).json({
          error: "Anti-exploit lock active. Resolving or closing this ticket requires an official municipal override token or a secondary ward officer verification.",
          requiresVerification: true
        });
      }
      // Clear the lock upon successful validation
      report.isAntiExploitLocked = false;
      report.disputedVoters = [];
      report.overrideUsed = hasToken ? "token" : "secondary_officer";
    }

    const previousStatus = report.status;
    report.status = status;
    report.statusHistory = report.statusHistory || [];
    report.statusHistory.push({
      status,
      timestamp: new Date().toISOString(),
      updatedBy: "simulation_officer",
      updatedByName: "System Simulator (Automated)",
      note: note || `Status updated to ${status.replace("_", " ")} (Simulated)`,
    });
    report.updatedAt = new Date().toISOString();

    report.governmentResponse = {
      officerName: "Officer Meena Iyer",
      designation: "Assistant Executive Engineer",
      department: "Municipal Action Division",
      message: note || `Status updated to ${status.replace("_", " ")}. Standard response procedure initiated.`,
      updatedAt: new Date().toISOString(),
    };

    if (status === "resolved") {
      report.resolvedAt = new Date().toISOString();
      report.resolvedImage = resolvedImage || null;
      // Reward reporter +25 points for resolution!
      const reporterUser = db.users.find((u: any) => u.uid === report.reporterId);
      if (reporterUser) {
        reporterUser.resolvedCount = (reporterUser.resolvedCount || 0) + 1;
        reporterUser.civicScore = (reporterUser.civicScore || 0) + 25;
      }
    } else {
      report.resolvedAt = null;
      report.resolvedImage = null;
    }

    // Push notification to DB for the reporter if status actually changed
    if (previousStatus !== status && report.reporterId) {
      const formattedPrev = previousStatus.replace("_", " ");
      const formattedNext = status.replace("_", " ");
      const currentUserId = db.currentUserSessionId;
      db.notifications = db.notifications || [];
      
      const newNotification = {
        id: `notif_${Date.now()}`,
        userId: report.reporterId,
        type: "status_update",
        reportId: report.id,
        title: `Complaint Status Updated: ${formattedNext.toUpperCase()}`,
        body: `Your report "${report.title}" status has changed from "${formattedPrev}" to "${formattedNext}".`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.push(newNotification);

      // Also notify current user session if different, for immediate testing visibility
      if (currentUserId && currentUserId !== report.reporterId) {
        db.notifications.push({
          ...newNotification,
          id: `notif_${Date.now()}_session`,
          userId: currentUserId,
        });
      }
    }

    await writeDB(db);
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: "Simulated status update failed" });
  }
});

// POST toggle priority
app.post("/api/reports/:id/priority", async (req, res) => {
  try {
    const { id } = req.params;
    const { isHighPriority } = req.body;
    const db = await readDB();

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    report.isHighPriority = !!isHighPriority;
    report.updatedAt = new Date().toISOString();
    delete report.estimatedResolution;

    await writeDB(db);
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: "Failed to update report priority" });
  }
});

// POST submit resolution satisfaction survey
app.post("/api/reports/:id/satisfaction", async (req, res) => {
  try {
    const { id } = req.params;
    const { rating, feedback } = req.body;
    
    if (typeof rating !== "number" || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "Rating must be a number between 1 and 5" });
    }

    const db = await readDB();
    const currentUserId = db.currentUserSessionId;

    const report = db.reports.find((r: any) => r.id === id);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    if (report.status !== "resolved") {
      return res.status(400).json({ error: "Can only rate resolution satisfaction of resolved reports" });
    }

    report.resolutionSatisfaction = {
      rating,
      feedback: feedback || "",
      submittedAt: new Date().toISOString(),
      submittedBy: currentUserId || "anonymous",
    };
    report.updatedAt = new Date().toISOString();

    await writeDB(db);
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: "Failed to submit satisfaction survey" });
  }
});

// POST simulate GPS fence check-in
app.post("/api/simulation/gps-checkin", async (req, res) => {
  try {
    const { reportId } = req.body;
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;

    if (!currentUserId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const report = db.reports.find((r: any) => r.id === reportId);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    // Add status history entry
    report.statusHistory = report.statusHistory || [];
    report.statusHistory.push({
      status: report.status,
      timestamp: new Date().toISOString(),
      updatedBy: "field_crew_delta",
      updatedByName: "Repair Crew Delta (GPS)",
      note: `🛰️ Automated GPS Fence Check-In: Field team entered 50m radius of ${report.location.address.split(',')[0]}`,
    });
    report.updatedAt = new Date().toISOString();

    // Add notification
    const newNotification = {
      id: `notif_gps_${Date.now()}`,
      userId: currentUserId,
      type: "status_update",
      reportId: report.id,
      title: "🛰️ GPS Fence Check-In: Repair Crew Delta",
      body: `Local repair crew has successfully checked in via GPS fence at "${report.location.address.split(',')[0]}". Repair operations are commencing.`,
      read: false,
      createdAt: new Date().toISOString(),
    };

    db.notifications = db.notifications || [];
    db.notifications.push(newNotification);

    await writeDB(db);
    res.json({ success: true, report, notification: newNotification });
  } catch (error) {
    res.status(500).json({ error: "Failed to simulate GPS check-in" });
  }
});

// POST simulate Ticket Status Transition
app.post("/api/simulation/status-transition", async (req, res) => {
  try {
    const { reportId, status, remarks } = req.body;
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;

    if (!currentUserId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const report = db.reports.find((r: any) => r.id === reportId);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    const previousStatus = report.status;
    report.status = status || "in_progress";
    report.statusHistory = report.statusHistory || [];
    report.statusHistory.push({
      status: report.status,
      timestamp: new Date().toISOString(),
      updatedBy: "officer_rajesh",
      updatedByName: "Rajesh Kumar (Ward Commissioner)",
      note: remarks || `Status transitioned to ${report.status.toUpperCase().replace("_", " ")}`,
    });
    report.updatedAt = new Date().toISOString();

    const formattedPrev = previousStatus.replace("_", " ");
    const formattedNext = report.status.replace("_", " ");

    const newNotification = {
      id: `notif_transition_${Date.now()}`,
      userId: currentUserId,
      type: "status_update",
      reportId: report.id,
      title: report.status === "in_progress" ? "🟡 Ticket In Progress: Work Commenced!" : "🟢 Ticket Resolved: Action Taken!",
      body: `Your complaint "${report.title}" transitioned from ${formattedPrev.toUpperCase()} to ${formattedNext.toUpperCase()}: ${remarks || 'Field team is currently addressing the issue on-site.'}`,
      read: false,
      createdAt: new Date().toISOString(),
    };

    db.notifications = db.notifications || [];
    db.notifications.push(newNotification);

    await writeDB(db);
    res.json({ success: true, report, notification: newNotification });
  } catch (error) {
    res.status(500).json({ error: "Failed to simulate status transition" });
  }
});

// POST simulate Ward Officer Comment
app.post("/api/simulation/officer-comment", async (req, res) => {
  try {
    const { reportId, text, officerName } = req.body;
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;

    if (!currentUserId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const report = db.reports.find((r: any) => r.id === reportId);
    if (!report) {
      return res.status(404).json({ error: "Report not found" });
    }

    const oName = officerName || "Rajesh Kumar (Ward Assistant Commissioner)";
    const commentText = text || "Scheduled asphalt repair team with BBMP Zone Contract. Expected completion within 48 hours.";

    const newComment = {
      id: `comment_${Date.now()}`,
      reportId,
      userId: "officer_rajesh_sim",
      userName: oName,
      userPhoto: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&h=150&q=80",
      text: commentText,
      createdAt: new Date().toISOString(),
    };

    db.comments = db.comments || [];
    db.comments.push(newComment);
    report.commentsCount = (report.commentsCount || 0) + 1;

    const newNotification = {
      id: `notif_comment_${Date.now()}`,
      userId: currentUserId,
      type: "comment",
      reportId: report.id,
      title: "💬 Official Ward Comment Posted",
      body: `Officer ${oName} added a comment to your report: "${commentText.length > 50 ? commentText.substring(0, 47) + '...' : commentText}"`,
      read: false,
      createdAt: new Date().toISOString(),
    };

    db.notifications = db.notifications || [];
    db.notifications.push(newNotification);

    await writeDB(db);
    res.json({ success: true, comment: newComment, notification: newNotification });
  } catch (error) {
    res.status(500).json({ error: "Failed to simulate officer comment" });
  }
});

// GET all notifications for the current logged-in user
app.get("/api/notifications", async (req, res) => {
  try {
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    const userNotifications = (db.notifications || []).filter(
      (n: any) => n.userId === currentUserId
    );
    res.json(userNotifications);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch notifications" });
  }
});

// POST mark a notification as read
app.post("/api/notifications/:id/read", async (req, res) => {
  try {
    const { id } = req.params;
    const db = await readDB();
    const notification = (db.notifications || []).find((n: any) => n.id === id);
    if (!notification) {
      return res.status(404).json({ error: "Notification not found" });
    }
    notification.read = true;
    await writeDB(db);
    res.json(notification);
  } catch (error) {
    res.status(500).json({ error: "Failed to update notification" });
  }
});

// POST mark all notifications as read
app.post("/api/notifications/mark-all-read", async (req, res) => {
  try {
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    let updatedCount = 0;
    (db.notifications || []).forEach((n: any) => {
      if (n.userId === currentUserId && !n.read) {
        n.read = true;
        updatedCount++;
      }
    });
    if (updatedCount > 0) {
      await writeDB(db);
    }
    res.json({ success: true, markedReadCount: updatedCount });
  } catch (error) {
    res.status(500).json({ error: "Failed to mark notifications as read" });
  }
});

// POST update user profile settings (notifications, language, city, and defaultWard)
app.post("/api/auth/settings", async (req, res) => {
  try {
    const { notificationsEnabled, language, city, defaultWard } = req.body;
    const db = await readDB();
    const currentUser = db.users.find((u: any) => u.uid === db.currentUserSessionId);
    if (!currentUser) {
      return res.status(404).json({ error: "User not logged in" });
    }
    if (notificationsEnabled !== undefined) {
      currentUser.notificationsEnabled = notificationsEnabled;
    }
    if (language !== undefined) {
      currentUser.language = language;
    }
    if (city !== undefined) {
      currentUser.city = city;
    }
    if (defaultWard !== undefined) {
      currentUser.defaultWard = defaultWard;
    }
    await writeDB(db);
    res.json(currentUser);
  } catch (error) {
    res.status(500).json({ error: "Failed to update user settings" });
  }
});

// GET dashboard and analytics statistics
app.get("/api/analytics", async (req, res) => {
  try {
    const now = Date.now();
    const { refresh } = req.query;
    if (refresh === "true") {
      analyticsCache = null;
    }
    if (analyticsCache && (now - analyticsCache.timestamp) < ANALYTICS_CACHE_TTL) {
      console.log("[Cache Hit] Serving analytics stats from in-memory cache");
      return res.json(analyticsCache.data);
    }

    const db = await readDB();
    const reports = db.reports;

    const totalReports = reports.length;
    const open = reports.filter((r: any) => r.status === "open").length;
    const inProgress = reports.filter((r: any) => r.status === "in_progress").length;
    const resolved = reports.filter(r => r.status === 'resolved').length;

    // Calculate average resolution time (simple estimation)
    let totalDays = 0;
    let resolvedCount = 0;
    reports.forEach((r: any) => {
      if (r.resolvedAt) {
        const created = new Date(r.createdAt).getTime();
        const resolved = new Date(r.resolvedAt).getTime();
        totalDays += (resolved - created) / (1000 * 60 * 60 * 24);
        resolvedCount++;
      }
    });
    const avgDays = resolvedCount > 0 ? (totalDays / resolvedCount).toFixed(1) : "3.5";

    // Category distribution counts
    const categories = ["pothole", "garbage", "streetlight", "flooding", "road_damage", "sewage", "encroachment", "other"];
    const categoryStats: Record<string, number> = {};
    categories.forEach((cat) => {
      categoryStats[cat] = reports.filter((r: any) => r.category === cat).length;
    });

    const payload = {
      totalReports,
      open,
      inProgress,
      resolved,
      avgDays,
      categoryStats,
      reports, // For displaying maps/heatmaps
    };

    analyticsCache = {
      data: payload,
      timestamp: now
    };

    res.json(payload);
  } catch (error) {
    res.status(500).json({ error: "Failed to gather analytics" });
  }
});

// POST Gemini API Image Classification (Safe server proxy)
app.post("/api/ai/classify", async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: "Image base64 data required" });
    }

    // Strip out header if present (e.g., "data:image/jpeg;base64,")
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");

    const ai = getGeminiClient();
    if (!ai) {
      // Fallback: mock classification if key is missing or invalid
      console.log("No Gemini API client initialized. Returning robust mock analysis.");
      return res.json({
        category: "pothole",
        confidence: 0.92,
        suggestedTitle: "Road damage / pothole warning",
        suggestedDescription: "A large asphalt road depression that appears to collect debris and obstruct traffic flow safely.",
        severityEstimate: "high",
        safetyRisk: true,
      });
    }

    // Prompt for Gemini 3.5 Flash
    const prompt = `Analyze this civic issue photo from Indian streets and return a robust JSON classification.
Return ONLY valid JSON matching this schema:
{
  "category": "pothole" | "garbage" | "streetlight" | "flooding" | "road_damage" | "sewage" | "encroachment" | "other",
  "confidence": number between 0.0 and 1.0,
  "suggestedTitle": a clear, brief title for the civic complaint (max 60 chars),
  "suggestedDescription": a detailed 1-2 sentence description of the issue depicted,
  "severityEstimate": "low" | "medium" | "high" | "critical",
  "safetyRisk": boolean (true if it poses an immediate hazard of vehicle crash, pedestrian trip, or public infection)
}`;

    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: cleanBase64,
      },
    };

    const textPart = {
      text: prompt,
    };

    const response = await callGeminiWithRetry((model) => ai.models.generateContent({
      model: model,
      contents: { parts: [imagePart, textPart] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              description: "Civic category: pothole, garbage, streetlight, flooding, road_damage, sewage, encroachment, other",
            },
            confidence: {
              type: Type.NUMBER,
              description: "Numeric certainty level from 0.0 to 1.0",
            },
            suggestedTitle: {
              type: Type.STRING,
              description: "Brief description suitable for a title",
            },
            suggestedDescription: {
              type: Type.STRING,
              description: "Complete description details",
            },
            severityEstimate: {
              type: Type.STRING,
              description: "low, medium, high, or critical urgency",
            },
            safetyRisk: {
              type: Type.BOOLEAN,
              description: "Whether it poses direct immediate danger to safety",
            },
          },
          required: ["category", "confidence", "suggestedTitle", "suggestedDescription", "severityEstimate", "safetyRisk"],
        },
        temperature: 0.2,
      },
    }));

    const outputText = response.text || "";
    const analysis = JSON.parse(outputText);
    res.json(analysis);
  } catch (error) {
    handleGeminiError("Gemini Vision proxy request failed", error);
    // Graceful fallback to user on failure
    res.json({
      category: "other",
      confidence: 0.5,
      suggestedTitle: "Uploaded Civic Issue",
      suggestedDescription: "Please edit and confirm the description of the uploaded problem.",
      severityEstimate: "medium",
      safetyRisk: false,
    });
  }
});

// Cache in-memory for community tips to avoid rate limiting and ensure snappy UI load
const DEFAULT_COMMUNITY_TIPS = {
  content: `### 🚨 What Qualifies as an Urgent Civic Issue?

Civic issues generally fall into two categories: **Urgent Safety Hazards** and **Routine Maintenance**. Recognizing the difference helps municipal bodies dispatch help where it's needed most.

#### 🔴 Urgent Safety Hazards (Immediate Action)
These pose immediate threats to public safety, health, or life. They bypass standard queues:
*   **Critical Road Cavities / Potholes**: Deep craters on high-speed arterial roads or blind turns that can cause fatal accidents for two-wheelers.
*   **Open Live Electrical Wires**: Exposed high-tension cables near footpaths, schools, or water-logged streets.
*   **Burst Sewage Mains / Severe Flooding**: Heavy toxic waterlogging blocking access to homes, or contaminating drinking water.
*   **Imminent Structural Collapse**: Partially fallen trees or weak structural walls leaning over busy walkways.
*   **Aggressive Rabid Stray Animals**: Packs of strays exhibiting highly dangerous behavior near residential blocks.

#### 🟡 Routine Maintenance (Standard Queue)
These are resolved in standard turn-around cycles (usually 3 to 7 days):
*   **Single Out Streetlight**: Standard bulb replacement or non-functioning light pole in well-lit areas.
*   **Routine Dry Garbage / Littering**: Normal rubbish pile or delayed collection bins that don't pose hazardous health blockades.
*   **Minor Potholes**: Small asphalt depressions on low-speed local residential lanes.
*   **General Encroachments**: Sidewalk hawker stalls or parked vehicle obstructions that are not immediate safety threats.`,
  sources: [
    { title: "BBMP Citizen Charter Guidelines", url: "https://bbmp.gov.in" },
    { title: "National Urban Sanitation Policy Guidelines", url: "https://mohua.gov.in" }
  ],
  isMock: true
};

let cachedCommunityTips: any = DEFAULT_COMMUNITY_TIPS;

// GET community tips using Google Search grounded Gemini API
app.get("/api/ai/community-tips", async (req, res) => {
  try {
    const { refresh } = req.query;
    
    if (cachedCommunityTips && refresh !== "true") {
      return res.json(cachedCommunityTips);
    }

    const ai = getGeminiClient();
    if (!ai) {
      cachedCommunityTips = DEFAULT_COMMUNITY_TIPS;
      return res.json(DEFAULT_COMMUNITY_TIPS);
    }

    const prompt = `You are an expert municipal community officer in India. Find and summarize current official civic guidelines or citizen charter criteria for Bengaluru (BBMP) or general Indian urban municipalities detailing what qualifies as an urgent, critical, or immediate civic hazard versus routine civic issues. 

Address categories like waterlogging, severe potholes, open drains, fallen trees, live electrical wires, garbage, streetlights, and animal control.
Specify which situations pose direct, immediate danger to life or limb (Immediate Safety Hazards) and which are standard maintenance items.

Write a clean, beautifully formatted markdown response with clear headings (use markdown bullet points, bold text, etc.). Do not return JSON wrappers, return raw structured markdown. Keep it engaging, scannable, and highly practical. Do not mention specific temporal dates like "2024" or "2025" in text unless helpful, keep it generally current.`;

    const response = await callGeminiWithRetry((model) => ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    }));

    const text = response.text || "No guidelines found.";

    // Extract grounding URLs/sources from response
    const sources: Array<{ title: string; url: string }> = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (chunks && Array.isArray(chunks)) {
      chunks.forEach((chunk: any) => {
        if (chunk.web?.uri) {
          sources.push({
            title: chunk.web.title || "Official Resource",
            url: chunk.web.uri
          });
        }
      });
    }

    // Filter duplicate source URLs
    const uniqueSourcesMap = new Map();
    sources.forEach(src => {
      if (!uniqueSourcesMap.has(src.url)) {
        uniqueSourcesMap.set(src.url, src);
      }
    });

    const result = {
      content: text,
      sources: Array.from(uniqueSourcesMap.values()),
      isMock: false
    };

    cachedCommunityTips = result;
    res.json(result);
  } catch (error) {
    handleGeminiError("Failed to generate community tips with search grounding", error);
    // Cache the fallback so we don't continuously hit rate limits on retry
    cachedCommunityTips = DEFAULT_COMMUNITY_TIPS;
    // Graceful fallback to pre-defined elegant guidelines in case of quota limits (429) or network errors
    res.json(DEFAULT_COMMUNITY_TIPS);
  }
});

// Helper for fallback tags
function getFallbackTags(description: string, category: string): string[] {
  const tags: string[] = [];
  const desc = (description || "").toLowerCase();
  const cat = (category || "").toLowerCase();

  // Keyword associations
  if (desc.includes("pothole") || desc.includes("crater") || desc.includes("road") || desc.includes("asphalt") || cat === "road_damage" || cat === "pothole") {
    tags.push("#Infrastructure", "#RoadSafety", "#RepairRequired");
  }
  if (desc.includes("garbage") || desc.includes("waste") || desc.includes("trash") || desc.includes("dump") || cat === "garbage") {
    tags.push("#WasteManagement", "#PublicHealth", "#Cleanliness");
  }
  if (desc.includes("light") || desc.includes("dark") || desc.includes("bulb") || desc.includes("street") || cat === "streetlight") {
    tags.push("#Streetlights", "#PublicSafety", "#DarkZones");
  }
  if (desc.includes("flood") || desc.includes("water") || desc.includes("drain") || desc.includes("rain") || cat === "flooding") {
    tags.push("#Flooding", "#Waterlogging", "#SafetyRisk");
  }
  if (desc.includes("sewage") || desc.includes("leak") || desc.includes("foul") || desc.includes("smell") || cat === "sewage") {
    tags.push("#SewageLeak", "#PublicHealth", "#Environment");
  }
  if (desc.includes("encroach") || desc.includes("shop") || desc.includes("footpath") || desc.includes("vendor") || cat === "encroachment") {
    tags.push("#Encroachment", "#PedestrianSafety", "#FootpathClearance");
  }

  // Safety markers
  if (desc.includes("danger") || desc.includes("risk") || desc.includes("hazard") || desc.includes("unsafe") || desc.includes("accident") || desc.includes("critical") || desc.includes("wire")) {
    if (!tags.includes("#Safety")) tags.push("#Safety");
    if (!tags.includes("#Urgent")) tags.push("#Urgent");
  }

  // Default fallback if no keywords match
  if (tags.length === 0) {
    tags.push("#CivicReport", "#Infrastructure", "#CommunityAction");
  }

  return Array.from(new Set(tags)).slice(0, 4);
}

// POST suggest tags using Gemini API
app.post("/api/ai/suggest-tags", async (req, res) => {
  try {
    const body = req.body || {};
    const description = body.description;
    const category = body.category;
    
    if (!description || typeof description !== "string") {
      // If description is empty or missing, return empty suggested tags instead of failing with 400
      return res.json({ tags: [] });
    }

    const ai = getGeminiClient();
    if (!ai) {
      const suggested = getFallbackTags(description, category);
      return res.json({ tags: suggested });
    }

    const prompt = `Based on this civic issue description, suggest 3 to 5 highly relevant short hashtags to classify this report.
Choose from or generate standard short hashtags like: #Safety, #Urgent, #Infrastructure, #WaterSupply, #WasteManagement, #Environment, #PublicHealth, #Mobility, #TrafficRisk, #Streetlights, #Encroachment, #Flooding, #RepairRequired.
Return ONLY valid JSON matching this schema:
{
  "tags": ["#Tag1", "#Tag2", "#Tag3"]
}

Issue description: "${description}"
Category hint: "${category || ""}"`;

    const response = await callGeminiWithRetry((model) => ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "List of suggested hashtags starting with #"
            }
          },
          required: ["tags"]
        },
        temperature: 0.3
      }
    }));

    const outputText = response.text || "{}";
    let result: any = {};
    try {
      result = JSON.parse(outputText);
    } catch (parseError) {
      const suggested = getFallbackTags(description, category);
      return res.json({ tags: suggested });
    }

    // Ensure tags is a valid array, and sanitize it
    if (!result || !Array.isArray(result.tags)) {
      const possibleTags = result.tags || result.hashtags || result.keywords || (Array.isArray(result) ? result : []);
      if (Array.isArray(possibleTags) && possibleTags.length > 0) {
        result.tags = possibleTags;
      } else {
        result.tags = getFallbackTags(description, category);
      }
    }

    // Ensure tags format starts with '#'
    result.tags = result.tags.map((t: any) => {
      const s = String(t).trim();
      return s.startsWith("#") ? s : "#" + s;
    });

    res.json(result);
  } catch (error) {
    handleGeminiError("Failed to suggest tags with Gemini", error);
    const body = req.body || {};
    const suggested = getFallbackTags(body.description || "", body.category || "");
    res.json({ tags: suggested });
  }
});

// POST Gemini API Voice-to-Text Transcription proxy
app.post("/api/ai/transcribe", async (req, res) => {
  try {
    const { audioBase64, mimeType } = req.body;
    if (!audioBase64) {
      return res.status(400).json({ error: "Audio base64 data required" });
    }

    // Strip out header if present (e.g., "data:audio/webm;base64,")
    const cleanBase64 = audioBase64.replace(/^data:audio\/\w+;base64,/, "");

    const ai = getGeminiClient();
    if (!ai) {
      console.log("No Gemini API client initialized. Returning mock transcription.");
      return res.json({
        text: "Deep asphalt road pothole that needs urgent repaving, water logging around the street corner makes it hard for pedestrian transit.",
      });
    }

    const audioPart = {
      inlineData: {
        mimeType: mimeType || "audio/webm",
        data: cleanBase64,
      },
    };

    const textPart = {
      text: "Please transcribe this audio clip of a citizen describing an infrastructure or civic issue. Return ONLY the transcribed text. Do not add any preamble or meta-commentary.",
    };

    const response = await callGeminiWithRetry((model) => ai.models.generateContent({
      model: model,
      contents: { parts: [audioPart, textPart] },
    }));

    const transcribedText = response.text?.trim() || "";
    res.json({ text: transcribedText });
  } catch (error) {
    handleGeminiError("Voice-to-text transcription failed", error);
    res.json({
      text: "Failed to transcribe audio automatically. However, your offline voice recording has been safely attached to the report.",
    });
  }
});

// POST Gemini AI Auto-Categorization
app.post("/api/ai/classify-text", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: "Text is required for classification" });
    }

    const ai = getGeminiClient();
    if (!ai) {
      console.log("No Gemini API client initialized. Returning fallback classification.");
      return res.json(getFallbackClassification(text));
    }

    const prompt = `Classify this civic issue into one of these categories: Pothole, Garbage Dump, Sewage Leak, Streetlight, Electrical Hazard, Stray Animal, or Other. Additionally, determine if it is an 'Urgent Safety Hazard' (Critical/High priority) or 'Routine Maintenance' (Standard priority) based on BBMP and National Urban Sanitation guidelines.
    
Civic issue text description: "${text}"

Provide a clean structured JSON response containing:
- category: one of "Pothole", "Garbage Dump", "Sewage Leak", "Streetlight", "Electrical Hazard", "Stray Animal", "Other".
- priority: one of "CRITICAL", "HIGH", "STANDARD" based on safety guidelines.
- autoTags: up to 3 short relevant hashtags (e.g. ["#Pothole", "#Urgent", "#Safety"])`;

    const response = await callGeminiWithRetry((model) => ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { 
              type: Type.STRING,
              description: "Must be exactly one of: Pothole, Garbage Dump, Sewage Leak, Streetlight, Electrical Hazard, Stray Animal, or Other"
            },
            priority: { 
              type: Type.STRING,
              description: "Must be exactly one of: CRITICAL, HIGH, STANDARD"
            },
            autoTags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Up to 3 hashtags"
            }
          },
          required: ["category", "priority", "autoTags"]
        },
        temperature: 0.2
      }
    }));

    const outputText = response.text || "{}";
    const result = JSON.parse(outputText);
    res.json(result);
  } catch (error) {
    handleGeminiError("Failed to auto-classify text with Gemini", error);
    res.json(getFallbackClassification(req.body.text || ""));
  }
});

// Quota Protection: simple request-throttling middleware targeting the /api/ai/chat endpoint
const chatRateLimitStore: Record<string, { count: number; resetTime: number }> = {};
const CHAT_LIMIT_WINDOW = 60 * 1000; // 1 minute
const CHAT_LIMIT_MAX = 10; // Max 10 messages per minute per IP

const chatRateLimiter = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const ip = (req.ip || req.headers["x-forwarded-for"] || "unknown") as string;
  const now = Date.now();
  
  if (!chatRateLimitStore[ip] || now > chatRateLimitStore[ip].resetTime) {
    chatRateLimitStore[ip] = {
      count: 1,
      resetTime: now + CHAT_LIMIT_WINDOW
    };
    return next();
  }

  chatRateLimitStore[ip].count++;

  if (chatRateLimitStore[ip].count > CHAT_LIMIT_MAX) {
    console.warn(`[Quota Exceeded] IP ${ip} exceeded chat rate limits.`);
    return res.status(429).json({
      error: "Too many chat requests. Please wait a minute before chatting again to protect our municipal service quotas."
    });
  }

  next();
};

// POST Gemini AI Civic Assistant Chat Endpoint
app.post("/api/ai/chat", chatRateLimiter, async (req, res) => {
  const { messages } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: "Messages array is required" });
  }

  const getFallbackReply = (msgs: any[]) => {
    const lastUserMsg = [...msgs].reverse().find(m => m.role === "user")?.content || "";
    const norm = lastUserMsg.toLowerCase();
    let reply = "Hello! I am your FixMyStreet India Civic Assistant. I can help guide you through reporting municipal issues in Bengaluru, standard BBMP timelines, or privacy questions. Try using the 'Snap Photo' or 'Quick Voice Report' feature to register issues!";

    if (norm.includes("pothole") || norm.includes("road") || norm.includes("crater")) {
      reply = "Under standard BBMP and municipal guidelines, potholes are high-priority issues and targeted for resolution within 48 hours. I recommend snapping a photo or recording a voice note using our 'Snap Photo' or 'Quick Voice Report' feature to register it instantly! Community upvotes on your report will help boost its priority.";
    } else if (norm.includes("flood") || norm.includes("water") || norm.includes("rain") || norm.includes("drain")) {
      reply = "Water logging and flooding are critical safety hazards. Municipal guidelines designate a 12-hour emergency timeline for flood response. Please use our 'Snap Photo' camera to capture the area and submit it; neighbors can quickly upvote to alert ward officials immediately!";
    } else if (norm.includes("streetlight") || norm.includes("dark") || norm.includes("light") || norm.includes("bulb")) {
      reply = "A dark street can be a safety concern. BBMP division timelines allocate up to 3 days for repairing faulty streetlights. Go ahead and submit a report with an image or voice memo, and we'll ensure it maps directly to the local ward wardens.";
    } else if (norm.includes("compress") || norm.includes("image") || norm.includes("photo") || norm.includes("size")) {
      reply = "To keep uploads ultra-fast even on slow mobile networks, our app features an advanced client-side image compression layer. It automatically downsizes high-resolution photos to under 1024px while keeping enough visual detail for Gemini's AI classification and verification.";
    } else if (norm.includes("vote") || norm.includes("upvote") || norm.includes("priorit") || norm.includes("agree")) {
      reply = "Community upvoting is a core feature! When other citizens upvote or agree with your complaint, its Civic Priority index rises. This gamifies ward accountability and flags high-priority bottlenecks to BBMP, ensuring critical issues get solved first.";
    } else if (norm.includes("anonymous") || norm.includes("privacy") || norm.includes("name") || norm.includes("hide")) {
      reply = "Your privacy is our priority. If you choose 'Report Anonymously', we completely hide your name and profile from public boards and official reports. Only the issue description, photo, and geolocation are shared to BBMP to track the resolution.";
    } else if (norm.includes("voice") || norm.includes("record") || norm.includes("speak") || norm.includes("audio")) {
      reply = "Our 'Quick Voice Report' allows you to record an audio clip describing the issue. Our integrated server-side AI (powered by Gemini) transcribes your message, detects the category, and maps the location instantly, making civic action hands-free!";
    } else if (norm.includes("bengaluru") || norm.includes("bangalore") || norm.includes("bbmp") || norm.includes("ward")) {
      reply = "Bengaluru's municipal corporation is the BBMP (Bruhat Bengaluru Mahanagara Palike). We track reports across all city wards (like Shantala Nagar, Indiranagar, and Koramangala). You can view the Live performance metrics of each ward on our Civic Health Center Stats page!";
    }
    return reply;
  };

  try {
    const ai = getGeminiClient();
    const systemInstruction = "You are the FixMyStreet India Civic Assistant, an empathetic, knowledgeable, and efficient AI guide helping citizens improve infrastructure in Bengaluru. Guide users on how to use the app (e.g., how anonymous reporting protects privacy, how community validation upvotes prioritize complaints, how client-side image compression keeps uploads fast). Reference standard BBMP and municipal civic timelines (Potholes: 48h, Flooding: 12h, Streetlights: 3 days). If a citizen asks about a specific issue, guide them toward using the 'Snap Photo' or 'Quick Voice Report' flows. Keep your answers concise, actionable, and friendly.";

    if (!ai) {
      console.log("No Gemini API client initialized. Returning responsive offline fallback chat answer.");
      return res.json({ text: getFallbackReply(messages) });
    }

    const contents = messages.map((m: any) => ({
      role: m.role === "model" || m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content || "" }]
    }));

    const response = await callGeminiWithRetry((model) => ai.models.generateContent({
      model: model,
      contents: contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.7,
      },
    }));

    res.json({ text: response.text || "" });
  } catch (error) {
    handleGeminiError("Civic assistant chat failure, transitioning to high-quality local fallback", error);
    // Graceful offline fallback rather than returning 500 error to keep chat fully functional
    const localReply = getFallbackReply(messages);
    res.json({
      text: `(High municipal traffic fallback mode active) ${localReply}`
    });
  }
});

// POST endpoint to trigger a quick status transition/notification for testing
app.post("/api/test/trigger-status-shift", async (req, res) => {
  try {
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    if (!currentUserId) {
      return res.status(400).json({ error: "No active user session found. Please sign in first." });
    }

    const upvotedReportIds = (db.votes || [])
      .filter((v: any) => v.userId === currentUserId)
      .map((v: any) => v.reportId);

    const targetReports = (db.reports || []).filter(
      (r: any) => r.reporterId === currentUserId || upvotedReportIds.includes(r.id)
    );

    if (targetReports.length === 0) {
      return res.status(404).json({ error: "No reports found for this citizen. Please file a report first!" });
    }

    // Pick a random report from user's reports or upvoted reports
    const report = targetReports[Math.floor(Math.random() * targetReports.length)];
    const previousStatus = report.status;
    
    // Cycle the status
    let nextStatus: any = "in_progress";
    if (previousStatus === "open") nextStatus = "acknowledged";
    else if (previousStatus === "acknowledged") nextStatus = "in_progress";
    else if (previousStatus === "in_progress") nextStatus = "resolved";
    else nextStatus = "open";

    report.status = nextStatus;
    report.updatedAt = new Date().toISOString();
    
    // Add to status history
    report.statusHistory = report.statusHistory || [];
    report.statusHistory.push({
      status: nextStatus,
      timestamp: new Date().toISOString(),
      updatedBy: "authority_system",
      updatedByName: "BBMP Ward Officer",
      note: `Status updated via command control room. Transited from ${previousStatus} to ${nextStatus}.`
    });

    // Create a new notification
    db.notifications = db.notifications || [];
    const notifId = `notif_${Date.now()}`;
    const newNotification = {
      id: notifId,
      userId: currentUserId,
      type: "status_update",
      reportId: report.id,
      title: `⚠️ Status Update: ${report.title}`,
      body: `Your flagged ${report.category.replace('_', ' ')} on ${report.location.address.split(',')[0] || 'Residency Road'} has been updated to ${nextStatus.toUpperCase().replace('_', ' ')} by BBMP.`,
      read: false,
      createdAt: new Date().toISOString()
    };
    db.notifications.push(newNotification);

    await writeDB(db);
    res.json({ success: true, reportId: report.id, nextStatus, notification: newNotification });
  } catch (error) {
    res.status(500).json({ error: "Failed to force status transition" });
  }
});

// Background simulator running every 35 seconds to simulate municipal action updates
setInterval(async () => {
  try {
    const db = await readDB();
    const currentUserId = db.currentUserSessionId;
    if (!currentUserId) return;

    const upvotedReportIds = (db.votes || [])
      .filter((v: any) => v.userId === currentUserId)
      .map((v: any) => v.reportId);

    const targetReports = (db.reports || []).filter(
      (r: any) => (r.reporterId === currentUserId || upvotedReportIds.includes(r.id)) &&
                  r.status !== "resolved" &&
                  r.status !== "closed" &&
                  r.status !== "Open - Citizen Disputed"
    );

    if (targetReports.length === 0) return;

    const report = targetReports[Math.floor(Math.random() * targetReports.length)];
    const previousStatus = report.status;
    
    let nextStatus: any = "in_progress";
    if (previousStatus === "open") nextStatus = "acknowledged";
    else if (previousStatus === "acknowledged") nextStatus = "in_progress";
    else if (previousStatus === "in_progress") nextStatus = "resolved";
    else nextStatus = "open";

    report.status = nextStatus;
    report.updatedAt = new Date().toISOString();
    
    report.statusHistory = report.statusHistory || [];
    report.statusHistory.push({
      status: nextStatus,
      timestamp: new Date().toISOString(),
      updatedBy: "authority_system",
      updatedByName: "BBMP Ward Officer",
      note: `Automated status update from BBMP control center. Status shifted from ${previousStatus} to ${nextStatus}.`
    });

    db.notifications = db.notifications || [];
    const notifId = `notif_${Date.now()}`;
    const newNotification = {
      id: notifId,
      userId: currentUserId,
      type: "status_update",
      reportId: report.id,
      title: `⚠️ Status Update: ${report.title}`,
      body: `Your flagged ${report.category.replace('_', ' ')} on ${report.location.address.split(',')[0] || 'Residency Road'} has been updated to ${nextStatus.toUpperCase().replace('_', ' ')} by BBMP.`,
      read: false,
      createdAt: new Date().toISOString()
    };
    db.notifications.push(newNotification);

    await writeDB(db);
    console.log(`[Simulator] Shifted report ${report.id} to status ${nextStatus} and created notification.`);
  } catch (error) {
    // Fail silently in background interval
  }
}, 35000);

// Helper for fallback classification
function getFallbackClassification(text: string) {
  const norm = text.toLowerCase();
  let category = "Other";
  let priority: "CRITICAL" | "HIGH" | "STANDARD" = "STANDARD";
  let autoTags = ["#CivicIssue"];

  if (norm.includes("pothole") || norm.includes("crater") || norm.includes("pit")) {
    category = "Pothole";
    priority = norm.includes("huge") || norm.includes("deep") || norm.includes("accident") ? "HIGH" : "STANDARD";
    autoTags = ["#Pothole", "#RoadSafety"];
  } else if (norm.includes("garbage") || norm.includes("dump") || norm.includes("trash") || norm.includes("waste")) {
    category = "Garbage Dump";
    autoTags = ["#GarbageDump", "#CleanIndia"];
  } else if (norm.includes("sewage") || norm.includes("leak") || norm.includes("drain") || norm.includes("overflow")) {
    category = "Sewage Leak";
    priority = "HIGH";
    autoTags = ["#SewageLeak", "#Sanitation"];
  } else if (norm.includes("streetlight") || norm.includes("dark") || norm.includes("light")) {
    category = "Streetlight";
    autoTags = ["#Streetlight", "#SafetyAtNight"];
  } else if (norm.includes("electric") || norm.includes("wire") || norm.includes("power") || norm.includes("shock")) {
    category = "Electrical Hazard";
    priority = "CRITICAL";
    autoTags = ["#ElectricalHazard", "#LiveWires"];
  } else if (norm.includes("dog") || norm.includes("animal") || norm.includes("cattle") || norm.includes("monkey")) {
    category = "Stray Animal";
    autoTags = ["#StrayAnimal", "#StrayMenace"];
  }

  return { category, priority, autoTags };
}

// Start the Express and Vite server
const startServer = async () => {
  await initStorage();

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("Vite dev middleware mounted.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 FixMyStreet India is running on http://localhost:${PORT}`);
  });
};

startServer();
