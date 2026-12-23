export type UserRole = 'author' | 'reviewer' | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  title?: string; // Prof., Assoc. Prof., Dr., Mr., Ms.
  firstName: string;
  lastName: string;
  organization: string; // University / Institute / Company
  country: string;
  department?: string;
  roles: UserRole[];
  phone?: string;
  pdpaConsent: boolean;
  pdpaConsentDate: string; // ISO 8601 string
  createdAt: string;
  updatedAt: string;
  status: 'active' | 'suspended';
}

export interface ImportantDateItem {
  id: string;
  title: string;
  originalDate: string;
  extendedDate?: string;
  isExtended?: boolean;
  isPassed?: boolean;
  note?: string;
  sortOrder: number;
}

export interface DeadlineRule {
  enabled: boolean;
  enforceBlock: boolean;
  date: string;
  time: string;
  timezoneOffset: string;
  closedMessage?: string;
}

export interface DeadlineControlsConfig {
  submission: DeadlineRule;
  review: DeadlineRule;
  cameraReady: DeadlineRule;
}

export interface NewsItem {
  id: string;
  title: string;
  date: string;
  category: 'General' | 'Submission' | 'Program' | 'Payment' | 'Keynote';
  summary: string;
  fullContent?: string;
  downloadUrl?: string;
  downloadLabel?: string;
  badge?: string;
}

export interface CommitteeMember {
  name: string;
  affiliation: string;
  role?: string;
}

export interface CommitteeGroup {
  id: string;
  title: string;
  subtitle?: string;
  members: CommitteeMember[];
}

export interface KeynoteSpeaker {
  id: string;
  name: string;
  title: string;
  affiliation: string;
  country: string;
  topic: string;
  abstract?: string;
  imageUrl?: string;
}

export interface PricingTier {
  id: string;
  category: string;
  earlyBirdFee: string;
  regularFee: string;
  currency: string;
  features: string[];
}

export interface BankPaymentInfo {
  bankName: string;
  branch: string;
  accountNameEn: string;
  accountNameTh?: string;
  accountNumber: string;
  swiftCode: string;
  address: string;
  beneficiaryName?: string;
}

export interface ConferenceHeroData {
  edition: string;
  title: string;
  fullTheme: string;
  dateRange: string;
  venueName: string;
  venueCityCountry: string;
  badgeText: string;
  posterImageUrl: string;
  submissionDeadlineBadge: string;
  cfpDownloadUrl?: string;
  heroBgGradientStart?: string;
  heroBgGradientEnd?: string;
  posterBgColor?: string;
  posterContainerBgColor?: string;
}

export interface ConferenceSEOMetadata {
  pageTitle: string;
  metaDescription: string;
  keywords: string;
  ogImageUrl: string;
  siteUrl: string;
  siteName: string;
}

export interface GuidelineItem {
  id?: string;
  text: string;
  linkUrl?: string;
  linkLabel?: string;
}

export interface VenueInfo {
  venueName: string;
  venueCityCountry: string;
  subLocation?: string;
  badge?: string;
  address: string;
  imageUrl?: string;
  airportInfo: string;
  accommodationInfo: string;
  mapUrl?: string;
}

export interface SponsorItem {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl?: string;
  tier?: string; // e.g., 'Organized by' | 'Co-Organized by' | 'Technical Co-Sponsor' | 'Diamond' | 'Platinum' | 'Gold' | 'Silver' | 'Supporting Partner' | 'Academic Partner' | 'General'
  description?: string;
}

export interface PreviousConferenceItem {
  id: string;
  title: string;
  edition?: string;
  theme?: string;
  location?: string;
  dateRange?: string;
  coverImageUrl?: string;
  programScheduleUrl?: string; // Google Drive shared link / PDF
  proceedingUrl?: string;      // Google Drive shared link / Proceedings
  imageFolderUrl?: string;     // Google Drive shared folder link (photos/gallery)
  description?: string;
}

export type QuickInfoIconKey = 'calendar' | 'map-pin' | 'users' | 'help-circle' | 'bell' | 'award' | 'file-text' | 'globe';

export interface QuickInfoCardItem {
  id: string;
  title: string;
  subtitle: string;
  icon: QuickInfoIconKey;
  iconColor: string;
  bgColor: string;
  link: string;
  linkLabel: string;
}

export interface ConferenceContent {
  id: string;
  updatedAt: string;
  updatedBy?: string;
  seo?: ConferenceSEOMetadata;
  hero: ConferenceHeroData;
  venue?: VenueInfo;
  dates: ImportantDateItem[];
  news: NewsItem[];
  keynotes: KeynoteSpeaker[];
  committees: CommitteeGroup[];
  pricing: PricingTier[];
  bankInfo: BankPaymentInfo;
  tracks: {
    category: string;
    topics: string[];
  }[];
  authorGuidelines?: (string | GuidelineItem)[];
  reviewerGuidelines?: (string | GuidelineItem)[];
  sponsors?: SponsorItem[];
  previousConferences?: PreviousConferenceItem[];
  quickInfoCards?: QuickInfoCardItem[];
  deadlineControls?: DeadlineControlsConfig;
  contactInfo: {
    chairperson: string;
    chairpersonEmail: string;
    secretariatEmail: string;
    phone?: string;
    address: string;
    organizedBy?: string;
  };
}

export interface EmailTemplateConfig {
  id: string;
  name: string;
  templateKey: 'welcome_author' | 'reviewer_assigned' | 'password_reset' | 'manuscript_submitted' | 'custom_message';
  subject: string;
  headerTitle: string;
  bodyText: string;
  buttonLabel?: string;
  footerNote?: string;
}

export interface ReviewEvaluation {
  id: string;
  submissionId: string;
  reviewerUid: string;
  reviewerName: string;
  reviewerEmail: string;
  originalityScore: number; // 1 - 5
  technicalScore: number; // 1 - 5
  methodologyScore: number; // 1 - 5
  clarityScore: number; // 1 - 5
  relevanceScore: number; // 1 - 5
  overallScore: number; // Calculated average score (1.0 - 5.0)
  recommendation: 'accept' | 'minor_revision' | 'major_revision' | 'reject';
  commentsForAuthor: string;
  confidentialCommentsForAdmin?: string;
  submittedAt: string;
}

export interface CoAuthorInfo {
  name: string;
  email: string;
  organization: string;
}

export interface ManuscriptSubmission {
  id: string;
  title: string;
  abstract: string;
  track: string;
  authorUid: string;
  authorName: string;
  authorEmail: string;
  organization: string;
  coAuthors?: string;
  coAuthorsList?: CoAuthorInfo[];
  pdfUrl?: string;
  driveFileId?: string;
  fileName?: string;
  cameraReadyPdfUrl?: string;
  cameraReadyFileName?: string;
  cameraReadySubmittedAt?: string;
  status: 'submitted' | 'under_review' | 'revision_requested' | 'accepted' | 'rejected';
  submittedAt: string;
  updatedAt?: string;
  assignedReviewers?: string[];
  evaluations?: ReviewEvaluation[];
}

export type AuditLogCategory = 'auth' | 'submission' | 'review' | 'cms' | 'email' | 'user_admin';

export interface AuditLogEntry {
  id: string;
  action: string;
  category: AuditLogCategory;
  actorUid?: string;
  actorEmail?: string;
  actorName?: string;
  targetId?: string;
  summary: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

