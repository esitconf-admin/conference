import { AuditLogCategory, AuditLogEntry } from '../types';
import { auth, db, isFirebaseConfigured } from '../firebase/config';
import { collection, doc, getDocs, limit, orderBy, query, setDoc } from 'firebase/firestore';

const LOCAL_STORAGE_AUDIT_LOGS_KEY = 'esit_conference_audit_logs';
const MAX_LOCAL_LOGS = 500;

export interface LogActivityParams {
  action: string;
  category: AuditLogCategory;
  summary: string;
  targetId?: string;
  actorUid?: string;
  actorEmail?: string;
  actorName?: string;
  metadata?: Record<string, string | number | boolean>;
}

/**
 * Records an immutable audit log entry to Cloud Firestore (`audit_logs`)
 * and mirrors to LocalStorage fallback. Never throws so primary flows stay safe.
 */
export async function logActivity(params: LogActivityParams): Promise<void> {
  try {
    const now = new Date();
    const id = `log_${now.getTime()}_${Math.random().toString(36).slice(2, 8)}`;
    const currentAuthUser = auth?.currentUser;

    const entry: AuditLogEntry = {
      id,
      action: params.action,
      category: params.category,
      summary: params.summary,
      actorUid: params.actorUid || currentAuthUser?.uid || '',
      actorEmail: params.actorEmail || currentAuthUser?.email || '',
      actorName: params.actorName || currentAuthUser?.displayName || '',
      ...(params.targetId ? { targetId: params.targetId } : {}),
      ...(params.metadata ? { metadata: params.metadata } : {}),
      createdAt: now.toISOString()
    };

    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(LOCAL_STORAGE_AUDIT_LOGS_KEY);
        const existing: AuditLogEntry[] = stored ? JSON.parse(stored) : [];
        const updated = [entry, ...existing].slice(0, MAX_LOCAL_LOGS);
        localStorage.setItem(LOCAL_STORAGE_AUDIT_LOGS_KEY, JSON.stringify(updated));
      } catch {
        // Ignore localStorage quota/parse issues
      }
    }

    // Firestore rules require request.auth != null to create audit_logs
    if (isFirebaseConfigured && db && currentAuthUser) {
      await setDoc(doc(db, 'audit_logs', id), entry);
    }
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

/**
 * Fetches recent system activity logs from Firestore (`audit_logs`),
 * falling back to LocalStorage if Firestore is unavailable or empty.
 */
export async function getAuditLogs(maxCount = 250): Promise<AuditLogEntry[]> {
  let logs: AuditLogEntry[] = [];

  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, 'audit_logs'),
        orderBy('createdAt', 'desc'),
        limit(maxCount)
      );
      const snap = await getDocs(q);
      logs = snap.docs.map(d => d.data() as AuditLogEntry);
    } catch (err) {
      console.warn('Firestore getAuditLogs fallback to localStorage:', err);
    }
  }

  if (logs.length === 0 && typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_AUDIT_LOGS_KEY);
      if (stored) {
        logs = JSON.parse(stored);
      }
    } catch {
      logs = [];
    }
  }

  return logs
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, maxCount);
}
