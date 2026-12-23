import { ManuscriptSubmission, CoAuthorInfo } from '../types';
import { db, isFirebaseConfigured } from '../firebase/config';
import { collection, doc, getDocs, setDoc, updateDoc, deleteDoc, runTransaction } from 'firebase/firestore';
import { sendConferenceEmail } from '../email/emailService';
import { logActivity } from '../audit/auditService';

const LOCAL_STORAGE_SUBMISSIONS_KEY = 'esit_conference_manuscript_submissions';
const DEFAULT_DRIVE_FOLDER_URL = 'https://drive.google.com/drive/folders/1A7BPBWVm812p34MAwF06r5G-g-YRP9Od';

export interface UploadManuscriptParams {
  file: File;
  title: string;
  abstract: string;
  track: string;
  coAuthors?: string;
  coAuthorsList?: CoAuthorInfo[];
  authorUid: string;
  authorName: string;
  authorEmail: string;
  authorOrganization: string;
}

const SUBMISSION_COUNTER_DOC = 'submission_ESIT';
const SUBMISSION_ID_PREFIX = 'ESIT_';

async function getNextSubmissionTrackingId(): Promise<string> {
  if (isFirebaseConfigured && db) {
    try {
      const counterRef = doc(db, 'counters', SUBMISSION_COUNTER_DOC);
      const nextNum = await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(counterRef);
        const current = snap.exists() ? Number(snap.data()?.lastNumber || 0) : 0;
        const next = (Number.isFinite(current) ? current : 0) + 1;
        transaction.set(
          counterRef,
          { lastNumber: next, updatedAt: new Date().toISOString() },
          { merge: true }
        );
        return next;
      });
      return `${SUBMISSION_ID_PREFIX}${String(nextNum).padStart(3, '0')}`;
    } catch (err) {
      console.warn('Firestore sequential counter warning, falling back to local sequence:', err);
    }
  }

  // LocalStorage fallback sequence starting from 001
  let maxLocal = 0;
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_SUBMISSIONS_KEY);
      if (stored) {
        const list: ManuscriptSubmission[] = JSON.parse(stored);
        for (const item of list) {
          const match = (item.id || '').match(/^ESIT_(\d+)$/);
          if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxLocal) maxLocal = num;
          }
        }
      }
    } catch {
      // ignore parse errors
    }
  }
  return `${SUBMISSION_ID_PREFIX}${String(maxLocal + 1).padStart(3, '0')}`;
}

/**
 * Uploads manuscript PDF file to Google Drive via Google Apps Script Web App
 * and logs the full structured submission record into Firebase Firestore.
 */
export async function submitManuscript(
  params: UploadManuscriptParams
): Promise<{ success: boolean; submissionId?: string; driveUrl?: string; error?: string }> {
  try {
    const timestamp = new Date();
    const submissionId = await getNextSubmissionTrackingId();

    const webhookUrl = 
      process.env.GOOGLE_APPS_SCRIPT_EMAIL_URL || 
      process.env.NEXT_PUBLIC_GOOGLE_APPS_SCRIPT_EMAIL_URL ||
      'https://script.google.com/macros/s/AKfycbwa0aSvk0VBHls6RSAJ-G1aZfykaBDU8TzFDfnDo9A42Kk5nepBTjZ9GpdOvPGWxQ1P/exec';

    const secret = 
      process.env.EMAIL_SERVICE_SECRET || 
      process.env.NEXT_PUBLIC_EMAIL_SERVICE_SECRET || 
      'conference_secret';

    // 1. Convert File to Base64
    const base64Data = await fileToBase64(params.file);

    // 2. Post file to API route which uploads to Google Drive & triggers confirmation email
    let driveUrl = DEFAULT_DRIVE_FOLDER_URL;
    let driveFileId: string | undefined = undefined;

    try {
      const response = await fetch('/api/submit-manuscript', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          submissionId,
          paperTitle: params.title,
          authorName: params.authorName,
          authorEmail: params.authorEmail,
          track: params.track,
          fileName: params.file.name,
          mimeType: params.file.type || 'application/pdf',
          fileData: base64Data
        })
      });

      if (response.ok) {
        const json = await response.json();
        if (json.driveUrl) {
          driveUrl = json.driveUrl;
        }
        if (json.fileId) {
          driveFileId = json.fileId;
        }
      }
    } catch (apiErr) {
      console.warn('API route upload warning, proceeding with Firestore save:', apiErr);
    }

    // 3. Format co-authors text summary and list
    let coAuthorsText = params.coAuthors ? params.coAuthors.trim() : '';
    if (!coAuthorsText && params.coAuthorsList && params.coAuthorsList.length > 0) {
      coAuthorsText = params.coAuthorsList.map(c => `${c.name} (${c.organization})`).join(', ');
    }

    const coAuthorsList = params.coAuthorsList || [];

    // 4. Prepare complete submission document
    const submissionDoc: ManuscriptSubmission = {
      id: submissionId,
      title: params.title.trim(),
      abstract: params.abstract.trim(),
      track: params.track,
      coAuthors: coAuthorsText,
      coAuthorsList: coAuthorsList,
      authorUid: params.authorUid,
      authorName: params.authorName,
      authorEmail: params.authorEmail,
      organization: params.authorOrganization,
      fileName: params.file.name,
      pdfUrl: driveUrl,
      ...(driveFileId ? { driveFileId } : {}),
      status: 'submitted',
      submittedAt: timestamp.toISOString(),
      assignedReviewers: []
    };

    // 5. Save to Firebase Firestore
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, 'submissions', submissionId), submissionDoc);
      } catch (firestoreErr) {
        console.error('Firestore submission write error:', firestoreErr);
      }
    }

    // 6. Save to LocalStorage fallback
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(LOCAL_STORAGE_SUBMISSIONS_KEY);
        const list: ManuscriptSubmission[] = stored ? JSON.parse(stored) : [];
        list.unshift(submissionDoc);
        localStorage.setItem(LOCAL_STORAGE_SUBMISSIONS_KEY, JSON.stringify(list));
      } catch (lsErr) {
        console.warn('LocalStorage save error:', lsErr);
      }
    }

    // 7. Send automated email notification to all co-authors
    if (coAuthorsList.length > 0) {
      const portalUrl = typeof window !== 'undefined' ? window.location.origin : 'https://esit-conference.vercel.app';
      for (const coAuthor of coAuthorsList) {
        if (coAuthor.email && coAuthor.email.includes('@')) {
          sendConferenceEmail({
            to: coAuthor.email.trim(),
            recipientName: coAuthor.name.trim() || 'Co-Author',
            subject: `[${submissionId}] Co-Author Notice: Manuscript Submission - ESIT Conference`,
            template: 'coauthor_submission_notification',
            data: {
              submissionId,
              paperTitle: params.title.trim(),
              track: params.track,
              primaryAuthor: `${params.authorName} (${params.authorOrganization})`,
              portalUrl
            }
          }).catch(err => console.warn(`Co-author notification to ${coAuthor.email} warning:`, err));
        }
      }
    }

    logActivity({
      action: 'manuscript_submitted',
      category: 'submission',
      targetId: submissionId,
      actorUid: params.authorUid,
      actorEmail: params.authorEmail,
      actorName: params.authorName,
      summary: `Submitted manuscript "${params.title.trim()}" (${params.track})`,
      metadata: { track: params.track, fileName: params.file.name }
    });

    return {
      success: true,
      submissionId,
      driveUrl
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to submit manuscript';
    console.error('Submission error:', msg);
    return { success: false, error: msg };
  }
}

/**
 * Helper to fetch all submissions from Firestore or LocalStorage
 */
export async function getAllSubmissions(): Promise<ManuscriptSubmission[]> {
  let submissions: ManuscriptSubmission[] = [];

  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, 'submissions'));
      submissions = snap.docs.map(d => d.data() as ManuscriptSubmission);
    } catch (err) {
      console.warn('Firestore getDocs failed for submissions, checking local storage:', err);
    }
  }

  if (submissions.length === 0 && typeof window !== 'undefined') {
    const stored = localStorage.getItem(LOCAL_STORAGE_SUBMISSIONS_KEY);
    if (stored) {
      try {
        submissions = JSON.parse(stored);
      } catch {
        submissions = [];
      }
    }
  }

  // Sort by submission date newest first
  return submissions.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
}

/**
 * Updates submission status (e.g. accepted, under_review, rejected) in Firestore & LocalStorage
 */
export async function updateSubmissionStatus(
  submissionId: string,
  updates: Partial<ManuscriptSubmission>
): Promise<boolean> {
  if (isFirebaseConfigured && db) {
    try {
      await updateDoc(doc(db, 'submissions', submissionId), {
        ...updates,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.error('Failed to update submission in Firestore:', err);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_SUBMISSIONS_KEY);
      if (stored) {
        const list: ManuscriptSubmission[] = JSON.parse(stored);
        const updatedList = list.map(sub => sub.id === submissionId ? { ...sub, ...updates } : sub);
        localStorage.setItem(LOCAL_STORAGE_SUBMISSIONS_KEY, JSON.stringify(updatedList));
      }
    } catch (e) {
      console.warn('LocalStorage update failed:', e);
    }
  }

    if (updates.status) {
      logActivity({
        action: 'submission_status_updated',
        category: 'submission',
        targetId: submissionId,
        summary: `Updated submission ${submissionId} status to "${updates.status}"`,
        metadata: { status: updates.status }
      });
    }

  return true;
}

/**
 * Withdraws / Deletes a manuscript submission from Firestore and LocalStorage
 * Only permitted when submission is not under active review or accepted.
 */
export async function withdrawSubmission(
  submissionId: string,
  driveInfo?: { pdfUrl?: string; cameraReadyPdfUrl?: string; driveFileId?: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    // 0. Move manuscript PDF(s) to Google Drive Trash via API -> Google Apps Script
    try {
      await fetch('/api/submit-manuscript', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submissionId,
          driveFileId: driveInfo?.driveFileId || '',
          pdfUrl: driveInfo?.pdfUrl || '',
          cameraReadyPdfUrl: driveInfo?.cameraReadyPdfUrl || ''
        })
      });
    } catch (driveErr) {
      console.warn('Google Drive trash warning (continuing Firestore removal):', driveErr);
    }

    // 1. Delete from Firestore
    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'submissions', submissionId));
      } catch (err) {
        console.warn('Firestore deleteDoc warning (falling back to update/localStorage):', err);
      }
    }

    // 2. Remove from LocalStorage
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(LOCAL_STORAGE_SUBMISSIONS_KEY);
        if (stored) {
          const list: ManuscriptSubmission[] = JSON.parse(stored);
          const filtered = list.filter(sub => sub.id !== submissionId);
          localStorage.setItem(LOCAL_STORAGE_SUBMISSIONS_KEY, JSON.stringify(filtered));
        }
      } catch (lsErr) {
        console.warn('LocalStorage deletion warning:', lsErr);
      }
    }

    logActivity({
      action: 'submission_deleted',
      category: 'submission',
      targetId: submissionId,
      summary: `Deleted/withdrew submission ${submissionId} and moved PDF(s) to Drive Trash`
    });

    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to withdraw submission';
    console.error('Withdraw submission error:', msg);
    return { success: false, error: msg };
  }
}

export async function submitCameraReadyManuscript(params: {
  submission: ManuscriptSubmission;
  file: File;
}): Promise<{ success: boolean; cameraReadyPdfUrl?: string; cameraReadySubmittedAt?: string; error?: string }> {
  try {
    const { submission, file } = params;
    const timestampIso = new Date().toISOString();
    const base64Data = await fileToBase64(file);

    let cameraReadyPdfUrl = DEFAULT_DRIVE_FOLDER_URL;

    const response = await fetch('/api/submit-manuscript', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        submissionId: `${submission.id}-CAMERA-READY`,
        paperTitle: `[Camera-Ready] ${submission.title}`,
        authorName: submission.authorName,
        authorEmail: submission.authorEmail,
        track: submission.track,
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        fileData: base64Data
      })
    });

    if (response.ok) {
      const json = await response.json();
      if (json.driveUrl) {
        cameraReadyPdfUrl = json.driveUrl;
      }
    } else {
      const errJson = await response.json().catch(() => ({}));
      return {
        success: false,
        error: errJson.error || 'Failed to upload camera-ready PDF to storage.'
      };
    }

    const updates: Partial<ManuscriptSubmission> = {
      cameraReadyPdfUrl,
      cameraReadyFileName: file.name,
      cameraReadySubmittedAt: timestampIso,
      updatedAt: timestampIso
    };

    if (isFirebaseConfigured && db) {
      await updateDoc(doc(db, 'submissions', submission.id), updates);
    }

    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(LOCAL_STORAGE_SUBMISSIONS_KEY);
        if (stored) {
          const list: ManuscriptSubmission[] = JSON.parse(stored);
          const updatedList = list.map(sub => sub.id === submission.id ? { ...sub, ...updates } : sub);
          localStorage.setItem(LOCAL_STORAGE_SUBMISSIONS_KEY, JSON.stringify(updatedList));
        }
      } catch (e) {
        console.warn('LocalStorage camera-ready update failed:', e);
      }
    }

    logActivity({
      action: 'camera_ready_uploaded',
      category: 'submission',
      targetId: submission.id,
      actorUid: submission.authorUid,
      actorEmail: submission.authorEmail,
      actorName: submission.authorName,
      summary: `Uploaded Camera-Ready PDF "${file.name}" for ${submission.id}`,
      metadata: { fileName: file.name }
    });

    return {
      success: true,
      cameraReadyPdfUrl,
      cameraReadySubmittedAt: timestampIso
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to upload camera-ready manuscript';
    console.error('Camera-ready upload error:', msg);
    return { success: false, error: msg };
  }
}

/**
 * Converts File object to base64 string
 */
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
  });
}
