import { Report, Comment, User, IssueCategory, IssueSeverity, LocationInfo, AiAnalysisResult, Notification, ResolutionEstimate } from "./types";

// Simple stateful cache for current user session in client memory
let cachedUser: User | null = null;

export async function getCurrentUser(): Promise<User | null> {
  const res = await fetch("/api/auth/me");
  if (!res.ok) return null;
  cachedUser = await res.json();
  return cachedUser;
}

export async function switchUser(uid: string): Promise<User> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uid }),
  });
  if (!res.ok) throw new Error("Failed to switch session");
  cachedUser = await res.json();
  return cachedUser!;
}

export async function getReports(filters: {
  category?: string;
  status?: string;
  ward?: string;
  search?: string;
  city?: string;
  lat?: number;
  lng?: number;
} = {}): Promise<Report[]> {
  const params = new URLSearchParams();
  if (filters.category) params.append("category", filters.category);
  if (filters.status) params.append("status", filters.status);
  if (filters.ward) params.append("ward", filters.ward);
  if (filters.search) params.append("search", filters.search);
  if (filters.city) params.append("city", filters.city);
  if (filters.lat !== undefined) params.append("lat", filters.lat.toString());
  if (filters.lng !== undefined) params.append("lng", filters.lng.toString());

  const res = await fetch(`/api/reports?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to load reports");
  return res.json();
}

export async function reverseGeocodeOnServer(lat?: number | null, lng?: number | null): Promise<any> {
  const params = new URLSearchParams();
  if (lat !== undefined && lat !== null && !isNaN(lat)) params.append("lat", lat.toString());
  if (lng !== undefined && lng !== null && !isNaN(lng)) params.append("lng", lng.toString());
  const res = await fetch(`/api/location/geocode?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to reverse geocode");
  return res.json();
}

export async function getReportDetail(id: string, city?: string): Promise<Report & { comments: Comment[] }> {
  const url = city ? `/api/reports/${id}?city=${city}` : `/api/reports/${id}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load report details");
  return res.json();
}

export interface CreateReportPayload {
  title: string;
  description: string;
  category: IssueCategory;
  severity: IssueSeverity;
  location: LocationInfo;
  images: string[]; // Base64 URLs
  anonymous: boolean;
  aiClassification?: AiAnalysisResult;
  isHighPriority?: boolean;
  voiceMemo?: string | null;
}

export async function createReport(payload: CreateReportPayload): Promise<Report> {
  const res = await fetch("/api/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to submit civic report");
  return res.json();
}

export async function upvoteReport(id: string): Promise<{ upvotes: number; hasVoted: boolean }> {
  const res = await fetch(`/api/reports/${id}/vote`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to toggle upvote");
  return res.json();
}

export async function verifyReport(
  id: string,
  vote: 'yes' | 'no'
): Promise<{
  status: any;
  upvotes: number;
  validationVotes: any[];
  severity: any;
  isHighPriority: boolean;
}> {
  const res = await fetch(`/api/reports/${id}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vote }),
  });
  if (!res.ok) throw new Error("Failed to submit community validation vote");
  return res.json();
}

export async function submitResolutionVote(
  reportId: string,
  vote: 'yes' | 'no'
): Promise<{
  report: Report;
  reOpened: boolean;
  resolvedVotesYesCount: number;
  resolvedVotesNoCount: number;
}> {
  const res = await fetch(`/api/reports/${reportId}/resolved-vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vote }),
  });
  if (!res.ok) throw new Error("Failed to submit resolution verification vote");
  return res.json();
}

export async function addComment(reportId: string, text: string): Promise<Comment> {
  const res = await fetch(`/api/reports/${reportId}/comment`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error("Failed to post comment");
  return res.json();
}

export async function updateReportStatus(
  reportId: string,
  status: string,
  note?: string,
  resolvedImage?: string,
  overrideToken?: string,
  secondaryOfficerId?: string,
  secondaryOfficerVerified?: boolean
): Promise<Report> {
  const res = await fetch(`/api/reports/${reportId}/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, note, resolvedImage, overrideToken, secondaryOfficerId, secondaryOfficerVerified }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to update status");
  }
  return res.json();
}

export async function updateReportOfficerAction(
  reportId: string,
  updateData: {
    assignedCrew?: string;
    slaTimeline?: string;
    remarks?: string;
    status?: string;
    resolvedImage?: string;
    overrideToken?: string;
    secondaryOfficerId?: string;
    secondaryOfficerVerified?: boolean;
  }
): Promise<Report> {
  const res = await fetch(`/api/reports/${reportId}/officer-update`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updateData),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to submit officer actions");
  }
  return res.json();
}

export async function simulateReportStatus(
  reportId: string,
  status: string,
  note?: string,
  resolvedImage?: string,
  overrideToken?: string,
  secondaryOfficerId?: string,
  secondaryOfficerVerified?: boolean
): Promise<Report> {
  const res = await fetch(`/api/reports/${reportId}/simulate-status`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, note, resolvedImage, overrideToken, secondaryOfficerId, secondaryOfficerVerified }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to simulate status update");
  }
  return res.json();
}

export async function updateReportPriority(
  reportId: string,
  isHighPriority: boolean
): Promise<Report> {
  const res = await fetch(`/api/reports/${reportId}/priority`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ isHighPriority }),
  });
  if (!res.ok) throw new Error("Failed to update report priority");
  return res.json();
}

export async function getAnalytics(refresh?: boolean): Promise<{
  totalReports: number;
  open: number;
  inProgress: number;
  resolved: number;
  avgDays: string;
  categoryStats: Record<string, number>;
  reports: Report[];
}> {
  const url = refresh ? "/api/analytics?refresh=true" : "/api/analytics";
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load analytics");
  return res.json();
}

export async function invalidateAnalyticsCache(): Promise<void> {
  try {
    await getAnalytics(true);
  } catch (err) {
    console.warn("Failed to invalidate analytics cache in background:", err);
  }
}

export async function classifyCivicImage(imageBase64: string): Promise<AiAnalysisResult> {
  const res = await fetch("/api/ai/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64 }),
  });
  if (!res.ok) throw new Error("Gemini Image classification failed");
  return res.json();
}

export async function getNotifications(): Promise<Notification[]> {
  try {
    const res = await fetch("/api/notifications");
    if (!res.ok) {
      console.warn("getNotifications response not OK:", res.status);
      return [];
    }
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    console.warn("getNotifications received non-JSON response");
    return [];
  } catch (err) {
    console.warn("Failed to fetch notifications gracefully:", err);
    return [];
  }
}

export async function markNotificationAsRead(id: string): Promise<Notification> {
  try {
    const res = await fetch(`/api/notifications/${id}/read`, {
      method: "POST",
    });
    if (!res.ok) {
      console.warn("Failed to mark notification as read:", res.status);
      return {} as any;
    }
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return {} as any;
  } catch (err) {
    console.warn("Failed to mark notification as read gracefully:", err);
    return {} as any;
  }
}

export async function markAllNotificationsAsRead(): Promise<{ success: boolean; markedReadCount: number }> {
  try {
    const res = await fetch("/api/notifications/mark-all-read", {
      method: "POST",
    });
    if (!res.ok) {
      console.warn("Failed to mark all notifications as read:", res.status);
      return { success: false, markedReadCount: 0 };
    }
    const contentType = res.headers.get("content-type");
    if (contentType && contentType.includes("application/json")) {
      return await res.json();
    }
    return { success: false, markedReadCount: 0 };
  } catch (err) {
    console.warn("Failed to mark all notifications as read gracefully:", err);
    return { success: false, markedReadCount: 0 };
  }
}

export async function updateUserSettings(settings: {
  notificationsEnabled?: boolean;
  language?: 'en' | 'hi' | 'kn';
  city?: string;
  defaultWard?: string;
}): Promise<User> {
  const res = await fetch("/api/auth/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
  if (!res.ok) throw new Error("Failed to update user settings");
  return res.json();
}

export async function estimateResolutionTime(reportId: string): Promise<ResolutionEstimate> {
  const res = await fetch(`/api/reports/${reportId}/estimate-resolution`);
  if (!res.ok) throw new Error("Failed to load resolution estimate");
  return res.json();
}

export async function submitResolutionSatisfaction(
  reportId: string,
  rating: number,
  feedback: string
): Promise<Report> {
  const res = await fetch(`/api/reports/${reportId}/satisfaction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rating, feedback }),
  });
  if (!res.ok) throw new Error("Failed to submit satisfaction survey");
  return res.json();
}

export interface CommunityTipsResponse {
  content: string;
  sources: Array<{ title: string; url: string }>;
  isMock: boolean;
}

export async function getCommunityTips(refresh = false): Promise<CommunityTipsResponse> {
  const res = await fetch(`/api/ai/community-tips?refresh=${refresh}`);
  if (!res.ok) throw new Error("Failed to load community tips");
  return res.json();
}

export interface TagSuggestionsResponse {
  tags: string[];
}

export async function suggestTags(description: string, category?: string): Promise<TagSuggestionsResponse> {
  const res = await fetch("/api/ai/suggest-tags", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description, category }),
  });
  if (!res.ok) throw new Error("Failed to load tag suggestions");
  return res.json();
}

export interface TranscriptionResponse {
  text: string;
}

export async function transcribeVoice(audioBase64: string, mimeType?: string): Promise<TranscriptionResponse> {
  const res = await fetch("/api/ai/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audioBase64, mimeType }),
  });
  if (!res.ok) throw new Error("Failed to transcribe voice memo");
  return res.json();
}

export interface ClassificationResponse {
  category: string;
  priority: "CRITICAL" | "HIGH" | "STANDARD";
  autoTags: string[];
}

export async function classifyText(text: string): Promise<ClassificationResponse> {
  const res = await fetch("/api/ai/classify-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error("Failed to classify text");
  return res.json();
}

export interface ChatMessage {
  role: "user" | "model";
  content: string;
}

export interface ChatResponse {
  text: string;
}

export async function sendChatMessage(messages: ChatMessage[]): Promise<ChatResponse> {
  const res = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  if (!res.ok) {
    try {
      const errorData = await res.json();
      if (errorData && errorData.error) {
        throw new Error(errorData.error);
      }
    } catch (e: any) {
      if (e.message) throw e;
    }
    throw new Error("Failed to get chat response");
  }
  return res.json();
}

export async function triggerStatusShift(): Promise<any> {
  const res = await fetch("/api/test/trigger-status-shift", {
    method: "POST",
    headers: { "Content-Type": "application/json" }
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Failed to trigger status update");
  }
  return res.json();
}

export async function checkDuplicateReport(
  category: string, 
  lat: number, 
  lng: number, 
  description?: string, 
  suggestedTags?: string[]
): Promise<{ duplicateFound: boolean; report?: any; uniqueDirectionalDetected?: boolean }> {
  const res = await fetch("/api/reports/check-duplicate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category, lat, lng, description, suggestedTags }),
  });
  if (!res.ok) throw new Error("Failed to check duplicate report");
  return res.json();
}

export async function voiceParse(audioBase64: string, gpsContext?: string, transcript?: string): Promise<any> {
  const res = await fetch("/api/reports/voice-parse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audioBase64, gpsContext, transcript }),
  });
  if (!res.ok) throw new Error("Failed to parse voice report");
  return res.json();
}

export async function analyzePhoto(imageOrImages: string | string[]): Promise<any> {
  const payload = Array.isArray(imageOrImages)
    ? { images: imageOrImages, image: imageOrImages[0] }
    : { image: imageOrImages };
  const res = await fetch("/api/reports/analyze-photo", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to analyze photo");
  return res.json();
}

export async function simulateGpsCheckin(reportId: string): Promise<any> {
  const res = await fetch("/api/simulation/gps-checkin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reportId }),
  });
  if (!res.ok) throw new Error("Failed to simulate GPS check-in");
  return res.json();
}

export async function simulateStatusTransition(reportId: string, status: string, remarks?: string): Promise<any> {
  const res = await fetch("/api/simulation/status-transition", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reportId, status, remarks }),
  });
  if (!res.ok) throw new Error("Failed to simulate status transition");
  return res.json();
}

export async function simulateOfficerComment(reportId: string, text: string, officerName?: string): Promise<any> {
  const res = await fetch("/api/simulation/officer-comment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reportId, text, officerName }),
  });
  if (!res.ok) throw new Error("Failed to simulate officer comment");
  return res.json();
}


