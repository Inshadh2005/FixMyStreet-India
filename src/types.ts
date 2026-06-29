export type UserRole = 'citizen' | 'authority' | 'admin';

export interface User {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  photoURL: string;
  role: UserRole;
  civicScore: number;
  badges: string[];
  reportsCount: number;
  resolvedCount: number;
  upvotesCount?: number;
  city: string;
  defaultWard: string;
  language: 'en' | 'hi';
  notificationsEnabled: boolean;
  createdAt: string;
  lastActive: string;
}

export type IssueCategory =
  | 'pothole'
  | 'garbage'
  | 'streetlight'
  | 'flooding'
  | 'road_damage'
  | 'sewage'
  | 'encroachment'
  | 'highway_transit'
  | 'other';

export type IssueSeverity = 'low' | 'medium' | 'high' | 'critical' | 'CRITICAL_OVERDUE';

export type ReportStatus = 'open' | 'acknowledged' | 'in_progress' | 'resolved' | 'closed' | 'Open - Citizen Disputed' | '🚨 SLA OVERDUE: Escalated to Ward Commissioner' | '⚠️ Flagged for Local Audit' | 'FORWARDED TO CPGRAMS PORTAL';

export interface LocationInfo {
  lat: number;
  lng: number;
  address: string;
  ward?: string;
  pincode?: string;
  city?: string;
}

export interface AiAnalysisResult {
  category: IssueCategory;
  confidence: number;
  suggestedTitle: string;
  suggestedDescription: string;
  severityEstimate: IssueSeverity;
  severityReason?: string;
  additionalTags?: string[];
  safetyRisk?: boolean;
}

export interface StatusHistoryEntry {
  status: ReportStatus;
  timestamp: string;
  updatedBy: string;
  updatedByName: string;
  note: string;
}

export interface ReportImage {
  url: string;
  uploadedAt: string;
}

export interface Report {
  id: string;
  reporterId: string;
  reporterName: string;
  reporterPhoto: string;
  anonymous: boolean;
  title: string;
  description: string;
  issueSummary?: string;
  category: IssueCategory;
  severity: IssueSeverity;
  aiClassification?: AiAnalysisResult;
  location: LocationInfo;
  images: ReportImage[];
  status: ReportStatus;
  statusHistory: StatusHistoryEntry[];
  upvotes: number;
  hasVoted?: boolean;
  commentsCount: number;
  viewsCount: number;
  isVerified: boolean;
  isHighPriority?: boolean;
  isEscalated?: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  resolvedImage?: string | null;
  assignedCrew?: string;
  slaTimeline?: string;
  remarks?: string;
  estimatedResolution?: ResolutionEstimate;
  resolutionSatisfaction?: ResolutionSatisfaction;
  voiceMemo?: string | null;
  resolvedVotesYes?: string[];
  resolvedVotesNo?: string[];
  disputedVoters?: string[];
  isAntiExploitLocked?: boolean;
  tags?: string[];
  governmentResponse?: GovernmentResponse;
  isAnonymous?: boolean;
  categoryLabel?: string;
  citizenHash?: string;
  validationVotes?: {
    userId: string;
    vote: 'yes' | 'no';
    isLocalVerified: boolean;
    timestamp: string;
  }[];
}

export interface GovernmentResponse {
  officerName: string;
  designation: string;
  department: string;
  message: string;
  updatedAt: string;
}

export interface ResolutionSatisfaction {
  rating: number; // 1-5
  feedback: string;
  submittedAt: string;
  submittedBy: string;
}

export interface ResolutionEstimate {
  estimatedDuration: string;
  confidence: 'high' | 'medium' | 'low';
  reasoning: string[];
  suggestions: string[];
  analyzedReportsCount: number;
}

export interface Comment {
  id: string;
  reportId: string;
  userId: string;
  userName: string;
  userPhoto: string;
  text: string;
  createdAt: string;
}

export interface Vote {
  id: string; // userId_reportId
  userId: string;
  reportId: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'status_update' | 'upvote' | 'comment';
  reportId: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface WardAnalytics {
  wardId: string;
  city: string;
  ward: string;
  totalReports: number;
  openReports: number;
  resolvedReports: number;
  avgResolutionDays: number;
  categoryStats: Record<IssueCategory, number>;
  dailyReports: { date: string; count: number }[];
  lastUpdated: string;
}
