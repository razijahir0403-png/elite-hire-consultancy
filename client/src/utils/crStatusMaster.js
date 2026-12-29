export const CR_STATUS = {
  DATA_UPLOADED: 1,
  ON_HOLD: 2,
  EMAIL_SENT: 3,
  SENT_FOLLOWUP_MESSAGE: 4,
  VFP_COMPLETED: 5,
  DOC_VERIFIED: 6,
  REQ_DOC_RECEIVED: 7,
  UR_REQUEST: 8,
  CANCELLED: 9,
  COMPLETED: 10,
  PAYMENT_COMPLETED: 11,
  URGENT_REQUEST: 12,
};

export const CR_STATUS_MAP = {
  1: 'Data Uploaded',
  2: 'On-Hold',
  3: 'Email Sent',
  4: 'Sent Followup Message',
  5: 'VFP Completed',
  6: 'Doc Verified',
  7: 'Req Doc Received',
  8: 'UR-Request',
  9: 'Cancelled',
  10: 'Completed',
  11: 'Payment Completed',
  12: 'Urgent Request',
};

export const CR_KEY_TO_CODE = {
  dataUploaded: 1,
  onHold: 2,
  emailSent: 3,
  sentFollowupMessage: 4,
  vfpCompleted: 5,
  docVerified: 6,
  reqDocReceived: 7,
  urRequest: 8,
  cancelled: 9,
  completed: 10,
  paymentCompleted: 11,
  urgentRequest: 12,
};

export const CR_CODE_TO_KEY = {
  1: 'dataUploaded',
  2: 'onHold',
  3: 'emailSent',
  4: 'sentFollowupMessage',
  5: 'vfpCompleted',
  6: 'docVerified',
  7: 'reqDocReceived',
  8: 'urRequest',
  9: 'cancelled',
  10: 'completed',
  11: 'paymentCompleted',
  12: 'urgentRequest',
};

export const CR_LABEL_TO_CODE = {
  'data uploaded': 1,
  'on-hold': 2,
  'onhold': 2,
  'email sent': 3,
  'sent followup message': 4,
  'vfp completed': 5,
  'doc verified': 6,
  'req doc received': 7,
  'req doc submitted': 7,
  'ur-request': 8,
  'urrequest': 8,
  'cancelled': 9,
  'completed': 10,
  'payment completed': 11,
  'urgent request': 12,
};

export const CR_STATUS_OPTIONS = [
  { value: 1, label: 'Data Uploaded', key: 'dataUploaded', desc: 'Candidate sourcing data uploaded' },
  { value: 2, label: 'On-Hold', key: 'onHold', desc: 'Pipeline action temporarily placed on hold' },
  { value: 3, label: 'Email Sent', key: 'emailSent', desc: 'Verification or communication email dispatched' },
  { value: 4, label: 'Sent Followup Message', key: 'sentFollowupMessage', desc: 'Follow-up notification forwarded' },
  { value: 5, label: 'VFP Completed', key: 'vfpCompleted', desc: 'Verification form process completed' },
  { value: 6, label: 'Doc Verified', key: 'docVerified', desc: 'Credentials verified' },
  { value: 7, label: 'Req Doc Received', key: 'reqDocReceived', desc: 'Required documentation received' },
  { value: 8, label: 'UR-Request', key: 'urRequest', desc: 'Under review or university request initiated' },
  { value: 9, label: 'Cancelled', key: 'cancelled', desc: 'Sourcing action or pipeline status cancelled' },
  { value: 10, label: 'Completed', key: 'completed', desc: 'All requirements verified and fulfilled' },
  { value: 11, label: 'Payment Completed', key: 'paymentCompleted', desc: 'Payment has been completed successfully' },
  { value: 12, label: 'Urgent Request', key: 'urgentRequest', desc: 'High-priority sourcing request requiring immediate attention' },
];

export const ANALYTICS_CONDITIONS = [
  { key: 'authentication', label: 'Authentication', desc: 'Candidate authentication and identity verification completed' },
  { key: 'affiliation', label: 'Affiliation', desc: 'Candidate affiliation or eligibility verified' },
  { key: 'slaCancellation', label: 'SLA Cancellation', desc: 'Service level agreement cancellation requested or processed' },
  { key: 'onHold', label: 'On Hold', desc: 'Pipeline action temporarily placed on hold with a deadline' },
  { key: 'dataReceived', label: 'Data Received', desc: 'Required sourcing data has been received' },
  { key: 'dataDispute', label: 'Data Dispute', desc: 'Dispute regarding received or pending data raised' },
  { key: 'urgentRequest', label: 'Urgent Request', desc: 'High-priority request requiring immediate attention' },
  { key: 'portalIssue', label: 'Portal Issue', desc: 'Portal or link issue blocking progress' },
  { key: 'duplicate', label: 'Duplicate', desc: 'Duplicate candidate or sourcing record detected' },
  { key: 'dispatchingSource', label: 'Dispatching Source', desc: 'Record is being dispatched to a new sourcing source' },
];

export const ANALYTICS_CONDITION_KEYS = ANALYTICS_CONDITIONS.map((condition) => condition.key);

export const ANALYTICS_CONDITION_LABELS = ANALYTICS_CONDITIONS.reduce((acc, condition) => {
  acc[condition.key] = condition.label;
  return acc;
}, {});

export const getAnalyticsConditionLabel = (key) => ANALYTICS_CONDITION_LABELS[key] || key;

export const getEnabledConditionLabels = (record) => {
  const enabled = (record?.conditionChecklist || []).filter((entry) => entry.enabled);
  if (enabled.length === 0) return '-';
  return enabled.map((entry) => ANALYTICS_CONDITION_LABELS[entry.key] || entry.key).join(', ');
};

/**
 * Safely convert any status input (number, string, label, condition key) to numeric code (1-11)
 * Returns null if not mapped or invalid
 */
export const toCrStatusCode = (input) => {
  if (input === null || input === undefined || input === '' || input === 'NA' || input === 'na') {
    return null;
  }

  // If already a valid number 1-12
  if (typeof input === 'number' && Number.isInteger(input) && input >= 1 && input <= 12) {
    return input;
  }

  const str = String(input).trim();
  const num = parseInt(str, 10);
  if (!isNaN(num) && Number.isInteger(num) && num >= 1 && num <= 12 && String(num) === str) {
    return num;
  }

  // Lookup in label mapping
  const normalized = str.toLowerCase();
  if (CR_LABEL_TO_CODE[normalized] !== undefined) {
    return CR_LABEL_TO_CODE[normalized];
  }

  // Lookup in condition key mapping
  if (CR_KEY_TO_CODE[str] !== undefined) {
    return CR_KEY_TO_CODE[str];
  }

  return null;
};

/**
 * Get human-readable CR Status label. Returns 'NA' if no status is active.
 * Ensures UI never displays raw numbers.
 */
export const getCrStatusLabel = (input) => {
  const code = toCrStatusCode(input);
  if (code && CR_STATUS_MAP[code]) {
    return CR_STATUS_MAP[code];
  }
  return 'NA';
};

/**
 * Get condition key for given code or label
 */
export const getCrStatusKey = (input) => {
  const code = toCrStatusCode(input);
  if (code && CR_CODE_TO_KEY[code]) {
    return CR_CODE_TO_KEY[code];
  }
  return null;
};

