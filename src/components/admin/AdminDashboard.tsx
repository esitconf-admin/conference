'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  X, Shield, Edit3, Calendar, Bell, Users, Save, CheckCircle2,
  Trash2, Plus, RefreshCw, Send, Mail, AlertCircle, FileText,
  Sparkles, UserCheck, Eye, MessageSquare, LayoutTemplate, ArrowRight,
  Globe, Share2, Copy, CheckCheck, ExternalLink, BarChart3, Activity,
  ArrowUpRight, CheckCircle, Clock, Folder, Star, Award, Layers, FileCheck, Check, Link as LinkIcon,
  Download, CreditCard, Building2, MapPin, Hotel, Plane, DollarSign, Navigation, Image as ImageIcon,
  Ban, Unlock, Lock, UserX, Palette, ChevronUp, ChevronDown, History, BookOpen, GripVertical,
  ChevronLeft, ChevronRight, LayoutGrid
} from 'lucide-react';
import { useAuth } from '../../lib/context/AuthContext';
import { useConferenceData } from '../../lib/context/ConferenceDataContext';
import {
  ImportantDateItem, NewsItem, KeynoteSpeaker, UserProfile,
  EmailTemplateConfig, ConferenceSEOMetadata, ManuscriptSubmission, ReviewEvaluation, GuidelineItem,
  PricingTier, BankPaymentInfo, CommitteeGroup, VenueInfo, SponsorItem, PreviousConferenceItem,
  QuickInfoCardItem, QuickInfoIconKey, DeadlineControlsConfig, DeadlineRule,
  AuditLogEntry, AuditLogCategory
} from '../../lib/types';
import { DEFAULT_DEADLINE_CONTROLS, getDeadlineStatus } from '../../lib/utils/deadlineUtils';
import { sendConferenceEmail } from '../../lib/email/emailService';
import { getAllSubmissions, updateSubmissionStatus, withdrawSubmission } from '../../lib/submission/submissionService';
import { assignReviewerToPaper, removeReviewerFromPaper } from '../../lib/review/reviewService';
import { getAuditLogs, logActivity } from '../../lib/audit/auditService';
import { defaultEmailTemplates } from '../../lib/data/initialEmailTemplates';
import { db, isFirebaseConfigured } from '../../lib/firebase/config';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import Image from 'next/image';
import { formatGoogleDriveImageUrl, isGoogleDriveUrl } from '../../lib/utils/imageUtils';

interface AdminDashboardProps {
  isOpen: boolean;
  onClose: () => void;
  onRequireAuth: () => void;
}

const LOCAL_STORAGE_TEMPLATES_KEY = 'esit_conference_email_templates';
const ESIT_DRIVE_FOLDER_URL = 'https://drive.google.com/drive/folders/1A7BPBWVm812p34MAwF06r5G-g-YRP9Od';

export default function AdminDashboard({ isOpen, onClose, onRequireAuth }: AdminDashboardProps) {
  const { currentUser, firebaseUser, isAdmin, allUsers, toggleReviewerRole, toggleUserStatus, deleteUser, fetchAllUsers } = useAuth();
  const {
    content,
    updateHero,
    updateSEO,
    updateImportantDates,
    updateNewsList,
    updateKeynotes,
    updateCommittees,
    updatePricing,
    updateBankInfo,
    updateVenue,
    updateTracks,
    updateGuidelines,
    updateTracksAndGuidelines,
    updateSponsors,
    updatePreviousConferences,
    updateQuickInfoCards,
    updateDeadlineControls,
    updateContactInfo
  } = useConferenceData();

  const [activeTab, setActiveTab] = useState<'overview' | 'hero' | 'quickMenus' | 'dates' | 'deadlines' | 'news' | 'keynotes' | 'tracks' | 'pricing' | 'bank' | 'committees' | 'venue' | 'sponsors' | 'previousConferences' | 'submissions' | 'notifyAuthors' | 'users' | 'templates' | 'email' | 'auditLogs' | 'seo'>('overview');
  const [tabsExpanded, setTabsExpanded] = useState<boolean>(false);
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const scrollTabs = (direction: 'left' | 'right') => {
    if (tabsContainerRef.current) {
      tabsContainerRef.current.scrollBy({
        left: direction === 'left' ? -240 : 240,
        behavior: 'smooth'
      });
    }
  };

  useEffect(() => {
    if (tabsContainerRef.current) {
      const activeEl = tabsContainerRef.current.querySelector<HTMLElement>(`[data-tab-id="${activeTab}"]`);
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [activeTab]);

  const handleTabSelect = (tabId: typeof activeTab) => {
    setActiveTab(tabId);
    if (tabId === 'submissions') {
      loadSubmissions();
    }
  };

  // Submissions State (Firestore & Google Drive)
  const [submissionsList, setSubmissionsList] = useState<ManuscriptSubmission[]>([]);
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [submissionTrackFilter, setSubmissionTrackFilter] = useState('All Tracks');
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState('all');
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  // Local CMS editable copies
  const [heroForm, setHeroForm] = useState(content.hero);
  const [datesList, setDatesList] = useState<ImportantDateItem[]>(content.dates);
  const [newsList, setNewsList] = useState<NewsItem[]>(content.news);
  const [keynotesList, setKeynotesList] = useState<KeynoteSpeaker[]>(content.keynotes);
  const [draggedKeynoteIdx, setDraggedKeynoteIdx] = useState<number | null>(null);
  const [dragOverKeynoteIdx, setDragOverKeynoteIdx] = useState<number | null>(null);
  const [tracksList, setTracksList] = useState(content.tracks || []);
  const [pricingList, setPricingList] = useState<PricingTier[]>(content.pricing || []);
  const [bankForm, setBankForm] = useState<BankPaymentInfo>(content.bankInfo || {
    bankName: '',
    branch: '',
    accountNameEn: '',
    accountNameTh: '',
    accountNumber: '',
    swiftCode: '',
    address: '',
    beneficiaryName: ''
  });
  const [committeesList, setCommitteesList] = useState<CommitteeGroup[]>(content.committees || []);
  const [venueForm, setVenueForm] = useState<VenueInfo>(content.venue || {
    venueName: content.hero.venueName,
    venueCityCountry: content.hero.venueCityCountry,
    subLocation: `${content.hero.venueName}, ${content.hero.venueCityCountry}`,
    badge: '5-Star Beachfront Luxury & International Convention Center',
    address: '240 Beach Road, Pattaya City, Bang Lamung District, Chon Buri 20150, Thailand',
    imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
    airportInfo: 'Approximately 90 minutes direct expressway drive from Suvarnabhumi International Airport (BKK) and 45 minutes from U-Tapao Rayong-Pattaya International Airport (UTP). Airport shuttle vans and taxis are readily available.',
    accommodationInfo: 'Conference delegates enjoy exclusive negotiated corporate room discounts at partner hotels.',
    mapUrl: `https://maps.google.com/?q=${encodeURIComponent(content.hero.venueName)}`
  });
  const [sponsorsList, setSponsorsList] = useState<SponsorItem[]>(content.sponsors || []);
  const [previousConferencesList, setPreviousConferencesList] = useState<PreviousConferenceItem[]>(content.previousConferences || []);

  const buildDefaultQuickCards = (cfg: typeof content): QuickInfoCardItem[] => [
    {
      id: 'dates',
      title: 'Important Dates - Extended !!',
      subtitle: 'List of important dates, authors should pay attention to.',
      icon: 'calendar',
      iconColor: '#f59e0b',
      bgColor: '#fffbeb',
      link: '#dates',
      linkLabel: 'More details'
    },
    {
      id: 'venue',
      title: 'Venue',
      subtitle: `${cfg.hero.venueName}, ${cfg.hero.venueCityCountry}`,
      icon: 'map-pin',
      iconColor: '#0284c7',
      bgColor: '#f0f9ff',
      link: '#venue',
      linkLabel: 'More details'
    },
    {
      id: 'committee',
      title: 'Committee',
      subtitle: 'Advisory Chairs, International Board & Scientific Committee',
      icon: 'users',
      iconColor: '#059669',
      bgColor: '#ecfdf5',
      link: '#committee',
      linkLabel: 'More details'
    },
    {
      id: 'inquiries',
      title: 'General Inquiries',
      subtitle: `The ESIT Chairman: ${cfg.contactInfo.chairperson}\nE-mail: ${cfg.contactInfo.chairpersonEmail}`,
      icon: 'help-circle',
      iconColor: '#dc2626',
      bgColor: '#fef2f2',
      link: '#contact',
      linkLabel: 'More details'
    }
  ];

  const [quickCardsList, setQuickCardsList] = useState<QuickInfoCardItem[]>(
    content.quickInfoCards && content.quickInfoCards.length > 0
      ? content.quickInfoCards
      : buildDefaultQuickCards(content)
  );
  const [deadlineControlsForm, setDeadlineControlsForm] = useState<DeadlineControlsConfig>(
    content.deadlineControls || DEFAULT_DEADLINE_CONTROLS
  );

  const normalizeGuidelineItems = (list?: (string | GuidelineItem)[]): GuidelineItem[] => {
    if (!list || list.length === 0) return [];
    return list.map(item => {
      if (typeof item === 'string') {
        return { text: item, linkUrl: '', linkLabel: '' };
      }
      return {
        text: item.text || '',
        linkUrl: item.linkUrl || '',
        linkLabel: item.linkLabel || ''
      };
    });
  };

  const [authorGuidelinesList, setAuthorGuidelinesList] = useState<GuidelineItem[]>(() =>
    normalizeGuidelineItems(content.authorGuidelines || [
      {
        text: 'Full papers must be written in formal English and strictly formatted according to standard IEEE templates (4 to 6 pages including figures and references).',
        linkUrl: 'https://www.ieee.org/conferences/publishing/templates.html',
        linkLabel: 'Download IEEE Manuscript Template'
      },
      {
        text: 'All submissions undergo double-blind peer review by at least two independent expert reviewers. Accepted papers will be submitted for inclusion into prestigious digital indexing libraries.'
      }
    ])
  );
  const [reviewerGuidelinesList, setReviewerGuidelinesList] = useState<GuidelineItem[]>(() =>
    normalizeGuidelineItems(content.reviewerGuidelines || [
      {
        text: 'Registered users can be assigned as Reviewers by Conference Admins. Reviewers receive email notifications and secure portal access to score manuscripts based on originality, technical soundness, methodology, clarity, and relevance.'
      },
      {
        text: 'Reviewers receive an official Certificate of Reviewing Service endorsed by the KMUTNB College of Industrial Technology.'
      }
    ])
  );
  const [contactForm, setContactForm] = useState(content.contactInfo || {
    chairperson: 'Assoc. Prof. Dr. Rattanakorn Phadungthin',
    chairpersonEmail: 'esitconf@gmail.com',
    secretariatEmail: 'esitconf@gmail.com',
    phone: '',
    address: 'College of Industrial Technology, KMUTNB, 1518 Pracharat 1 Rd, Bangkok 10800, Thailand',
    organizedBy: "Organized by College of Industrial Technology (CIT), King Mongkut's University of Technology North Bangkok (KMUTNB), Thailand."
  });

  // SEO & Social Preview Form
  const [seoForm, setSeoForm] = useState<ConferenceSEOMetadata>(
    content.seo || {
      pageTitle: 'ESIT 2025 | International Conference on Engineering Science & Innovative Technology',
      metaDescription: 'The 5th International Conference on Engineering Science and Innovative Technology (ESIT 2025), Pattaya, Thailand. Fostering Smart Innovation, Sustainable Green Energy & Industrial AI.',
      keywords: 'ESIT 2025, Conference, Engineering Science, KMUTNB, Pattaya, Call for Papers, Scopus, IEEE',
      ogImageUrl: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
      siteUrl: 'https://esit-conference.vercel.app',
      siteName: 'ESIT 2025 International Conference'
    }
  );

  // Email Templates State
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplateConfig[]>(defaultEmailTemplates);
  const [selectedTemplateIndex, setSelectedTemplateIndex] = useState<number>(0);
  const [templateTestEmail, setTemplateTestEmail] = useState<string>('');
  const [templateSending, setTemplateSending] = useState<boolean>(false);

  // Individual Email Modal state for Users tab
  const [emailingUser, setEmailingUser] = useState<UserProfile | null>(null);
  const [individualSubject, setIndividualSubject] = useState('');
  const [individualMessage, setIndividualMessage] = useState('');
  const [individualSending, setIndividualSending] = useState(false);
  const [individualSelectedTemplate, setIndividualSelectedTemplate] = useState<string>('custom_message');

  // User search & status filters
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended' | 'reviewer' | 'admin' | 'author'>('all');
  const [userOrganizationFilter, setUserOrganizationFilter] = useState<string>('all');
  const [userCountryFilter, setUserCountryFilter] = useState<string>('all');

  // Email test form in tester tab
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testEmailSending, setTestEmailSending] = useState(false);
  const [testEmailStatus, setTestEmailStatus] = useState<string | null>(null);

  // Notify Authors Panel state
  const [notifyStatusFilter, setNotifyStatusFilter] = useState<'all' | ManuscriptSubmission['status']>('all');
  const [notifySearch, setNotifySearch] = useState('');
  const [selectedNotifySubIds, setSelectedNotifySubIds] = useState<string[]>([]);
  const [notifyTemplateId, setNotifyTemplateId] = useState<string>(defaultEmailTemplates[3]?.id || defaultEmailTemplates[0].id);
  const [notifyDraftSubject, setNotifyDraftSubject] = useState<string>(defaultEmailTemplates[3]?.subject || defaultEmailTemplates[0].subject);
  const [notifyDraftBody, setNotifyDraftBody] = useState<string>(defaultEmailTemplates[3]?.bodyText || defaultEmailTemplates[0].bodyText);
  const [notifyPreviewSubId, setNotifyPreviewSubId] = useState<string>('');
  const [notifySending, setNotifySending] = useState<boolean>(false);
  const [notifyProgressText, setNotifyProgressText] = useState<string | null>(null);
  const [deletingSubId, setDeletingSubId] = useState<string | null>(null);

  // Activity / Audit Logs Dashboard state
  const [auditLogsList, setAuditLogsList] = useState<AuditLogEntry[]>([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState<boolean>(false);
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<'all' | AuditLogCategory>('all');
  const [auditSearch, setAuditSearch] = useState<string>('');

  // Reviewer Evaluations Inspection Modal
  const [viewingEvaluationsPaper, setViewingEvaluationsPaper] = useState<ManuscriptSubmission | null>(null);

  // Copy helper
  const [copiedLink, setCopiedLink] = useState(false);

  const loadSubmissions = async () => {
    setLoadingSubmissions(true);
    const list = await getAllSubmissions();
    setSubmissionsList(list);
    setLoadingSubmissions(false);
  };

  const loadAuditLogs = async () => {
    setAuditLogsLoading(true);
    const logs = await getAuditLogs(300);
    setAuditLogsList(logs);
    setAuditLogsLoading(false);
  };

  const handleExportAuditLogsCSV = () => {
    if (auditLogsList.length === 0) {
      alert('No activity logs to export.');
      return;
    }
    const formatLogTimestampBKK = (iso: string) => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso || '';
      return d.toLocaleString('en-GB', {
        timeZone: 'Asia/Bangkok',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }) + ' (GMT+7)';
    };
    const headers = ['Timestamp (GMT+7)', 'Category', 'Action', 'Actor Name', 'Actor Email', 'Target ID', 'Summary'];
    const esc = (v: string | undefined) => `"${String(v || '').replace(/"/g, '""')}"`;
    const rows = auditLogsList.map(log => [
      esc(formatLogTimestampBKK(log.createdAt)),
      esc(log.category),
      esc(log.action),
      esc(log.actorName),
      esc(log.actorEmail),
      esc(log.targetId),
      esc(log.summary)
    ].join(','));
    const csv = '\uFEFF' + [headers.map(h => `"${h}"`).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ESIT_Activity_Logs_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Export all submissions to CSV for conference management
  const handleExportSubmissionsCSV = () => {
    if (submissionsList.length === 0) {
      alert('No manuscript submissions to export.');
      return;
    }

    const headers = [
      'Submission ID',
      'Manuscript Title',
      'Conference Track',
      'Primary Author Name',
      'Primary Author Email',
      'Primary Author Organization',
      'Co-Authors',
      'Review Status',
      'Submission Date',
      'Assigned Reviewers',
      'Review Count',
      'Average Score (out of 5)',
      'Review Recommendations',
      'Review Summary & Comments',
      'Google Drive PDF URL',
      'Camera-Ready PDF URL',
      'Camera-Ready Submitted At'
    ];

    const escapeCSV = (val: string | number | undefined | null) => {
      if (val === null || val === undefined) return '""';
      const clean = String(val).replace(/"/g, '""');
      return `"${clean}"`;
    };

    const rows = submissionsList.map(sub => {
      const coAuthorsStr = (sub.coAuthorsList && sub.coAuthorsList.length > 0)
        ? sub.coAuthorsList.map(c => `${c.name}${c.organization ? ` (${c.organization})` : ''}${c.email ? ` <${c.email}>` : ''}`).join('; ')
        : (sub.coAuthors || 'None');

      const reviewersStr = (sub.assignedReviewers && sub.assignedReviewers.length > 0)
        ? sub.assignedReviewers.map(uid => {
            const reviewer = allUsers.find(u => u.uid === uid);
            return reviewer ? `${reviewer.firstName} ${reviewer.lastName} (${reviewer.email})` : uid;
          }).join('; ')
        : 'None Assigned';

      const evaluations = sub.evaluations || [];
      const reviewCount = evaluations.length;
      const avgScore = reviewCount > 0
        ? (evaluations.reduce((acc, ev) => acc + (ev.overallScore || 0), 0) / reviewCount).toFixed(1)
        : 'N/A';

      const recommendationsStr = reviewCount > 0
        ? evaluations.map((ev, i) => `Reviewer ${i + 1} (${ev.reviewerName}): ${ev.recommendation || 'N/A'}`).join('; ')
        : 'Pending Evaluation';

      const reviewSummaryStr = reviewCount > 0
        ? evaluations.map((ev, i) => `[Reviewer ${i + 1}: ${ev.reviewerName} (Rec: ${ev.recommendation || 'N/A'}, Score: ${ev.overallScore}/5)]: Feedback: ${ev.commentsForAuthor || 'No feedback'}${ev.confidentialCommentsForAdmin ? ` | Confidential for Admin: ${ev.confidentialCommentsForAdmin}` : ''}`).join(' || ')
        : 'No reviews submitted yet';

      const submittedDateStr = sub.submittedAt 
        ? new Date(sub.submittedAt).toLocaleString()
        : 'N/A';

      return [
        escapeCSV(sub.id),
        escapeCSV(sub.title),
        escapeCSV(sub.track),
        escapeCSV(sub.authorName),
        escapeCSV(sub.authorEmail),
        escapeCSV(sub.organization),
        escapeCSV(coAuthorsStr),
        escapeCSV(sub.status),
        escapeCSV(submittedDateStr),
        escapeCSV(reviewersStr),
        escapeCSV(reviewCount),
        escapeCSV(avgScore),
        escapeCSV(recommendationsStr),
        escapeCSV(reviewSummaryStr),
        escapeCSV(sub.pdfUrl || ''),
        escapeCSV(sub.cameraReadyPdfUrl || ''),
        escapeCSV(sub.cameraReadySubmittedAt ? new Date(sub.cameraReadySubmittedAt).toLocaleString() : '')
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(h => `"${h}"`).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    link.setAttribute('href', url);
    link.setAttribute('download', `ESIT_Manuscript_Submissions_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Keep form synced when content loads
  useEffect(() => {
    setHeroForm(content.hero);
    setDatesList(content.dates);
    setNewsList(content.news);
    setKeynotesList(content.keynotes);
    if (content.seo) {
      setSeoForm(content.seo);
    }
    if (content.contactInfo) {
      setContactForm(content.contactInfo);
    }
    if (content.tracks) {
      setTracksList(content.tracks);
    }
    if (content.pricing) {
      setPricingList(content.pricing);
    }
    if (content.bankInfo) {
      setBankForm(content.bankInfo);
    }
    if (content.committees) {
      setCommitteesList(content.committees);
    }
    if (content.venue) {
      setVenueForm(content.venue);
    }
    if (content.authorGuidelines) {
      setAuthorGuidelinesList(normalizeGuidelineItems(content.authorGuidelines));
    }
    if (content.reviewerGuidelines) {
      setReviewerGuidelinesList(normalizeGuidelineItems(content.reviewerGuidelines));
    }
    if (content.sponsors) {
      setSponsorsList(content.sponsors);
    }
    if (content.previousConferences) {
      setPreviousConferencesList(content.previousConferences);
    }
    if (content.quickInfoCards && content.quickInfoCards.length > 0) {
      setQuickCardsList(content.quickInfoCards);
    } else {
      setQuickCardsList(buildDefaultQuickCards(content));
    }
    if (content.deadlineControls) {
      setDeadlineControlsForm({
        submission: { ...DEFAULT_DEADLINE_CONTROLS.submission, ...content.deadlineControls.submission },
        review: { ...DEFAULT_DEADLINE_CONTROLS.review, ...content.deadlineControls.review },
        cameraReady: { ...DEFAULT_DEADLINE_CONTROLS.cameraReady, ...content.deadlineControls.cameraReady }
      });
    }
  }, [content]);

  // Load email templates
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(LOCAL_STORAGE_TEMPLATES_KEY);
      if (stored) {
        try {
          setEmailTemplates(JSON.parse(stored));
        } catch {
          setEmailTemplates(defaultEmailTemplates);
        }
      } else {
        localStorage.setItem(LOCAL_STORAGE_TEMPLATES_KEY, JSON.stringify(defaultEmailTemplates));
      }
    }

    async function loadFirestoreTemplates() {
      if (isFirebaseConfigured && db) {
        try {
          const snap = await getDoc(doc(db, 'conference_content', 'email_templates'));
          if (snap.exists()) {
            const data = snap.data();
            if (data && data.templates && data.templates.length > 0) {
              setEmailTemplates(data.templates);
              const initial = data.templates.find((t: EmailTemplateConfig) => t.id === notifyTemplateId) || data.templates[0];
              if (initial) {
                setNotifyTemplateId(initial.id);
                setNotifyDraftSubject(initial.subject);
                setNotifyDraftBody(initial.bodyText);
              }
            }
          }
        } catch (e) {
          console.warn('Could not load templates from Firestore:', e);
        }
      }
    }
    loadFirestoreTemplates();
  }, []);

  useEffect(() => {
    if (isOpen && isAdmin) {
      if (activeTab === 'submissions' || activeTab === 'overview') {
        loadSubmissions();
      }
      if (activeTab === 'users' || activeTab === 'overview') {
        fetchAllUsers();
      }
      if (activeTab === 'auditLogs' || activeTab === 'overview') {
        loadAuditLogs();
      }
    }
  }, [isOpen, isAdmin, activeTab, fetchAllUsers]);

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setErrorMsg(null);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const showError = (msg: string) => {
    setErrorMsg(msg);
    setSuccessMsg(null);
    setTimeout(() => setErrorMsg(null), 7000);
  };

  if (!isOpen) return null;

  // Non-admin guard screen
  if (!isAdmin) {
    return (
      <div style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}>
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          maxWidth: '480px',
          width: '100%',
          padding: '32px',
          textAlign: 'center',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)'
        }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: '#fef2f2',
            color: '#dc2626',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px auto'
          }}>
            <Shield size={32} />
          </div>
          <h3 style={{ fontSize: '1.3rem', color: '#0f3d3e', marginBottom: '8px' }}>
            Administrator Access Required
          </h3>
          <p style={{ color: '#64748b', fontSize: '0.92rem', marginBottom: '24px', lineHeight: '1.6' }}>
            Only designated Conference Administrators can edit online landing page content, posters, news, SEO metadata, and assign reviewer credentials.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
            <button onClick={onClose} className="btn btn-outline-primary btn-sm">
              Close
            </button>
            <button
              onClick={() => { onClose(); onRequireAuth(); }}
              className="btn btn-primary btn-sm"
            >
              Sign In as Admin
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Handle Saves
  const handleSaveHero = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHero = {
      ...heroForm,
      posterImageUrl: formatGoogleDriveImageUrl(heroForm.posterImageUrl),
      heroBgGradientStart: heroForm.heroBgGradientStart || '#092c2c',
      heroBgGradientEnd: heroForm.heroBgGradientEnd || '#165b5c',
      posterBgColor: heroForm.posterBgColor || '#ffffff',
      posterContainerBgColor: heroForm.posterContainerBgColor || '#092c2c'
    };
    setHeroForm(cleanHero);
    const success = await updateHero(cleanHero, contactForm);
    if (success) {
      showSuccess('Hero banner, background colors, poster image, and contact info updated successfully!');
    } else {
      showError('Saved locally, but failed to write to live cloud database. Please verify your admin login.');
    }
  };

  const handleSaveSEO = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSEO = {
      ...seoForm,
      ogImageUrl: formatGoogleDriveImageUrl(seoForm.ogImageUrl)
    };
    setSeoForm(cleanSEO);
    const success = await updateSEO(cleanSEO);
    if (success) {
      showSuccess('SEO & Social Share Preview metadata updated successfully!');
    } else {
      showError('Saved locally, but failed to write to live cloud database. Please verify your admin login.');
    }
  };

  const handleSaveDates = async () => {
    const orderedDates = datesList.map((d, index) => ({
      ...d,
      note: d.note === 'Enter submission requirements or notes' ? '' : (d.note || '').trim(),
      sortOrder: index + 1
    }));
    setDatesList(orderedDates);
    const success = await updateImportantDates(orderedDates);
    if (success) {
      showSuccess('Important dates timeline updated successfully!');
    } else {
      showError('Saved locally, but failed to write to live cloud database. Please verify your admin login.');
    }
  };

  const handleSaveNews = async () => {
    const success = await updateNewsList(newsList);
    if (success) {
      showSuccess('News and announcements updated successfully!');
    } else {
      showError('Saved locally, but failed to write to live cloud database. Please verify your admin login.');
    }
  };

  const handleSaveKeynotes = async () => {
    const cleanKeynotes = keynotesList.map(k => ({
      ...k,
      name: k.name?.trim() || '',
      title: k.title?.trim() || '',
      affiliation: k.affiliation?.trim() || '',
      country: k.country?.trim() || '',
      topic: k.topic?.trim() || '',
      abstract: k.abstract?.trim() || '',
      imageUrl: formatGoogleDriveImageUrl(k.imageUrl)
    }));
    setKeynotesList(cleanKeynotes);
    const success = await updateKeynotes(cleanKeynotes);
    if (success) {
      showSuccess('Keynote speakers saved & recorded in live database successfully!');
    } else {
      showError('Saved locally in browser, but failed to write to live cloud database. Please verify your Firebase admin login.');
    }
  };

  const handleSaveTracksAndGuidelines = async () => {
    // Deeply sanitize tracks: trim category strings, trim topic items, and discard empty topic lines
    const cleanTracks = tracksList.map(t => ({
      category: (t.category || '').trim(),
      topics: (t.topics || [])
        .map(topic => (topic || '').trim())
        .filter(topic => topic.length > 0)
    })).filter(t => t.category.length > 0 || t.topics.length > 0);

    // Deeply sanitize author guidelines
    const cleanAuthorGuidelines = authorGuidelinesList.map(g => ({
      text: (g.text || '').trim(),
      linkUrl: (g.linkUrl || '').trim(),
      linkLabel: (g.linkLabel || '').trim()
    })).filter(g => g.text.length > 0);

    // Deeply sanitize reviewer guidelines
    const cleanReviewerGuidelines = reviewerGuidelinesList.map(g => ({
      text: (g.text || '').trim(),
      linkUrl: (g.linkUrl || '').trim(),
      linkLabel: (g.linkLabel || '').trim()
    })).filter(g => g.text.length > 0);

    setTracksList(cleanTracks);
    setAuthorGuidelinesList(cleanAuthorGuidelines);
    setReviewerGuidelinesList(cleanReviewerGuidelines);

    const success = await updateTracksAndGuidelines(cleanTracks, {
      authorGuidelines: cleanAuthorGuidelines,
      reviewerGuidelines: cleanReviewerGuidelines
    });
    if (success) {
      showSuccess('Conference tracks, Author guidelines, and Reviewer guidelines saved & recorded in live database successfully!');
    } else {
      showError('Saved locally in browser, but failed to write to live cloud database. Please verify your Firebase admin login.');
    }
  };

  // Track handlers
  const handleAddTrack = () => {
    setTracksList([
      ...tracksList,
      {
        category: 'New Research Track',
        topics: ['Topic Area 1', 'Topic Area 2', 'Topic Area 3']
      }
    ]);
  };

  const handleDeleteTrack = (idx: number) => {
    setTracksList(tracksList.filter((_, i) => i !== idx));
  };

  const handleMoveTrack = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= tracksList.length) return;
    const reordered = [...tracksList];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    setTracksList(reordered);
  };

  // Author guideline handlers
  const handleAddAuthorGuideline = () => {
    setAuthorGuidelinesList([
      ...authorGuidelinesList,
      {
        text: 'New submission requirement or manuscript preparation instruction...',
        linkUrl: '',
        linkLabel: ''
      }
    ]);
  };

  const handleDeleteAuthorGuideline = (idx: number) => {
    setAuthorGuidelinesList(authorGuidelinesList.filter((_, i) => i !== idx));
  };

  const handleMoveAuthorGuideline = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= authorGuidelinesList.length) return;
    const reordered = [...authorGuidelinesList];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    setAuthorGuidelinesList(reordered);
  };

  // Reviewer guideline handlers
  const handleAddReviewerGuideline = () => {
    setReviewerGuidelinesList([
      ...reviewerGuidelinesList,
      {
        text: 'New reviewer scoring policy or evaluation protocol...',
        linkUrl: '',
        linkLabel: ''
      }
    ]);
  };

  const handleDeleteReviewerGuideline = (idx: number) => {
    setReviewerGuidelinesList(reviewerGuidelinesList.filter((_, i) => i !== idx));
  };

  const handleMoveReviewerGuideline = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= reviewerGuidelinesList.length) return;
    const reordered = [...reviewerGuidelinesList];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    setReviewerGuidelinesList(reordered);
  };

  // Date handlers
  const handleAddDate = () => {
    const newItem: ImportantDateItem = {
      id: 'd_' + Date.now(),
      title: 'New Milestone Deadline',
      originalDate: '15 January 2025',
      extendedDate: '',
      isExtended: false,
      isPassed: false,
      note: '',
      sortOrder: datesList.length + 1
    };
    setDatesList([...datesList, newItem]);
  };

  const handleDeleteDate = (id: string) => {
    setDatesList(
      datesList
        .filter(d => d.id !== id)
        .map((d, index) => ({ ...d, sortOrder: index + 1 }))
    );
  };

  const handleMoveDate = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= datesList.length) return;
    const reordered = [...datesList];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    setDatesList(reordered.map((d, index) => ({ ...d, sortOrder: index + 1 })));
  };

  // News handlers
  const handleAddNews = () => {
    const newItem: NewsItem = {
      id: 'n_' + Date.now(),
      title: 'New Conference Announcement',
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      category: 'General',
      summary: 'Brief summary of the announcement for the landing page card...',
      fullContent: 'Comprehensive details and full instructions...'
    };
    setNewsList([newItem, ...newsList]);
  };

  const handleDeleteNews = (id: string) => {
    setNewsList(newsList.filter(n => n.id !== id));
  };

  // Keynote handlers
  const handleAddKeynote = () => {
    const newK: KeynoteSpeaker = {
      id: 'k_' + Date.now(),
      name: 'Prof. Dr. Jane Doe',
      title: 'Professor & Chair',
      affiliation: 'Global Institute of Technology',
      country: 'Germany',
      topic: 'Next-Generation Clean Energy Systems',
      abstract: 'Abstract summary of the keynote address...',
      imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
    };
    setKeynotesList([...keynotesList, newK]);
  };

  const handleDeleteKeynote = (id: string) => {
    setKeynotesList(keynotesList.filter(k => k.id !== id));
  };

  const handleMoveKeynote = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= keynotesList.length) return;
    const updated = [...keynotesList];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    setKeynotesList(updated);
  };

  const handleReorderKeynote = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || fromIdx >= keynotesList.length || toIdx < 0 || toIdx >= keynotesList.length) return;
    const updated = [...keynotesList];
    const [movedItem] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, movedItem);
    setKeynotesList(updated);
  };

  // Pricing Handlers
  const handleSavePricing = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const success = await updatePricing(pricingList);
    if (success) {
      showSuccess('Registration pricing tiers updated & recorded in database successfully!');
    } else {
      showError('Saved locally in browser, but failed to write to live cloud database. Please verify your admin login.');
    }
  };

  const handleAddPricingTier = () => {
    const newTier: PricingTier = {
      id: 'p_' + Date.now(),
      category: 'New Delegate / Author Category',
      earlyBirdFee: '350 USD / 10,000 THB',
      regularFee: '400 USD / 12,000 THB',
      currency: 'USD / THB',
      features: [
        'Presentation of 1 Accepted Manuscript',
        'Inclusion in Conference Proceedings',
        'Conference Kit & Bag',
        'Lunch, Coffee Breaks & Gala Access',
        'Official Certificate of Presentation'
      ]
    };
    setPricingList([...pricingList, newTier]);
  };

  const handleDeletePricingTier = (id: string) => {
    setPricingList(pricingList.filter(p => p.id !== id));
  };

  // Bank Payment Info Handlers
  const handleSaveBankInfo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const success = await updateBankInfo(bankForm);
    if (success) {
      showSuccess('Bank transfer and payment details updated & recorded in database successfully!');
    } else {
      showError('Saved locally in browser, but failed to write to live cloud database. Please verify your admin login.');
    }
  };

  // Committee Handlers
  const handleSaveCommittees = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanCommittees = committeesList.map(group => ({
      ...group,
      subtitle: group.subtitle?.trim() || '',
      members: (group.members || []).map(m => ({
        name: m.name?.trim() || '',
        affiliation: m.affiliation?.trim() || '',
        role: m.role?.trim() || ''
      }))
    }));
    setCommitteesList(cleanCommittees);
    const success = await updateCommittees(cleanCommittees);
    if (success) {
      showSuccess('Conference committee groups and members saved & recorded in live database successfully!');
    } else {
      showError('Saved locally in browser, but failed to write to live cloud database. Please verify your Firebase admin login.');
    }
  };

  const handleAddCommitteeGroup = () => {
    const newGroup: CommitteeGroup = {
      id: 'c_' + Date.now(),
      title: 'New Committee Group',
      subtitle: 'Leadership & Sub-Committee Role',
      members: [
        { name: 'Prof. Dr. Firstname Lastname', affiliation: 'University / Institution, Country', role: 'Chair' }
      ]
    };
    setCommitteesList([...committeesList, newGroup]);
  };

  const handleDeleteCommitteeGroup = (id: string) => {
    setCommitteesList(committeesList.filter(c => c.id !== id));
  };

  const handleAddMemberToGroup = (groupId: string) => {
    setCommitteesList(committeesList.map(g => {
      if (g.id === groupId) {
        return {
          ...g,
          members: [...g.members, { name: 'Dr. New Member', affiliation: 'University / Institution, Country', role: '' }]
        };
      }
      return g;
    }));
  };

  const handleDeleteMemberFromGroup = (groupId: string, memberIdx: number) => {
    setCommitteesList(committeesList.map(g => {
      if (g.id === groupId) {
        return {
          ...g,
          members: g.members.filter((_, idx) => idx !== memberIdx)
        };
      }
      return g;
    }));
  };

  const handleMoveMemberInGroup = (groupId: string, memberIdx: number, dir: -1 | 1) => {
    setCommitteesList(committeesList.map(g => {
      if (g.id !== groupId) return g;
      const targetIdx = memberIdx + dir;
      if (targetIdx < 0 || targetIdx >= g.members.length) return g;
      const reordered = [...g.members];
      const [moved] = reordered.splice(memberIdx, 1);
      reordered.splice(targetIdx, 0, moved);
      return { ...g, members: reordered };
    }));
  };

  // Venue Handlers
  const handleSaveVenue = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanVenue = {
      ...venueForm,
      imageUrl: formatGoogleDriveImageUrl(venueForm.imageUrl)
    };
    setVenueForm(cleanVenue);
    const success = await updateVenue(cleanVenue);
    if (success) {
      showSuccess('Conference venue, travel, accommodation, and map details updated successfully!');
    } else {
      showError('Saved locally in browser, but failed to write to live cloud database.');
    }
  };

  // Sponsor Handlers
  const handleSaveSponsors = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanSponsors = sponsorsList.map(s => ({
      ...s,
      logoUrl: formatGoogleDriveImageUrl(s.logoUrl)
    }));
    setSponsorsList(cleanSponsors);
    const success = await updateSponsors(cleanSponsors);
    if (success) {
      showSuccess('Sponsors, organizers, and partner logos updated successfully!');
    } else {
      showError('Saved locally in browser, but failed to write to live cloud database.');
    }
  };

  const handleAddSponsor = () => {
    const newSponsor: SponsorItem = {
      id: 'sp_' + Date.now(),
      name: 'New Sponsor / Academic Partner',
      logoUrl: '',
      websiteUrl: '',
      tier: 'Supporting Partner',
      description: ''
    };
    setSponsorsList([...sponsorsList, newSponsor]);
  };

  const handleDeleteSponsor = (id: string) => {
    setSponsorsList(sponsorsList.filter(s => s.id !== id));
  };

  const handleMoveSponsor = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= sponsorsList.length) return;
    const updated = [...sponsorsList];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    setSponsorsList(updated);
  };

  // Previous Conferences Handlers
  const handleSavePreviousConferences = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanList = previousConferencesList.map(c => ({
      ...c,
      coverImageUrl: formatGoogleDriveImageUrl(c.coverImageUrl),
      programScheduleUrl: c.programScheduleUrl?.trim() || '',
      proceedingUrl: c.proceedingUrl?.trim() || '',
      imageFolderUrl: c.imageFolderUrl?.trim() || ''
    }));
    setPreviousConferencesList(cleanList);
    const success = await updatePreviousConferences(cleanList);
    if (success) {
      showSuccess('Previous conferences and proceedings archive updated successfully!');
    } else {
      showError('Saved locally in browser, but failed to write to live cloud database.');
    }
  };

  const handleAddPreviousConference = () => {
    const newItem: PreviousConferenceItem = {
      id: 'prev_' + Date.now(),
      title: 'International Conference on Engineering Science and Innovative Technology',
      edition: 'ESIT ' + (new Date().getFullYear() - 2),
      theme: 'Emerging Technologies & Engineering Innovation',
      location: 'Bangkok, Thailand',
      dateRange: 'February 15-17, ' + (new Date().getFullYear() - 2),
      coverImageUrl: '',
      programScheduleUrl: '',
      proceedingUrl: '',
      imageFolderUrl: '',
      description: ''
    };
    setPreviousConferencesList([...previousConferencesList, newItem]);
  };

  const handleDeletePreviousConference = (id: string) => {
    setPreviousConferencesList(previousConferencesList.filter(c => c.id !== id));
  };

  const handleMovePreviousConference = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= previousConferencesList.length) return;
    const updated = [...previousConferencesList];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    setPreviousConferencesList(updated);
  };

  // Quick Menu Cards Handlers
  const handleSaveQuickCards = async () => {
    const cleanCards = quickCardsList.map(c => ({
      ...c,
      title: c.title.trim(),
      subtitle: c.subtitle.trim(),
      link: c.link.trim() || '#',
      linkLabel: c.linkLabel.trim() || 'More details'
    }));
    setQuickCardsList(cleanCards);
    const success = await updateQuickInfoCards(cleanCards);
    if (success) {
      showSuccess('Quick menu cards updated successfully!');
    } else {
      showError('Saved locally, but failed to write to live cloud database. Please verify your admin login.');
    }
  };

  const handleSaveDeadlineControls = async () => {
    const success = await updateDeadlineControls(deadlineControlsForm);
    if (success) {
      showSuccess('Deadline date, time, and hard-block controls saved successfully!');
    } else {
      showError('Saved locally, but failed to write to live cloud database. Please verify your admin login.');
    }
  };

  const updateDeadlineField = (
    key: keyof DeadlineControlsConfig,
    patch: Partial<DeadlineRule>
  ) => {
    setDeadlineControlsForm(prev => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch
      }
    }));
  };

  const handleAddQuickCard = () => {
    const newCard: QuickInfoCardItem = {
      id: 'qc_' + Date.now(),
      title: 'New Quick Menu',
      subtitle: 'Short description for this quick navigation card...',
      icon: 'file-text',
      iconColor: '#0f3d3e',
      bgColor: '#f0fdfa',
      link: '#tracks',
      linkLabel: 'More details'
    };
    setQuickCardsList([...quickCardsList, newCard]);
  };

  const handleDeleteQuickCard = (id: string) => {
    setQuickCardsList(quickCardsList.filter(c => c.id !== id));
  };

  const handleMoveQuickCard = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= quickCardsList.length) return;
    const updated = [...quickCardsList];
    const [moved] = updated.splice(idx, 1);
    updated.splice(targetIdx, 0, moved);
    setQuickCardsList(updated);
  };

  // Reviewer role toggler
  const handleRoleToggle = async (uid: string, currentRoles: string[]) => {
    const isNowReviewer = !currentRoles.includes('reviewer');
    await toggleReviewerRole(uid, isNowReviewer);
    showSuccess(`Updated user role. Reviewer role is now ${isNowReviewer ? 'ASSIGNED' : 'REVOKED'}.`);
  };

  // User block/unblock handler
  const handleToggleBlockUser = async (user: UserProfile) => {
    if (currentUser && currentUser.uid === user.uid) {
      alert("You cannot block or suspend your own administrator account.");
      return;
    }
    const currentStatus = user.status || 'active';
    const newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    const actionText = newStatus === 'suspended' ? 'BLOCK & SUSPEND' : 'UNBLOCK & ACTIVATE';

    const confirmed = window.confirm(
      `⚠️ ACCOUNT GOVERNANCE:\n\nAre you sure you want to ${actionText} user:\n• ${user.firstName} ${user.lastName}\n• Email: ${user.email}\n\n${
        newStatus === 'suspended'
          ? 'They will be immediately blocked from logging in, submitting papers, and reviewing.'
          : 'They will be permitted to log in and use the portal again.'
      }`
    );

    if (confirmed) {
      const success = await toggleUserStatus(user.uid, newStatus);
      if (success) {
        showSuccess(`User ${user.email} is now ${newStatus === 'suspended' ? 'BLOCKED & SUSPENDED' : 'ACTIVE & UNBLOCKED'}.`);
      } else {
        alert("Failed to update user status. Please try again.");
      }
    }
  };

  // User remove / delete handler
  const handleDeleteUser = async (user: UserProfile) => {
    if (currentUser && currentUser.uid === user.uid) {
      alert("You cannot delete your own administrator account from the database.");
      return;
    }

    const confirmed = window.confirm(
      `🚨 PERMANENT DATABASE DELETION WARNING:\n\nAre you sure you want to permanently DELETE user:\n• ${user.firstName} ${user.lastName}\n• Email: ${user.email}\n• Organization: ${user.organization}\n\n⚠️ This action will permanently remove their profile record from the database. This action CANNOT be undone.`
    );

    if (confirmed) {
      const success = await deleteUser(user.uid);
      if (success) {
        showSuccess(`User ${user.email} has been permanently deleted from the database.`);
      } else {
        alert("Failed to delete user from database. Please check your connection or permissions.");
      }
    }
  };

  // Save Email Templates
  const handleSaveEmailTemplates = async (templatesToSave: EmailTemplateConfig[] = emailTemplates) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCAL_STORAGE_TEMPLATES_KEY, JSON.stringify(templatesToSave));
    }
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'conference_content', 'email_templates'), {
          templates: templatesToSave,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        console.error('Error saving email templates to Firestore:', err);
      }
    }
    logActivity({
      action: 'email_templates_saved',
      category: 'email',
      targetId: 'conference_content/email_templates',
      summary: `Saved ${templatesToSave.length} email template(s)`
    });
    showSuccess('Email templates saved successfully!');
  };

  // Add New Template Handler
  const handleAddNewTemplate = () => {
    const newId = 'tpl_' + Date.now();
    const newTpl: EmailTemplateConfig = {
      id: newId,
      name: `Custom Template ${emailTemplates.length + 1}`,
      templateKey: 'custom_message',
      subject: `[${content.hero.edition}] Official Notice`,
      headerTitle: `${content.hero.edition} Official Notification`,
      bodyText: `Dear {name},\n\nWe are pleased to inform you regarding your participation in ${content.hero.edition}...\n\nBest regards,\n${content.hero.edition} Secretariat`,
      buttonLabel: 'Access Conference Portal',
      footerNote: `${content.hero.edition} Secretariat, ${content.hero.venueCityCountry}`
    };
    const updated = [...emailTemplates, newTpl];
    setEmailTemplates(updated);
    setSelectedTemplateIndex(updated.length - 1);
    showSuccess('New template created! You can now customize and save it.');
  };

  // Delete Template Handler
  const handleDeleteTemplate = async (idx: number) => {
    if (emailTemplates.length <= 1) {
      alert('You must keep at least one template.');
      return;
    }
    const deletedId = emailTemplates[idx]?.id;
    const templateName = emailTemplates[idx]?.name;
    const updated = emailTemplates.filter((_, i) => i !== idx);
    setEmailTemplates(updated);
    setSelectedTemplateIndex(Math.max(0, idx - 1));
    if (deletedId === notifyTemplateId && updated[0]) {
      setNotifyTemplateId(updated[0].id);
      setNotifyDraftSubject(updated[0].subject);
      setNotifyDraftBody(updated[0].bodyText);
    }
    await handleSaveEmailTemplates(updated);
    showSuccess(`Deleted template "${templateName}".`);
  };

  // Send Test for Current Selected Template
  const handleSendTemplateTest = async () => {
    const tmpl = emailTemplates[selectedTemplateIndex];
    if (!tmpl || !templateTestEmail.trim()) {
      alert('Please enter a recipient email address to send test.');
      return;
    }
    setTemplateSending(true);
    const res = await sendConferenceEmail({
      to: templateTestEmail.trim(),
      recipientName: 'Test Recipient (Author/Reviewer)',
      subject: tmpl.subject,
      template: tmpl.templateKey,
      data: {
        message: tmpl.bodyText.replace('{name}', 'Dr. Test Recipient'),
        portalUrl: 'https://conference.vercel.app'
      }
    });
    setTemplateSending(false);
    showSuccess(`Test of template "${tmpl.name}" dispatched to ${templateTestEmail}!`);
  };

  // Open Individual User Email Modal
  const openEmailUserModal = (user: UserProfile) => {
    setEmailingUser(user);
    const userFullName = `${user.firstName} ${user.lastName}`.trim();
    const defaultTmpl = emailTemplates.find(t => t.templateKey === 'custom_message') || emailTemplates[0];
    setIndividualSelectedTemplate(defaultTmpl.templateKey);
    setIndividualSubject(defaultTmpl.subject);
    setIndividualMessage(defaultTmpl.bodyText.replace(/{name}/g, userFullName));
  };

  // Change template in Individual User Email Modal and update subject & body
  const handleIndividualTemplateChange = (templateKey: string) => {
    setIndividualSelectedTemplate(templateKey);
    if (!emailingUser) return;
    const userFullName = `${emailingUser.firstName} ${emailingUser.lastName}`.trim();
    const found = emailTemplates.find(t => t.templateKey === templateKey);
    if (found) {
      setIndividualSubject(found.subject);
      setIndividualMessage(found.bodyText.replace(/{name}/g, userFullName));
    }
  };

  // Send Individual User Email
  const handleSendIndividualEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailingUser) return;
    setIndividualSending(true);

    const res = await sendConferenceEmail({
      to: emailingUser.email,
      recipientName: `${emailingUser.firstName} ${emailingUser.lastName}`,
      subject: individualSubject,
      template: individualSelectedTemplate as any,
      data: {
        message: individualMessage,
        portalUrl: 'https://conference.vercel.app'
      }
    });

    setIndividualSending(false);
    setEmailingUser(null);
    logActivity({
      action: 'author_notified',
      category: 'email',
      targetId: emailingUser.uid,
      summary: `Sent individual email "${individualSubject}" to ${emailingUser.email}`,
      metadata: { to: emailingUser.email }
    });
    showSuccess(`Direct email successfully dispatched to ${emailingUser.email}!`);
  };

  // Email tester tab trigger
  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmailTo) return;
    setTestEmailSending(true);
    setTestEmailStatus(null);

    const res = await sendConferenceEmail({
      to: testEmailTo,
      recipientName: 'Conference Delegate',
      subject: 'ESIT 2025 - Test Notification from Secretariat',
      template: 'reviewer_assigned',
      data: {
        message: 'This is an official test notification dispatched from the ESIT 2025 Admin CMS.'
      }
    });

    setTestEmailSending(false);
    setTestEmailStatus(res.message || 'Email sent successfully.');
  };

  const handleAdminDeleteSubmission = async (sub: ManuscriptSubmission) => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete submission ${sub.id}?\n\n` +
      `Title: ${sub.title}\n` +
      `Author: ${sub.authorName} (${sub.authorEmail})\n` +
      `Current Status: ${sub.status}\n\n` +
      `This will remove the record from Firestore and move its uploaded PDF(s) to Google Drive Trash.`
    );
    if (!confirmed) return;

    setDeletingSubId(sub.id);
    const res = await withdrawSubmission(sub.id, {
      pdfUrl: sub.pdfUrl,
      cameraReadyPdfUrl: sub.cameraReadyPdfUrl,
      driveFileId: sub.driveFileId
    });
    setDeletingSubId(null);

    if (res.success) {
      setSubmissionsList(prev => prev.filter(item => item.id !== sub.id));
      setSelectedNotifySubIds(prev => prev.filter(id => id !== sub.id));
      showSuccess(`Submission ${sub.id} has been deleted and its PDF moved to Google Drive Trash.`);
    } else {
      showError(res.error || `Failed to delete submission ${sub.id}.`);
    }
  };

  // Notify Authors helpers
  const STATUS_DISPLAY_LABELS: Record<ManuscriptSubmission['status'], string> = {
    submitted: 'Submitted',
    under_review: 'Under Review',
    revision_requested: 'Revision Required',
    accepted: 'Accepted',
    rejected: 'Rejected'
  };

  const renderTemplateTextForSubmission = (rawText: string, sub?: ManuscriptSubmission) => {
    const sampleSub: ManuscriptSubmission = sub || {
      id: 'ESIT_001',
      title: 'Sample Manuscript Title',
      abstract: '',
      track: 'Engineering & Technology',
      authorUid: 'sample',
      authorName: 'Dr. Sample Author',
      authorEmail: 'author@example.com',
      organization: 'Sample University',
      status: 'accepted',
      submittedAt: new Date().toISOString(),
      evaluations: []
    };

    const commentsList = (sampleSub.evaluations || [])
      .map((ev, i) => {
        const text = (ev.commentsForAuthor || '').trim();
        return text ? `Reviewer #${i + 1}: ${text}` : '';
      })
      .filter(Boolean);
    const reviewerComments = commentsList.length > 0
      ? commentsList.join('\n\n')
      : 'No reviewer comments provided.';

    const statusLabel = STATUS_DISPLAY_LABELS[sampleSub.status] || sampleSub.status;

    return (rawText || '')
      .replace(/\{name\}|\{author_name\}/gi, sampleSub.authorName || 'Author')
      .replace(/\{paper_id\}|\{submission_id\}/gi, sampleSub.id || '')
      .replace(/\{paper_title\}|\{title\}/gi, sampleSub.title || '')
      .replace(/\{track\}/gi, sampleSub.track || '')
      .replace(/\{status\}/gi, statusLabel)
      .replace(/\{reviewer_comments\}/gi, reviewerComments);
  };

  const filteredNotifySubmissions = submissionsList.filter(sub => {
    if (notifyStatusFilter !== 'all' && sub.status !== notifyStatusFilter) return false;
    const q = notifySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      sub.id.toLowerCase().includes(q) ||
      sub.title.toLowerCase().includes(q) ||
      sub.authorName.toLowerCase().includes(q) ||
      sub.authorEmail.toLowerCase().includes(q)
    );
  });

  const activeNotifyTemplate =
    emailTemplates.find(t => t.id === notifyTemplateId) || emailTemplates[0];

  const handleSelectNotifyTemplate = (tplId: string) => {
    setNotifyTemplateId(tplId);
    const found = emailTemplates.find(t => t.id === tplId);
    if (found) {
      setNotifyDraftSubject(found.subject);
      setNotifyDraftBody(found.bodyText);
    }
  };

  const handleCreateDecisionTemplateFromNotify = async () => {
    const newTpl: EmailTemplateConfig = {
      id: `tmpl_custom_${Date.now()}`,
      name: `Author Notice (${emailTemplates.length + 1})`,
      templateKey: 'custom_message',
      subject: '[{paper_id}] Notification Regarding Your Submission - ESIT Conference',
      headerTitle: 'ESIT Conference Notification',
      bodyText: `Your manuscript "{paper_title}" (ID: {paper_id}) has an update.\n\nCurrent Status: {status}\n\nReviewer Feedback:\n{reviewer_comments}\n\nBest regards,\nESIT Conference Secretariat`,
      buttonLabel: 'Open Conference Portal',
      footerNote: 'ESIT Conference Secretariat'
    };
    const updated = [...emailTemplates, newTpl];
    setEmailTemplates(updated);
    setNotifyTemplateId(newTpl.id);
    setNotifyDraftSubject(newTpl.subject);
    setNotifyDraftBody(newTpl.bodyText);
    await handleSaveEmailTemplates(updated);
  };

  const handleLoadDefaultDecisionTemplates = async () => {
    const decisionDefaults = defaultEmailTemplates.filter(d => d.id.startsWith('tmpl_decision_'));
    const existingIds = new Set(emailTemplates.map(t => t.id));
    const toAdd = decisionDefaults.filter(d => !existingIds.has(d.id));
    if (toAdd.length === 0) {
      showSuccess('Default decision templates are already loaded.');
      return;
    }
    const updated = [...emailTemplates, ...toAdd];
    setEmailTemplates(updated);
    setNotifyTemplateId(toAdd[0].id);
    setNotifyDraftSubject(toAdd[0].subject);
    setNotifyDraftBody(toAdd[0].bodyText);
    await handleSaveEmailTemplates(updated);
    showSuccess(`Loaded ${toAdd.length} decision template(s) (Accepted, Revision, Rejected).`);
  };

  const handleSaveDraftToSelectedTemplate = async () => {
    if (!activeNotifyTemplate) return;
    const updated = emailTemplates.map(t =>
      t.id === activeNotifyTemplate.id
        ? { ...t, subject: notifyDraftSubject, bodyText: notifyDraftBody }
        : t
    );
    setEmailTemplates(updated);
    await handleSaveEmailTemplates(updated);
  };

  const handleSendBulkAuthorNotifications = async () => {
    const targets = submissionsList.filter(s => selectedNotifySubIds.includes(s.id));
    if (targets.length === 0) {
      showError('Please select at least one author / submission to notify.');
      return;
    }
    if (!notifyDraftSubject.trim() || !notifyDraftBody.trim()) {
      showError('Please enter both an email subject and body message.');
      return;
    }

    setNotifySending(true);
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < targets.length; i++) {
      const sub = targets[i];
      setNotifyProgressText(`Sending ${i + 1} / ${targets.length} to ${sub.authorEmail}...`);

      const renderedSubject = renderTemplateTextForSubmission(notifyDraftSubject, sub);
      const renderedBody = renderTemplateTextForSubmission(notifyDraftBody, sub);

      const res = await sendConferenceEmail({
        to: sub.authorEmail,
        recipientName: sub.authorName,
        subject: renderedSubject,
        template: 'custom_message',
        data: {
          message: renderedBody
        }
      });

      if (res.success) {
        successCount++;
      } else {
        failCount++;
      }
    }

    setNotifySending(false);
    setNotifyProgressText(null);
    if (successCount > 0) {
      logActivity({
        action: 'author_notified',
        category: 'email',
        summary: `Dispatched bulk notification "${activeNotifyTemplate?.name || 'Custom'}" to ${successCount} author(s)`,
        metadata: { successCount, failCount }
      });
    }
    if (failCount === 0) {
      showSuccess(`Successfully dispatched ${successCount} personalized notification(s) via Gmail API!`);
    } else {
      showError(`Sent ${successCount} email(s), failed ${failCount}. Please check your Google Apps Script configuration.`);
    }
  };

  const uniqueUserOrganizations = Array.from(
    new Set(allUsers.map(u => (u.organization || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const uniqueUserCountries = Array.from(
    new Set(allUsers.map(u => (u.country || '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const filteredUsers = allUsers.filter(u => {
    const q = userSearch.toLowerCase();
    const matchesSearch = 
      u.email.toLowerCase().includes(q) ||
      u.firstName.toLowerCase().includes(q) ||
      u.lastName.toLowerCase().includes(q) ||
      (u.organization || '').toLowerCase().includes(q) ||
      (u.country || '').toLowerCase().includes(q);

    if (!matchesSearch) return false;
    if (userOrganizationFilter !== 'all' && (u.organization || '').trim() !== userOrganizationFilter) return false;
    if (userCountryFilter !== 'all' && (u.country || '').trim() !== userCountryFilter) return false;

    if (userStatusFilter === 'all') return true;
    if (userStatusFilter === 'active') return (u.status || 'active') === 'active';
    if (userStatusFilter === 'suspended') return u.status === 'suspended';
    if (userStatusFilter === 'reviewer') return u.roles.includes('reviewer');
    if (userStatusFilter === 'admin') return u.roles.includes('admin');
    if (userStatusFilter === 'author') return u.roles.includes('author');

    return true;
  });

  const currentTemplate = emailTemplates[selectedTemplateIndex] || emailTemplates[0];

  const adminTabsList = [
    { id: 'overview' as const, label: 'Overview & Summary', icon: BarChart3 },
    { id: 'hero' as const, label: 'Hero & Poster', icon: Edit3 },
    { id: 'quickMenus' as const, label: 'Quick Menus', icon: LayoutGrid, badge: quickCardsList.length },
    { id: 'seo' as const, label: 'SEO & Social Share Preview', icon: Globe },
    { id: 'dates' as const, label: 'Important Dates', icon: Calendar, badge: datesList.length },
    { id: 'deadlines' as const, label: 'Deadline Controls', icon: Clock },
    { id: 'news' as const, label: 'News & Updates', icon: Bell, badge: newsList.length },
    { id: 'keynotes' as const, label: 'Keynotes', icon: Users, badge: keynotesList.length },
    { id: 'tracks' as const, label: 'Tracks & Guidelines', icon: Layers, badge: tracksList.length },
    { id: 'pricing' as const, label: 'Registration Fees', icon: CreditCard, badge: pricingList.length },
    { id: 'bank' as const, label: 'Bank & Payment', icon: Building2 },
    { id: 'committees' as const, label: 'Committees', icon: Users, badge: committeesList.length },
    { id: 'venue' as const, label: 'Venue & Travel', icon: MapPin },
    { id: 'sponsors' as const, label: 'Sponsors & Partners', icon: Award, badge: sponsorsList.length },
    { id: 'previousConferences' as const, label: 'Past Conferences', icon: History, badge: previousConferencesList.length },
    { id: 'submissions' as const, label: 'Submissions', icon: FileText, badge: submissionsList.length },
    { id: 'notifyAuthors' as const, label: 'Notify Authors', icon: Send },
    { id: 'users' as const, label: 'User & Reviewer Roles', icon: UserCheck, badge: allUsers.length },
    { id: 'templates' as const, label: 'Email Templates', icon: LayoutTemplate },
    { id: 'email' as const, label: 'Email API Tester', icon: Mail },
    { id: 'auditLogs' as const, label: 'Activity Logs', icon: Activity, badge: auditLogsList.length }
  ];

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 1000,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      animation: 'fadeIn 0.2s ease'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        maxWidth: '1200px',
        width: '100%',
        height: '92vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        border: '1px solid #e2e8f0',
        overflow: 'hidden'
      }}>
        {/* Top Header */}
        <div style={{
          backgroundColor: '#0f3d3e',
          color: '#ffffff',
          padding: '10px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              padding: '6px',
              backgroundColor: '#f59e0b',
              color: '#ffffff',
              borderRadius: '8px',
              display: 'flex'
            }}>
              <Shield size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#ffffff', fontWeight: 700 }}>
                ESIT Admin CMS & Portal Control
              </h3>
              <span style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>
                Online Content Management, SEO & Social Share Preview, and Email Notification System
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center' }}>
            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                color: '#ffffff',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '6px',
                display: 'flex'
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* COMPACT STREAMLINED TAB NAVIGATION BAR */}
        <div style={{
          backgroundColor: '#f8fafc',
          borderBottom: '1px solid #cbd5e1',
          padding: '6px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexShrink: 0,
          position: 'relative'
        }}>
          {/* Quick-Jump Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', position: 'relative', flexShrink: 0 }}>
            <select
              aria-label="Jump to admin section"
              value={activeTab}
              onChange={(e) => handleTabSelect(e.target.value as any)}
              style={{
                appearance: 'none',
                WebkitAppearance: 'none',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '4px 26px 4px 10px',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#1e293b',
                cursor: 'pointer',
                outline: 'none',
                height: '32px',
                boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
              }}
            >
              <optgroup label="Overview">
                <option value="overview">Overview & Summary</option>
              </optgroup>
              <optgroup label="Conference Content">
                <option value="hero">Hero & Poster</option>
                <option value="quickMenus">Quick Menus ({quickCardsList.length})</option>
                <option value="seo">SEO & Social Share Preview</option>
                <option value="dates">Important Dates ({datesList.length})</option>
                <option value="deadlines">Deadline Controls (Date, Time &amp; Hard-Block)</option>
                <option value="news">News & Updates ({newsList.length})</option>
                <option value="keynotes">Keynotes ({keynotesList.length})</option>
                <option value="tracks">Tracks & Guidelines ({tracksList.length})</option>
                <option value="pricing">Registration Fees ({pricingList.length})</option>
                <option value="bank">Bank & Payment</option>
                <option value="committees">Committees ({committeesList.length})</option>
                <option value="venue">Venue & Travel</option>
                <option value="sponsors">Sponsors & Partners ({sponsorsList.length})</option>
                <option value="previousConferences">Past Conferences ({previousConferencesList.length})</option>
              </optgroup>
              <optgroup label="Submissions & Review">
                <option value="submissions">Submissions ({submissionsList.length})</option>
                <option value="notifyAuthors">Notify Authors (Bulk &amp; Individual)</option>
                <option value="users">User & Reviewer Roles ({allUsers.length})</option>
              </optgroup>
              <optgroup label="Communications">
                <option value="templates">Email Templates</option>
                <option value="email">Email API Tester</option>
              </optgroup>
              <optgroup label="System &amp; Security">
                <option value="auditLogs">Activity Logs ({auditLogsList.length})</option>
              </optgroup>
            </select>
            <ChevronDown size={14} style={{ position: 'absolute', right: '8px', pointerEvents: 'none', color: '#64748b' }} />
          </div>

          <div style={{ width: '1px', height: '20px', backgroundColor: '#cbd5e1', flexShrink: 0 }} />

          {/* Left Scroll Button */}
          {!tabsExpanded && (
            <button
              type="button"
              onClick={() => scrollTabs('left')}
              title="Scroll tabs left"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                cursor: 'pointer',
                flexShrink: 0,
                padding: 0
              }}
            >
              <ChevronLeft size={16} />
            </button>
          )}

          {/* Scrollable Tab Strip OR Expanded Multi-Row */}
          <div
            ref={tabsContainerRef}
            className="admin-tab-strip"
            style={{
              display: 'flex',
              gap: '6px',
              alignItems: 'center',
              flex: 1,
              overflowX: tabsExpanded ? 'visible' : 'auto',
              flexWrap: tabsExpanded ? 'wrap' : 'nowrap',
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
              scrollBehavior: 'smooth'
            }}
          >
            {adminTabsList.map((tab) => {
              const TabIcon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  data-tab-id={tab.id}
                  type="button"
                  onClick={() => handleTabSelect(tab.id)}
                  style={getButtonTabStyle(isActive)}
                  title={tab.label}
                >
                  <TabIcon size={14} />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span style={getTabBadgeStyle(isActive)}>{tab.badge}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Scroll Button */}
          {!tabsExpanded && (
            <button
              type="button"
              onClick={() => scrollTabs('right')}
              title="Scroll tabs right"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                cursor: 'pointer',
                flexShrink: 0,
                padding: 0
              }}
            >
              <ChevronRight size={16} />
            </button>
          )}

          {/* Toggle Expand / Single-line compact view */}
          <button
            type="button"
            onClick={() => setTabsExpanded(!tabsExpanded)}
            title={tabsExpanded ? "Switch to single-line compact tab strip" : "Expand all tabs (show all buttons)"}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 8px',
              height: '28px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: tabsExpanded ? '#0f3d3e' : '#ffffff',
              color: tabsExpanded ? '#ffffff' : '#475569',
              cursor: 'pointer',
              fontSize: '0.72rem',
              fontWeight: 600,
              flexShrink: 0
            }}
          >
            <LayoutGrid size={13} />
            <span className="hidden-mobile">{tabsExpanded ? '1-Line' : 'All'}</span>
          </button>
        </div>

        {/* Offline / Local Simulation Mode Warning Banner */}
        {!firebaseUser && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '10px 24px',
            backgroundColor: '#fffbeb',
            color: '#92400e',
            borderBottom: '1px solid #fde68a',
            fontSize: '0.84rem',
            fontWeight: 600,
            flexShrink: 0,
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={18} color="#d97706" />
              <span>
                <strong>Offline Simulation Mode:</strong> You are not signed into Firebase Cloud Auth. Edits will only persist in your local browser cache and cannot be written to the live cloud database.
              </span>
            </div>
            <button
              type="button"
              onClick={onRequireAuth}
              style={{
                backgroundColor: '#b45309',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '6px 12px',
                fontSize: '0.8rem',
                cursor: 'pointer',
                fontWeight: 700,
                whiteSpace: 'nowrap'
              }}
            >
              Sign In to Cloud Database
            </button>
          </div>
        )}

        {/* Success Alert Banner */}
        {successMsg && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 24px',
            backgroundColor: '#ecfdf5',
            color: '#047857',
            borderBottom: '1px solid #a7f3d0',
            fontSize: '0.88rem',
            fontWeight: 600,
            flexShrink: 0
          }}>
            <CheckCircle2 size={18} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Error Alert Banner */}
        {errorMsg && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 24px',
            backgroundColor: '#fef2f2',
            color: '#b91c1c',
            borderBottom: '1px solid #fecaca',
            fontSize: '0.88rem',
            fontWeight: 600,
            flexShrink: 0
          }}>
            <AlertCircle size={18} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Main Tab Content */}
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>

          {/* TAB 0: EXECUTIVE OVERVIEW & SUMMARY (MINIMAL & CLEAN FOR ADMIN) */}
          {activeTab === 'overview' && (
            <div style={{ display: 'grid', gap: '24px', maxWidth: '1100px' }}>
              
              {/* Header Title & Refresh */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.35rem', fontWeight: 800 }}>
                    Conference Executive Overview
                  </h3>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.86rem', color: '#64748b' }}>
                    Real-time summary of manuscript submissions, registered participants, and cloud services for {content.hero.edition}.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    onClick={handleExportSubmissionsCSV}
                    className="btn btn-outline-primary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                    title="Export all submissions to CSV"
                  >
                    <Download size={14} color="#0f3d3e" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    onClick={() => { fetchAllUsers(); loadSubmissions(); }}
                    className="btn btn-outline-primary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <RefreshCw size={14} className={loadingSubmissions ? 'animate-spin' : ''} />
                    <span>Refresh Stats</span>
                  </button>
                  <button
                    onClick={() => { setActiveTab('submissions'); loadSubmissions(); }}
                    className="btn btn-primary btn-sm"
                  >
                    <FileText size={14} />
                    <span>View All Submissions</span>
                  </button>
                </div>
              </div>

              {/* 4 Metric Summary Cards */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: '16px'
              }}>
                {/* 1. Submissions Card */}
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '20px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  borderLeft: '4px solid #0f3d3e'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Total Submissions
                    </span>
                    <FileText size={20} color="#0f3d3e" />
                  </div>
                  <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#0f3d3e', lineHeight: 1.1 }}>
                    {submissionsList.length}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap', fontSize: '0.72rem' }}>
                    <span style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {submissionsList.filter(s => s.status === 'under_review').length} In Review
                    </span>
                    <span style={{ backgroundColor: '#ecfdf5', color: '#059669', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {submissionsList.filter(s => s.status === 'accepted').length} Accepted
                    </span>
                    <span style={{ backgroundColor: '#f1f5f9', color: '#475569', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {submissionsList.filter(s => s.status === 'submitted').length} New
                    </span>
                  </div>
                </div>

                {/* 2. Registered Users Card */}
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '20px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  borderLeft: '4px solid #0284c7'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Registered Users
                    </span>
                    <Users size={20} color="#0284c7" />
                  </div>
                  <div style={{ fontSize: '2.1rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.1 }}>
                    {allUsers.length}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '10px', flexWrap: 'wrap', fontSize: '0.72rem' }}>
                    <span style={{ backgroundColor: '#ecfdf5', color: '#047857', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {allUsers.filter(u => u.roles.includes('author')).length} Authors
                    </span>
                    <span style={{ backgroundColor: '#e0f2fe', color: '#0369a1', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {allUsers.filter(u => u.roles.includes('reviewer')).length} Reviewers
                    </span>
                    <span style={{ backgroundColor: '#fef3c7', color: '#b45309', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                      {allUsers.filter(u => u.roles.includes('admin')).length} Admins
                    </span>
                  </div>
                </div>

                {/* 3. Next Milestone Card */}
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '20px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  borderLeft: '4px solid #f59e0b'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Next Key Deadline
                    </span>
                    <Calendar size={20} color="#f59e0b" />
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: '#0f3d3e', marginBottom: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {datesList[0]?.title || 'Manuscript Submission'}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#d97706', fontWeight: 600 }}>
                    📅 {datesList[0]?.isExtended && datesList[0]?.extendedDate ? datesList[0].extendedDate : datesList[0]?.originalDate || '30 Nov 2024'}
                  </div>
                </div>

                {/* 4. Cloud Service Health Card */}
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '20px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  borderLeft: '4px solid #10b981'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Cloud Infrastructure
                    </span>
                    <CheckCircle size={20} color="#10b981" />
                  </div>
                  <div style={{ display: 'grid', gap: '4px', fontSize: '0.78rem', color: '#334155' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                      <span>Google Drive: <strong>Active</strong></span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                      <span>Gmail Transactional API: <strong>Ready</strong></span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                      <span>Firebase Database: <strong>Synced</strong></span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Two-Column Activity & Action Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '20px',
                alignItems: 'start'
              }}>
                
                {/* Left Column: Recent Manuscript Submissions */}
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  padding: '20px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
                  minWidth: 0,
                  overflow: 'hidden'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '8px', flexWrap: 'wrap' }}>
                    <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.05rem', fontWeight: 700 }}>
                      Recent Manuscript Submissions
                    </h4>
                    <button
                      onClick={() => { setActiveTab('submissions'); loadSubmissions(); }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#0f3d3e',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        flexShrink: 0
                      }}
                    >
                      <span>All Papers ({submissionsList.length})</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>

                  {submissionsList.length === 0 ? (
                    <div style={{ padding: '30px 10px', textAlign: 'center', color: '#94a3b8', fontSize: '0.88rem' }}>
                      <FileText size={28} style={{ margin: '0 auto 8px auto', opacity: 0.5, display: 'block' }} />
                      No manuscripts submitted yet. When authors upload papers, they will appear here.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: '10px', minWidth: 0 }}>
                      {submissionsList.slice(0, 5).map(sub => (
                        <div
                          key={sub.id}
                          style={{
                            padding: '12px',
                            backgroundColor: '#f8fafc',
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            minWidth: 0,
                            flexWrap: 'wrap'
                          }}
                        >
                          <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0f3d3e', backgroundColor: '#e2e8f0', padding: '1px 6px', borderRadius: '4px', flexShrink: 0 }}>
                                {sub.id}
                              </span>
                              <span style={{ fontSize: '0.74rem', color: '#64748b', wordBreak: 'break-word' }}>
                                {sub.authorName} ({sub.organization})
                              </span>
                            </div>
                            <div
                              title={sub.title}
                              style={{ fontSize: '0.86rem', fontWeight: 600, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                            >
                              {sub.title}
                            </div>
                            {sub.submittedAt && (
                              <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                                Submitted: {new Date(sub.submittedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                            <a
                              href={sub.pdfUrl || ESIT_DRIVE_FOLDER_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open Manuscript in Google Drive"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                padding: '4px 8px',
                                backgroundColor: '#f0fdf9',
                                color: '#0f3d3e',
                                borderRadius: '6px',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                textDecoration: 'none',
                                border: '1px solid #a7f3d0',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              <FileText size={12} style={{ marginRight: '3px' }} />
                              Manuscript
                            </a>
                            <span style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '3px 8px',
                              borderRadius: '9999px',
                              backgroundColor: sub.status === 'accepted' ? '#ecfdf5' : sub.status === 'under_review' ? '#eff6ff' : '#f1f5f9',
                              color: sub.status === 'accepted' ? '#059669' : sub.status === 'under_review' ? '#2563eb' : '#475569',
                              textTransform: 'capitalize',
                              whiteSpace: 'nowrap'
                            }}>
                              {sub.status.replace('_', ' ')}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Column: Administrative Quick-Action Hub */}
                <div style={{ display: 'grid', gap: '16px', minWidth: 0 }}>
                  
                  {/* Quick Shortcuts */}
                  <div style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    padding: '20px',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
                  }}>
                    <h4 style={{ margin: '0 0 14px 0', color: '#0f3d3e', fontSize: '1.05rem', fontWeight: 700 }}>
                      Quick Administrative Actions
                    </h4>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <button
                        onClick={() => { setActiveTab('submissions'); loadSubmissions(); }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '12px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          color: '#0f3d3e',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <FileText size={16} color="#0f3d3e" />
                        <span>Submissions Hub</span>
                      </button>

                      <button
                        onClick={() => setActiveTab('users')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '12px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          color: '#0f3d3e',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <UserCheck size={16} color="#0284c7" />
                        <span>Appoint Reviewers</span>
                      </button>

                      <button
                        onClick={() => setActiveTab('templates')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '12px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          color: '#0f3d3e',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <Mail size={16} color="#059669" />
                        <span>Email Broadcasts</span>
                      </button>

                      <button
                        onClick={() => setActiveTab('seo')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '12px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          color: '#0f3d3e',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <Globe size={16} color="#f59e0b" />
                        <span>SEO & Social Preview</span>
                      </button>

                      <button
                        onClick={() => setActiveTab('sponsors')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '12px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          color: '#0f3d3e',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <Award size={16} color="#0f3d3e" />
                        <span>Sponsors & Partners</span>
                      </button>

                      <a
                        href={ESIT_DRIVE_FOLDER_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '12px',
                          backgroundColor: '#f0fdf9',
                          border: '1px solid #99f6e4',
                          borderRadius: '8px',
                          color: '#0f3d3e',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          textDecoration: 'none',
                          textAlign: 'left'
                        }}
                      >
                        <Folder size={16} color="#059669" />
                        <span>Drive Submissions Folder</span>
                      </a>
                    </div>
                  </div>

                  {/* Conference Timeline Preview */}
                  <div style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    padding: '20px',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.02rem', fontWeight: 700 }}>
                        Milestones Timeline
                      </h4>
                      <button
                        onClick={() => setActiveTab('dates')}
                        style={{ background: 'none', border: 'none', color: '#0f3d3e', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Edit Dates ➔
                      </button>
                    </div>

                    <div style={{ display: 'grid', gap: '8px', fontSize: '0.82rem' }}>
                      {datesList.slice(0, 4).map((d) => (
                        <div
                          key={d.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '8px 10px',
                            backgroundColor: '#f8fafc',
                            borderRadius: '6px'
                          }}
                        >
                          <span style={{ color: '#334155', fontWeight: 600 }}>{d.title}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ color: '#64748b' }}>
                              {d.isExtended && d.extendedDate ? d.extendedDate : d.originalDate}
                            </span>
                            {d.isExtended && (
                              <span style={{ fontSize: '0.68rem', backgroundColor: '#fef3c7', color: '#b45309', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>
                                EXTENDED
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              </div>

            </div>
          )}

          {/* TAB 1: HERO & POSTER */}
          {activeTab === 'hero' && (
            <form onSubmit={handleSaveHero} style={{ display: 'grid', gap: '18px', maxWidth: '800px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '14px' }}>
                <div>
                  <label style={labelStyle}>Conference Edition (e.g. ESIT 2027)</label>
                  <input
                    type="text"
                    value={heroForm.edition}
                    onChange={(e) => setHeroForm({ ...heroForm, edition: e.target.value })}
                    style={inputStyle}
                    placeholder="e.g. ESIT 2027"
                  />
                  <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                    Updates the Navbar Logo & Footer Badge
                  </span>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ ...labelStyle, marginBottom: 0 }}>Top Badge Highlight</label>
                    <button
                      type="button"
                      onClick={() => setHeroForm({ ...heroForm, badgeText: `${heroForm.edition} · ${heroForm.venueCityCountry}` })}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#0f3d3e',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      ⚡ Auto-Sync with Edition & City
                    </button>
                  </div>
                  <input
                    type="text"
                    value={heroForm.badgeText}
                    onChange={(e) => setHeroForm({ ...heroForm, badgeText: e.target.value })}
                    style={inputStyle}
                    placeholder="e.g. ESIT 2027 · Danang, Vietnam"
                  />
                </div>
              </div>

              <div>
                <label style={labelStyle}>Conference Main Title</label>
                <input
                  type="text"
                  value={heroForm.title}
                  onChange={(e) => setHeroForm({ ...heroForm, title: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Theme & Subtitle</label>
                <textarea
                  rows={3}
                  value={heroForm.fullTheme}
                  onChange={(e) => setHeroForm({ ...heroForm, fullTheme: e.target.value })}
                  style={{ ...inputStyle, fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={labelStyle}>Conference Dates</label>
                  <input
                    type="text"
                    value={heroForm.dateRange}
                    onChange={(e) => setHeroForm({ ...heroForm, dateRange: e.target.value })}
                    style={inputStyle}
                    placeholder="e.g. February 18-21, 2027"
                  />
                </div>
                <div>
                  <label style={labelStyle}>Venue / Hotel Name</label>
                  <input
                    type="text"
                    value={heroForm.venueName}
                    onChange={(e) => setHeroForm({ ...heroForm, venueName: e.target.value })}
                    style={inputStyle}
                    placeholder="e.g. Furama Resort Danang"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={labelStyle}>Venue City & Country</label>
                  <input
                    type="text"
                    value={heroForm.venueCityCountry}
                    onChange={(e) => setHeroForm({ ...heroForm, venueCityCountry: e.target.value })}
                    style={inputStyle}
                    placeholder="e.g. Danang, Vietnam"
                  />
                  <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                    Displays in Navbar & Footer sub-location
                  </span>
                </div>
                <div>
                  <label style={labelStyle}>Deadline Highlight Alert</label>
                  <input
                    type="text"
                    value={heroForm.submissionDeadlineBadge}
                    onChange={(e) => setHeroForm({ ...heroForm, submissionDeadlineBadge: e.target.value })}
                    style={inputStyle}
                    placeholder="e.g. Full Paper Submission: Nov 30 (Extended)"
                  />
                </div>
              </div>

              {/* HERO & POSTER BACKGROUND COLOR CUSTOMIZATION WITH COLOR PICKER TOOL */}
              <div style={{
                padding: '20px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                display: 'grid',
                gap: '18px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      backgroundColor: '#f0fdf4',
                      color: '#0f3d3e',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <Palette size={18} />
                    </div>
                    <div>
                      <strong style={{ color: '#0f3d3e', fontSize: '1rem', display: 'block' }}>
                        Hero Banner & Poster Background Colors
                      </strong>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Use the color picker tool or curated palettes to customize the background colors
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setHeroForm({
                      ...heroForm,
                      heroBgGradientStart: '#092c2c',
                      heroBgGradientEnd: '#165b5c',
                      posterBgColor: '#ffffff',
                      posterContainerBgColor: '#092c2c'
                    })}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: '#f1f5f9',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      color: '#475569',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      padding: '4px 10px',
                      cursor: 'pointer'
                    }}
                  >
                    <RefreshCw size={12} />
                    <span>Reset to Defaults</span>
                  </button>
                </div>

                {/* Hero Section Gradient Color Pickers */}
                <div>
                  <label style={{ ...labelStyle, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Hero Section Background Gradient</span>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 400 }}>
                      (Blends Start Color into End Color at 135°)
                    </span>
                  </label>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '12px' }}>
                    {/* Start Color Picker */}
                    <div style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '12px'
                    }}>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                        Gradient Start Color (Top / Left)
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input
                          type="color"
                          value={heroForm.heroBgGradientStart || '#092c2c'}
                          onChange={(e) => setHeroForm({ ...heroForm, heroBgGradientStart: e.target.value })}
                          style={{
                            width: '42px',
                            height: '38px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            padding: '2px',
                            backgroundColor: '#ffffff'
                          }}
                        />
                        <input
                          type="text"
                          value={heroForm.heroBgGradientStart || '#092c2c'}
                          onChange={(e) => setHeroForm({ ...heroForm, heroBgGradientStart: e.target.value })}
                          style={{ ...inputStyle, fontFamily: 'monospace', fontWeight: 600 }}
                          placeholder="#092c2c"
                        />
                      </div>
                    </div>

                    {/* End Color Picker */}
                    <div style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '12px'
                    }}>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                        Gradient End Color (Bottom / Right)
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <input
                          type="color"
                          value={heroForm.heroBgGradientEnd || '#165b5c'}
                          onChange={(e) => setHeroForm({ ...heroForm, heroBgGradientEnd: e.target.value })}
                          style={{
                            width: '42px',
                            height: '38px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            padding: '2px',
                            backgroundColor: '#ffffff'
                          }}
                        />
                        <input
                          type="text"
                          value={heroForm.heroBgGradientEnd || '#165b5c'}
                          onChange={(e) => setHeroForm({ ...heroForm, heroBgGradientEnd: e.target.value })}
                          style={{ ...inputStyle, fontFamily: 'monospace', fontWeight: 600 }}
                          placeholder="#165b5c"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 1-Click Curated Theme Palettes */}
                  <div style={{ marginBottom: '16px' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b', display: 'block', marginBottom: '6px' }}>
                      ⚡ 1-Click Curated Color Themes:
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {[
                        { name: 'ESIT Forest Teal', start: '#092c2c', end: '#165b5c' },
                        { name: 'Ocean Navy', start: '#0a192f', end: '#1e3a8a' },
                        { name: 'Royal Emerald', start: '#064e3b', end: '#047857' },
                        { name: 'Midnight Violet', start: '#2e1065', end: '#581c87' },
                        { name: 'Cyber Indigo', start: '#0f172a', end: '#312e81' },
                        { name: 'Crimson Sunset', start: '#4c0519', end: '#881337' },
                        { name: 'Pitch Onyx', start: '#09090b', end: '#27272a' }
                      ].map((t) => {
                        const isCurrent =
                          (heroForm.heroBgGradientStart || '#092c2c').toLowerCase() === t.start.toLowerCase() &&
                          (heroForm.heroBgGradientEnd || '#165b5c').toLowerCase() === t.end.toLowerCase();
                        return (
                          <button
                            key={t.name}
                            type="button"
                            onClick={() => setHeroForm({ ...heroForm, heroBgGradientStart: t.start, heroBgGradientEnd: t.end })}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '5px 10px',
                              borderRadius: '6px',
                              backgroundColor: isCurrent ? '#0f3d3e' : '#f8fafc',
                              color: isCurrent ? '#ffffff' : '#334155',
                              border: isCurrent ? '1px solid #0f3d3e' : '1px solid #cbd5e1',
                              fontSize: '0.74rem',
                              fontWeight: isCurrent ? 700 : 500,
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <span style={{
                              width: '12px',
                              height: '12px',
                              borderRadius: '50%',
                              background: `linear-gradient(135deg, ${t.start}, ${t.end})`,
                              border: '1px solid rgba(255, 255, 255, 0.5)',
                              display: 'inline-block'
                            }} />
                            <span>{t.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Poster Background Colors */}
                <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '14px' }}>
                  <label style={{ ...labelStyle, marginBottom: '8px' }}>
                    Poster Frame & Container Background Colors
                  </label>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '12px' }}>
                    {/* Poster Card Frame Background */}
                    <div style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '12px'
                    }}>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                        Poster Outer Card / Frame Background
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                        <input
                          type="color"
                          value={heroForm.posterBgColor || '#ffffff'}
                          onChange={(e) => setHeroForm({ ...heroForm, posterBgColor: e.target.value })}
                          style={{
                            width: '42px',
                            height: '38px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            padding: '2px',
                            backgroundColor: '#ffffff'
                          }}
                        />
                        <input
                          type="text"
                          value={heroForm.posterBgColor || '#ffffff'}
                          onChange={(e) => setHeroForm({ ...heroForm, posterBgColor: e.target.value })}
                          style={{ ...inputStyle, fontFamily: 'monospace', fontWeight: 600 }}
                          placeholder="#ffffff"
                        />
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {[
                          { name: 'White', color: '#ffffff' },
                          { name: 'Pearl', color: '#f8fafc' },
                          { name: 'Slate', color: '#1e293b' },
                          { name: 'Teal', color: '#092c2c' },
                          { name: 'Amber', color: '#f59e0b' },
                          { name: 'Black', color: '#000000' }
                        ].map((swatch) => (
                          <button
                            key={swatch.name}
                            type="button"
                            onClick={() => setHeroForm({ ...heroForm, posterBgColor: swatch.color })}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontSize: '0.68rem',
                              border: (heroForm.posterBgColor || '#ffffff').toLowerCase() === swatch.color.toLowerCase() ? '1px solid #0f3d3e' : '1px solid #cbd5e1',
                              backgroundColor: (heroForm.posterBgColor || '#ffffff').toLowerCase() === swatch.color.toLowerCase() ? '#e0f2fe' : '#ffffff',
                              cursor: 'pointer'
                            }}
                          >
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: swatch.color, border: '1px solid #94a3b8' }} />
                            <span>{swatch.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Poster Inner Container Background */}
                    <div style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '12px'
                    }}>
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                        Poster Inner Image Background
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                        <input
                          type="color"
                          value={heroForm.posterContainerBgColor || '#092c2c'}
                          onChange={(e) => setHeroForm({ ...heroForm, posterContainerBgColor: e.target.value })}
                          style={{
                            width: '42px',
                            height: '38px',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            padding: '2px',
                            backgroundColor: '#ffffff'
                          }}
                        />
                        <input
                          type="text"
                          value={heroForm.posterContainerBgColor || '#092c2c'}
                          onChange={(e) => setHeroForm({ ...heroForm, posterContainerBgColor: e.target.value })}
                          style={{ ...inputStyle, fontFamily: 'monospace', fontWeight: 600 }}
                          placeholder="#092c2c"
                        />
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                        {[
                          { name: 'Teal', color: '#092c2c' },
                          { name: 'Black', color: '#000000' },
                          { name: 'Navy', color: '#0f172a' },
                          { name: 'Slate', color: '#1e293b' }
                        ].map((swatch) => (
                          <button
                            key={swatch.name}
                            type="button"
                            onClick={() => setHeroForm({ ...heroForm, posterContainerBgColor: swatch.color })}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontSize: '0.68rem',
                              border: (heroForm.posterContainerBgColor || '#092c2c').toLowerCase() === swatch.color.toLowerCase() ? '1px solid #0f3d3e' : '1px solid #cbd5e1',
                              backgroundColor: (heroForm.posterContainerBgColor || '#092c2c').toLowerCase() === swatch.color.toLowerCase() ? '#e0f2fe' : '#ffffff',
                              cursor: 'pointer'
                            }}
                          >
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: swatch.color, border: '1px solid #94a3b8' }} />
                            <span>{swatch.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Real-time Miniature Hero & Poster Live Preview */}
                <div style={{
                  background: `linear-gradient(135deg, ${heroForm.heroBgGradientStart || '#092c2c'} 0%, ${heroForm.heroBgGradientEnd || '#165b5c'} 100%)`,
                  borderRadius: '10px',
                  padding: '16px 20px',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '16px',
                  boxShadow: 'inset 0 1px 3px rgba(0, 0, 0, 0.2)'
                }}>
                  <div style={{ maxWidth: '420px' }}>
                    <div style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      backgroundColor: 'rgba(255, 255, 255, 0.15)',
                      borderRadius: '9999px',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      color: '#fef3c7',
                      marginBottom: '6px'
                    }}>
                      ✨ {heroForm.badgeText || 'ESIT 2027 · Danang, Vietnam'}
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 800, lineHeight: 1.3, color: '#ffffff' }}>
                      {heroForm.title || 'Conference Title'}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '4px' }}>
                      Live Background Color Preview
                    </div>
                  </div>

                  {/* Mini Poster Card */}
                  <div style={{
                    backgroundColor: heroForm.posterBgColor || '#ffffff',
                    borderRadius: '8px',
                    padding: '4px',
                    boxShadow: '0 8px 16px rgba(0, 0, 0, 0.35)',
                    border: '1px solid rgba(255, 255, 255, 0.3)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center'
                  }}>
                    <div style={{
                      width: '60px',
                      height: '75px',
                      backgroundColor: heroForm.posterContainerBgColor || '#092c2c',
                      borderRadius: '6px',
                      position: 'relative',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      {heroForm.posterImageUrl ? (
                        <Image
                          src={formatGoogleDriveImageUrl(heroForm.posterImageUrl) || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80'}
                          alt="Poster Preview"
                          fill
                          style={{ objectFit: 'cover' }}
                          unoptimized
                        />
                      ) : (
                        <span style={{ fontSize: '0.6rem', color: '#94a3b8' }}>Poster</span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.58rem', fontWeight: 700, color: (heroForm.posterBgColor || '#ffffff').toLowerCase() === '#ffffff' || (heroForm.posterBgColor || '#ffffff').toLowerCase() === '#f8fafc' ? '#0f3d3e' : '#ffffff', marginTop: '2px' }}>
                      Poster Card
                    </span>
                  </div>
                </div>
              </div>

              {/* OFFICIAL ANNOUNCEMENT POSTER (HERO BANNER) */}
              <div style={{
                padding: '18px',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                display: 'grid',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <label style={{ ...labelStyle, marginBottom: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ImageIcon size={16} color="#0f3d3e" />
                    <span>Official Announcement Poster Image URL *</span>
                  </label>
                  {seoForm.ogImageUrl && (
                    <button
                      type="button"
                      onClick={() => setHeroForm({ ...heroForm, posterImageUrl: seoForm.ogImageUrl })}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#0f3d3e',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      ⚡ Copy from SEO Banner URL
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={heroForm.posterImageUrl || ''}
                  onChange={(e) => setHeroForm({ ...heroForm, posterImageUrl: e.target.value })}
                  style={inputStyle}
                  placeholder="Paste direct image URL or Google Drive sharing link (e.g. https://drive.google.com/file/d/.../view)"
                />

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    💡 <strong>Google Drive Supported:</strong> Paste any Google Drive link directly. Ensure sharing is set to <em>"Anyone with the link can view"</em>.
                  </span>
                  {isGoogleDriveUrl(heroForm.posterImageUrl) && (
                    <span style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      backgroundColor: '#ecfdf5',
                      color: '#047857',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      border: '1px solid #a7f3d0'
                    }}>
                      ✨ Google Drive Link Detected & Auto-Converted
                    </span>
                  )}
                </div>

                {/* Poster Live Preview */}
                {heroForm.posterImageUrl && (
                  <div style={{
                    marginTop: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    backgroundColor: '#ffffff',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0'
                  }}>
                    <div style={{
                      position: 'relative',
                      width: '70px',
                      height: '90px',
                      borderRadius: '6px',
                      overflow: 'hidden',
                      backgroundColor: '#092c2c',
                      flexShrink: 0
                    }}>
                      <Image
                        src={formatGoogleDriveImageUrl(heroForm.posterImageUrl) || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80'}
                        alt="Poster Preview"
                        fill
                        style={{ objectFit: 'cover' }}
                        unoptimized
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f3d3e' }}>
                        Live Hero Poster Preview
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#64748b', wordBreak: 'break-all', marginTop: '2px' }}>
                        Converted Direct URL: <span style={{ fontFamily: 'monospace', color: '#0284c7' }}>{formatGoogleDriveImageUrl(heroForm.posterImageUrl)}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* SECRETARIAT & CONTACT INFORMATION (FOOTER & INQUIRIES) */}
              <div style={{
                marginTop: '10px',
                padding: '18px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                display: 'grid',
                gap: '14px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px' }}>
                  <Mail size={18} color="#0f3d3e" />
                  <strong style={{ color: '#0f3d3e', fontSize: '0.96rem' }}>
                    Secretariat & Footer Contact Information
                  </strong>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div>
                    <label style={labelStyle}>Secretariat Official E-mail *</label>
                    <input
                      type="email"
                      required
                      value={contactForm.secretariatEmail}
                      onChange={(e) => setContactForm({ ...contactForm, secretariatEmail: e.target.value })}
                      style={inputStyle}
                      placeholder="e.g. esitconf@gmail.com"
                    />
                    <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px', display: 'block' }}>
                      Displayed in the Footer Secretariat contact section.
                    </span>
                  </div>

                  <div>
                    <label style={labelStyle}>Phone / Tel (Optional)</label>
                    <input
                      type="text"
                      value={contactForm.phone || ''}
                      onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                      style={inputStyle}
                      placeholder="e.g. +66 2 555 2000 (leave blank to hide)"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                  <div>
                    <label style={labelStyle}>Conference Chairperson Name</label>
                    <input
                      type="text"
                      value={contactForm.chairperson}
                      onChange={(e) => setContactForm({ ...contactForm, chairperson: e.target.value })}
                      style={inputStyle}
                      placeholder="e.g. Assoc. Prof. Dr. Rattanakorn Phadungthin"
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Chairperson E-mail</label>
                    <input
                      type="email"
                      value={contactForm.chairpersonEmail}
                      onChange={(e) => setContactForm({ ...contactForm, chairpersonEmail: e.target.value })}
                      style={inputStyle}
                      placeholder="e.g. esitconf@gmail.com"
                    />
                  </div>
                </div>

                <div>
                  <label style={labelStyle}>Secretariat Office Address</label>
                  <textarea
                    rows={2}
                    value={contactForm.address}
                    onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })}
                    style={{ ...inputStyle, fontFamily: 'inherit' }}
                    placeholder="e.g. College of Industrial Technology, KMUTNB..."
                  />
                </div>

                <div>
                  <label style={labelStyle}>Footer &ldquo;Organized By&rdquo; Text</label>
                  <textarea
                    rows={2}
                    value={contactForm.organizedBy ?? "Organized by College of Industrial Technology (CIT), King Mongkut's University of Technology North Bangkok (KMUTNB), Thailand."}
                    onChange={(e) => setContactForm({ ...contactForm, organizedBy: e.target.value })}
                    style={{ ...inputStyle, fontFamily: 'inherit' }}
                    placeholder="e.g. Organized by College of Industrial Technology (CIT), KMUTNB, Thailand."
                  />
                  <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px', display: 'block' }}>
                    Displayed under the logo in the website Footer. Leave blank to hide.
                  </span>
                </div>
              </div>

              <button type="submit" className="btn btn-primary" style={{ justifySelf: 'start', marginTop: '8px' }}>
                <Save size={16} /> Save Hero & Contact Changes
              </button>
            </form>
          )}

          {/* TAB 2: SEO & SOCIAL SHARE PREVIEW (NEW MODULE REQUESTED) */}
          {activeTab === 'seo' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.15rem' }}>
                    SEO Metadata & Social Share Preview Manager
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                    Customize how your conference link looks when shared on <strong>LINE, WhatsApp, Facebook, LinkedIn, Twitter</strong>, and Google search.
                  </p>
                </div>
                <button onClick={handleSaveSEO} className="btn btn-primary btn-sm">
                  <Save size={16} /> Save SEO & Social Metadata
                </button>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr',
                gap: '24px'
              }} className="template-grid">

                {/* Left: SEO Editor Form */}
                <form onSubmit={handleSaveSEO} style={{
                  backgroundColor: '#f8fafc',
                  borderRadius: '12px',
                  padding: '20px',
                  border: '1px solid #e2e8f0',
                  display: 'grid',
                  gap: '14px'
                }}>
                  <div>
                    <label style={labelStyle}>
                      Browser Tab & Social Share Title (`title`) *
                    </label>
                    <input
                      type="text"
                      required
                      value={seoForm.pageTitle}
                      onChange={(e) => setSeoForm({ ...seoForm, pageTitle: e.target.value })}
                      style={inputStyle}
                    />
                    <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px', display: 'block' }}>
                      Recommended length: 50-60 characters (shown in LINE/WhatsApp cards).
                    </span>
                  </div>

                  <div>
                    <label style={labelStyle}>
                      Social Preview Description (`meta description` / `og:description`) *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={seoForm.metaDescription}
                      onChange={(e) => setSeoForm({ ...seoForm, metaDescription: e.target.value })}
                      style={{ ...inputStyle, fontFamily: 'inherit', lineHeight: '1.5' }}
                    />
                    <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px', display: 'block' }}>
                      Shown below the title in chat share previews and Google search snippets.
                    </span>
                  </div>

                  <div>
                    <label style={labelStyle}>
                      Social Share Card Banner Image URL (`og:image`) *
                    </label>
                    <input
                      type="text"
                      required
                      value={seoForm.ogImageUrl}
                      onChange={(e) => setSeoForm({ ...seoForm, ogImageUrl: e.target.value })}
                      style={inputStyle}
                      placeholder="Paste image URL or Google Drive sharing link (e.g. https://drive.google.com/file/d/.../view)"
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Image shown in link preview bubbles (Recommended: 1200x630px JPG/PNG). Google Drive sharing links supported!
                      </span>
                      {isGoogleDriveUrl(seoForm.ogImageUrl) && (
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          backgroundColor: '#ecfdf5',
                          color: '#047857',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          border: '1px solid #a7f3d0'
                        }}>
                          ✨ Google Drive Link Detected & Auto-Converted
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Canonical Website URL (`og:url`)</label>
                      <input
                        type="text"
                        value={seoForm.siteUrl}
                        onChange={(e) => setSeoForm({ ...seoForm, siteUrl: e.target.value })}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Site Brand Name (`og:site_name`)</label>
                      <input
                        type="text"
                        value={seoForm.siteName}
                        onChange={(e) => setSeoForm({ ...seoForm, siteName: e.target.value })}
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={labelStyle}>SEO Search Keywords (Comma separated)</label>
                    <input
                      type="text"
                      value={seoForm.keywords}
                      onChange={(e) => setSeoForm({ ...seoForm, keywords: e.target.value })}
                      style={inputStyle}
                    />
                  </div>

                  <button type="submit" className="btn btn-primary" style={{ justifySelf: 'start', marginTop: '6px' }}>
                    <Save size={16} /> Save Changes
                  </button>
                </form>

                {/* Right: Live Chat Bubble Mockup Preview (LINE / WhatsApp Style) */}
                <div style={{
                  backgroundColor: '#e6f4f1',
                  borderRadius: '12px',
                  padding: '20px',
                  border: '1px solid rgba(15, 61, 62, 0.15)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px'
                }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f3d3e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Share2 size={16} color="#f59e0b" />
                      Live LINE / WhatsApp / Social Share Preview
                    </span>
                    <span style={{ fontSize: '0.72rem', backgroundColor: '#0f3d3e', color: '#fff', padding: '2px 8px', borderRadius: '4px' }}>
                      Auto-Rendering
                    </span>
                  </div>

                  {/* Chat Message Bubble Preview */}
                  <div style={{
                    backgroundColor: '#dcf8c6',
                    borderRadius: '14px',
                    padding: '12px 14px',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
                    maxWidth: '440px',
                    border: '1px solid #c7e8b0'
                  }}>
                    {/* Share Link */}
                    <a
                      href={seoForm.siteUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        color: '#0284c7',
                        textDecoration: 'underline',
                        fontSize: '0.9rem',
                        fontWeight: 600,
                        display: 'block',
                        marginBottom: '8px',
                        wordBreak: 'break-all'
                      }}
                    >
                      {seoForm.siteUrl}
                    </a>

                    {/* Rich Link Card inside Bubble */}
                    <div style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      border: '1px solid #d1d5db',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                    }}>
                      {/* Thumbnail Image */}
                      {seoForm.ogImageUrl && (
                        <div style={{ position: 'relative', width: '100%', height: '180px', backgroundColor: '#092c2c' }}>
                          <Image
                            src={formatGoogleDriveImageUrl(seoForm.ogImageUrl) || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80'}
                            alt="Social Share Thumbnail"
                            fill
                            style={{ objectFit: 'cover' }}
                            unoptimized
                          />
                        </div>
                      )}

                      {/* Content Details */}
                      <div style={{ padding: '12px 14px', borderLeft: '4px solid #10b981' }}>
                        <div style={{
                          fontSize: '0.95rem',
                          fontWeight: 700,
                          color: '#0f172a',
                          marginBottom: '4px',
                          lineHeight: '1.3'
                        }}>
                          {seoForm.pageTitle}
                        </div>

                        <div style={{
                          fontSize: '0.82rem',
                          color: '#475569',
                          lineHeight: '1.4',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}>
                          {seoForm.metaDescription}
                        </div>

                        <div style={{
                          fontSize: '0.72rem',
                          color: '#94a3b8',
                          marginTop: '6px',
                          textTransform: 'lowercase'
                        }}>
                          {seoForm.siteUrl.replace(/^https?:\/\//, '')}
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', fontSize: '0.68rem', color: '#64748b', marginTop: '6px' }}>
                      Just now · Read ✓✓
                    </div>
                  </div>

                  <div style={{
                    fontSize: '0.78rem',
                    color: '#0f3d3e',
                    backgroundColor: '#ffffff',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid rgba(15, 61, 62, 0.15)'
                  }}>
                    💡 <em>Tip: When you save these details, they automatically update your conference website&apos;s <code>&lt;title&gt;</code> and <code>&lt;meta property=&quot;og:...&quot;&gt;</code> tags.</em>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* TAB 2B: QUICK MENU CARDS */}
          {activeTab === 'quickMenus' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <LayoutGrid size={20} color="#0f3d3e" /> Quick Menu Cards
                  </h4>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                    Edit the quick-access cards displayed directly beneath the Hero banner on the main landing page.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button type="button" onClick={handleAddQuickCard} className="btn btn-outline-primary btn-sm">
                    <Plus size={16} /> Add Card
                  </button>
                  <button type="button" onClick={handleSaveQuickCards} className="btn btn-primary btn-sm">
                    <Save size={16} /> Save Quick Menus
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '16px' }}>
                {quickCardsList.map((card, idx) => (
                  <div
                    key={card.id}
                    style={{
                      padding: '18px 20px',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      display: 'grid',
                      gridTemplateColumns: 'auto 1fr auto',
                      gap: '14px',
                      alignItems: 'start'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                      <button
                        type="button"
                        onClick={() => handleMoveQuickCard(idx, -1)}
                        disabled={idx === 0}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '4px',
                          color: idx === 0 ? '#cbd5e1' : '#475569',
                          cursor: idx === 0 ? 'not-allowed' : 'pointer',
                          padding: '3px 5px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: idx === 0 ? 0.35 : 1
                        }}
                        title="Move Card Up"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveQuickCard(idx, 1)}
                        disabled={idx === quickCardsList.length - 1}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '4px',
                          color: idx === quickCardsList.length - 1 ? '#cbd5e1' : '#475569',
                          cursor: idx === quickCardsList.length - 1 ? 'not-allowed' : 'pointer',
                          padding: '3px 5px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: idx === quickCardsList.length - 1 ? 0.35 : 1
                        }}
                        title="Move Card Down"
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>

                    <div style={{ display: 'grid', gap: '12px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 0.7fr 0.7fr', gap: '12px' }}>
                        <div>
                          <label style={labelStyle}>Card Title *</label>
                          <input
                            type="text"
                            value={card.title}
                            onChange={(e) => {
                              const updated = [...quickCardsList];
                              updated[idx] = { ...updated[idx], title: e.target.value };
                              setQuickCardsList(updated);
                            }}
                            style={inputStyle}
                          />
                        </div>

                        <div>
                          <label style={labelStyle}>Icon</label>
                          <select
                            value={card.icon}
                            onChange={(e) => {
                              const updated = [...quickCardsList];
                              updated[idx] = { ...updated[idx], icon: e.target.value as QuickInfoIconKey };
                              setQuickCardsList(updated);
                            }}
                            style={inputStyle}
                          >
                            <option value="calendar">Calendar</option>
                            <option value="map-pin">Map Pin (Venue)</option>
                            <option value="users">Users (Committee)</option>
                            <option value="help-circle">Help / Inquiries</option>
                            <option value="bell">Bell (News)</option>
                            <option value="award">Award / Sponsors</option>
                            <option value="file-text">Document / Paper</option>
                            <option value="globe">Globe / Online</option>
                          </select>
                        </div>

                        <div>
                          <label style={labelStyle}>Icon Color</label>
                          <input
                            type="color"
                            value={card.iconColor}
                            onChange={(e) => {
                              const updated = [...quickCardsList];
                              updated[idx] = { ...updated[idx], iconColor: e.target.value };
                              setQuickCardsList(updated);
                            }}
                            style={{ ...inputStyle, padding: '3px', height: '38px', cursor: 'pointer' }}
                          />
                        </div>

                        <div>
                          <label style={labelStyle}>Icon Bg</label>
                          <input
                            type="color"
                            value={card.bgColor}
                            onChange={(e) => {
                              const updated = [...quickCardsList];
                              updated[idx] = { ...updated[idx], bgColor: e.target.value };
                              setQuickCardsList(updated);
                            }}
                            style={{ ...inputStyle, padding: '3px', height: '38px', cursor: 'pointer' }}
                          />
                        </div>
                      </div>

                      <div>
                        <label style={labelStyle}>Subtitle / Description (supports multiple lines)</label>
                        <textarea
                          rows={2}
                          value={card.subtitle}
                          onChange={(e) => {
                            const updated = [...quickCardsList];
                            updated[idx] = { ...updated[idx], subtitle: e.target.value };
                            setQuickCardsList(updated);
                          }}
                          style={{ ...inputStyle, fontFamily: 'inherit', resize: 'vertical' }}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <label style={labelStyle}>Link Target (Section #id or URL)</label>
                          <input
                            type="text"
                            value={card.link}
                            placeholder="e.g. #dates, #venue, #committee, #contact"
                            onChange={(e) => {
                              const updated = [...quickCardsList];
                              updated[idx] = { ...updated[idx], link: e.target.value };
                              setQuickCardsList(updated);
                            }}
                            style={inputStyle}
                          />
                        </div>
                        <div>
                          <label style={labelStyle}>Link Label</label>
                          <input
                            type="text"
                            value={card.linkLabel}
                            placeholder="e.g. More details"
                            onChange={(e) => {
                              const updated = [...quickCardsList];
                              updated[idx] = { ...updated[idx], linkLabel: e.target.value };
                              setQuickCardsList(updated);
                            }}
                            style={inputStyle}
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteQuickCard(card.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#ef4444',
                        cursor: 'pointer',
                        padding: '6px',
                        marginTop: '4px'
                      }}
                      title="Delete Card"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: IMPORTANT DATES */}
          {activeTab === 'dates' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
                  Manage deadline milestones. Check &ldquo;Is Extended&rdquo; to display strike-through and extended badges.
                </p>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={handleAddDate} className="btn btn-outline-primary btn-sm">
                    <Plus size={16} /> Add Milestone
                  </button>
                  <button onClick={handleSaveDates} className="btn btn-primary btn-sm">
                    <Save size={16} /> Save All Dates
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '16px' }}>
                {datesList.map((item, idx) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '16px 20px',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      display: 'grid',
                      gridTemplateColumns: 'auto 2fr 1.5fr 1.5fr auto auto auto',
                      gap: '12px',
                      alignItems: 'center'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '14px' }}>
                      <button
                        type="button"
                        onClick={() => handleMoveDate(idx, -1)}
                        disabled={idx === 0}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '4px',
                          color: idx === 0 ? '#cbd5e1' : '#475569',
                          cursor: idx === 0 ? 'not-allowed' : 'pointer',
                          padding: '2px 4px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: idx === 0 ? 0.35 : 1
                        }}
                        title="Move Milestone Up"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveDate(idx, 1)}
                        disabled={idx === datesList.length - 1}
                        style={{
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '4px',
                          color: idx === datesList.length - 1 ? '#cbd5e1' : '#475569',
                          cursor: idx === datesList.length - 1 ? 'not-allowed' : 'pointer',
                          padding: '2px 4px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: idx === datesList.length - 1 ? 0.35 : 1
                        }}
                        title="Move Milestone Down"
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Milestone Title</label>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          const updated = [...datesList];
                          updated[idx].title = e.target.value;
                          setDatesList(updated);
                        }}
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Original Date</label>
                      <input
                        type="text"
                        value={item.originalDate}
                        onChange={(e) => {
                          const updated = [...datesList];
                          updated[idx].originalDate = e.target.value;
                          setDatesList(updated);
                        }}
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Extended Date (Optional)</label>
                      <input
                        type="text"
                        value={item.extendedDate || ''}
                        placeholder="e.g. 20 December 2024"
                        onChange={(e) => {
                          const updated = [...datesList];
                          updated[idx].extendedDate = e.target.value;
                          setDatesList(updated);
                        }}
                        style={inputStyle}
                      />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Extended?</label>
                      <input
                        type="checkbox"
                        checked={item.isExtended || false}
                        onChange={(e) => {
                          const updated = [...datesList];
                          updated[idx].isExtended = e.target.checked;
                          setDatesList(updated);
                        }}
                        style={{ marginTop: '6px', cursor: 'pointer' }}
                      />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Closed?</label>
                      <input
                        type="checkbox"
                        checked={item.isPassed || false}
                        onChange={(e) => {
                          const updated = [...datesList];
                          updated[idx].isPassed = e.target.checked;
                          setDatesList(updated);
                        }}
                        style={{ marginTop: '6px', cursor: 'pointer' }}
                      />
                    </div>

                    <button
                      onClick={() => handleDeleteDate(item.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#ef4444',
                        cursor: 'pointer',
                        padding: '6px',
                        marginTop: '14px'
                      }}
                      title="Delete Date"
                    >
                      <Trash2 size={18} />
                    </button>

                    <div style={{ gridColumn: '2 / -1' }}>
                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>Note / Subtitle (Optional)</label>
                      <input
                        type="text"
                        value={item.note === 'Enter submission requirements or notes' ? '' : (item.note || '')}
                        placeholder="Enter submission requirements or notes (leave blank to hide)"
                        onChange={(e) => {
                          const updated = [...datesList];
                          updated[idx].note = e.target.value;
                          setDatesList(updated);
                        }}
                        style={inputStyle}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3B: DEADLINE CONTROLS (DATE, TIME & HARD-BLOCK) */}
          {activeTab === 'deadlines' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Clock size={20} color="#0f3d3e" /> Deadline Date, Time &amp; Hard-Block Controls
                  </h4>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                    Set exact cutoff dates and times for each conference phase. Toggle <strong>Activate Hard-Block</strong> to lock user actions automatically once a deadline passes.
                  </p>
                </div>
                <button type="button" onClick={handleSaveDeadlineControls} className="btn btn-primary btn-sm">
                  <Save size={16} /> Save Deadline Controls
                </button>
              </div>

              <div style={{ display: 'grid', gap: '18px' }}>
                {(
                  [
                    {
                      key: 'submission' as const,
                      title: 'Manuscript Submission Deadline',
                      scope: 'Enforced in Submit Manuscript modal & My Submissions new-paper button.'
                    },
                    {
                      key: 'review' as const,
                      title: 'Peer Review Evaluation Deadline',
                      scope: 'Enforced in Technical Reviewer Portal when submitting or editing scores.'
                    },
                    {
                      key: 'cameraReady' as const,
                      title: 'Camera-Ready Paper Deadline',
                      scope: 'Enforced in Author Submissions portal for uploading camera-ready PDFs.'
                    }
                  ]
                ).map(({ key, title, scope }) => {
                  const rule = deadlineControlsForm[key];
                  const status = getDeadlineStatus(rule);

                  const badgeStyle = !rule.enabled || !status.isConfigured
                    ? { bg: '#f1f5f9', color: '#64748b', text: rule.enabled ? 'Date Not Set' : 'Disabled' }
                    : status.isBlocked
                      ? { bg: '#fee2e2', color: '#b91c1c', text: 'HARD-BLOCKED (Closed)' }
                      : status.isPassed
                        ? { bg: '#fef3c7', color: '#b45309', text: 'Passed (Block Inactive)' }
                        : { bg: '#dcfce7', color: '#15803d', text: 'Active · Open' };

                  return (
                    <div
                      key={key}
                      style={{
                        padding: '20px',
                        borderRadius: '12px',
                        border: status.isBlocked ? '1px solid #fca5a5' : '1px solid #e2e8f0',
                        backgroundColor: '#f8fafc',
                        display: 'grid',
                        gap: '14px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div>
                          <div style={{ fontSize: '1.02rem', fontWeight: 700, color: '#0f3d3e' }}>{title}</div>
                          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>{scope}</div>
                        </div>
                        <span style={{
                          padding: '4px 12px',
                          borderRadius: '9999px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          backgroundColor: badgeStyle.bg,
                          color: badgeStyle.color
                        }}>
                          {badgeStyle.text}
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', padding: '10px 14px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', fontWeight: 600, color: '#1e293b', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={(e) => updateDeadlineField(key, { enabled: e.target.checked })}
                            style={{ cursor: 'pointer' }}
                          />
                          <span>Enable Deadline</span>
                        </label>

                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', fontWeight: 700, color: rule.enforceBlock ? '#b91c1c' : '#475569', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={rule.enforceBlock}
                            disabled={!rule.enabled}
                            onChange={(e) => updateDeadlineField(key, { enforceBlock: e.target.checked })}
                            style={{ cursor: rule.enabled ? 'pointer' : 'not-allowed' }}
                          />
                          <span>Activate Hard-Block After Deadline</span>
                        </label>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', opacity: rule.enabled ? 1 : 0.6 }}>
                        <div>
                          <label style={labelStyle}>Cutoff Date</label>
                          <input
                            type="date"
                            value={rule.date}
                            disabled={!rule.enabled}
                            onChange={(e) => updateDeadlineField(key, { date: e.target.value })}
                            style={inputStyle}
                          />
                        </div>

                        <div>
                          <label style={labelStyle}>Cutoff Time (24h)</label>
                          <input
                            type="time"
                            value={rule.time || '23:59'}
                            disabled={!rule.enabled}
                            onChange={(e) => updateDeadlineField(key, { time: e.target.value })}
                            style={inputStyle}
                          />
                        </div>

                        <div>
                          <label style={labelStyle}>Timezone</label>
                          <select
                            value={rule.timezoneOffset || '+07:00'}
                            disabled={!rule.enabled}
                            onChange={(e) => updateDeadlineField(key, { timezoneOffset: e.target.value })}
                            style={inputStyle}
                          >
                            <option value="+07:00">GMT+7 (Bangkok / Hanoi)</option>
                            <option value="+08:00">GMT+8 (Singapore / Beijing)</option>
                            <option value="+09:00">GMT+9 (Tokyo / Seoul)</option>
                            <option value="+00:00">UTC / GMT+0</option>
                            <option value="-05:00">GMT-5 (US Eastern)</option>
                            <option value="-08:00">GMT-8 (US Pacific)</option>
                          </select>
                        </div>
                      </div>

                      <div style={{ opacity: rule.enabled ? 1 : 0.6 }}>
                        <label style={labelStyle}>Message Shown When Hard-Blocked</label>
                        <input
                          type="text"
                          value={rule.closedMessage || ''}
                          disabled={!rule.enabled}
                          onChange={(e) => updateDeadlineField(key, { closedMessage: e.target.value })}
                          placeholder="Message displayed to users if deadline has passed and hard-block is active"
                          style={inputStyle}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: NEWS & ANNOUNCEMENTS */}
          {activeTab === 'news' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
                  Publish conference announcements, payment notices, and program updates shown on the landing page.
                </p>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={handleAddNews} className="btn btn-outline-primary btn-sm">
                    <Plus size={16} /> New Announcement
                  </button>
                  <button onClick={handleSaveNews} className="btn btn-primary btn-sm">
                    <Save size={16} /> Save News
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '20px' }}>
                {newsList.map((item, idx) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '20px',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      display: 'grid',
                      gap: '12px'
                    }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: '12px', alignItems: 'center' }}>
                      <div>
                        <label style={labelStyle}>Announcement Title</label>
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) => {
                            const updated = [...newsList];
                            updated[idx].title = e.target.value;
                            setNewsList(updated);
                          }}
                          style={inputStyle}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Publication Date</label>
                        <input
                          type="text"
                          value={item.date}
                          onChange={(e) => {
                            const updated = [...newsList];
                            updated[idx].date = e.target.value;
                            setNewsList(updated);
                          }}
                          style={inputStyle}
                        />
                      </div>

                      <div>
                        <label style={labelStyle}>Category</label>
                        <select
                          value={item.category}
                          onChange={(e) => {
                            const updated = [...newsList];
                            updated[idx].category = e.target.value as NewsItem['category'];
                            setNewsList(updated);
                          }}
                          style={inputStyle}
                        >
                          <option value="General">General</option>
                          <option value="Program">Program</option>
                          <option value="Payment">Payment</option>
                          <option value="Keynote">Keynote</option>
                          <option value="Submission">Submission</option>
                        </select>
                      </div>

                      <button
                        onClick={() => handleDeleteNews(item.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#ef4444',
                          cursor: 'pointer',
                          padding: '6px',
                          marginTop: '14px'
                        }}
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>

                    <div>
                      <label style={labelStyle}>Summary Description (Card Preview)</label>
                      <textarea
                        rows={2}
                        value={item.summary}
                        onChange={(e) => {
                          const updated = [...newsList];
                          updated[idx].summary = e.target.value;
                          setNewsList(updated);
                        }}
                        style={{ ...inputStyle, fontFamily: 'inherit' }}
                      />
                    </div>

                    <div>
                      <label style={labelStyle}>Full Content & Instructions (Modal Details)</label>
                      <textarea
                        rows={3}
                        value={item.fullContent || ''}
                        onChange={(e) => {
                          const updated = [...newsList];
                          updated[idx].fullContent = e.target.value;
                          setNewsList(updated);
                        }}
                        style={{ ...inputStyle, fontFamily: 'inherit' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: KEYNOTES */}
          {activeTab === 'keynotes' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
                    Manage keynote speakers, affiliations, research topics, and presentation order.
                  </p>
                  <p style={{ margin: '4px 0 0 0', color: '#0f3d3e', fontSize: '0.8rem', fontWeight: 600 }}>
                    💡 Tip: Reorder speakers using the <strong>Up / Down</strong> buttons, position dropdown, or drag cards via the handle. Remember to click <strong>Save Keynotes</strong>.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <span style={{
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: '6px',
                    backgroundColor: '#e2e8f0',
                    color: '#334155'
                  }}>
                    {keynotesList.length} {keynotesList.length === 1 ? 'Speaker' : 'Speakers'}
                  </span>
                  <button onClick={handleAddKeynote} className="btn btn-outline-primary btn-sm">
                    <Plus size={16} /> Add Speaker
                  </button>
                  <button onClick={handleSaveKeynotes} className="btn btn-primary btn-sm">
                    <Save size={16} /> Save Keynotes
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '20px' }}>
                {keynotesList.length === 0 ? (
                  <div style={{
                    padding: '40px 20px',
                    textAlign: 'center',
                    backgroundColor: '#f8fafc',
                    borderRadius: '12px',
                    border: '2px dashed #cbd5e1'
                  }}>
                    <Users size={36} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
                    <h4 style={{ margin: '0 0 6px 0', color: '#334155', fontSize: '1.05rem' }}>No Keynote Speakers Configured</h4>
                    <p style={{ margin: '0 0 16px 0', color: '#64748b', fontSize: '0.88rem' }}>
                      Click &ldquo;Add Speaker&rdquo; above to add your first keynote or invited speaker.
                    </p>
                    <button onClick={handleAddKeynote} className="btn btn-primary btn-sm">
                      <Plus size={16} /> Add First Speaker
                    </button>
                  </div>
                ) : (
                  keynotesList.map((speaker, idx) => {
                    const isDragging = draggedKeynoteIdx === idx;
                    const isDragOver = dragOverKeynoteIdx === idx && draggedKeynoteIdx !== idx;

                    return (
                      <div
                        key={speaker.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', idx.toString());
                          e.dataTransfer.effectAllowed = 'move';
                          setDraggedKeynoteIdx(idx);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverKeynoteIdx !== idx) {
                            setDragOverKeynoteIdx(idx);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverKeynoteIdx === idx) {
                            setDragOverKeynoteIdx(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const fromIdxStr = e.dataTransfer.getData('text/plain');
                          const fromIdx = parseInt(fromIdxStr, 10);
                          if (!isNaN(fromIdx) && fromIdx !== idx) {
                            handleReorderKeynote(fromIdx, idx);
                          }
                          setDraggedKeynoteIdx(null);
                          setDragOverKeynoteIdx(null);
                        }}
                        onDragEnd={() => {
                          setDraggedKeynoteIdx(null);
                          setDragOverKeynoteIdx(null);
                        }}
                        style={{
                          padding: '20px 22px',
                          borderRadius: '14px',
                          border: isDragOver
                            ? '2px dashed #0f3d3e'
                            : isDragging
                            ? '1px dashed #94a3b8'
                            : '1px solid #cbd5e1',
                          backgroundColor: isDragOver ? '#f0fdfa' : '#ffffff',
                          opacity: isDragging ? 0.5 : 1,
                          display: 'grid',
                          gap: '14px',
                          boxShadow: isDragOver
                            ? '0 6px 16px rgba(15, 61, 62, 0.15)'
                            : '0 2px 8px rgba(0,0,0,0.04)',
                          transition: 'border 0.2s, background-color 0.2s, box-shadow 0.2s'
                        }}
                      >
                        {/* Card Header Bar with Reordering & Actions */}
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          paddingBottom: '12px',
                          borderBottom: '1px solid #f1f5f9',
                          flexWrap: 'wrap',
                          gap: '10px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {/* Drag handle */}
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                cursor: 'grab',
                                color: '#94a3b8',
                                padding: '2px'
                              }}
                              title="Drag to reorder speaker"
                            >
                              <GripVertical size={18} />
                            </div>

                            {/* Order Badge */}
                            <span style={{
                              backgroundColor: '#0f3d3e',
                              color: '#ffffff',
                              minWidth: '26px',
                              height: '26px',
                              padding: '0 6px',
                              borderRadius: '6px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.78rem',
                              fontWeight: 700
                            }}>
                              #{idx + 1}
                            </span>

                            <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.98rem' }}>
                              {speaker.name || `Keynote Speaker #${idx + 1}`}
                            </span>

                            {speaker.country && (
                              <span style={{
                                backgroundColor: '#f1f5f9',
                                color: '#475569',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontSize: '0.74rem',
                                fontWeight: 600
                              }}>
                                {speaker.country}
                              </span>
                            )}
                          </div>

                          {/* Reorder and Delete Controls */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            {/* Quick Position Selector */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Pos:</span>
                              <select
                                value={idx}
                                onChange={(e) => {
                                  const targetPos = parseInt(e.target.value, 10);
                                  handleReorderKeynote(idx, targetPos);
                                }}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.78rem',
                                  borderRadius: '6px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#f8fafc',
                                  color: '#1e293b',
                                  cursor: 'pointer',
                                  fontWeight: 700
                                }}
                                title="Jump to position"
                              >
                                {keynotesList.map((_, pIdx) => (
                                  <option key={pIdx} value={pIdx}>
                                    #{pIdx + 1}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* Move Up */}
                            <button
                              type="button"
                              onClick={() => handleMoveKeynote(idx, -1)}
                              disabled={idx === 0}
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '5px 10px',
                                cursor: idx === 0 ? 'not-allowed' : 'pointer',
                                opacity: idx === 0 ? 0.35 : 1,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                color: '#334155'
                              }}
                              title="Move Speaker Up"
                            >
                              <ChevronUp size={14} />
                              <span>Up</span>
                            </button>

                            {/* Move Down */}
                            <button
                              type="button"
                              onClick={() => handleMoveKeynote(idx, 1)}
                              disabled={idx === keynotesList.length - 1}
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '5px 10px',
                                cursor: idx === keynotesList.length - 1 ? 'not-allowed' : 'pointer',
                                opacity: idx === keynotesList.length - 1 ? 0.35 : 1,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                color: '#334155'
                              }}
                              title="Move Speaker Down"
                            >
                              <ChevronDown size={14} />
                              <span>Down</span>
                            </button>

                            {/* Delete Speaker */}
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Are you sure you want to remove keynote speaker "${speaker.name}"?`)) {
                                  handleDeleteKeynote(speaker.id);
                                }
                              }}
                              style={{
                                background: '#fef2f2',
                                border: '1px solid #fecaca',
                                borderRadius: '6px',
                                color: '#ef4444',
                                padding: '5px 10px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '0.78rem',
                                fontWeight: 600
                              }}
                              title="Delete Speaker"
                            >
                              <Trash2 size={14} />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>

                        {/* Top Row: Name, Title/Role, Affiliation, Country */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', alignItems: 'flex-start' }}>
                          <div>
                            <label style={labelStyle}>Speaker Full Name & Title *</label>
                            <input
                              type="text"
                              required
                              value={speaker.name}
                              onChange={(e) => {
                                const val = e.target.value;
                                setKeynotesList(prev => prev.map((k, i) => i === idx ? { ...k, name: val } : k));
                              }}
                              style={inputStyle}
                              placeholder="e.g. Prof. Dr. Jane Doe"
                            />
                          </div>

                          <div>
                            <label style={labelStyle}>Role / Position</label>
                            <input
                              type="text"
                              value={speaker.title || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setKeynotesList(prev => prev.map((k, i) => i === idx ? { ...k, title: val } : k));
                              }}
                              style={inputStyle}
                              placeholder="e.g. Professor & Chair"
                            />
                          </div>

                          <div>
                            <label style={labelStyle}>Affiliation / University *</label>
                            <input
                              type="text"
                              required
                              value={speaker.affiliation}
                              onChange={(e) => {
                                const val = e.target.value;
                                setKeynotesList(prev => prev.map((k, i) => i === idx ? { ...k, affiliation: val } : k));
                              }}
                              style={inputStyle}
                              placeholder="e.g. Technical University of Munich"
                            />
                          </div>

                          <div>
                            <label style={labelStyle}>Country *</label>
                            <input
                              type="text"
                              required
                              value={speaker.country}
                              onChange={(e) => {
                                const val = e.target.value;
                                setKeynotesList(prev => prev.map((k, i) => i === idx ? { ...k, country: val } : k));
                              }}
                              style={inputStyle}
                              placeholder="e.g. Germany"
                            />
                          </div>
                        </div>

                        {/* Presentation Topic */}
                        <div>
                          <label style={labelStyle}>Presentation Topic / Keynote Title *</label>
                          <input
                            type="text"
                            required
                            value={speaker.topic}
                            onChange={(e) => {
                              const val = e.target.value;
                              setKeynotesList(prev => prev.map((k, i) => i === idx ? { ...k, topic: val } : k));
                            }}
                            style={inputStyle}
                            placeholder="e.g. AI-Driven Sustainable Smart Grids and Green Power Systems"
                          />
                        </div>

                        {/* Abstract & Bio */}
                        <div>
                          <label style={labelStyle}>Speech Abstract / Speaker Bio (Optional)</label>
                          <textarea
                            rows={2}
                            value={speaker.abstract || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setKeynotesList(prev => prev.map((k, i) => i === idx ? { ...k, abstract: val } : k));
                            }}
                            style={{ ...inputStyle, fontFamily: 'inherit' }}
                            placeholder="Brief summary of the keynote speech or speaker's biographical background..."
                          />
                        </div>

                        {/* Speaker Profile Picture URL & Google Drive Image Box */}
                        <div style={{
                          padding: '14px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '10px',
                          display: 'grid',
                          gap: '10px'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            <label style={{ ...labelStyle, marginBottom: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <ImageIcon size={15} color="#0f3d3e" />
                              <span>Speaker Profile Picture URL (Google Drive Supported)</span>
                            </label>
                            {isGoogleDriveUrl(speaker.imageUrl) && (
                              <span style={{
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                backgroundColor: '#ecfdf5',
                                color: '#047857',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                border: '1px solid #a7f3d0'
                              }}>
                                ✨ Google Drive Link Detected & Auto-Converted
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <div style={{ flex: 1, minWidth: '260px' }}>
                              <input
                                type="text"
                                value={speaker.imageUrl || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setKeynotesList(prev => prev.map((k, i) => i === idx ? { ...k, imageUrl: val } : k));
                                }}
                                style={inputStyle}
                                placeholder="Paste direct photo URL or Google Drive sharing link (e.g. https://drive.google.com/file/d/.../view)"
                              />
                              <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                                💡 Paste any Google Drive link directly (ensure sharing is set to <em>&quot;Anyone with the link can view&quot;</em>).
                              </span>
                            </div>

                            {/* Live Photo Thumbnail Preview */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '6px 10px',
                              backgroundColor: '#ffffff',
                              borderRadius: '8px',
                              border: '1px solid #cbd5e1'
                            }}>
                              <div style={{
                                position: 'relative',
                                width: '46px',
                                height: '46px',
                                borderRadius: '50%',
                                overflow: 'hidden',
                                backgroundColor: '#092c2c',
                                border: '2px solid #f59e0b',
                                flexShrink: 0
                              }}>
                                <Image
                                  src={formatGoogleDriveImageUrl(speaker.imageUrl) || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'}
                                  alt={speaker.name || 'Keynote Speaker'}
                                  fill
                                  style={{ objectFit: 'cover' }}
                                  unoptimized
                                />
                              </div>
                              <div style={{ fontSize: '0.75rem' }}>
                                <div style={{ fontWeight: 700, color: '#0f3d3e' }}>Live Photo Preview</div>
                                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>
                                  {speaker.imageUrl ? 'Active Stream' : 'Default Avatar'}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB: TRACKS & GUIDELINES CMS */}
          {activeTab === 'tracks' && (
            <div style={{ display: 'grid', gap: '32px', maxWidth: '1100px' }}>
              
              {/* Header with Save Button */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBottom: '16px',
                borderBottom: '1px solid #e2e8f0'
              }}>
                <div>
                  <h3 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.3rem', fontWeight: 800 }}>
                    Tracks, Topics & Submission Guidelines
                  </h3>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                    Configure conference scientific tracks, research topics, Author submission rules, and Reviewer evaluation guidelines displayed publicly on the landing page.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={handleAddTrack} className="btn btn-outline-primary btn-sm">
                    <Plus size={16} /> Add Track
                  </button>
                  <button onClick={handleSaveTracksAndGuidelines} className="btn btn-primary btn-sm">
                    <Save size={16} /> Save Tracks & Guidelines
                  </button>
                </div>
              </div>

              {/* SECTION 1: RESEARCH TRACKS & TOPICS */}
              <div style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '24px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ padding: '6px', backgroundColor: '#e0f2fe', color: '#0284c7', borderRadius: '8px', display: 'flex' }}>
                      <Layers size={18} />
                    </div>
                    <h4 style={{ margin: 0, color: '#0f172a', fontSize: '1.1rem', fontWeight: 700 }}>
                      1. Conference Research Tracks ({tracksList.length})
                    </h4>
                  </div>
                  <button onClick={handleAddTrack} className="btn btn-outline-primary btn-sm" style={{ fontSize: '0.8rem' }}>
                    <Plus size={14} /> Add Track Card
                  </button>
                </div>

                <p style={{ fontSize: '0.84rem', color: '#64748b', marginBottom: '20px', lineHeight: '1.5' }}>
                  Each track card will display its title and list of scientific topics on the landing page Call for Papers section. Type one topic per line in the box below.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
                  {tracksList.map((track, idx) => (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: '#f8fafc',
                        border: '1px solid #cbd5e1',
                        borderRadius: '10px',
                        padding: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{
                          backgroundColor: '#0f3d3e',
                          color: '#ffffff',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontSize: '0.74rem',
                          fontWeight: 700
                        }}>
                          Track #{idx + 1}
                        </span>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {/* Move Track Up */}
                          <button
                            type="button"
                            onClick={() => handleMoveTrack(idx, -1)}
                            disabled={idx === 0}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: '6px',
                              padding: '3px 8px',
                              cursor: idx === 0 ? 'not-allowed' : 'pointer',
                              opacity: idx === 0 ? 0.35 : 1,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              color: '#334155'
                            }}
                            title="Move Track Up"
                          >
                            <ChevronUp size={13} />
                            <span>Up</span>
                          </button>

                          {/* Move Track Down */}
                          <button
                            type="button"
                            onClick={() => handleMoveTrack(idx, 1)}
                            disabled={idx === tracksList.length - 1}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: '6px',
                              padding: '3px 8px',
                              cursor: idx === tracksList.length - 1 ? 'not-allowed' : 'pointer',
                              opacity: idx === tracksList.length - 1 ? 0.35 : 1,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              color: '#334155'
                            }}
                            title="Move Track Down"
                          >
                            <ChevronDown size={13} />
                            <span>Down</span>
                          </button>

                          {/* Delete Track */}
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Are you sure you want to delete Track #${idx + 1}: "${track.category}"?`)) {
                                handleDeleteTrack(idx);
                              }
                            }}
                            style={{
                              background: '#fef2f2',
                              border: '1px solid #fecaca',
                              borderRadius: '6px',
                              color: '#ef4444',
                              cursor: 'pointer',
                              padding: '3px 8px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.74rem',
                              fontWeight: 600
                            }}
                            title="Delete Track"
                          >
                            <Trash2 size={13} />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label style={labelStyle}>Track Category Title</label>
                        <input
                          type="text"
                          value={track.category}
                          onChange={(e) => {
                            const updated = [...tracksList];
                            updated[idx] = { ...updated[idx], category: e.target.value };
                            setTracksList(updated);
                          }}
                          placeholder="e.g. Electrical & Electronic Engineering"
                          style={{ ...inputStyle, fontWeight: 600 }}
                        />
                      </div>

                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <label style={labelStyle}>Research Topics (One per line)</label>
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            {(track.topics || []).length} topics
                          </span>
                        </div>
                        <textarea
                          rows={6}
                          value={(track.topics || []).join('\n')}
                          onChange={(e) => {
                            const lines = e.target.value.split('\n');
                            const updated = [...tracksList];
                            updated[idx] = { ...updated[idx], topics: lines };
                            setTracksList(updated);
                          }}
                          placeholder="Smart Grid & Power Electronics&#10;Renewable Energy Systems&#10;Embedded Systems & IoT"
                          style={{
                            ...inputStyle,
                            fontFamily: 'inherit',
                            resize: 'vertical',
                            lineHeight: '1.5'
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* SECTION 2: AUTHOR GUIDELINES */}
              <div style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '24px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ padding: '6px', backgroundColor: '#ecfdf5', color: '#059669', borderRadius: '8px', display: 'flex' }}>
                      <FileText size={18} />
                    </div>
                    <h4 style={{ margin: 0, color: '#0f172a', fontSize: '1.1rem', fontWeight: 700 }}>
                      2. Author Submission Guidelines ({authorGuidelinesList.length} rules)
                    </h4>
                  </div>
                  <button onClick={handleAddAuthorGuideline} className="btn btn-outline-primary btn-sm" style={{ fontSize: '0.8rem' }}>
                    <Plus size={14} /> Add Guideline Point
                  </button>
                </div>

                <p style={{ fontSize: '0.84rem', color: '#64748b', marginBottom: '16px' }}>
                  These bullet points appear inside the <strong>Author Submission Guidelines</strong> card on the landing page Call for Papers section.
                </p>

                <div style={{ display: 'grid', gap: '16px' }}>
                  {authorGuidelinesList.map((guideline, idx) => (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: '#f8fafc',
                        padding: '16px 18px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        display: 'grid',
                        gap: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <span style={{
                          backgroundColor: '#059669',
                          color: '#ffffff',
                          width: '26px',
                          height: '26px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          flexShrink: 0,
                          marginTop: '4px'
                        }}>
                          {idx + 1}
                        </span>
                        <textarea
                          rows={2}
                          value={guideline.text}
                          onChange={(e) => {
                            const updated = [...authorGuidelinesList];
                            updated[idx] = { ...updated[idx], text: e.target.value };
                            setAuthorGuidelinesList(updated);
                          }}
                          placeholder="Enter author guideline or manuscript formatting instruction..."
                          style={{
                            ...inputStyle,
                            flex: 1,
                            fontFamily: 'inherit',
                            resize: 'vertical',
                            lineHeight: '1.5'
                          }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '2px' }}>
                          <button
                            type="button"
                            onClick={() => handleMoveAuthorGuideline(idx, -1)}
                            disabled={idx === 0}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: '4px',
                              color: idx === 0 ? '#cbd5e1' : '#475569',
                              cursor: idx === 0 ? 'not-allowed' : 'pointer',
                              padding: '2px 4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              opacity: idx === 0 ? 0.35 : 1
                            }}
                            title="Move Guideline Up"
                          >
                            <ChevronUp size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveAuthorGuideline(idx, 1)}
                            disabled={idx === authorGuidelinesList.length - 1}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: '4px',
                              color: idx === authorGuidelinesList.length - 1 ? '#cbd5e1' : '#475569',
                              cursor: idx === authorGuidelinesList.length - 1 ? 'not-allowed' : 'pointer',
                              padding: '2px 4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              opacity: idx === authorGuidelinesList.length - 1 ? 0.35 : 1
                            }}
                            title="Move Guideline Down"
                          >
                            <ChevronDown size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAuthorGuideline(idx)}
                            style={{
                              background: '#fef2f2',
                              border: '1px solid #fecaca',
                              borderRadius: '4px',
                              color: '#ef4444',
                              cursor: 'pointer',
                              padding: '2px 4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                            title="Delete Guideline"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Attached URL Link & Button Label */}
                      <div style={{
                        padding: '10px 14px',
                        backgroundColor: '#ffffff',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        display: 'grid',
                        gridTemplateColumns: '1.4fr 1fr',
                        gap: '12px',
                        alignItems: 'center',
                        marginLeft: '38px'
                      }}>
                        <div>
                          <label style={{ ...labelStyle, fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: '4px', color: '#0f3d3e' }}>
                            <LinkIcon size={12} />
                            <span>Attached URL Link (Optional)</span>
                          </label>
                          <input
                            type="url"
                            value={guideline.linkUrl || ''}
                            onChange={(e) => {
                              const updated = [...authorGuidelinesList];
                              updated[idx] = { ...updated[idx], linkUrl: e.target.value };
                              setAuthorGuidelinesList(updated);
                            }}
                            placeholder="https://... (e.g. IEEE Template, Drive link)"
                            style={{ ...inputStyle, padding: '6px 10px', fontSize: '0.84rem' }}
                          />
                        </div>

                        <div>
                          <label style={{ ...labelStyle, fontSize: '0.76rem', color: '#64748b' }}>
                            Link Button Label
                          </label>
                          <input
                            type="text"
                            value={guideline.linkLabel || ''}
                            onChange={(e) => {
                              const updated = [...authorGuidelinesList];
                              updated[idx] = { ...updated[idx], linkLabel: e.target.value };
                              setAuthorGuidelinesList(updated);
                            }}
                            placeholder="e.g. Download IEEE Template"
                            style={{ ...inputStyle, padding: '6px 10px', fontSize: '0.84rem' }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* SECTION 3: REVIEWER GUIDELINES */}
              <div style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '24px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ padding: '6px', backgroundColor: '#fef3c7', color: '#d97706', borderRadius: '8px', display: 'flex' }}>
                      <FileCheck size={18} />
                    </div>
                    <h4 style={{ margin: 0, color: '#0f172a', fontSize: '1.1rem', fontWeight: 700 }}>
                      3. Reviewer Evaluation Guidelines & Policies ({reviewerGuidelinesList.length} rules)
                    </h4>
                  </div>
                  <button onClick={handleAddReviewerGuideline} className="btn btn-outline-primary btn-sm" style={{ fontSize: '0.8rem' }}>
                    <Plus size={14} /> Add Reviewer Policy
                  </button>
                </div>

                <p style={{ fontSize: '0.84rem', color: '#64748b', marginBottom: '16px' }}>
                  These bullet points appear inside the <strong>Reviewer Guidelines & Policies</strong> card on the landing page Call for Papers section.
                </p>

                <div style={{ display: 'grid', gap: '16px' }}>
                  {reviewerGuidelinesList.map((guideline, idx) => (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: '#f8fafc',
                        padding: '16px 18px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        display: 'grid',
                        gap: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                        <span style={{
                          backgroundColor: '#d97706',
                          color: '#ffffff',
                          width: '26px',
                          height: '26px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          flexShrink: 0,
                          marginTop: '4px'
                        }}>
                          {idx + 1}
                        </span>
                        <textarea
                          rows={2}
                          value={guideline.text}
                          onChange={(e) => {
                            const updated = [...reviewerGuidelinesList];
                            updated[idx] = { ...updated[idx], text: e.target.value };
                            setReviewerGuidelinesList(updated);
                          }}
                          placeholder="Enter reviewer scoring policy or evaluation protocol..."
                          style={{
                            ...inputStyle,
                            flex: 1,
                            fontFamily: 'inherit',
                            resize: 'vertical',
                            lineHeight: '1.5'
                          }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '2px' }}>
                          <button
                            type="button"
                            onClick={() => handleMoveReviewerGuideline(idx, -1)}
                            disabled={idx === 0}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: '4px',
                              color: idx === 0 ? '#cbd5e1' : '#475569',
                              cursor: idx === 0 ? 'not-allowed' : 'pointer',
                              padding: '2px 4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              opacity: idx === 0 ? 0.35 : 1
                            }}
                            title="Move Guideline Up"
                          >
                            <ChevronUp size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveReviewerGuideline(idx, 1)}
                            disabled={idx === reviewerGuidelinesList.length - 1}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: '4px',
                              color: idx === reviewerGuidelinesList.length - 1 ? '#cbd5e1' : '#475569',
                              cursor: idx === reviewerGuidelinesList.length - 1 ? 'not-allowed' : 'pointer',
                              padding: '2px 4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              opacity: idx === reviewerGuidelinesList.length - 1 ? 0.35 : 1
                            }}
                            title="Move Guideline Down"
                          >
                            <ChevronDown size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteReviewerGuideline(idx)}
                            style={{
                              background: '#fef2f2',
                              border: '1px solid #fecaca',
                              borderRadius: '4px',
                              color: '#ef4444',
                              cursor: 'pointer',
                              padding: '2px 4px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}
                            title="Delete Guideline"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Attached URL Link & Button Label */}
                      <div style={{
                        padding: '10px 14px',
                        backgroundColor: '#ffffff',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        display: 'grid',
                        gridTemplateColumns: '1.4fr 1fr',
                        gap: '12px',
                        alignItems: 'center',
                        marginLeft: '38px'
                      }}>
                        <div>
                          <label style={{ ...labelStyle, fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: '4px', color: '#b45309' }}>
                            <LinkIcon size={12} />
                            <span>Attached URL Link (Optional)</span>
                          </label>
                          <input
                            type="url"
                            value={guideline.linkUrl || ''}
                            onChange={(e) => {
                              const updated = [...reviewerGuidelinesList];
                              updated[idx] = { ...updated[idx], linkUrl: e.target.value };
                              setReviewerGuidelinesList(updated);
                            }}
                            placeholder="https://... (e.g. Scoring Rubric PDF, Policy Link)"
                            style={{ ...inputStyle, padding: '6px 10px', fontSize: '0.84rem' }}
                          />
                        </div>

                        <div>
                          <label style={{ ...labelStyle, fontSize: '0.76rem', color: '#64748b' }}>
                            Link Button Label
                          </label>
                          <input
                            type="text"
                            value={guideline.linkLabel || ''}
                            onChange={(e) => {
                              const updated = [...reviewerGuidelinesList];
                              updated[idx] = { ...updated[idx], linkLabel: e.target.value };
                              setReviewerGuidelinesList(updated);
                            }}
                            placeholder="e.g. View Scoring Rubric"
                            style={{ ...inputStyle, padding: '6px 10px', fontSize: '0.84rem' }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sticky bottom save bar */}
              <div style={{
                position: 'sticky',
                bottom: 0,
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                padding: '16px 24px',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                  <CheckCircle size={16} color="#059669" />
                  <span>Changes will be instantly published to both Firestore and local storage.</span>
                </div>
                <button
                  type="button"
                  onClick={handleSaveTracksAndGuidelines}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                >
                  <Save size={18} />
                  <span>Save Tracks & Guidelines</span>
                </button>
              </div>

            </div>
          )}

          {/* TAB: REGISTRATION PRICING & FEES */}
          {activeTab === 'pricing' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBottom: '16px',
                borderBottom: '1px solid #e2e8f0'
              }}>
                <div>
                  <h3 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.3rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CreditCard size={22} color="#0f3d3e" /> Registration Fees & Pricing Categories
                  </h3>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                    Configure registration tiers, early-bird and regular fees, and package inclusions displayed on the public landing page.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={handleAddPricingTier} className="btn btn-outline-primary btn-sm">
                    <Plus size={16} /> Add Pricing Tier
                  </button>
                  <button onClick={handleSavePricing} className="btn btn-primary btn-sm">
                    <Save size={16} /> Save Registration Fees
                  </button>
                </div>
              </div>

              {/* Pricing Cards Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '20px'
              }}>
                {pricingList.map((tier, idx) => (
                  <div
                    key={tier.id || idx}
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '12px',
                      padding: '20px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '14px',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{
                        backgroundColor: '#0f3d3e',
                        color: '#ffffff',
                        padding: '3px 10px',
                        borderRadius: '6px',
                        fontSize: '0.76rem',
                        fontWeight: 700
                      }}>
                        Tier #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeletePricingTier(tier.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#ef4444',
                          cursor: 'pointer',
                          padding: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.78rem'
                        }}
                        title="Delete Pricing Tier"
                      >
                        <Trash2 size={16} />
                        <span>Delete</span>
                      </button>
                    </div>

                    <div>
                      <label style={labelStyle}>Category Title *</label>
                      <input
                        type="text"
                        value={tier.category}
                        onChange={(e) => {
                          const updated = [...pricingList];
                          updated[idx] = { ...updated[idx], category: e.target.value };
                          setPricingList(updated);
                        }}
                        placeholder="e.g. Regular Author (International)"
                        style={{ ...inputStyle, fontWeight: 700 }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div>
                        <label style={labelStyle}>Early-Bird Fee *</label>
                        <input
                          type="text"
                          value={tier.earlyBirdFee}
                          onChange={(e) => {
                            const updated = [...pricingList];
                            updated[idx] = { ...updated[idx], earlyBirdFee: e.target.value };
                            setPricingList(updated);
                          }}
                          placeholder="e.g. 450 USD"
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <label style={labelStyle}>Regular Fee *</label>
                        <input
                          type="text"
                          value={tier.regularFee}
                          onChange={(e) => {
                            const updated = [...pricingList];
                            updated[idx] = { ...updated[idx], regularFee: e.target.value };
                            setPricingList(updated);
                          }}
                          placeholder="e.g. 500 USD"
                          style={inputStyle}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={labelStyle}>Currency Unit</label>
                      <input
                        type="text"
                        value={tier.currency}
                        onChange={(e) => {
                          const updated = [...pricingList];
                          updated[idx] = { ...updated[idx], currency: e.target.value };
                          setPricingList(updated);
                        }}
                        placeholder="e.g. USD or THB or USD / THB"
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <label style={labelStyle}>Features & Inclusions (One per line)</label>
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                          {tier.features.length} points
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={tier.features.join('\n')}
                        onChange={(e) => {
                          const lines = e.target.value.split('\n');
                          const updated = [...pricingList];
                          updated[idx] = { ...updated[idx], features: lines };
                          setPricingList(updated);
                        }}
                        placeholder="Presentation of 1 Accepted Manuscript&#10;Inclusion in Conference Proceedings&#10;Lunch & Gala Dinner Access"
                        style={{ ...inputStyle, fontFamily: 'inherit', resize: 'vertical', lineHeight: '1.4' }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Sticky bottom save bar */}
              <div style={{
                position: 'sticky',
                bottom: 0,
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                padding: '16px 24px',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                  <CheckCircle size={16} color="#059669" />
                  <span>Changes will be instantly published to both Firestore and local storage.</span>
                </div>
                <button
                  type="button"
                  onClick={handleSavePricing}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                >
                  <Save size={18} />
                  <span>Save Registration Fees</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB: BANK TRANSFER & PAYMENT DETAILS */}
          {activeTab === 'bank' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBottom: '16px',
                borderBottom: '1px solid #e2e8f0'
              }}>
                <div>
                  <h3 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.3rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Building2 size={22} color="#0f3d3e" /> Bank Transfer & Payment Information
                  </h3>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                    Configure the official conference beneficiary account, SWIFT code, and bank branch details shown in the payment section.
                  </p>
                </div>
                <button onClick={handleSaveBankInfo} className="btn btn-primary btn-sm">
                  <Save size={16} /> Save Bank Details
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px' }}>
                {/* Form Fields Card */}
                <div style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                }}>
                  <div>
                    <label style={labelStyle}>Bank Name *</label>
                    <input
                      type="text"
                      value={bankForm.bankName}
                      onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                      placeholder="e.g. Bangkok Bank Public Company Limited (BBL)"
                      style={{ ...inputStyle, fontWeight: 600 }}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Bank Branch *</label>
                    <input
                      type="text"
                      value={bankForm.branch}
                      onChange={(e) => setBankForm({ ...bankForm, branch: e.target.value })}
                      placeholder="e.g. King Mongkut's University of Technology North Bangkok"
                      style={inputStyle}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Account Name (English) *</label>
                      <input
                        type="text"
                        value={bankForm.accountNameEn}
                        onChange={(e) => setBankForm({ ...bankForm, accountNameEn: e.target.value })}
                        placeholder="e.g. College of Industrial Technology Conference Fund"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Account Name (Thai / Local Optional)</label>
                      <input
                        type="text"
                        value={bankForm.accountNameTh || ''}
                        onChange={(e) => setBankForm({ ...bankForm, accountNameTh: e.target.value })}
                        placeholder="e.g. กองทุนการศึกษา วทอ."
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Account Number *</label>
                      <input
                        type="text"
                        value={bankForm.accountNumber}
                        onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                        placeholder="e.g. 907-7-54865-0"
                        style={{ ...inputStyle, fontWeight: 700, fontSize: '1rem', color: '#0f3d3e' }}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>SWIFT Code / BIC *</label>
                      <input
                        type="text"
                        value={bankForm.swiftCode}
                        onChange={(e) => setBankForm({ ...bankForm, swiftCode: e.target.value })}
                        placeholder="e.g. BKKBTHBK"
                        style={{ ...inputStyle, fontWeight: 700 }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={labelStyle}>Bank Physical Address</label>
                    <textarea
                      rows={2}
                      value={bankForm.address}
                      onChange={(e) => setBankForm({ ...bankForm, address: e.target.value })}
                      placeholder="1518 Pracharat 1 Rd, Wongsawang, Bangsue, Bangkok 10800, Thailand"
                      style={{ ...inputStyle, fontFamily: 'inherit' }}
                    />
                  </div>
                </div>

                {/* Live Bank Box Preview Card */}
                <div style={{
                  backgroundColor: '#f0fdf9',
                  borderRadius: '16px',
                  padding: '24px',
                  border: '1px solid rgba(15, 61, 62, 0.2)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                      <div style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '8px',
                        backgroundColor: '#0f3d3e',
                        color: '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <Building2 size={20} color="#f59e0b" />
                      </div>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '1.05rem', color: '#0f3d3e', fontWeight: 800 }}>
                          Live Preview: Public Payment Box
                        </h4>
                        <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                          How this information appears to attendees on the website
                        </span>
                      </div>
                    </div>

                    <div style={{
                      backgroundColor: '#ffffff',
                      padding: '20px',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      display: 'grid',
                      gap: '14px'
                    }}>
                      <div>
                        <span style={{ fontSize: '0.74rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>
                          Bank Name & Branch
                        </span>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem', marginTop: '2px' }}>
                          {bankForm.bankName || 'Bank Name Not Set'}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                          Branch: {bankForm.branch || 'Branch Name'}
                        </div>
                      </div>

                      <div>
                        <span style={{ fontSize: '0.74rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>
                          Account Name
                        </span>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.92rem', marginTop: '2px' }}>
                          {bankForm.accountNameEn || 'Beneficiary Account Name'}
                        </div>
                        {bankForm.accountNameTh && (
                          <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                            ({bankForm.accountNameTh})
                          </div>
                        )}
                      </div>

                      <div>
                        <span style={{ fontSize: '0.74rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>
                          Account Number & SWIFT
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                          <span style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f3d3e', letterSpacing: '0.5px' }}>
                            {bankForm.accountNumber || '000-0-00000-0'}
                          </span>
                          <span style={{ fontSize: '0.72rem', backgroundColor: '#e2e8f0', padding: '2px 6px', borderRadius: '4px', color: '#334155', fontWeight: 600 }}>
                            Copyable
                          </span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                          SWIFT Code: <strong>{bankForm.swiftCode || 'N/A'}</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: '20px', padding: '12px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px dashed #a7f3d0', fontSize: '0.78rem', color: '#047857' }}>
                    💡 Authors & Attendees receive this bank account number and SWIFT code in their automatic manuscript submission acknowledgment email.
                  </div>
                </div>
              </div>

              {/* Sticky bottom save bar */}
              <div style={{
                position: 'sticky',
                bottom: 0,
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                padding: '16px 24px',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                  <CheckCircle size={16} color="#059669" />
                  <span>Changes will be instantly published to both Firestore and local storage.</span>
                </div>
                <button
                  type="button"
                  onClick={handleSaveBankInfo}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                >
                  <Save size={18} />
                  <span>Save Bank Details</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB: COMMITTEES */}
          {activeTab === 'committees' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBottom: '16px',
                borderBottom: '1px solid #e2e8f0'
              }}>
                <div>
                  <h3 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.3rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={22} color="#0f3d3e" /> Conference Committees & Leadership
                  </h3>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                    Manage advisory boards, scientific chairs, organizing committee members and international institutional affiliations.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={handleAddCommitteeGroup} className="btn btn-outline-primary btn-sm">
                    <Plus size={16} /> Add Committee Group
                  </button>
                  <button onClick={handleSaveCommittees} className="btn btn-primary btn-sm">
                    <Save size={16} /> Save Committees
                  </button>
                </div>
              </div>

              {/* Committee Groups */}
              <div style={{ display: 'grid', gap: '24px' }}>
                {committeesList.map((group, gIdx) => (
                  <div
                    key={group.id || gIdx}
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '12px',
                      padding: '24px',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '16px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                      <div style={{ flex: 1, minWidth: '280px', display: 'grid', gap: '10px' }}>
                        <div>
                          <label style={labelStyle}>Committee Group Title *</label>
                          <input
                            type="text"
                            value={group.title}
                            onChange={(e) => {
                              const updated = [...committeesList];
                              updated[gIdx] = { ...updated[gIdx], title: e.target.value };
                              setCommitteesList(updated);
                            }}
                            placeholder="e.g. International Advisory Board"
                            style={{ ...inputStyle, fontWeight: 700, fontSize: '1rem' }}
                          />
                        </div>
                        <div>
                          <label style={labelStyle}>Subtitle / Description</label>
                          <input
                            type="text"
                            value={group.subtitle || ''}
                            onChange={(e) => {
                              const updated = [...committeesList];
                              updated[gIdx] = { ...updated[gIdx], subtitle: e.target.value };
                              setCommitteesList(updated);
                            }}
                            placeholder="e.g. Global Academic & Research Partners"
                            style={inputStyle}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => handleAddMemberToGroup(group.id)}
                          className="btn btn-outline-primary btn-sm"
                          style={{ fontSize: '0.8rem' }}
                        >
                          <Plus size={14} /> Add Member
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCommitteeGroup(group.id)}
                          style={{
                            background: 'none',
                            border: '1px solid #fecaca',
                            borderRadius: '6px',
                            color: '#ef4444',
                            cursor: 'pointer',
                            padding: '6px 10px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '0.8rem',
                            backgroundColor: '#fef2f2'
                          }}
                          title="Delete Group"
                        >
                          <Trash2 size={15} />
                          <span>Delete Group</span>
                        </button>
                      </div>
                    </div>

                    {/* Members List */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                          Members in this Group ({group.members.length})
                        </span>
                      </div>

                      <div style={{ display: 'grid', gap: '8px' }}>
                        {group.members.map((member, mIdx) => (
                          <div
                            key={mIdx}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'auto 1.2fr 1.5fr auto',
                              gap: '10px',
                              alignItems: 'center',
                              padding: '10px 14px',
                              backgroundColor: '#f8fafc',
                              borderRadius: '8px',
                              border: '1px solid #e2e8f0'
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                              <button
                                type="button"
                                onClick={() => handleMoveMemberInGroup(group.id, mIdx, -1)}
                                disabled={mIdx === 0}
                                style={{
                                  background: '#ffffff',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '4px',
                                  color: mIdx === 0 ? '#cbd5e1' : '#475569',
                                  cursor: mIdx === 0 ? 'not-allowed' : 'pointer',
                                  padding: '2px 4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  opacity: mIdx === 0 ? 0.35 : 1
                                }}
                                title="Move Member Up"
                              >
                                <ChevronUp size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveMemberInGroup(group.id, mIdx, 1)}
                                disabled={mIdx === group.members.length - 1}
                                style={{
                                  background: '#ffffff',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '4px',
                                  color: mIdx === group.members.length - 1 ? '#cbd5e1' : '#475569',
                                  cursor: mIdx === group.members.length - 1 ? 'not-allowed' : 'pointer',
                                  padding: '2px 4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  opacity: mIdx === group.members.length - 1 ? 0.35 : 1
                                }}
                                title="Move Member Down"
                              >
                                <ChevronDown size={13} />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={member.name}
                              onChange={(e) => {
                                const updated = [...committeesList];
                                const groupMembers = [...updated[gIdx].members];
                                groupMembers[mIdx] = { ...groupMembers[mIdx], name: e.target.value };
                                updated[gIdx] = { ...updated[gIdx], members: groupMembers };
                                setCommitteesList(updated);
                              }}
                              placeholder="Member Name (e.g. Prof. Dr. Jane Smith)"
                              style={{ ...inputStyle, padding: '6px 10px', fontSize: '0.86rem' }}
                            />
                            <input
                              type="text"
                              value={member.affiliation}
                              onChange={(e) => {
                                const updated = [...committeesList];
                                const groupMembers = [...updated[gIdx].members];
                                groupMembers[mIdx] = { ...groupMembers[mIdx], affiliation: e.target.value };
                                updated[gIdx] = { ...updated[gIdx], members: groupMembers };
                                setCommitteesList(updated);
                              }}
                              placeholder="Affiliation (e.g. KMUTNB, Thailand)"
                              style={{ ...inputStyle, padding: '6px 10px', fontSize: '0.86rem' }}
                            />
                            <button
                              type="button"
                              onClick={() => handleDeleteMemberFromGroup(group.id, mIdx)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#ef4444',
                                cursor: 'pointer',
                                padding: '4px'
                              }}
                              title="Remove Member"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Sticky bottom save bar */}
              <div style={{
                position: 'sticky',
                bottom: 0,
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                padding: '16px 24px',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                  <CheckCircle size={16} color="#059669" />
                  <span>Changes will be instantly published to both Firestore and local storage.</span>
                </div>
                <button
                  type="button"
                  onClick={handleSaveCommittees}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                >
                  <Save size={18} />
                  <span>Save Committees</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB: CONFERENCE VENUE */}
          {activeTab === 'venue' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBottom: '16px',
                borderBottom: '1px solid #e2e8f0'
              }}>
                <div>
                  <h3 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.3rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <MapPin size={22} color="#0f3d3e" /> Conference Venue, Travel & Accommodation
                  </h3>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                    Configure the conference resort location, physical address, airport transportation directions, and hotel discount codes.
                  </p>
                </div>
                <button onClick={handleSaveVenue} className="btn btn-primary btn-sm">
                  <Save size={16} /> Save Venue Details
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px' }}>
                {/* Form Fields Card */}
                <div style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Venue / Hotel Name *</label>
                      <input
                        type="text"
                        value={venueForm.venueName}
                        onChange={(e) => setVenueForm({ ...venueForm, venueName: e.target.value })}
                        placeholder="e.g. Furama Resort Danang"
                        style={{ ...inputStyle, fontWeight: 700 }}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>City & Country *</label>
                      <input
                        type="text"
                        value={venueForm.venueCityCountry}
                        onChange={(e) => setVenueForm({ ...venueForm, venueCityCountry: e.target.value })}
                        placeholder="e.g. Danang, Vietnam"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={labelStyle}>Venue Highlights Badge</label>
                    <input
                      type="text"
                      value={venueForm.badge || ''}
                      onChange={(e) => setVenueForm({ ...venueForm, badge: e.target.value })}
                      placeholder="e.g. 5-Star Beachfront Luxury & International Convention Center"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Full Physical Address *</label>
                    <textarea
                      rows={2}
                      value={venueForm.address}
                      onChange={(e) => setVenueForm({ ...venueForm, address: e.target.value })}
                      placeholder="e.g. 105 Vo Nguyen Giap Street, Khue My Ward, Ngu Hanh Son District, Danang City, Vietnam"
                      style={{ ...inputStyle, fontFamily: 'inherit' }}
                    />
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <label style={{ ...labelStyle, marginBottom: 0 }}>Venue Photo Image URL</label>
                      {isGoogleDriveUrl(venueForm.imageUrl) && (
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          backgroundColor: '#ecfdf5',
                          color: '#047857',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          border: '1px solid #a7f3d0'
                        }}>
                          ✨ Google Drive Converted
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      value={venueForm.imageUrl || ''}
                      onChange={(e) => setVenueForm({ ...venueForm, imageUrl: e.target.value })}
                      placeholder="Paste direct URL or Google Drive sharing link"
                      style={inputStyle}
                    />
                    <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                      💡 Google Drive links (anyone with the link) and standard image URLs supported.
                    </span>
                  </div>

                  <div>
                    <label style={labelStyle}>Airport & Transportation Guide</label>
                    <textarea
                      rows={3}
                      value={venueForm.airportInfo}
                      onChange={(e) => setVenueForm({ ...venueForm, airportInfo: e.target.value })}
                      placeholder="e.g. Approximately 15 minutes drive from Danang International Airport (DAD)..."
                      style={{ ...inputStyle, fontFamily: 'inherit' }}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Special Delegate Accommodation & Discount Codes</label>
                    <textarea
                      rows={3}
                      value={venueForm.accommodationInfo}
                      onChange={(e) => setVenueForm({ ...venueForm, accommodationInfo: e.target.value })}
                      placeholder="e.g. Conference delegates enjoy exclusive negotiated corporate room discounts with code ESIT2027."
                      style={{ ...inputStyle, fontFamily: 'inherit' }}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Google Maps Link URL</label>
                    <input
                      type="text"
                      value={venueForm.mapUrl || ''}
                      onChange={(e) => setVenueForm({ ...venueForm, mapUrl: e.target.value })}
                      placeholder="https://maps.google.com/?q=..."
                      style={inputStyle}
                    />
                  </div>
                </div>

                {/* Live Venue Card Preview */}
                <div style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '16px',
                  padding: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <MapPin size={20} color="#0f3d3e" />
                    <h4 style={{ margin: 0, fontSize: '1.05rem', color: '#0f3d3e', fontWeight: 800 }}>
                      Live Preview: Venue Card
                    </h4>
                  </div>

                  {/* Visual Image Box Preview */}
                  <div style={{
                    position: 'relative',
                    height: '200px',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#0f3d3e'
                  }}>
                    {venueForm.imageUrl ? (
                      <Image
                        src={formatGoogleDriveImageUrl(venueForm.imageUrl) || 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80'}
                        alt="Venue Preview"
                        fill
                        style={{ objectFit: 'cover' }}
                        unoptimized
                      />
                    ) : null}
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(to top, rgba(9, 44, 44, 0.95) 0%, rgba(9, 44, 44, 0.3) 60%, transparent 100%)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-end',
                      padding: '16px',
                      color: '#ffffff'
                    }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase' }}>
                        {venueForm.badge || 'Convention & Venue'}
                      </span>
                      <h4 style={{ margin: '2px 0 4px 0', color: '#ffffff', fontSize: '1.15rem' }}>
                        {venueForm.venueName || 'Conference Venue'}
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: '#cbd5e1' }}>
                        {venueForm.address || 'Address'}
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gap: '10px' }}>
                    <div style={{ padding: '12px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                      <Plane size={18} color="#0f3d3e" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <div>
                        <strong style={{ fontSize: '0.82rem', color: '#0f3d3e', display: 'block' }}>Airport & Transportation</strong>
                        <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569' }}>{venueForm.airportInfo}</p>
                      </div>
                    </div>

                    <div style={{ padding: '12px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                      <Hotel size={18} color="#f59e0b" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <div>
                        <strong style={{ fontSize: '0.82rem', color: '#0f3d3e', display: 'block' }}>Accommodation Rates</strong>
                        <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569' }}>{venueForm.accommodationInfo}</p>
                      </div>
                    </div>
                  </div>

                  {venueForm.mapUrl && (
                    <a
                      href={venueForm.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', alignSelf: 'flex-start', textDecoration: 'none' }}
                    >
                      <Navigation size={14} />
                      <span>Open in Google Maps</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>

              {/* Sticky bottom save bar */}
              <div style={{
                position: 'sticky',
                bottom: 0,
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                padding: '16px 24px',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                  <CheckCircle size={16} color="#059669" />
                  <span>Changes will be instantly published to both Firestore and local storage.</span>
                </div>
                <button
                  type="button"
                  onClick={handleSaveVenue}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                >
                  <Save size={18} />
                  <span>Save Venue Details</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB: SPONSORS & STRATEGIC PARTNERS */}
          {activeTab === 'sponsors' && (
            <div style={{ display: 'grid', gap: '20px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBottom: '16px',
                borderBottom: '1px solid #e2e8f0'
              }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f3d3e', fontWeight: 800 }}>
                    Sponsors, Organizers & Strategic Partners
                  </h3>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                    Showcase academic institutions, technical societies, and corporate sponsors on the landing page. Google Drive shared logo links are automatically converted.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleAddSponsor}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Plus size={16} /> Add New Sponsor Logo
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSponsors}
                    className="btn btn-primary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Save size={16} /> Save Sponsors
                  </button>
                </div>
              </div>

              {/* Quick Info Box */}
              <div style={{
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '10px',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: '#166534',
                fontSize: '0.84rem'
              }}>
                <Award size={18} color="#16a34a" style={{ flexShrink: 0 }} />
                <div>
                  <strong>Google Drive Logo Support:</strong> Paste any Google Drive shared link. Make sure the file sharing setting is set to <em>&quot;Anyone with the link can view&quot;</em>.
                </div>
              </div>

              {/* Sponsors List */}
              <div style={{ display: 'grid', gap: '16px' }}>
                {sponsorsList.length === 0 ? (
                  <div style={{
                    padding: '40px 20px',
                    textAlign: 'center',
                    backgroundColor: '#f8fafc',
                    border: '2px dashed #cbd5e1',
                    borderRadius: '12px',
                    color: '#64748b'
                  }}>
                    <Award size={36} color="#94a3b8" style={{ marginBottom: '8px' }} />
                    <p style={{ fontWeight: 600, margin: '0 0 8px 0' }}>No sponsors or partner logos configured yet.</p>
                    <button
                      type="button"
                      onClick={handleAddSponsor}
                      className="btn btn-secondary btn-sm"
                    >
                      <Plus size={14} /> Add First Sponsor Logo
                    </button>
                  </div>
                ) : (
                  sponsorsList.map((sponsor, idx) => {
                    const formattedLogo = formatGoogleDriveImageUrl(sponsor.logoUrl);
                    return (
                      <div
                        key={sponsor.id || idx}
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '18px',
                          display: 'grid',
                          gap: '14px',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                          position: 'relative'
                        }}
                      >
                        {/* Header with index, tier, and controls */}
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '8px',
                          borderBottom: '1px solid #f1f5f9',
                          paddingBottom: '10px'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              backgroundColor: '#0f3d3e',
                              color: '#ffffff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.75rem',
                              fontWeight: 700
                            }}>
                              {idx + 1}
                            </span>
                            <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.95rem' }}>
                              {sponsor.name || `Sponsor #${idx + 1}`}
                            </span>
                            {sponsor.tier && (
                              <span style={{
                                backgroundColor: '#f1f5f9',
                                color: '#475569',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                fontSize: '0.72rem',
                                fontWeight: 600
                              }}>
                                {sponsor.tier}
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleMoveSponsor(idx, -1)}
                              disabled={idx === 0}
                              style={{
                                background: 'none',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '4px 8px',
                                cursor: idx === 0 ? 'not-allowed' : 'pointer',
                                opacity: idx === 0 ? 0.4 : 1
                              }}
                              title="Move Up"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveSponsor(idx, 1)}
                              disabled={idx === sponsorsList.length - 1}
                              style={{
                                background: 'none',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                padding: '4px 8px',
                                cursor: idx === sponsorsList.length - 1 ? 'not-allowed' : 'pointer',
                                opacity: idx === sponsorsList.length - 1 ? 0.4 : 1
                              }}
                              title="Move Down"
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSponsor(sponsor.id)}
                              style={{
                                background: 'none',
                                border: '1px solid #fecaca',
                                borderRadius: '6px',
                                color: '#ef4444',
                                padding: '4px 8px',
                                cursor: 'pointer',
                                backgroundColor: '#fef2f2'
                              }}
                              title="Delete Sponsor"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {/* Sponsor Fields Grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                          <div>
                            <label style={labelStyle}>Sponsor / Organization Name *</label>
                            <input
                              type="text"
                              required
                              value={sponsor.name}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSponsorsList(prev => prev.map((s, i) => i === idx ? { ...s, name: val } : s));
                              }}
                              placeholder="e.g. King Mongkut's University of Technology North Bangkok"
                              style={inputStyle}
                            />
                          </div>

                          <div>
                            <label style={labelStyle}>Sponsorship Tier / Category</label>
                            <input
                              type="text"
                              value={sponsor.tier || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSponsorsList(prev => prev.map((s, i) => i === idx ? { ...s, tier: val } : s));
                              }}
                              list="sponsor-tier-suggestions"
                              placeholder="e.g. Organized by, Technical Co-Sponsor, Academic Partner, Gold Sponsor..."
                              style={inputStyle}
                            />
                            <datalist id="sponsor-tier-suggestions">
                              <option value="Organized by" />
                              <option value="Co-Organized by" />
                              <option value="Technical Co-Sponsor" />
                              <option value="Diamond Sponsor" />
                              <option value="Platinum Sponsor" />
                              <option value="Gold Sponsor" />
                              <option value="Silver Sponsor" />
                              <option value="Bronze Sponsor" />
                              <option value="Academic Partner" />
                              <option value="Supporting Partner" />
                              <option value="Media Partner" />
                              <option value="General Sponsor" />
                            </datalist>
                          </div>
                        </div>

                        {/* Logo Image URL & Google Drive Section */}
                        <div style={{
                          padding: '14px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '10px',
                          display: 'grid',
                          gap: '10px'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            <label style={{ ...labelStyle, marginBottom: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <ImageIcon size={15} color="#0f3d3e" />
                              <span>Sponsor Logo URL * (Google Drive Supported)</span>
                            </label>
                            {isGoogleDriveUrl(sponsor.logoUrl) && (
                              <span style={{
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                backgroundColor: '#ecfdf5',
                                color: '#047857',
                                padding: '2px 8px',
                                borderRadius: '4px',
                                border: '1px solid #a7f3d0'
                              }}>
                                ✨ Google Drive Link Detected & Auto-Converted
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <div style={{ flex: 1, minWidth: '260px' }}>
                              <input
                                type="text"
                                required
                                value={sponsor.logoUrl || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setSponsorsList(prev => prev.map((s, i) => i === idx ? { ...s, logoUrl: val } : s));
                                }}
                                style={inputStyle}
                                placeholder="Paste logo image URL or Google Drive sharing link (e.g. https://drive.google.com/file/d/.../view)"
                              />
                              <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                                💡 Supports Google Drive sharing links, PNG, SVG, JPG, and webp logo files.
                              </span>
                            </div>

                            {/* Live Logo Thumbnail Preview */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '8px 12px',
                              backgroundColor: '#ffffff',
                              borderRadius: '8px',
                              border: '1px solid #cbd5e1'
                            }}>
                              <div style={{
                                position: 'relative',
                                width: '60px',
                                height: '40px',
                                borderRadius: '4px',
                                overflow: 'hidden',
                                backgroundColor: '#ffffff',
                                border: '1px solid #e2e8f0',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '2px',
                                flexShrink: 0
                              }}>
                                {formattedLogo ? (
                                  <img
                                    src={formattedLogo}
                                    alt={sponsor.name || 'Sponsor Logo'}
                                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                                    onError={(e) => {
                                      (e.target as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <Building2 size={20} color="#94a3b8" />
                                )}
                              </div>
                              <div style={{ fontSize: '0.75rem' }}>
                                <div style={{ fontWeight: 700, color: '#0f3d3e' }}>Live Logo Preview</div>
                                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>
                                  {sponsor.logoUrl ? (isGoogleDriveUrl(sponsor.logoUrl) ? 'Google Drive Active' : 'Direct Link Active') : 'No Logo Provided'}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Website URL & Description */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                          <div>
                            <label style={labelStyle}>Official Website URL (Optional)</label>
                            <input
                              type="text"
                              value={sponsor.websiteUrl || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSponsorsList(prev => prev.map((s, i) => i === idx ? { ...s, websiteUrl: val } : s));
                              }}
                              placeholder="e.g. https://www.kmutnb.ac.th"
                              style={inputStyle}
                            />
                          </div>

                          <div>
                            <label style={labelStyle}>Short Description / Subtitle (Optional)</label>
                            <input
                              type="text"
                              value={sponsor.description || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSponsorsList(prev => prev.map((s, i) => i === idx ? { ...s, description: val } : s));
                              }}
                              placeholder="e.g. Host Academic Institution & Organizer"
                              style={inputStyle}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Sticky bottom save bar */}
              <div style={{
                position: 'sticky',
                bottom: 0,
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                padding: '16px 24px',
                borderRadius: '12px',
                boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                  <CheckCircle size={16} color="#059669" />
                  <span>Changes will be instantly published to both Firestore and local storage.</span>
                </div>
                <button
                  type="button"
                  onClick={handleSaveSponsors}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                >
                  <Save size={18} />
                  <span>Save Sponsors & Partners</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB: PREVIOUS CONFERENCES ARCHIVE */}
          {activeTab === 'previousConferences' && (
            <div style={{ display: 'grid', gap: '20px', maxWidth: '1000px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                paddingBottom: '16px',
                borderBottom: '1px solid #e2e8f0'
              }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f3d3e', fontWeight: 800 }}>
                    Past Conferences & Proceedings Archive
                  </h3>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                    Manage historical conference editions, themes, dates, cover photos, and Google Drive links for program schedules, proceedings, and photo galleries.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleAddPreviousConference}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Plus size={16} /> Add Past Conference
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePreviousConferences}
                    className="btn btn-primary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Save size={16} /> Save Changes
                  </button>
                </div>
              </div>

              {/* Quick Info Box */}
              <div style={{
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '10px',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: '#166534',
                fontSize: '0.84rem'
              }}>
                <History size={18} color="#16a34a" style={{ flexShrink: 0 }} />
                <div>
                  <strong>Google Drive Shared Link Support:</strong> You can paste any Google Drive link for cover images, program PDFs, conference proceedings, or shared photo folders. Ensure link sharing is set to <em>&quot;Anyone with the link can view&quot;</em>.
                </div>
              </div>

              {/* Previous Conferences List */}
              <div style={{ display: 'grid', gap: '20px' }}>
                {previousConferencesList.length === 0 ? (
                  <div style={{
                    padding: '40px 20px',
                    textAlign: 'center',
                    backgroundColor: '#f8fafc',
                    border: '2px dashed #cbd5e1',
                    borderRadius: '12px',
                    color: '#64748b'
                  }}>
                    <History size={36} color="#94a3b8" style={{ marginBottom: '8px' }} />
                    <p style={{ fontWeight: 600, margin: '0 0 8px 0' }}>No previous conference editions added yet.</p>
                    <button
                      type="button"
                      onClick={handleAddPreviousConference}
                      className="btn btn-secondary btn-sm"
                    >
                      <Plus size={16} /> Add First Past Conference
                    </button>
                  </div>
                ) : (
                  previousConferencesList.map((conf, idx) => {
                    const formattedCover = formatGoogleDriveImageUrl(conf.coverImageUrl);

                    return (
                      <div
                        key={conf.id || idx}
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '20px',
                          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
                          display: 'grid',
                          gap: '16px'
                        }}
                      >
                        {/* Header with Title & Action Controls */}
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '8px',
                          paddingBottom: '12px',
                          borderBottom: '1px dashed #e2e8f0'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{
                              backgroundColor: '#0f3d3e',
                              color: '#ffffff',
                              padding: '3px 10px',
                              borderRadius: '6px',
                              fontSize: '0.78rem',
                              fontWeight: 700
                            }}>
                              #{idx + 1} {conf.edition || 'Past Edition'}
                            </span>
                            <span style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.95rem' }}>
                              {conf.title || 'Untitled Conference'}
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => handleMovePreviousConference(idx, -1)}
                              disabled={idx === 0}
                              style={{
                                padding: '4px 8px',
                                backgroundColor: '#f1f5f9',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                cursor: idx === 0 ? 'not-allowed' : 'pointer',
                                opacity: idx === 0 ? 0.4 : 1
                              }}
                              title="Move Up"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMovePreviousConference(idx, 1)}
                              disabled={idx === previousConferencesList.length - 1}
                              style={{
                                padding: '4px 8px',
                                backgroundColor: '#f1f5f9',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                cursor: idx === previousConferencesList.length - 1 ? 'not-allowed' : 'pointer',
                                opacity: idx === previousConferencesList.length - 1 ? 0.4 : 1
                              }}
                              title="Move Down"
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Are you sure you want to remove "${conf.edition || conf.title}"?`)) {
                                  handleDeletePreviousConference(conf.id);
                                }
                              }}
                              style={{
                                padding: '4px 8px',
                                backgroundColor: '#fee2e2',
                                border: '1px solid #fca5a5',
                                borderRadius: '6px',
                                color: '#b91c1c',
                                cursor: 'pointer'
                              }}
                              title="Delete Item"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {/* Form Fields Grid */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
                          {/* Title */}
                          <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                              Full Conference Title *
                            </label>
                            <input
                              type="text"
                              value={conf.title}
                              onChange={(e) => {
                                const updated = [...previousConferencesList];
                                updated[idx].title = e.target.value;
                                setPreviousConferencesList(updated);
                              }}
                              placeholder="e.g., The 5th International Conference on Engineering Science and Innovative Technology (ESIT 2025)"
                              style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.88rem' }}
                            />
                          </div>

                          {/* Edition Badge */}
                          <div>
                            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                              Edition Badge / Short Code *
                            </label>
                            <input
                              type="text"
                              value={conf.edition || ''}
                              onChange={(e) => {
                                const updated = [...previousConferencesList];
                                updated[idx].edition = e.target.value;
                                setPreviousConferencesList(updated);
                              }}
                              placeholder="e.g., ESIT 2025"
                              style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.88rem' }}
                            />
                          </div>

                          {/* Date Range */}
                          <div>
                            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                              Conference Dates
                            </label>
                            <input
                              type="text"
                              value={conf.dateRange || ''}
                              onChange={(e) => {
                                const updated = [...previousConferencesList];
                                updated[idx].dateRange = e.target.value;
                                setPreviousConferencesList(updated);
                              }}
                              placeholder="e.g., February 20-22, 2025"
                              style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.88rem' }}
                            />
                          </div>

                          {/* Location */}
                          <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                              Location / Host Venue
                            </label>
                            <input
                              type="text"
                              value={conf.location || ''}
                              onChange={(e) => {
                                const updated = [...previousConferencesList];
                                updated[idx].location = e.target.value;
                                setPreviousConferencesList(updated);
                              }}
                              placeholder="e.g., Pattaya, Thailand / Royal Cliff Grand Hotel"
                              style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.88rem' }}
                            />
                          </div>

                          {/* Theme */}
                          <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                              Conference Theme / Slogan
                            </label>
                            <input
                              type="text"
                              value={conf.theme || ''}
                              onChange={(e) => {
                                const updated = [...previousConferencesList];
                                updated[idx].theme = e.target.value;
                                setPreviousConferencesList(updated);
                              }}
                              placeholder="e.g., Empowering Next-Gen AI & Sustainable Green Technologies"
                              style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.88rem' }}
                            />
                          </div>

                          {/* Description */}
                          <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                              Brief Summary / Highlights
                            </label>
                            <textarea
                              rows={2}
                              value={conf.description || ''}
                              onChange={(e) => {
                                const updated = [...previousConferencesList];
                                updated[idx].description = e.target.value;
                                setPreviousConferencesList(updated);
                              }}
                              placeholder="e.g., Over 150 presentations across 4 tracks with keynote speakers from 8 countries."
                              style={{ width: '100%', padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.88rem', resize: 'vertical' }}
                            />
                          </div>

                          {/* Cover Image URL */}
                          <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                              Cover Photo URL (Supports Google Drive Shared Link or Web Image)
                            </label>
                            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                              <input
                                type="url"
                                value={conf.coverImageUrl || ''}
                                onChange={(e) => {
                                  const updated = [...previousConferencesList];
                                  updated[idx].coverImageUrl = e.target.value;
                                  setPreviousConferencesList(updated);
                                }}
                                placeholder="https://drive.google.com/file/d/... or https://images.unsplash.com/..."
                                style={{ flex: 1, padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.88rem' }}
                              />
                              {formattedCover && (
                                <div style={{
                                  width: '48px',
                                  height: '48px',
                                  borderRadius: '6px',
                                  overflow: 'hidden',
                                  border: '1px solid #e2e8f0',
                                  flexShrink: 0,
                                  backgroundColor: '#f1f5f9'
                                }}>
                                  <img
                                    src={formattedCover}
                                    alt="Preview"
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                                  />
                                </div>
                              )}
                            </div>
                          </div>

                          {/* 3 Google Drive Links Section */}
                          <div style={{
                            gridColumn: '1 / -1',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                            padding: '14px',
                            display: 'grid',
                            gap: '12px'
                          }}>
                            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f3d3e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Folder size={16} color="#0f3d3e" />
                              <span>Action Buttons & Google Drive Links</span>
                            </div>

                            {/* Program Schedule Link */}
                            <div>
                              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '3px' }}>
                                📅 Program Schedule Link (Google Drive / PDF URL)
                              </label>
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <input
                                  type="url"
                                  value={conf.programScheduleUrl || ''}
                                  onChange={(e) => {
                                    const updated = [...previousConferencesList];
                                    updated[idx].programScheduleUrl = e.target.value;
                                    setPreviousConferencesList(updated);
                                  }}
                                  placeholder="https://drive.google.com/file/d/... or shared folder"
                                  style={{ flex: 1, padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.84rem' }}
                                />
                                {conf.programScheduleUrl && (
                                  <a
                                    href={conf.programScheduleUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                      padding: '7px 10px',
                                      backgroundColor: '#e0f2fe',
                                      color: '#0369a1',
                                      borderRadius: '6px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      textDecoration: 'none',
                                      fontSize: '0.8rem',
                                      fontWeight: 600
                                    }}
                                  >
                                    <ExternalLink size={14} />
                                  </a>
                                )}
                              </div>
                            </div>

                            {/* Proceedings Link */}
                            <div>
                              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '3px' }}>
                                📖 Conference Proceedings Link (Google Drive / Web URL)
                              </label>
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <input
                                  type="url"
                                  value={conf.proceedingUrl || ''}
                                  onChange={(e) => {
                                    const updated = [...previousConferencesList];
                                    updated[idx].proceedingUrl = e.target.value;
                                    setPreviousConferencesList(updated);
                                  }}
                                  placeholder="https://drive.google.com/drive/folders/... or DOI link"
                                  style={{ flex: 1, padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.84rem' }}
                                />
                                {conf.proceedingUrl && (
                                  <a
                                    href={conf.proceedingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                      padding: '7px 10px',
                                      backgroundColor: '#fef3c7',
                                      color: '#b45309',
                                      borderRadius: '6px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      textDecoration: 'none',
                                      fontSize: '0.8rem',
                                      fontWeight: 600
                                    }}
                                  >
                                    <ExternalLink size={14} />
                                  </a>
                                )}
                              </div>
                            </div>

                            {/* Photo Gallery / Folder Link */}
                            <div>
                              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '3px' }}>
                                📸 Photo Memories / Image Folder (Google Drive Folder URL)
                              </label>
                              <div style={{ display: 'flex', gap: '8px' }}>
                                <input
                                  type="url"
                                  value={conf.imageFolderUrl || ''}
                                  onChange={(e) => {
                                    const updated = [...previousConferencesList];
                                    updated[idx].imageFolderUrl = e.target.value;
                                    setPreviousConferencesList(updated);
                                  }}
                                  placeholder="https://drive.google.com/drive/folders/..."
                                  style={{ flex: 1, padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.84rem' }}
                                />
                                {conf.imageFolderUrl && (
                                  <a
                                    href={conf.imageFolderUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                      padding: '7px 10px',
                                      backgroundColor: '#ecfdf5',
                                      color: '#047857',
                                      borderRadius: '6px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      textDecoration: 'none',
                                      fontSize: '0.8rem',
                                      fontWeight: 600
                                    }}
                                  >
                                    <ExternalLink size={14} />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Bottom Sticky Action Bar */}
              <div style={{
                position: 'sticky',
                bottom: 0,
                backgroundColor: '#ffffff',
                padding: '16px 20px',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '0.85rem' }}>
                  <CheckCircle size={16} color="#059669" />
                  <span>Edits publish in real-time to both Firestore database and local storage.</span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={handleAddPreviousConference}
                    className="btn btn-secondary"
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 18px' }}
                  >
                    <Plus size={18} />
                    <span>Add New Edition</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePreviousConferences}
                    className="btn btn-primary"
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 24px' }}
                  >
                    <Save size={18} />
                    <span>Save Past Conferences</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: MANUSCRIPT SUBMISSIONS (GOOGLE DRIVE & FIRESTORE) */}
          {activeTab === 'submissions' && (() => {
            const totalSubmissions = submissionsList.length;
            const unassignedCount = submissionsList.filter(s => !s.assignedReviewers || s.assignedReviewers.length === 0).length;
            const underReviewCount = submissionsList.filter(s => s.status === 'under_review').length;
            const evaluatedCount = submissionsList.filter(s => s.evaluations && s.evaluations.length > 0).length;
            const acceptedCount = submissionsList.filter(s => s.status === 'accepted').length;
            const revisionCount = submissionsList.filter(s => s.status === 'revision_requested').length;
            const rejectedCount = submissionsList.filter(s => s.status === 'rejected').length;

            const allEvaluations = submissionsList.flatMap(s => s.evaluations || []);
            const avgScoreOverall = allEvaluations.length > 0
              ? (allEvaluations.reduce((a, b) => a + b.overallScore, 0) / allEvaluations.length).toFixed(1)
              : null;

            const acceptanceRate = totalSubmissions > 0
              ? Math.round((acceptedCount / totalSubmissions) * 100)
              : 0;

            const trackCounts = (content.tracks || []).map(t => ({
              category: t.category,
              count: submissionsList.filter(s => s.track === t.category).length
            }));

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Header & Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.18rem', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                      <FileText size={20} color="#0f3d3e" /> Manuscript Submissions Hub
                    </h4>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                      Real-time peer-review oversight, Google Drive synchronization, and reviewer assignments.
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      onClick={handleExportSubmissionsCSV}
                      className="btn btn-outline-primary btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                      title="Export all submissions, author info, reviewers, status, scores, and review summaries to CSV"
                    >
                      <Download size={14} color="#0f3d3e" />
                      <span>Export All Data (CSV)</span>
                    </button>

                    <a
                      href={ESIT_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline-primary btn-sm"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
                      title="Open ESIT_Manuscript_Submissions Google Drive Folder"
                    >
                      <Folder size={14} color="#0f3d3e" />
                      <span>Drive Folder</span>
                    </a>

                    <button
                      onClick={loadSubmissions}
                      disabled={loadingSubmissions}
                      className="btn btn-outline-primary btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                    >
                      <RefreshCw size={14} className={loadingSubmissions ? 'animate-spin' : ''} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                {/* MINIMAL DASHBOARD: 5 KEY METRIC KPI CARDS */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '12px'
                }}>
                  {/* Card 1: Total Submissions */}
                  <div
                    onClick={() => setSubmissionStatusFilter('all')}
                    style={{
                      padding: '16px',
                      backgroundColor: submissionStatusFilter === 'all' ? '#f0fdf9' : '#ffffff',
                      borderRadius: '12px',
                      border: submissionStatusFilter === 'all' ? '2px solid #0f3d3e' : '1px solid #e2e8f0',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Total Papers
                      </span>
                      <FileText size={16} color="#0f3d3e" />
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f3d3e', lineHeight: 1 }}>
                      {totalSubmissions}
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '6px', display: 'block' }}>
                      {submissionStatusFilter === 'all' ? '● Showing All' : 'Click to view all'}
                    </span>
                  </div>

                  {/* Card 2: Needs Reviewer (Unassigned) */}
                  <div
                    onClick={() => setSubmissionStatusFilter('unassigned')}
                    style={{
                      padding: '16px',
                      backgroundColor: submissionStatusFilter === 'unassigned' ? '#fffbeb' : '#ffffff',
                      borderRadius: '12px',
                      border: submissionStatusFilter === 'unassigned' ? '2px solid #d97706' : '1px solid #e2e8f0',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Needs Reviewer
                      </span>
                      <AlertCircle size={16} color="#d97706" />
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#b45309', lineHeight: 1 }}>
                      {unassignedCount}
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#92400e', marginTop: '6px', display: 'block' }}>
                      {unassignedCount === 0 ? '✓ All assigned' : '⚠️ Action required'}
                    </span>
                  </div>

                  {/* Card 3: In Review */}
                  <div
                    onClick={() => setSubmissionStatusFilter('under_review')}
                    style={{
                      padding: '16px',
                      backgroundColor: submissionStatusFilter === 'under_review' ? '#eff6ff' : '#ffffff',
                      borderRadius: '12px',
                      border: submissionStatusFilter === 'under_review' ? '2px solid #2563eb' : '1px solid #e2e8f0',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Under Review
                      </span>
                      <Activity size={16} color="#2563eb" />
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#1d4ed8', lineHeight: 1 }}>
                      {underReviewCount}
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#60a5fa', marginTop: '6px', display: 'block' }}>
                      In peer evaluation
                    </span>
                  </div>

                  {/* Card 4: Reviews Completed / Scored */}
                  <div
                    onClick={() => setSubmissionStatusFilter('evaluated')}
                    style={{
                      padding: '16px',
                      backgroundColor: submissionStatusFilter === 'evaluated' ? '#faf5ff' : '#ffffff',
                      borderRadius: '12px',
                      border: submissionStatusFilter === 'evaluated' ? '2px solid #7c3aed' : '1px solid #e2e8f0',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#6d28d9', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Reviews Scored
                      </span>
                      <Star size={16} color="#7c3aed" />
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#6d28d9', lineHeight: 1 }}>
                      {evaluatedCount}
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#8b5cf6', marginTop: '6px', display: 'block' }}>
                      {avgScoreOverall ? `⭐ Avg: ${avgScoreOverall}/5.0` : 'No scorecards yet'}
                    </span>
                  </div>

                  {/* Card 5: Accepted Decisions */}
                  <div
                    onClick={() => setSubmissionStatusFilter('accepted')}
                    style={{
                      padding: '16px',
                      backgroundColor: submissionStatusFilter === 'accepted' ? '#ecfdf5' : '#ffffff',
                      borderRadius: '12px',
                      border: submissionStatusFilter === 'accepted' ? '2px solid #059669' : '1px solid #e2e8f0',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#047857', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Accepted
                      </span>
                      <CheckCircle2 size={16} color="#059669" />
                    </div>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#047857', lineHeight: 1 }}>
                      {acceptedCount}
                    </div>
                    <span style={{ fontSize: '0.74rem', color: '#10b981', marginTop: '6px', display: 'block' }}>
                      {totalSubmissions > 0 ? `${acceptanceRate}% Acceptance Rate` : '0%'}
                    </span>
                  </div>
                </div>

                {/* TRACK DISTRIBUTION BREAKDOWN & FILTER STRIP */}
                <div style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <BarChart3 size={14} color="#0f3d3e" /> Track Filter:
                    </span>
                    <button
                      onClick={() => setSubmissionTrackFilter('All Tracks')}
                      style={{
                        padding: '3px 10px',
                        borderRadius: '20px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        border: submissionTrackFilter === 'All Tracks' ? '1px solid #0f3d3e' : '1px solid #cbd5e1',
                        backgroundColor: submissionTrackFilter === 'All Tracks' ? '#0f3d3e' : '#ffffff',
                        color: submissionTrackFilter === 'All Tracks' ? '#ffffff' : '#475569',
                        cursor: 'pointer'
                      }}
                    >
                      All ({totalSubmissions})
                    </button>
                    {trackCounts.map((t, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSubmissionTrackFilter(t.category)}
                        style={{
                          padding: '3px 10px',
                          borderRadius: '20px',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          border: submissionTrackFilter === t.category ? '1px solid #0f3d3e' : '1px solid #cbd5e1',
                          backgroundColor: submissionTrackFilter === t.category ? '#0f3d3e' : '#ffffff',
                          color: submissionTrackFilter === t.category ? '#ffffff' : '#475569',
                          cursor: 'pointer'
                        }}
                      >
                        {t.category} ({t.count})
                      </button>
                    ))}
                  </div>

                  {/* Active Filter Clear Helper */}
                  {(submissionTrackFilter !== 'All Tracks' || submissionStatusFilter !== 'all' || submissionSearch) && (
                    <button
                      onClick={() => {
                        setSubmissionTrackFilter('All Tracks');
                        setSubmissionStatusFilter('all');
                        setSubmissionSearch('');
                      }}
                      style={{
                        fontSize: '0.76rem',
                        color: '#ef4444',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        fontWeight: 600
                      }}
                    >
                      ✕ Reset All Filters
                    </button>
                  )}
                </div>

                {/* SEARCH AND CONTROLS */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.84rem', color: '#64748b' }}>
                      Status View:
                    </span>
                    <select
                      value={submissionStatusFilter}
                      onChange={(e) => setSubmissionStatusFilter(e.target.value)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        backgroundColor: '#ffffff',
                        color: '#0f3d3e',
                        fontWeight: 600
                      }}
                    >
                      <option value="all">All Statuses ({totalSubmissions})</option>
                      <option value="unassigned">⚠️ Needs Reviewer ({unassignedCount})</option>
                      <option value="submitted">Submitted ({submissionsList.filter(s => s.status === 'submitted').length})</option>
                      <option value="under_review">Under Review ({underReviewCount})</option>
                      <option value="evaluated">Scored by Reviewer ({evaluatedCount})</option>
                      <option value="revision_requested">Revision Requested ({revisionCount})</option>
                      <option value="accepted">Accepted ({acceptedCount})</option>
                      <option value="rejected">Rejected ({rejectedCount})</option>
                    </select>
                  </div>

                  <input
                    type="text"
                    placeholder="Search by Title, ID, Author, Email..."
                    value={submissionSearch}
                    onChange={(e) => setSubmissionSearch(e.target.value)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.86rem',
                      width: '280px'
                    }}
                  />
                </div>

                {/* Submissions List Table */}
                <div style={{
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  overflow: 'hidden',
                  backgroundColor: '#ffffff',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)'
                }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                        <th style={{ padding: '12px 16px', width: '130px' }}>Tracking ID</th>
                        <th style={{ padding: '12px 16px' }}>Manuscript Title & Track</th>
                        <th style={{ padding: '12px 16px' }}>Author / Submitter</th>
                        <th style={{ padding: '12px 16px' }}>Assigned Reviewers</th>
                        <th style={{ padding: '12px 16px' }}>Evaluations</th>
                        <th style={{ padding: '12px 16px' }}>Review Status</th>
                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const availableReviewers = allUsers.filter(u => u.roles.includes('reviewer'));
                        const filtered = submissionsList.filter(sub => {
                          const matchesTrack = submissionTrackFilter === 'All Tracks' || sub.track === submissionTrackFilter;
                          const q = submissionSearch.toLowerCase().trim();
                          const matchesSearch = !q || 
                            sub.id.toLowerCase().includes(q) ||
                            sub.title.toLowerCase().includes(q) ||
                            sub.authorName.toLowerCase().includes(q) ||
                            sub.authorEmail.toLowerCase().includes(q) ||
                            sub.organization.toLowerCase().includes(q);

                          let matchesStatus = true;
                          if (submissionStatusFilter === 'unassigned') {
                            matchesStatus = !sub.assignedReviewers || sub.assignedReviewers.length === 0;
                          } else if (submissionStatusFilter === 'evaluated') {
                            matchesStatus = Boolean(sub.evaluations && sub.evaluations.length > 0);
                          } else if (submissionStatusFilter !== 'all') {
                            matchesStatus = sub.status === submissionStatusFilter;
                          }

                          return matchesTrack && matchesSearch && matchesStatus;
                        });

                        if (filtered.length === 0) {
                          return (
                            <tr>
                              <td colSpan={7} style={{ padding: '40px 16px', textAlign: 'center', color: '#94a3b8' }}>
                                <FileText size={32} style={{ margin: '0 auto 8px auto', opacity: 0.5, display: 'block' }} />
                                {submissionsList.length === 0 ? 'No manuscripts submitted yet. When authors submit papers, they will appear here.' : 'No submissions match your active filter criteria.'}
                              </td>
                            </tr>
                          );
                        }

                      return filtered.map((sub) => {
                        const getStatusBadge = (status: string) => {
                          switch (status) {
                            case 'accepted':
                              return { bg: '#ecfdf5', text: '#059669', label: 'Accepted' };
                            case 'revision_requested':
                              return { bg: '#fffbeb', text: '#d97706', label: 'Revision Required' };
                            case 'rejected':
                              return { bg: '#fef2f2', text: '#dc2626', label: 'Rejected' };
                            case 'under_review':
                              return { bg: '#eff6ff', text: '#2563eb', label: 'Under Review' };
                            default:
                              return { bg: '#f1f5f9', text: '#475569', label: 'Submitted' };
                          }
                        };

                        const badge = getStatusBadge(sub.status);
                        const evaluations = sub.evaluations || [];
                        const avgScore = evaluations.length > 0 
                          ? (evaluations.reduce((acc, curr) => acc + curr.overallScore, 0) / evaluations.length).toFixed(1)
                          : null;

                        return (
                          <tr key={sub.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                              <span style={{
                                backgroundColor: '#0f3d3e',
                                color: '#ffffff',
                                padding: '3px 8px',
                                borderRadius: '4px',
                                fontWeight: 700,
                                fontSize: '0.78rem',
                                letterSpacing: '0.5px',
                                display: 'inline-block'
                              }}>
                                {sub.id}
                              </span>
                            </td>

                            <td style={{ padding: '14px 16px', verticalAlign: 'top', maxWidth: '280px' }}>
                              <strong style={{ color: '#0f3d3e', fontSize: '0.92rem', display: 'block', marginBottom: '4px' }}>
                                {sub.title}
                              </strong>
                              <span style={{ fontSize: '0.78rem', color: '#64748b', display: 'block' }}>
                                🏷️ {sub.track}
                              </span>
                              {sub.coAuthors && (
                                <span style={{ fontSize: '0.74rem', color: '#94a3b8', display: 'block', marginTop: '2px' }}>
                                  Co-authors: {sub.coAuthors}
                                </span>
                              )}
                            </td>

                            <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                              <div style={{ fontWeight: 600, color: '#334155' }}>{sub.authorName}</div>
                              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{sub.organization}</div>
                              <div style={{ fontSize: '0.78rem', color: '#0284c7' }}>{sub.authorEmail}</div>
                            </td>

                            {/* ASSIGNED REVIEWERS & ASSIGN SELECTOR */}
                            <td style={{ padding: '14px 16px', verticalAlign: 'top', minWidth: '180px' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {sub.assignedReviewers && sub.assignedReviewers.length > 0 ? (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                    {sub.assignedReviewers.map((rev, rIdx) => {
                                      const matchedUser = allUsers.find(u => u.email.toLowerCase() === rev.toLowerCase() || u.uid === rev);
                                      const displayName = matchedUser ? `${matchedUser.firstName} ${matchedUser.lastName}` : rev;
                                      return (
                                        <span
                                          key={rIdx}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            backgroundColor: '#f0fdf4',
                                            color: '#166534',
                                            border: '1px solid #bbf7d0',
                                            padding: '2px 6px',
                                            borderRadius: '4px',
                                            fontSize: '0.75rem',
                                            fontWeight: 600
                                          }}
                                          title={rev}
                                        >
                                          <span>👤 {displayName}</span>
                                          <button
                                            onClick={async () => {
                                              await removeReviewerFromPaper(sub.id, rev);
                                              showSuccess(`Removed reviewer ${displayName} from ${sub.id}`);
                                              await loadSubmissions();
                                            }}
                                            style={{
                                              background: 'none',
                                              border: 'none',
                                              color: '#dc2626',
                                              cursor: 'pointer',
                                              padding: '0 2px',
                                              fontSize: '0.8rem',
                                              lineHeight: 1
                                            }}
                                            title="Remove Reviewer"
                                          >
                                            ×
                                          </button>
                                        </span>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                    No reviewer assigned
                                  </span>
                                )}

                                {/* Assign Reviewer Dropdown */}
                                <select
                                  defaultValue=""
                                  onChange={async (e) => {
                                    const selectedVal = e.target.value;
                                    if (!selectedVal) return;
                                    await assignReviewerToPaper(sub.id, selectedVal);
                                    showSuccess(`Assigned reviewer to paper ${sub.id} & notified author/reviewer`);
                                    await loadSubmissions();
                                    e.target.value = "";
                                  }}
                                  style={{
                                    padding: '3px 6px',
                                    borderRadius: '6px',
                                    border: '1px dashed #0f3d3e',
                                    fontSize: '0.75rem',
                                    backgroundColor: '#ffffff',
                                    color: '#0f3d3e',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    marginTop: '4px'
                                  }}
                                >
                                  <option value="">+ Assign Reviewer...</option>
                                  {availableReviewers.map((u) => (
                                    <option key={u.uid} value={u.email}>
                                      {u.firstName} {u.lastName} ({u.organization || u.email})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>

                            {/* EVALUATIONS SCORE BADGE */}
                            <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                              {evaluations.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setViewingEvaluationsPaper(sub)}
                                  style={{
                                    display: 'inline-flex',
                                    flexDirection: 'column',
                                    alignItems: 'flex-start',
                                    background: '#fefce8',
                                    border: '1px solid #fef08a',
                                    borderRadius: '6px',
                                    padding: '4px 8px',
                                    cursor: 'pointer',
                                    textAlign: 'left'
                                  }}
                                  title="Click to view detailed criteria scores & feedback"
                                >
                                  <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#854d0e', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                    ⭐ {avgScore} / 5.0
                                  </span>
                                  <span style={{ fontSize: '0.72rem', color: '#a16207', fontWeight: 600 }}>
                                    {evaluations.length} {evaluations.length === 1 ? 'Review' : 'Reviews'} ➔
                                  </span>
                                </button>
                              ) : (
                                <span style={{ fontSize: '0.76rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                  Pending Review
                                </span>
                              )}
                            </td>

                            <td style={{ padding: '14px 16px', verticalAlign: 'top' }}>
                              <select
                                value={sub.status}
                                onChange={async (e) => {
                                  const newStatus = e.target.value as ManuscriptSubmission['status'];
                                  await updateSubmissionStatus(sub.id, { status: newStatus });
                                  setSubmissionsList(prev => prev.map(item => item.id === sub.id ? { ...item, status: newStatus } : item));
                                  showSuccess(`Updated status for paper ${sub.id} to "${newStatus}"`);
                                }}
                                style={{
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  fontSize: '0.78rem',
                                  fontWeight: 600,
                                  backgroundColor: badge.bg,
                                  color: badge.text,
                                  border: `1px solid ${badge.text}40`,
                                  cursor: 'pointer'
                                }}
                              >
                                <option value="submitted">Submitted</option>
                                <option value="under_review">Under Review</option>
                                <option value="revision_requested">Revision Required</option>
                                <option value="accepted">Accepted</option>
                                <option value="rejected">Rejected</option>
                              </select>
                            </td>

                            <td style={{ padding: '14px 16px', textAlign: 'right', verticalAlign: 'top' }}>
                              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                <a
                                  href={sub.pdfUrl || ESIT_DRIVE_FOLDER_URL}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Open Manuscript in Google Drive"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '5px 10px',
                                    backgroundColor: '#f0fdf9',
                                    color: '#0f3d3e',
                                    border: '1px solid #99f6e4',
                                    borderRadius: '6px',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    textDecoration: 'none'
                                  }}
                                >
                                  <FileText size={13} />
                                  <span>Manuscript</span>
                                </a>
                                {sub.cameraReadyPdfUrl && (
                                  <a
                                    href={sub.cameraReadyPdfUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Camera-Ready: ${sub.cameraReadyFileName || 'PDF'}`}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '5px 10px',
                                      backgroundColor: '#ecfdf5',
                                      color: '#047857',
                                      border: '1px solid #6ee7b7',
                                      borderRadius: '6px',
                                      fontSize: '0.78rem',
                                      fontWeight: 700,
                                      textDecoration: 'none'
                                    }}
                                  >
                                    <CheckCircle2 size={13} />
                                    <span>Camera-Ready</span>
                                  </a>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    const authorProfile: UserProfile = {
                                      uid: sub.authorUid,
                                      email: sub.authorEmail,
                                      firstName: sub.authorName.split(' ')[0] || sub.authorName,
                                      lastName: sub.authorName.split(' ').slice(1).join(' ') || '',
                                      organization: sub.organization,
                                      country: 'Thailand',
                                      roles: ['author'],
                                      pdpaConsent: true,
                                      pdpaConsentDate: new Date().toISOString(),
                                      createdAt: sub.submittedAt,
                                      updatedAt: new Date().toISOString(),
                                      status: 'active'
                                    };
                                    setEmailingUser(authorProfile);
                                    setIndividualSubject(`[${sub.id}] Manuscript Review Update - ${sub.title.substring(0, 40)}...`);
                                    setIndividualMessage(`Dear ${sub.authorName},\n\nWe are writing to provide an update regarding your manuscript submission (ID: ${sub.id}) titled "${sub.title}".\n\nStatus: ${sub.status.toUpperCase()}\n\nBest regards,\nESIT Conference Secretariat`);
                                  }}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '5px 10px',
                                    backgroundColor: '#eff6ff',
                                    color: '#1d4ed8',
                                    border: '1px solid #bfdbfe',
                                    borderRadius: '6px',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                  }}
                                >
                                  <Mail size={13} />
                                  <span>Email Author</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={deletingSubId === sub.id}
                                  onClick={() => handleAdminDeleteSubmission(sub)}
                                  title="Delete Submission (Any Status) & Move PDF to Drive Trash"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '5px 10px',
                                    backgroundColor: '#fef2f2',
                                    color: '#dc2626',
                                    border: '1px solid #fecaca',
                                    borderRadius: '6px',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    cursor: deletingSubId === sub.id ? 'not-allowed' : 'pointer',
                                    opacity: deletingSubId === sub.id ? 0.6 : 1
                                  }}
                                >
                                  <Trash2 size={13} />
                                  <span>{deletingSubId === sub.id ? 'Deleting...' : 'Delete'}</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

          {/* TAB: USER DIRECTORY, ROLE GOVERNANCE & ACCESS CONTROL */}
          {activeTab === 'users' && (
            <div>
              {/* Header & Description */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={20} color="#0f3d3e" />
                    <span>User Directory & Access Governance</span>
                  </h4>
                  <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                    Monitor user accounts, appoint Peer Reviewers, block/suspend unauthorized accounts from logging in, or permanently remove users.
                  </p>
                </div>
              </div>

              {/* KPI Summary Cards */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: '12px',
                marginBottom: '18px'
              }}>
                <div style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '8px', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0369a1' }}>
                    <Users size={20} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Total Registered</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a' }}>{allUsers.length}</div>
                  </div>
                </div>

                <div style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '8px', backgroundColor: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Active Accounts</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#059669' }}>
                      {allUsers.filter(u => (u.status || 'active') === 'active').length}
                    </div>
                  </div>
                </div>

                <div style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '8px', backgroundColor: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
                    <Ban size={20} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Blocked / Suspended</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#dc2626' }}>
                      {allUsers.filter(u => u.status === 'suspended').length}
                    </div>
                  </div>
                </div>

                <div style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '12px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}>
                  <div style={{ width: '40px', height: '40px', borderRadius: '8px', backgroundColor: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b45309' }}>
                    <UserCheck size={20} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>Appointed Reviewers</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#b45309' }}>
                      {allUsers.filter(u => u.roles.includes('reviewer')).length}
                    </div>
                  </div>
                </div>
              </div>

              {/* Filter Controls & Search */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px',
                flexWrap: 'wrap',
                gap: '12px',
                backgroundColor: '#ffffff',
                padding: '12px 16px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569' }}>Filter:</span>
                  {(['all', 'active', 'suspended', 'reviewer', 'author', 'admin'] as const).map(filterOption => (
                    <button
                      key={filterOption}
                      type="button"
                      onClick={() => setUserStatusFilter(filterOption)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: userStatusFilter === filterOption ? '1px solid #0f3d3e' : '1px solid #cbd5e1',
                        backgroundColor: userStatusFilter === filterOption ? '#0f3d3e' : '#ffffff',
                        color: userStatusFilter === filterOption ? '#ffffff' : '#475569',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {filterOption === 'all' && 'All Users'}
                      {filterOption === 'active' && 'Active Only'}
                      {filterOption === 'suspended' && 'Blocked Only'}
                      {filterOption === 'reviewer' && 'Reviewers'}
                      {filterOption === 'author' && 'Authors'}
                      {filterOption === 'admin' && 'Admins'}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <select
                    aria-label="Filter by organization"
                    value={userOrganizationFilter}
                    onChange={(e) => setUserOrganizationFilter(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      backgroundColor: '#ffffff',
                      color: '#1e293b',
                      maxWidth: '220px'
                    }}
                  >
                    <option value="all">All Organizations ({uniqueUserOrganizations.length})</option>
                    {uniqueUserOrganizations.map(org => (
                      <option key={org} value={org}>{org}</option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by country"
                    value={userCountryFilter}
                    onChange={(e) => setUserCountryFilter(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      backgroundColor: '#ffffff',
                      color: '#1e293b',
                      maxWidth: '180px'
                    }}
                  >
                    <option value="all">All Countries ({uniqueUserCountries.length})</option>
                    {uniqueUserCountries.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    placeholder="Search by name, email, institution, country..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      width: '260px'
                    }}
                  />
                  {(userSearch || userStatusFilter !== 'all' || userOrganizationFilter !== 'all' || userCountryFilter !== 'all') && (
                    <button
                      onClick={() => {
                        setUserSearch('');
                        setUserStatusFilter('all');
                        setUserOrganizationFilter('all');
                        setUserCountryFilter('all');
                      }}
                      style={{
                        padding: '8px 12px',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#f1f5f9',
                        color: '#64748b',
                        fontSize: '0.8rem',
                        cursor: 'pointer'
                      }}
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* User Directory Table */}
              <div style={{
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                overflow: 'hidden',
                backgroundColor: '#ffffff'
              }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                      <th style={{ padding: '12px 16px' }}>User Details</th>
                      <th style={{ padding: '12px 16px' }}>Organization & Country</th>
                      <th style={{ padding: '12px 16px' }}>Account Status</th>
                      <th style={{ padding: '12px 16px' }}>Roles</th>
                      <th style={{ padding: '12px 16px' }}>PDPA Consent</th>
                      <th style={{ padding: '12px 16px', textAlign: 'right' }}>Governance & Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: '36px 16px', textAlign: 'center', color: '#64748b' }}>
                          <Users size={32} color="#94a3b8" style={{ marginBottom: '8px' }} />
                          <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>No users found</div>
                          <div style={{ fontSize: '0.82rem' }}>Try adjusting your search keywords or filter options.</div>
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((user) => {
                        const isRev = user.roles.includes('reviewer');
                        const isAdm = user.roles.includes('admin');
                        const isSuspended = user.status === 'suspended';
                        const isSelf = currentUser?.uid === user.uid;

                        return (
                          <tr key={user.uid} style={{
                            borderBottom: '1px solid #f1f5f9',
                            backgroundColor: isSuspended ? '#fff5f5' : '#ffffff'
                          }}>
                            <td style={{ padding: '12px 16px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>
                                  {user.firstName} {user.lastName}
                                </div>
                                {isSelf && (
                                  <span style={{
                                    fontSize: '0.68rem',
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: '#0f3d3e',
                                    color: '#ffffff',
                                    fontWeight: 600
                                  }}>
                                    You
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                {user.email}
                              </div>
                            </td>

                            <td style={{ padding: '12px 16px', color: '#334155' }}>
                              <div>{user.organization || '—'}</div>
                              <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{user.country || '—'}</span>
                            </td>

                            {/* Account Status Badge */}
                            <td style={{ padding: '12px 16px' }}>
                              {isSuspended ? (
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '3px 9px',
                                  borderRadius: '9999px',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  backgroundColor: '#fee2e2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca'
                                }}>
                                  <Ban size={12} />
                                  <span>BLOCKED</span>
                                </span>
                              ) : (
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  padding: '3px 9px',
                                  borderRadius: '9999px',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  backgroundColor: '#ecfdf5',
                                  color: '#059669',
                                  border: '1px solid #a7f3d0'
                                }}>
                                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#059669' }} />
                                  <span>ACTIVE</span>
                                </span>
                              )}
                            </td>

                            {/* System Roles */}
                            <td style={{ padding: '12px 16px' }}>
                              <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                {user.roles.map(r => (
                                  <span key={r} style={{
                                    padding: '2px 8px',
                                    borderRadius: '4px',
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    backgroundColor: r === 'admin' ? '#fef3c7' : r === 'reviewer' ? '#e0f2fe' : '#f1f5f9',
                                    color: r === 'admin' ? '#b45309' : r === 'reviewer' ? '#0369a1' : '#475569'
                                  }}>
                                    {r}
                                  </span>
                                ))}
                              </div>
                            </td>

                            <td style={{ padding: '12px 16px' }}>
                              {user.pdpaConsent ? (
                                <span style={{ color: '#059669', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <CheckCircle2 size={14} /> Consented
                                </span>
                              ) : (
                                <span style={{ color: '#dc2626', fontSize: '0.8rem' }}>Pending</span>
                              )}
                            </td>

                            {/* Governance & Actions */}
                            <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center' }}>
                                {/* Direct Email Button */}
                                <button
                                  type="button"
                                  onClick={() => openEmailUserModal(user)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '6px 10px',
                                    borderRadius: '6px',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: '#ffffff',
                                    color: '#0f3d3e'
                                  }}
                                  title={`Send Email to ${user.email}`}
                                >
                                  <Mail size={13} color="#f59e0b" />
                                  <span>Email</span>
                                </button>

                                {/* Reviewer Toggle (Only for non-admins) */}
                                {!isAdm && (
                                  <button
                                    type="button"
                                    onClick={() => handleRoleToggle(user.uid, user.roles)}
                                    style={{
                                      padding: '6px 10px',
                                      borderRadius: '6px',
                                      fontSize: '0.78rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      border: isRev ? '1px solid #cbd5e1' : '1px solid #0f3d3e',
                                      backgroundColor: isRev ? '#f8fafc' : '#0f3d3e',
                                      color: isRev ? '#64748b' : '#ffffff'
                                    }}
                                    title={isRev ? 'Revoke Reviewer Role' : 'Appoint as Peer Reviewer'}
                                  >
                                    {isRev ? 'Revoke Reviewer' : 'Appoint Reviewer'}
                                  </button>
                                )}

                                {/* Block / Unblock Button */}
                                {!isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleBlockUser(user)}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '6px 10px',
                                      borderRadius: '6px',
                                      fontSize: '0.78rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      border: isSuspended ? '1px solid #059669' : '1px solid #f59e0b',
                                      backgroundColor: isSuspended ? '#ecfdf5' : '#fffbeb',
                                      color: isSuspended ? '#059669' : '#b45309'
                                    }}
                                    title={isSuspended ? `Unblock ${user.email}` : `Block ${user.email} from logging in`}
                                  >
                                    {isSuspended ? <Unlock size={13} /> : <Ban size={13} />}
                                    <span>{isSuspended ? 'Unblock' : 'Block'}</span>
                                  </button>
                                )}

                                {/* Remove / Delete User from Database */}
                                {!isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(user)}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      padding: '6px 8px',
                                      borderRadius: '6px',
                                      fontSize: '0.78rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      border: '1px solid #fecaca',
                                      backgroundColor: '#fef2f2',
                                      color: '#dc2626'
                                    }}
                                    title={`Permanently delete ${user.email} from database`}
                                  >
                                    <Trash2 size={13} />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6B: NOTIFY AUTHORS (BULK & INDIVIDUAL DECISION / CUSTOM EMAILS) */}
          {activeTab === 'notifyAuthors' && (() => {
            const selectedTargets = submissionsList.filter(s => selectedNotifySubIds.includes(s.id));
            const previewTarget =
              selectedTargets.find(s => s.id === notifyPreviewSubId) ||
              selectedTargets[0] ||
              filteredNotifySubmissions[0] ||
              submissionsList[0];

            const previewSubject = renderTemplateTextForSubmission(notifyDraftSubject, previewTarget);
            const previewBody = renderTemplateTextForSubmission(notifyDraftBody, previewTarget);

            const hasDecisionDefaults = defaultEmailTemplates
              .filter(d => d.id.startsWith('tmpl_decision_'))
              .every(d => emailTemplates.some(t => t.id === d.id));

            return (
              <div style={{ display: 'grid', gap: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Send size={20} color="#0f3d3e" /> Notify Authors (Bulk &amp; Individual)
                    </h4>
                    <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                      Select one or multiple submissions, choose or create an email template, preview the personalized content, and dispatch via Gmail API.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={notifySending || selectedNotifySubIds.length === 0}
                    onClick={handleSendBulkAuthorNotifications}
                    className="btn btn-primary btn-sm"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      opacity: (notifySending || selectedNotifySubIds.length === 0) ? 0.55 : 1,
                      cursor: (notifySending || selectedNotifySubIds.length === 0) ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <Send size={15} />
                    <span>
                      {notifySending
                        ? (notifyProgressText || 'Sending...')
                        : `Send to ${selectedNotifySubIds.length} Selected Author${selectedNotifySubIds.length === 1 ? '' : 's'}`}
                    </span>
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '20px', alignItems: 'start' }}>
                  {/* Left: Recipients Selection */}
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', backgroundColor: '#f8fafc', padding: '16px', display: 'grid', gap: '12px', minWidth: 0, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <strong style={{ fontSize: '0.92rem', color: '#0f3d3e' }}>
                        1. Select Recipients ({selectedNotifySubIds.length} selected)
                      </strong>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedNotifySubIds(filteredNotifySubmissions.map(s => s.id))}
                          className="btn btn-outline-primary btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                        >
                          Select All ({filteredNotifySubmissions.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedNotifySubIds([])}
                          className="btn btn-outline-primary btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: '8px' }}>
                      <input
                        type="text"
                        value={notifySearch}
                        onChange={(e) => setNotifySearch(e.target.value)}
                        placeholder="Search ID, title, author, email..."
                        style={{ ...inputStyle, padding: '6px 10px', fontSize: '0.82rem' }}
                      />
                      <select
                        value={notifyStatusFilter}
                        onChange={(e) => setNotifyStatusFilter(e.target.value as any)}
                        style={{ ...inputStyle, padding: '6px 8px', fontSize: '0.82rem' }}
                      >
                        <option value="all">All Statuses</option>
                        <option value="accepted">Accepted</option>
                        <option value="revision_requested">Revision Required</option>
                        <option value="rejected">Rejected</option>
                        <option value="under_review">Under Review</option>
                        <option value="submitted">Submitted</option>
                      </select>
                    </div>

                    <div style={{ maxHeight: '460px', overflowY: 'auto', overflowX: 'hidden', display: 'grid', gap: '8px', minWidth: 0 }}>
                      {filteredNotifySubmissions.length === 0 ? (
                        <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          No submissions match the current filter.
                        </div>
                      ) : (
                        filteredNotifySubmissions.map(sub => {
                          const checked = selectedNotifySubIds.includes(sub.id);
                          const statusColors: Record<ManuscriptSubmission['status'], { bg: string; color: string }> = {
                            submitted: { bg: '#e0f2fe', color: '#0369a1' },
                            under_review: { bg: '#fef3c7', color: '#b45309' },
                            revision_requested: { bg: '#ffedd5', color: '#c2410c' },
                            accepted: { bg: '#dcfce7', color: '#15803d' },
                            rejected: { bg: '#fee2e2', color: '#b91c1c' }
                          };
                          const st = statusColors[sub.status] || { bg: '#f1f5f9', color: '#475569' };
                          return (
                            <label
                              key={sub.id}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '10px',
                                padding: '10px 12px',
                                backgroundColor: checked ? '#f0fdfa' : '#ffffff',
                                border: checked ? '1px solid #14b8a6' : '1px solid #e2e8f0',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                minWidth: 0,
                                maxWidth: '100%',
                                overflow: 'hidden'
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedNotifySubIds(prev => [...prev, sub.id]);
                                  } else {
                                    setSelectedNotifySubIds(prev => prev.filter(id => id !== sub.id));
                                  }
                                }}
                                style={{ marginTop: '3px', cursor: 'pointer' }}
                              />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0f3d3e' }}>{sub.id}</span>
                                    {sub.submittedAt && (
                                      <span style={{ fontSize: '0.71rem', color: '#64748b' }}>
                                        · {new Date(sub.submittedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                      </span>
                                    )}
                                  </div>
                                  <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '9999px', backgroundColor: st.bg, color: st.color }}>
                                    {STATUS_DISPLAY_LABELS[sub.status]}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', marginTop: '2px', wordBreak: 'break-word' }}>
                                  {sub.authorName} <span style={{ fontWeight: 400, color: '#64748b', fontSize: '0.78rem' }}>({sub.authorEmail})</span>
                                </div>
                                <div
                                  title={sub.title}
                                  style={{ fontSize: '0.78rem', color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}
                                >
                                  {sub.title}
                                </div>
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Right: Template Selection, Editor & Live Personalized Preview */}
                  <div style={{ display: 'grid', gap: '14px', minWidth: 0 }}>
                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', backgroundColor: '#f8fafc', padding: '16px', display: 'grid', gap: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <strong style={{ fontSize: '0.92rem', color: '#0f3d3e' }}>
                          2. Choose or Create Email Template
                        </strong>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {!hasDecisionDefaults && (
                            <button
                              type="button"
                              onClick={handleLoadDefaultDecisionTemplates}
                              className="btn btn-outline-primary btn-sm"
                              style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                            >
                              + Load Decision Defaults
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleCreateDecisionTemplateFromNotify}
                            className="btn btn-outline-primary btn-sm"
                            style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                          >
                            <Plus size={13} /> New Template
                          </button>
                          {emailTemplates.length > 1 && activeNotifyTemplate && (
                            <button
                              type="button"
                              onClick={() => {
                                const idx = emailTemplates.findIndex(t => t.id === activeNotifyTemplate.id);
                                if (idx !== -1) {
                                  handleDeleteTemplate(idx);
                                }
                              }}
                              title="Delete selected template"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '4px 10px',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                borderRadius: '6px',
                                border: '1px solid #fecaca',
                                backgroundColor: '#fef2f2',
                                color: '#dc2626',
                                cursor: 'pointer'
                              }}
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          )}
                        </div>
                      </div>

                      <select
                        value={activeNotifyTemplate?.id || ''}
                        onChange={(e) => handleSelectNotifyTemplate(e.target.value)}
                        style={{ ...inputStyle, fontWeight: 600 }}
                      >
                        {emailTemplates.map(t => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>

                      {/* Always-visible Live Email Editor */}
                      <div style={{ display: 'grid', gap: '10px', padding: '12px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                        {activeNotifyTemplate && (
                          <div>
                            <label style={labelStyle}>Template Name</label>
                            <input
                              type="text"
                              value={activeNotifyTemplate.name}
                              onChange={(e) => {
                                const updated = emailTemplates.map(t =>
                                  t.id === activeNotifyTemplate.id ? { ...t, name: e.target.value } : t
                                );
                                setEmailTemplates(updated);
                              }}
                              style={inputStyle}
                            />
                          </div>
                        )}
                        <div>
                          <label style={labelStyle}>Email Subject (Live Edit)</label>
                          <input
                            type="text"
                            value={notifyDraftSubject}
                            onChange={(e) => setNotifyDraftSubject(e.target.value)}
                            style={inputStyle}
                          />
                        </div>
                        <div>
                          <label style={labelStyle}>Email Body (Live Edit)</label>
                          <textarea
                            rows={6}
                            value={notifyDraftBody}
                            onChange={(e) => setNotifyDraftBody(e.target.value)}
                            style={{ ...inputStyle, fontFamily: 'inherit', lineHeight: '1.5' }}
                          />
                          <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                            <span>Auto-variables:</span>
                            {['{name}', '{paper_id}', '{paper_title}', '{track}', '{status}', '{reviewer_comments}'].map(tok => (
                              <code
                                key={tok}
                                onClick={() => setNotifyDraftBody(prev => `${prev}${prev.endsWith('\n') || prev === '' ? '' : ' '}${tok}`)}
                                title="Click to append variable to body"
                                style={{ cursor: 'pointer', backgroundColor: '#f1f5f9', padding: '1px 6px', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                              >
                                {tok}
                              </code>
                            ))}
                          </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          <span style={{ fontSize: '0.73rem', color: '#64748b' }}>
                            Edits update the preview live. Save if you want to keep them in the template.
                          </span>
                          <button
                            type="button"
                            onClick={handleSaveDraftToSelectedTemplate}
                            className="btn btn-outline-primary btn-sm"
                            style={{ padding: '4px 12px', fontSize: '0.76rem' }}
                          >
                            <Save size={13} /> Save to Template
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Live Personalized Preview */}
                    <div style={{ border: '1px solid #cbd5e1', borderRadius: '12px', backgroundColor: '#ffffff', overflow: 'hidden' }}>
                      <div style={{
                        padding: '10px 16px',
                        backgroundColor: '#f1f5f9',
                        borderBottom: '1px solid #e2e8f0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px'
                      }}>
                        <strong style={{ fontSize: '0.86rem', color: '#0f3d3e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Eye size={15} /> 3. Live Personalized Preview
                        </strong>
                        {selectedTargets.length > 0 && (
                          <select
                            value={previewTarget?.id || ''}
                            onChange={(e) => setNotifyPreviewSubId(e.target.value)}
                            style={{ fontSize: '0.76rem', padding: '3px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff' }}
                          >
                            {selectedTargets.map(s => (
                              <option key={s.id} value={s.id}>
                                Preview: {s.id} ({s.authorName})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div style={{ padding: '14px 16px', borderBottom: '1px solid #f1f5f9', fontSize: '0.82rem', color: '#475569' }}>
                        <div><strong>To:</strong> {previewTarget ? `${previewTarget.authorName} <${previewTarget.authorEmail}>` : 'Sample Author <author@example.com>'}</div>
                        <div style={{ marginTop: '4px' }}><strong>Subject:</strong> <span style={{ color: '#0f172a', fontWeight: 700 }}>{previewSubject}</span></div>
                      </div>

                      <div style={{ padding: '16px', backgroundColor: '#f8fafc' }}>
                        <div style={{ maxWidth: '540px', margin: '0 auto', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '18px' }}>
                          <div style={{ backgroundColor: '#0f3d3e', color: '#ffffff', padding: '14px', borderRadius: '6px', textAlign: 'center', marginBottom: '14px' }}>
                            <div style={{ fontSize: '1rem', fontWeight: 700 }}>{previewSubject}</div>
                          </div>
                          <div style={{ fontSize: '0.85rem', color: '#334155', lineHeight: '1.6' }}>
                            <p style={{ marginTop: 0 }}>Dear <strong>{previewTarget?.authorName || 'Sample Author'}</strong>,</p>
                            <div style={{ whiteSpace: 'pre-line' }}>{previewBody}</div>
                          </div>
                          <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '16px 0 10px 0' }} />
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8', textAlign: 'center' }}>
                            ESIT Conference Secretariat
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* TAB 7: EMAIL TEMPLATES MANAGER */}
          {activeTab === 'templates' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.15rem' }}>
                    Email Notification Templates Manager
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                    Create custom email templates and customize subjects, header titles, body text, and signatures sent via Gmail API.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={handleAddNewTemplate} className="btn btn-outline-primary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Plus size={15} />
                    <span>Create New Template</span>
                  </button>
                  <button onClick={() => handleSaveEmailTemplates()} className="btn btn-primary btn-sm">
                    <Save size={16} /> Save All Templates
                  </button>
                </div>
              </div>

              {/* Template selector pills */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
                {emailTemplates.map((t, idx) => (
                  <button
                    key={t.id}
                    onClick={() => setSelectedTemplateIndex(idx)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      fontWeight: selectedTemplateIndex === idx ? 700 : 500,
                      cursor: 'pointer',
                      border: selectedTemplateIndex === idx ? '2px solid #0f3d3e' : '1px solid #cbd5e1',
                      backgroundColor: selectedTemplateIndex === idx ? '#0f3d3e' : '#ffffff',
                      color: selectedTemplateIndex === idx ? '#ffffff' : '#334155',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Mail size={14} color={selectedTemplateIndex === idx ? '#f59e0b' : '#64748b'} />
                    <span>{t.name}</span>
                  </button>
                ))}
              </div>

              {/* Dual Column: Editor on Left, Live HTML Email Preview on Right */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr',
                gap: '24px'
              }} className="template-grid">

                {/* Left: Editor Form */}
                <div style={{
                  backgroundColor: '#f8fafc',
                  borderRadius: '12px',
                  padding: '20px',
                  border: '1px solid #e2e8f0',
                  display: 'grid',
                  gap: '14px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={labelStyle}>Template Display Name (for selector dropdowns)</label>
                      <input
                        type="text"
                        value={currentTemplate.name}
                        onChange={(e) => {
                          const updated = [...emailTemplates];
                          updated[selectedTemplateIndex].name = e.target.value;
                          setEmailTemplates(updated);
                        }}
                        style={inputStyle}
                        placeholder="e.g. Acceptance Notice / Payment Reminder"
                      />
                    </div>
                    {emailTemplates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(selectedTemplateIndex)}
                        title="Delete this template"
                        style={{
                          background: 'none',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          cursor: 'pointer',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          marginTop: '20px'
                        }}
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  <div>
                    <label style={labelStyle}>Email Subject Line</label>
                    <input
                      type="text"
                      value={currentTemplate.subject}
                      onChange={(e) => {
                        const updated = [...emailTemplates];
                        updated[selectedTemplateIndex].subject = e.target.value;
                        setEmailTemplates(updated);
                      }}
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Header Banner Title (Inside Email)</label>
                    <input
                      type="text"
                      value={currentTemplate.headerTitle}
                      onChange={(e) => {
                        const updated = [...emailTemplates];
                        updated[selectedTemplateIndex].headerTitle = e.target.value;
                        setEmailTemplates(updated);
                      }}
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Email Body Message</label>
                    <textarea
                      rows={7}
                      value={currentTemplate.bodyText}
                      onChange={(e) => {
                        const updated = [...emailTemplates];
                        updated[selectedTemplateIndex].bodyText = e.target.value;
                        setEmailTemplates(updated);
                      }}
                      style={{ ...inputStyle, fontFamily: 'inherit', lineHeight: '1.5' }}
                    />
                    <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px', display: 'block' }}>
                      💡 Use <code>{'{name}'}</code> to automatically insert the recipient&apos;s full name.
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={labelStyle}>Call-to-Action Button Label</label>
                      <input
                        type="text"
                        value={currentTemplate.buttonLabel || ''}
                        onChange={(e) => {
                          const updated = [...emailTemplates];
                          updated[selectedTemplateIndex].buttonLabel = e.target.value;
                          setEmailTemplates(updated);
                        }}
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Footer Note / Secretariat Signature</label>
                      <input
                        type="text"
                        value={currentTemplate.footerNote || ''}
                        onChange={(e) => {
                          const updated = [...emailTemplates];
                          updated[selectedTemplateIndex].footerNote = e.target.value;
                          setEmailTemplates(updated);
                        }}
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  {/* Send Test of This Template */}
                  <div style={{
                    marginTop: '10px',
                    paddingTop: '14px',
                    borderTop: '1px dashed #cbd5e1',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px'
                  }}>
                    <input
                      type="email"
                      placeholder="Enter test recipient email..."
                      value={templateTestEmail}
                      onChange={(e) => setTemplateTestEmail(e.target.value)}
                      style={{ ...inputStyle, flex: 1 }}
                    />
                    <button
                      type="button"
                      disabled={templateSending}
                      onClick={handleSendTemplateTest}
                      className="btn btn-secondary btn-sm"
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      <Send size={14} /> {templateSending ? 'Sending...' : 'Test This Template'}
                    </button>
                  </div>
                </div>

                {/* Right: Live HTML Email Client Mockup Preview */}
                <div style={{
                  backgroundColor: '#f1f5f9',
                  borderRadius: '12px',
                  padding: '20px',
                  border: '1px solid #cbd5e1'
                }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: '#0f3d3e',
                    marginBottom: '12px'
                  }}>
                    <Eye size={16} color="#f59e0b" />
                    <span>Live Recipient Inbox Email Preview:</span>
                  </div>

                  {/* Mock Email Window */}
                  <div style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.05)',
                    overflow: 'hidden'
                  }}>
                    {/* Mock subject line header */}
                    <div style={{
                      padding: '12px 16px',
                      backgroundColor: '#f8fafc',
                      borderBottom: '1px solid #e2e8f0',
                      fontSize: '0.85rem'
                    }}>
                      <div style={{ color: '#64748b', fontSize: '0.75rem' }}>Subject:</div>
                      <strong style={{ color: '#0f172a' }}>{currentTemplate.subject}</strong>
                    </div>

                    {/* Email Body */}
                    <div style={{ padding: '24px' }}>
                      {/* Email Brand Top */}
                      <div style={{
                        backgroundColor: '#0f3d3e',
                        color: '#ffffff',
                        padding: '16px',
                        borderRadius: '6px',
                        textAlign: 'center',
                        marginBottom: '20px'
                      }}>
                        <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#ffffff' }}>
                          {currentTemplate.headerTitle}
                        </h3>
                        <span style={{ fontSize: '0.75rem', color: '#fef3c7' }}>
                          ESIT 2025 · Pattaya, Thailand
                        </span>
                      </div>

                      {/* Text Body */}
                      <div style={{
                        fontSize: '0.9rem',
                        color: '#334155',
                        lineHeight: '1.6',
                        whiteSpace: 'pre-line',
                        marginBottom: '24px'
                      }}>
                        {currentTemplate.bodyText.replace('{name}', 'Dr. John Doe')}
                      </div>

                      {/* CTA Button */}
                      {currentTemplate.buttonLabel && (
                        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
                          <span style={{
                            display: 'inline-block',
                            backgroundColor: '#f59e0b',
                            color: '#ffffff',
                            fontWeight: 'bold',
                            fontSize: '0.9rem',
                            padding: '10px 24px',
                            borderRadius: '6px'
                          }}>
                            {currentTemplate.buttonLabel}
                          </span>
                        </div>
                      )}

                      <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '20px 0' }} />

                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', textAlign: 'center' }}>
                        {currentTemplate.footerNote || 'ESIT 2025 Secretariat, KMUTNB & Amari Pattaya, Thailand.'}
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* TAB 8: EMAIL API TESTER */}
          {activeTab === 'email' && (
            <div style={{ maxWidth: '650px' }}>
              <h4 style={{ color: '#0f3d3e', marginBottom: '8px' }}>Google Email API / Apps Script Tester</h4>
              <p style={{ fontSize: '0.88rem', color: '#64748b', lineHeight: '1.6', marginBottom: '20px' }}>
                Test your Google Apps Script webhook integration. When configured in <code>.env</code>, official emails will be sent from your Gmail account to the recipient.
              </p>

              <form onSubmit={handleSendTestEmail} style={{ display: 'grid', gap: '14px' }}>
                <div>
                  <label style={labelStyle}>Recipient Email Address</label>
                  <input
                    type="email"
                    required
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                    placeholder="e.g. your_email@domain.com"
                    style={inputStyle}
                  />
                </div>

                <div style={{
                  padding: '14px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  fontSize: '0.82rem',
                  color: '#475569'
                }}>
                  <strong>ℹ️ Configuration Status:</strong> Webhook active at:
                  <code style={{ display: 'block', wordBreak: 'break-all', marginTop: '4px', color: '#0f3d3e' }}>
                    https://script.google.com/macros/s/AKfycbwa0aSvk0VBHls6RSAJ-G1aZfykaBDU8TzFDfnDo9A42Kk5nepBTjZ9GpdOvPGWxQ1P/exec
                  </code>
                </div>

                {testEmailStatus && (
                  <div style={{
                    padding: '12px',
                    borderRadius: '8px',
                    backgroundColor: '#ecfdf5',
                    color: '#059669',
                    fontSize: '0.85rem'
                  }}>
                    {testEmailStatus}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={testEmailSending}
                  className="btn btn-primary"
                  style={{ justifySelf: 'start' }}
                >
                  <Send size={16} /> {testEmailSending ? 'Dispatching Email...' : 'Send Test Notification'}
                </button>
              </form>
            </div>
          )}

          {/* TAB 18: SYSTEM ACTIVITY & AUDIT LOGS DASHBOARD */}
          {activeTab === 'auditLogs' && (() => {
            const filteredLogs = auditLogsList.filter(log => {
              if (auditCategoryFilter !== 'all' && log.category !== auditCategoryFilter) return false;
              const q = auditSearch.trim().toLowerCase();
              if (!q) return true;
              return (
                log.action.toLowerCase().includes(q) ||
                log.summary.toLowerCase().includes(q) ||
                (log.actorEmail || '').toLowerCase().includes(q) ||
                (log.actorName || '').toLowerCase().includes(q) ||
                (log.targetId || '').toLowerCase().includes(q)
              );
            });

            const categoryStyles: Record<AuditLogCategory, { label: string; bg: string; color: string }> = {
              auth: { label: 'Auth', bg: '#e0f2fe', color: '#0369a1' },
              submission: { label: 'Submission', bg: '#f0fdf4', color: '#15803d' },
              review: { label: 'Review', bg: '#fef3c7', color: '#b45309' },
              cms: { label: 'CMS', bg: '#f3e8ff', color: '#7e22ce' },
              email: { label: 'Email', bg: '#fce7f3', color: '#be185d' },
              user_admin: { label: 'User Admin', bg: '#fee2e2', color: '#b91c1c' }
            };

            return (
              <div style={{ display: 'grid', gap: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <h4 style={{ margin: 0, color: '#0f3d3e', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Activity size={20} color="#0f3d3e" /> System Activity &amp; Audit Logs
                    </h4>
                    <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                      Immutable audit trail of logins, registrations, manuscript submissions, peer reviews, CMS edits, and email dispatches.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={loadAuditLogs}
                      disabled={auditLogsLoading}
                      className="btn btn-outline-primary btn-sm"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <RefreshCw size={14} /> {auditLogsLoading ? 'Loading...' : 'Refresh'}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportAuditLogsCSV}
                      className="btn btn-primary btn-sm"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Download size={14} /> Export CSV
                    </button>
                  </div>
                </div>

                {/* Summary Stat Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
                  <div style={{ padding: '14px 16px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Logged Events</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f3d3e', marginTop: '2px' }}>{auditLogsList.length}</div>
                  </div>
                  <div style={{ padding: '14px 16px', backgroundColor: '#f0fdf4', borderRadius: '10px', border: '1px solid #bbf7d0' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#15803d', textTransform: 'uppercase' }}>Submissions &amp; Reviews</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#15803d', marginTop: '2px' }}>
                      {auditLogsList.filter(l => l.category === 'submission' || l.category === 'review').length}
                    </div>
                  </div>
                  <div style={{ padding: '14px 16px', backgroundColor: '#faf5ff', borderRadius: '10px', border: '1px solid #e9d5ff' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#7e22ce', textTransform: 'uppercase' }}>CMS Changes</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#7e22ce', marginTop: '2px' }}>
                      {auditLogsList.filter(l => l.category === 'cms').length}
                    </div>
                  </div>
                  <div style={{ padding: '14px 16px', backgroundColor: '#fdf2f8', borderRadius: '10px', border: '1px solid #fbcfe8' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#be185d', textTransform: 'uppercase' }}>Emails &amp; User Admin</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#be185d', marginTop: '2px' }}>
                      {auditLogsList.filter(l => l.category === 'email' || l.category === 'user_admin').length}
                    </div>
                  </div>
                </div>

                {/* Filters & Search */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '12px 14px', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {(['all', 'auth', 'submission', 'review', 'cms', 'email', 'user_admin'] as const).map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setAuditCategoryFilter(cat)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: auditCategoryFilter === cat ? '1px solid #0f3d3e' : '1px solid #cbd5e1',
                          backgroundColor: auditCategoryFilter === cat ? '#0f3d3e' : '#ffffff',
                          color: auditCategoryFilter === cat ? '#ffffff' : '#475569'
                        }}
                      >
                        {cat === 'all' ? 'All Events' : categoryStyles[cat].label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Search action, actor, paper ID, summary..."
                    style={{ ...inputStyle, width: '270px', padding: '6px 12px', fontSize: '0.84rem' }}
                  />
                </div>

                {/* Logs Table */}
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflowX: 'auto', backgroundColor: '#ffffff' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#334155' }}>
                        <th style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>Timestamp</th>
                        <th style={{ padding: '10px 14px' }}>Category</th>
                        <th style={{ padding: '10px 14px' }}>Action</th>
                        <th style={{ padding: '10px 14px' }}>Actor</th>
                        <th style={{ padding: '10px 14px' }}>Target</th>
                        <th style={{ padding: '10px 14px' }}>Summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#64748b' }}>
                            {auditLogsLoading ? 'Loading activity logs...' : 'No activity logs match the current filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredLogs.map(log => {
                          const cat = categoryStyles[log.category] || { label: log.category, bg: '#f1f5f9', color: '#475569' };
                          return (
                            <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '10px 14px', whiteSpace: 'nowrap', color: '#64748b', fontSize: '0.78rem' }}>
                                {new Date(log.createdAt).toLocaleString('en-GB', {
                                  timeZone: 'Asia/Bangkok',
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  second: '2-digit',
                                  hour12: false
                                })} <span style={{ color: '#94a3b8' }}>(GMT+7)</span>
                              </td>
                              <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                                <span style={{ padding: '2px 8px', borderRadius: '9999px', fontSize: '0.72rem', fontWeight: 700, backgroundColor: cat.bg, color: cat.color }}>
                                  {cat.label}
                                </span>
                              </td>
                              <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.78rem', color: '#0f3d3e', fontWeight: 600 }}>
                                {log.action}
                              </td>
                              <td style={{ padding: '10px 14px' }}>
                                <div style={{ fontWeight: 600, color: '#0f172a' }}>{log.actorName || 'System / Admin'}</div>
                                {log.actorEmail && <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{log.actorEmail}</div>}
                              </td>
                              <td style={{ padding: '10px 14px', fontFamily: 'monospace', fontSize: '0.76rem', color: '#475569' }}>
                                {log.targetId || '—'}
                              </td>
                              <td style={{ padding: '10px 14px', color: '#334155', minWidth: '240px' }}>
                                {log.summary}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

        </div>
      </div>

      {/* INDIVIDUAL SEND EMAIL MODAL (When clicking 'Email User') */}
      {emailingUser && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1100,
          backgroundColor: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
          animation: 'fadeIn 0.2s ease'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            maxWidth: '600px',
            width: '100%',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '18px 24px',
              backgroundColor: '#0f3d3e',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Mail size={18} color="#f59e0b" />
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#ffffff' }}>
                  Send Email to {emailingUser.firstName} {emailingUser.lastName}
                </h3>
              </div>
              <button
                onClick={() => setEmailingUser(null)}
                style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSendIndividualEmail} style={{ padding: '24px', display: 'grid', gap: '14px' }}>
              <div style={{
                padding: '10px 14px',
                backgroundColor: '#f8fafc',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
                fontSize: '0.85rem'
              }}>
                <strong>Recipient:</strong> {emailingUser.email} ({emailingUser.organization})
              </div>

              <div>
                <label style={labelStyle}>Choose Template Format</label>
                <select
                  value={individualSelectedTemplate}
                  onChange={(e) => handleIndividualTemplateChange(e.target.value)}
                  style={inputStyle}
                >
                  {emailTemplates.map(t => (
                    <option key={t.id} value={t.templateKey}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>Email Subject *</label>
                <input
                  type="text"
                  required
                  value={individualSubject}
                  onChange={(e) => setIndividualSubject(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Message Body *</label>
                <textarea
                  required
                  rows={6}
                  value={individualMessage}
                  onChange={(e) => setIndividualMessage(e.target.value)}
                  style={{ ...inputStyle, fontFamily: 'inherit', lineHeight: '1.5' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setEmailingUser(null)}
                  className="btn btn-outline-primary btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={individualSending}
                  className="btn btn-primary btn-sm"
                >
                  <Send size={14} /> {individualSending ? 'Dispatching...' : 'Send Email Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REVIEWER EVALUATIONS INSPECTOR */}
      {viewingEvaluationsPaper && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '750px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '18px 24px',
              backgroundColor: '#0f3d3e',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px', color: '#ffffff' }}>
                  <Award size={20} color="#fef3c7" /> Reviewer Evaluation Scorecards
                </h3>
                <span style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>
                  Paper: {viewingEvaluationsPaper.id} — {viewingEvaluationsPaper.title}
                </span>
              </div>
              <button
                onClick={() => setViewingEvaluationsPaper(null)}
                style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {(!viewingEvaluationsPaper.evaluations || viewingEvaluationsPaper.evaluations.length === 0) ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
                  <Clock size={36} style={{ margin: '0 auto 12px auto', opacity: 0.5, display: 'block' }} />
                  <p style={{ fontWeight: 600, margin: '0 0 4px 0' }}>No evaluation submitted yet.</p>
                  <p style={{ fontSize: '0.85rem', margin: 0 }}>Assigned reviewers have not finalized their scores.</p>
                </div>
              ) : (
                viewingEvaluationsPaper.evaluations.map((ev, index) => {
                  const getRecBadge = (rec: string) => {
                    switch (rec) {
                      case 'accept': return { bg: '#dcfce7', text: '#15803d', label: 'Accept (as is)' };
                      case 'minor_revision': return { bg: '#fef9c3', text: '#a16207', label: 'Minor Revision' };
                      case 'major_revision': return { bg: '#ffedd5', text: '#c2410c', label: 'Major Revision' };
                      case 'reject': return { bg: '#fee2e2', text: '#b91c1c', label: 'Reject' };
                      default: return { bg: '#f1f5f9', text: '#475569', label: rec };
                    }
                  };
                  const recBadge = getRecBadge(ev.recommendation);

                  return (
                    <div
                      key={ev.id || index}
                      style={{
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '12px',
                        padding: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '14px'
                      }}
                    >
                      {/* Reviewer Header */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                        <div>
                          <strong style={{ color: '#0f3d3e', fontSize: '0.95rem' }}>
                            👤 Reviewer #{index + 1} ({ev.reviewerName || ev.reviewerEmail})
                          </strong>
                          <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                            Submitted: {new Date(ev.submittedAt).toLocaleString('en-GB')}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{
                            backgroundColor: '#0f3d3e',
                            color: '#fef3c7',
                            padding: '4px 10px',
                            borderRadius: '20px',
                            fontSize: '0.84rem',
                            fontWeight: 800
                          }}>
                            ⭐ {ev.overallScore.toFixed(1)} / 5.0
                          </span>
                          <span style={{
                            backgroundColor: recBadge.bg,
                            color: recBadge.text,
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '0.78rem',
                            fontWeight: 700
                          }}>
                            {recBadge.label}
                          </span>
                        </div>
                      </div>

                      {/* Criteria Score Matrix */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px', backgroundColor: '#ffffff', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Originality</div>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f3d3e' }}>{ev.originalityScore}/5</div>
                        </div>
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Technical Merit</div>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f3d3e' }}>{ev.technicalScore}/5</div>
                        </div>
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Methodology</div>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f3d3e' }}>{ev.methodologyScore}/5</div>
                        </div>
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Clarity</div>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f3d3e' }}>{ev.clarityScore}/5</div>
                        </div>
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>Relevance</div>
                          <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f3d3e' }}>{ev.relevanceScore}/5</div>
                        </div>
                      </div>

                      {/* Comments for Author */}
                      <div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                          💬 Comments for Author (Will be shared in decision letter):
                        </div>
                        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px 12px', fontSize: '0.84rem', color: '#334155', whiteSpace: 'pre-wrap', lineHeight: '1.5' }}>
                          {ev.commentsForAuthor || '(No author comments provided)'}
                        </div>
                      </div>

                      {/* Confidential Comments for Committee */}
                      {ev.confidentialCommentsForAdmin && (
                        <div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#991b1b', marginBottom: '4px' }}>
                            🔒 Confidential Notes to Scientific Committee:
                          </div>
                          <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', padding: '10px 12px', fontSize: '0.84rem', color: '#991b1b', whiteSpace: 'pre-wrap', lineHeight: '1.5' }}>
                            {ev.confidentialCommentsForAdmin}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '14px 24px', backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setViewingEvaluationsPaper(null)}
                className="btn btn-primary btn-sm"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        @media (min-width: 900px) {
          .template-grid {
            grid-template-columns: 1.1fr 0.9fr !important;
          }
        }
        .admin-tab-strip::-webkit-scrollbar {
          display: none;
        }
        @media (max-width: 640px) {
          .hidden-mobile {
            display: none;
          }
        }
      `}</style>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.82rem',
  fontWeight: 600,
  color: '#334155',
  marginBottom: '4px'
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '0.9rem'
};

const getButtonTabStyle = (active: boolean): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  padding: '4px 10px',
  borderRadius: '6px',
  border: active ? '1px solid #0f3d3e' : '1px solid #cbd5e1',
  backgroundColor: active ? '#0f3d3e' : '#ffffff',
  color: active ? '#ffffff' : '#475569',
  fontWeight: active ? 700 : 500,
  cursor: 'pointer',
  fontSize: '0.78rem',
  whiteSpace: 'nowrap',
  transition: 'all 0.15s ease',
  flexShrink: 0,
  height: '32px',
  boxShadow: active ? '0 2px 4px rgba(15, 61, 62, 0.2)' : '0 1px 2px rgba(0,0,0,0.03)'
});

const getTabBadgeStyle = (active: boolean): React.CSSProperties => ({
  backgroundColor: active ? '#f59e0b' : '#f1f5f9',
  color: active ? '#ffffff' : '#64748b',
  padding: '0 5px',
  borderRadius: '9999px',
  fontSize: '0.66rem',
  fontWeight: 700,
  lineHeight: '16px',
  minWidth: '16px',
  textAlign: 'center'
});
