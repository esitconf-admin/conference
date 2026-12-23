import { DeadlineControlsConfig, DeadlineRule } from '../types';

export const DEFAULT_DEADLINE_RULE: DeadlineRule = {
  enabled: false,
  enforceBlock: false,
  date: '',
  time: '23:59',
  timezoneOffset: '+07:00',
  closedMessage: ''
};

export const DEFAULT_DEADLINE_CONTROLS: DeadlineControlsConfig = {
  submission: {
    ...DEFAULT_DEADLINE_RULE,
    closedMessage: 'The manuscript submission deadline has passed. New submissions are currently closed.'
  },
  review: {
    ...DEFAULT_DEADLINE_RULE,
    closedMessage: 'The peer review evaluation deadline has passed. Submitting or modifying evaluations is currently locked.'
  },
  cameraReady: {
    ...DEFAULT_DEADLINE_RULE,
    closedMessage: 'The camera-ready paper submission deadline has passed.'
  },
  registration: {
    ...DEFAULT_DEADLINE_RULE,
    closedMessage: 'The registration deadline has passed.'
  }
};

export function parseDeadlineTimestamp(rule?: DeadlineRule): number | null {
  if (!rule || !rule.date || !/^\d{4}-\d{2}-\d{2}$/.test(rule.date)) {
    return null;
  }
  const timePart = rule.time && /^\d{2}:\d{2}$/.test(rule.time) ? rule.time : '23:59';
  const tz = rule.timezoneOffset && /^[+-]\d{2}:\d{2}$/.test(rule.timezoneOffset) ? rule.timezoneOffset : '+07:00';
  const isoString = `${rule.date}T${timePart}:00${tz}`;
  const ms = Date.parse(isoString);
  return Number.isNaN(ms) ? null : ms;
}

export function formatDeadlineDisplay(rule?: DeadlineRule): string {
  const ts = parseDeadlineTimestamp(rule);
  if (ts === null || !rule) return '';
  const tzLabel = rule.timezoneOffset === '+00:00' ? 'UTC' : `GMT${rule.timezoneOffset.replace(':00', '')}`;
  const [y, m, d] = rule.date.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthName = months[(m || 1) - 1] || '';
  const timePart = rule.time || '23:59';
  return `${d} ${monthName} ${y}, ${timePart} (${tzLabel})`;
}

export interface DeadlineEvaluationStatus {
  isConfigured: boolean;
  isPassed: boolean;
  isBlocked: boolean;
  timestampMs: number | null;
  formattedDeadline: string;
  closedMessage: string;
}

export function getDeadlineStatus(
  rule?: DeadlineRule,
  fallbackMessage = 'This deadline has passed.',
  nowMs = Date.now()
): DeadlineEvaluationStatus {
  const timestampMs = parseDeadlineTimestamp(rule);
  const isConfigured = Boolean(rule?.enabled && timestampMs !== null);
  const isPassed = isConfigured && timestampMs !== null ? nowMs > timestampMs : false;
  const isBlocked = Boolean(isConfigured && rule?.enforceBlock && isPassed);

  return {
    isConfigured,
    isPassed,
    isBlocked,
    timestampMs,
    formattedDeadline: isConfigured ? formatDeadlineDisplay(rule) : '',
    closedMessage: (rule?.closedMessage || '').trim() || fallbackMessage
  };
}
