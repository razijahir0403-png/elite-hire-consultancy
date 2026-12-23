export const DATA_PROCESS_KEYS = [
  'authentication',
  'affiliation',
  'slaCancellation',
  'onHold',
  'dataReceived',
  'dataDispute',
  'urgentRequest',
  'portalIssue',
];

export const DATA_PROCESS_LABELS = {
  authentication: 'Authentication',
  affiliation: 'Affiliation',
  slaCancellation: 'SLA Cancellation',
  onHold: 'On Hold',
  dataReceived: 'Data Received',
  dataDispute: 'Data Dispute',
  urgentRequest: 'Urgent Request',
  portalIssue: 'Portal Issue',
};

export const DATA_PROCESS_DESCS = {
  authentication: 'Identity verification completed',
  affiliation: 'Candidate affiliation verified',
  slaCancellation: 'SLA cancellation applied',
  onHold: 'Record processing temporarily on hold',
  dataReceived: 'Required data has been received',
  dataDispute: 'Data under dispute or review',
  urgentRequest: 'High-priority request flagged for action',
  portalIssue: 'Portal-related issue reported',
};

export const DATA_PROCESS_LIST = DATA_PROCESS_KEYS.map((key) => ({
  key,
  label: DATA_PROCESS_LABELS[key],
  desc: DATA_PROCESS_DESCS[key],
}));

export const DATA_PROCESS_FILTER_OPTIONS = [
  { label: 'All Data Processes', value: '' },
  ...DATA_PROCESS_LIST.map((dp) => ({ label: dp.label, value: dp.key })),
];

export const getDataProcessLabel = (key) => DATA_PROCESS_LABELS[key] || key;

export const getDefaultDataProcess = () =>
  DATA_PROCESS_KEYS.reduce((acc, key) => ({ ...acc, [key]: false }), {});
