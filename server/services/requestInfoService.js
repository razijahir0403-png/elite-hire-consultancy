const fs = require('fs');
const path = require('path');
const RequestInfo = require('../models/RequestInfo');
const {
  resolveAnalyticsDocumentPath,
  buildContentDisposition,
  getMimeType,
} = require('../utils/analyticsDocumentPaths');
const {
  uploadToGridFS,
  streamFromGridFS,
  deleteFromGridFS,
  findGridFSFileByMetadata,
} = require('./gridfsService');
const AppError = require('../utils/AppError');
const {
  RECRUITMENT_STATUS,
  toRecruitmentStatusCode,
  RecruitmentStatusLabel,
  isWorkflowStatusHistory,
} = require('../utils/statusMaster');
const {
  CR_STATUS,
  CR_STATUS_MAP,
  CR_KEY_TO_CODE,
  CR_CODE_TO_KEY,
  CR_LABEL_TO_CODE,
  CR_STATUS_OPTIONS,
  ANALYTICS_CONDITIONS,
  ANALYTICS_CONDITION_KEYS,
  getAnalyticsConditionLabel,
  toCrStatusCode,
  getCrStatusLabel,
  getCrStatusKey,
} = require('../utils/crStatusMaster');
const {
  generateNextIdNumber,
  isDuplicateKeyError,
  MAX_GENERATION_ATTEMPTS,
} = require('../utils/idNumberGenerator');
const { getAgeDateRange, calculateAgeInDays } = require('../utils/ageFilterHelper');

const normalizeConditionChecklist = (items) => {
  const byKey = new Map();
  if (Array.isArray(items)) {
    items.forEach((item) => {
      if (!item || !ANALYTICS_CONDITION_KEYS.includes(item.key)) return;
      byKey.set(item.key, {
        key: item.key,
        enabled: item.enabled === true || item.enabled === 'true',
        reason: String(item.reason || ''),
        updatedAt: item.updatedAt ? new Date(item.updatedAt) : new Date(),
      });
    });
  }
  return ANALYTICS_CONDITIONS.map((condition) => {
    const saved = byKey.get(condition.key);
    return saved
      ? { key: condition.key, enabled: saved.enabled, reason: saved.reason, updatedAt: saved.updatedAt }
      : { key: condition.key, enabled: false, reason: '', updatedAt: new Date() };
  });
};

const prepareConditionChecklist = (items) => {
  if (!Array.isArray(items)) {
    throw new AppError('Invalid conditions payload.', 400);
  }

  const byKey = new Map();

  items.forEach((item) => {
    if (!item || !ANALYTICS_CONDITION_KEYS.includes(item.key)) {
      throw new AppError('Invalid condition in checklist.', 400);
    }
    const enabled = item.enabled === true || item.enabled === 'true';
    const reason = String(item.reason || '').trim();

    if (enabled) {
      if (!reason) {
        throw new AppError(`Reason is mandatory for "${getAnalyticsConditionLabel(item.key)}" condition.`, 400);
      }
    }

    // Enabled conditions are persisted with their reasons; disabled conditions are cleared.
    byKey.set(item.key, { key: item.key, enabled, reason: enabled ? reason : '', updatedAt: new Date() });
  });

  return ANALYTICS_CONDITIONS.map((condition) => byKey.get(condition.key) || {
    key: condition.key,
    enabled: false,
    reason: '',
    updatedAt: new Date(),
  });
};

const normalizeRequestRecord = (doc) => {
  if (!doc) return doc;
  const data = doc.toObject ? doc.toObject() : { ...doc };
  const obj = { ...data };
  obj.id = obj._id;
  obj.status = toRecruitmentStatusCode(obj.status);
  obj.ageInDays = calculateAgeInDays(obj.createdAt);

  if (Array.isArray(obj.statusHistory)) {
    obj.statusHistory = obj.statusHistory.map((item) => ({
      ...(item.toObject ? item.toObject() : item),
      status: toRecruitmentStatusCode(item.status),
    }));
  }

  // Derive numeric status code (1-10 or null)
  let crStatusCode = toCrStatusCode(obj.crStatus);
  if (!crStatusCode && obj.activeCondition) {
    crStatusCode = toCrStatusCode(obj.activeCondition);
  }
  if (!crStatusCode && obj.conditionsRequired && typeof obj.conditionsRequired === 'object') {
    const trueKey = Object.keys(CR_KEY_TO_CODE).find((k) => Boolean(obj.conditionsRequired[k]));
    if (trueKey) {
      crStatusCode = CR_KEY_TO_CODE[trueKey];
    }
  }

  // Synchronize conditionsRequired with single active condition (mutually exclusive)
  const conditionsRequired = {};
  Object.keys(CR_KEY_TO_CODE).forEach((k) => {
    conditionsRequired[k] = crStatusCode ? CR_KEY_TO_CODE[k] === crStatusCode : false;
  });
  obj.conditionsRequired = conditionsRequired;

  // Stored numeric status is converted to corresponding status name for UI display
  obj.crStatusCode = crStatusCode; // 1-10 or null
  obj.crStatus = crStatusCode ? getCrStatusLabel(crStatusCode) : 'NA'; // Human-readable label (never raw number in UI)
  obj.activeCondition = crStatusCode ? getCrStatusLabel(crStatusCode) : '';
  obj.onHoldDeadline = obj.onHoldDeadline || null;
  obj.conditionChecklist = normalizeConditionChecklist(obj.conditionChecklist);

  obj.remarks = obj.remarks || '';
  obj.remarksHistory = Array.isArray(obj.remarksHistory) ? obj.remarksHistory : [];

  const reqLet = obj.requestLetter || {};
  const reqLetGridfsId = reqLet.gridfsId ? String(reqLet.gridfsId) : '';
  obj.requestLetter = {
    fileName: reqLet.fileName || reqLet.name || '',
    name: reqLet.name || reqLet.fileName || '',
    originalName: reqLet.originalName || reqLet.fileName || reqLet.name || '',
    fileUrl: reqLet.fileUrl || reqLet.path || '',
    path: reqLet.path || reqLet.fileUrl || '',
    fileId: reqLetGridfsId,
    gridfsId: reqLetGridfsId,
    contentType: reqLet.contentType || '',
    storageType: reqLetGridfsId ? 'gridfs' : (reqLet.fileUrl || reqLet.path ? 'local' : ''),
    fileSize: reqLet.fileSize || reqLet.size || 0,
    size: reqLet.size || reqLet.fileSize || 0,
    uploadedAt: reqLet.uploadedAt || null,
    uploadedBy: reqLet.uploadedBy || '',
  };

  const urlLet = obj.urlLetter || {};
  const urlLetGridfsId = urlLet.gridfsId ? String(urlLet.gridfsId) : '';
  obj.urlLetter = {
    fileName: urlLet.fileName || urlLet.name || '',
    name: urlLet.name || urlLet.fileName || '',
    originalName: urlLet.originalName || urlLet.fileName || urlLet.name || '',
    fileUrl: urlLet.fileUrl || urlLet.path || '',
    path: urlLet.path || urlLet.fileUrl || '',
    fileId: urlLetGridfsId,
    gridfsId: urlLetGridfsId,
    contentType: urlLet.contentType || '',
    storageType: urlLetGridfsId ? 'gridfs' : (urlLet.fileUrl || urlLet.path ? 'local' : ''),
    fileSize: urlLet.fileSize || urlLet.size || 0,
    size: urlLet.size || urlLet.fileSize || 0,
    uploadedAt: urlLet.uploadedAt || null,
    uploadedBy: urlLet.uploadedBy || '',
  };

  const compProf = obj.companyProfile || {};
  const compProfGridfsId = compProf.gridfsId ? String(compProf.gridfsId) : '';
  obj.companyProfile = {
    fileName: compProf.fileName || compProf.originalName || compProf.name || '',
    originalName: compProf.originalName || compProf.fileName || compProf.name || '',
    name: compProf.name || compProf.fileName || compProf.originalName || '',
    fileType: compProf.fileType || '',
    fileUrl: compProf.fileUrl || compProf.path || '',
    path: compProf.path || compProf.fileUrl || '',
    fileId: compProfGridfsId,
    gridfsId: compProfGridfsId,
    contentType: compProf.contentType || '',
    storageType: compProfGridfsId ? 'gridfs' : (compProf.fileUrl || compProf.path ? 'local' : ''),
    fileSize: compProf.fileSize || compProf.size || 0,
    size: compProf.size || compProf.fileSize || 0,
    uploadedAt: compProf.uploadedAt || null,
    uploadedBy: compProf.uploadedBy || '',
    recordId: compProf.recordId || obj._id || null,
  };

  return obj;
};

const DEFAULT_EXCLUDED_CONDITION_KEYS = ['duplicate', 'dispatchingSource'];

const buildConditionQuery = (condition = '', queue = '') => {
  const excludedCondition = {
    conditionChecklist: {
      $elemMatch: {
        key: { $in: DEFAULT_EXCLUDED_CONDITION_KEYS },
        enabled: true,
      },
    },
  };
  const isInProgressQueue = queue === 'In Progress';

  if (condition && ANALYTICS_CONDITION_KEYS.includes(condition)) {
    if (DEFAULT_EXCLUDED_CONDITION_KEYS.includes(condition)) {
      return { conditionChecklist: { $elemMatch: { key: condition, enabled: true } } };
    }

    if (isInProgressQueue) {
      return {
        conditionChecklist: { $elemMatch: { key: condition, enabled: true } },
        $nor: [excludedCondition],
      };
    }

    return { conditionChecklist: { $elemMatch: { key: condition, enabled: true } } };
  }

  return isInProgressQueue ? { $nor: [excludedCondition] } : {};
};

const buildListQuery = ({ search = '', status = '', domain = '', location = '', age = '', condition = '', queue = '' }) => {
  const query = {};

  if (search) {
    query.$or = [
      { idnumber: { $regex: search, $options: 'i' } },
      { companyName: { $regex: search, $options: 'i' } },
      { domain: { $regex: search, $options: 'i' } },
      { location: { $regex: search, $options: 'i' } },
      { resourcePerson: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { contactNumber: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
  }

  if (status !== '' && status !== undefined && status !== null) {
    const statusValues = String(status)
      .split(',')
      .map((s) => toRecruitmentStatusCode(s.trim()))
      .filter((n) => Number.isInteger(n));
    if (statusValues.length === 1) {
      query.status = statusValues[0];
    } else if (statusValues.length > 1) {
      query.status = { $in: statusValues };
    }
  }
  if (location) query.location = location;

  if (age) {
    const ageQuery = getAgeDateRange(age);
    if (ageQuery) {
      query.createdAt = ageQuery;
    }
  }

  // Conditions Required filter: match records where the selected condition is currently enabled.
  // Duplicate/Dispatching Source are excluded only when the In-Progress Queue is active;
  // selecting one of those conditions displays its matching records.
  Object.assign(query, buildConditionQuery(condition, queue));

  return query;
};

const getRequestInfos = async (queryParams) => {
  const {
    page = 1,
    limit = 10,
    search = '',
    status = '',
    location = '',
    age = '',
    condition = '',
    queue = '',
    sortBy = 'updatedOn',
    sortOrder = 'desc',
  } = queryParams;

  const query = buildListQuery({ search, status, location, age, condition, queue });
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const skip = (pageNum - 1) * limitNum;
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  const [records, totalRecords] = await Promise.all([
    RequestInfo.find(query).sort(sort).skip(skip).limit(limitNum).lean(),
    RequestInfo.countDocuments(query),
  ]);

  return {
    records: records.map(normalizeRequestRecord),
    pagination: {
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(totalRecords / limitNum) || 1,
      totalRecords,
    },
  };
};

const ANALYTICS_QUEUE_MAP = {
  Novation: [30, 1],
  'In Progress': [0, 2, 3, 5, 6, 7, 8, 12, 14, 16, 19, 20, 21, 26, 29, 32, 33, 34],
  Cancellation: [15, 18],
  'Need Help': [22],
  Documentation: [25],
  Completed: [13],
  'Required Session': [27, 28],
};

const getAnalyticsQueueCounts = async () => {
  const counts = {};

  for (const [queue, statusCodes] of Object.entries(ANALYTICS_QUEUE_MAP)) {
    counts[queue] = await RequestInfo.countDocuments({
      status: { $in: statusCodes },
      ...buildConditionQuery('', queue),
    });
  }
  return counts;
};

const getRequestInfoById = async (id) => {
  const record = await RequestInfo.findById(id).lean();
  if (!record) {
    throw new AppError('Record not found', 404);
  }
  return normalizeRequestRecord(record);
};

const createRequestInfo = async (body, editorName) => {
  const {
    idnumber: _clientId,
    companyName,
    domain,
    location,
    email,
    contactNumber,
    resourcePerson,
    portalLink,
    description = 'Initial record creation',
  } = body;

  const statusCode = RECRUITMENT_STATUS.NEW_INFO;
  const historyItem = {
    status: statusCode,
    description: description || 'Record created with initial status: New Info',
    updatedBy: editorName,
    updatedOn: new Date(),
    eventType: 'workflow_status',
  };

  const duplicate = await RequestInfo.findOne({
    companyName: new RegExp(`^${companyName.trim()}$`, 'i'),
    domain: new RegExp(`^${domain.trim()}$`, 'i'),
  });
  if (duplicate) {
    throw new AppError('A record with this Company Name and Domain already exists.', 409);
  }

  const recordPayload = {
    companyName,
    domain,
    location,
    email: email ? String(email).trim().toLowerCase() : '',
    contactNumber: contactNumber || '',
    resourcePerson: resourcePerson ? String(resourcePerson).trim() : '',
    portalLink,
    status: statusCode,
    description: description || 'Initial record creation',
    updatedBy: editorName,
    updatedOn: new Date(),
    statusHistory: [historyItem],
  };

  for (let attempt = 1; attempt <= MAX_GENERATION_ATTEMPTS; attempt += 1) {
    const idnumber = await generateNextIdNumber();
    try {
      const record = await RequestInfo.create({ idnumber, ...recordPayload });
      return normalizeRequestRecord(record);
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        console.warn(
          `[RequestInfo] Duplicate idnumber "${idnumber}" on create (attempt ${attempt}/${MAX_GENERATION_ATTEMPTS}). Retrying with next sequence.`
        );
        if (attempt === MAX_GENERATION_ATTEMPTS) {
          throw new AppError(
            'Unable to assign a unique record ID after multiple attempts. Please try again.',
            409
          );
        }
        continue;
      }
      throw err;
    }
  }

  throw new AppError('Unable to assign a unique record ID. Please try again.', 409);
};

const updateRequestInfo = async (id, body, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }

  const {
    idnumber,
    companyName,
    domain,
    location,
    email,
    contactNumber,
    resourcePerson,
    portalLink,
    description,
  } = body;

  if (idnumber && idnumber !== record.idnumber) {
    const exists = await RequestInfo.findOne({ idnumber }).lean();
    if (exists) {
      throw new AppError('Record with this ID number already exists', 400);
    }
    record.idnumber = idnumber;
  }

  if (companyName !== undefined || domain !== undefined) {
    const newCompanyName = companyName !== undefined ? companyName : record.companyName;
    const newDomain = domain !== undefined ? domain : record.domain;

    const duplicate = await RequestInfo.findOne({
      _id: { $ne: id },
      companyName: new RegExp(`^${newCompanyName.trim()}$`, 'i'),
      domain: new RegExp(`^${newDomain.trim()}$`, 'i'),
    });

    if (duplicate) {
      throw new AppError('A record with this Company Name and Domain already exists.', 409);
    }
  }

  if (companyName !== undefined) record.companyName = companyName;
  if (domain) record.domain = domain;
  if (location) record.location = location;
  if (email !== undefined) record.email = email ? String(email).trim().toLowerCase() : '';
  if (contactNumber !== undefined) record.contactNumber = contactNumber || '';
  if (resourcePerson !== undefined) record.resourcePerson = resourcePerson ? String(resourcePerson).trim() : '';
  if (portalLink !== undefined) record.portalLink = portalLink;
  if (description !== undefined) record.description = String(description).trim();
  if (body.crStatus !== undefined) record.crStatus = String(body.crStatus).trim();
  if (body.remarks !== undefined) record.remarks = String(body.remarks).trim();

  record.updatedBy = editorName;
  record.updatedOn = new Date();

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

const softDeleteRequestInfo = async (id) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }
  await record.softDelete();
  return { message: 'Record removed successfully' };
};

const updateRequestStatus = async (id, { status, description }, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }

  const statusCode = toRecruitmentStatusCode(status);
  const historyItem = {
    status: statusCode,
    description,
    updatedBy: editorName,
    updatedOn: new Date(),
    eventType: 'workflow_status',
  };

  record.status = statusCode;
  record.description = description;
  record.updatedBy = editorName;
  record.updatedOn = new Date();
  record.statusHistory.push(historyItem);

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

const getStatusHistory = async (id, { all = false } = {}) => {
  const record = await RequestInfo.findById(id).select('statusHistory').lean();
  if (!record) {
    throw new AppError('Record not found', 404);
  }
  const history = Array.isArray(record.statusHistory) ? record.statusHistory : [];
  const filtered = all
    ? history
    : history.filter(
        (item) => isWorkflowStatusHistory(item) || item?.eventType === 'cr_status_update' || item?.eventType === 'conditions_update' || item?.eventType === 'message_dispatch_updated'
      );
  const mapped = filtered.map((item) => {
    const raw = item.toObject ? item.toObject() : { ...item };
    const statusCode = toRecruitmentStatusCode(raw.status);
    return {
      ...raw,
      _id: raw._id ? String(raw._id) : undefined,
      id: raw._id ? String(raw._id) : raw.id,
      status: statusCode,
      statusLabel: RecruitmentStatusLabel[statusCode] || 'Unknown',
    };
  });
  mapped.sort((a, b) => new Date(b.updatedOn || 0) - new Date(a.updatedOn || 0));
  return mapped;
};

const uploadRequestLetter = async (id, file, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }
  if (!file) {
    throw new AppError('Please select a file to upload', 400);
  }
  if (file.size > 150 * 1024) {
    throw new AppError('File size must not exceed 150 KB.', 400);
  }

  // Delete previous GridFS file if it exists
  const previousGridfsId = record.requestLetter?.gridfsId;
  if (previousGridfsId) {
    try { await deleteFromGridFS(previousGridfsId); } catch (e) {
      console.warn('[uploadRequestLetter] Could not delete previous GridFS file:', e.message);
    }
  }

  // Upload to GridFS
  const gridfsResult = await uploadToGridFS(file.buffer, file.originalname, file.mimetype, {
    recordId: record._id.toString(),
    documentType: 'request-letter',
    uploadedBy: editorName,
  });

  record.requestLetter = {
    fileName: file.originalname,
    name: file.originalname,
    fileUrl: '',
    path: '',
    gridfsId: gridfsResult.gridfsId,
    contentType: gridfsResult.contentType,
    fileSize: file.size,
    size: file.size,
    uploadedAt: new Date(),
    uploadedBy: editorName,
  };

  record.updatedBy = editorName;
  record.updatedOn = new Date();

  // Record audit history entry
  record.statusHistory = record.statusHistory || [];
  record.statusHistory.push({
    status: record.status || 0,
    description: `Request Letter uploaded: ${file.originalname}`,
    eventType: 'document_upload',
    updatedBy: editorName,
    updatedOn: new Date(),
  });

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

const uploadUrlLetter = async (id, file, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }
  if (!file) {
    throw new AppError('Please select a file to upload', 400);
  }
  if (file.size > 150 * 1024) {
    throw new AppError('File size must not exceed 150 KB.', 400);
  }

  // Delete previous GridFS file if it exists
  const previousGridfsId = record.urlLetter?.gridfsId;
  if (previousGridfsId) {
    try { await deleteFromGridFS(previousGridfsId); } catch (e) {
      console.warn('[uploadUrlLetter] Could not delete previous GridFS file:', e.message);
    }
  }

  // Upload to GridFS
  const gridfsResult = await uploadToGridFS(file.buffer, file.originalname, file.mimetype, {
    recordId: record._id.toString(),
    documentType: 'url-letter',
    uploadedBy: editorName,
  });

  record.urlLetter = {
    fileName: file.originalname,
    name: file.originalname,
    fileUrl: '',
    path: '',
    gridfsId: gridfsResult.gridfsId,
    contentType: gridfsResult.contentType,
    fileSize: file.size,
    size: file.size,
    uploadedAt: new Date(),
    uploadedBy: editorName,
  };

  record.updatedBy = editorName;
  record.updatedOn = new Date();

  // Record audit history entry
  record.statusHistory = record.statusHistory || [];
  record.statusHistory.push({
    status: record.status || 0,
    description: `URL Letter uploaded: ${file.originalname}`,
    eventType: 'document_upload',
    updatedBy: editorName,
    updatedOn: new Date(),
  });

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

const uploadCompanyProfile = async (id, file, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }
  if (!file) {
    throw new AppError('Please select a file to upload', 400);
  }
  if (file.size > 150 * 1024) {
    throw new AppError('File size must not exceed 150 KB.', 400);
  }

  // Delete previous GridFS file if it exists
  const previousGridfsId = record.companyProfile?.gridfsId;
  if (previousGridfsId) {
    try { await deleteFromGridFS(previousGridfsId); } catch (e) {
      console.warn('[uploadCompanyProfile] Could not delete previous GridFS file:', e.message);
    }
  }

  const fileType = file.mimetype || (file.originalname || '').split('.').pop().toLowerCase();

  // Upload to GridFS
  const gridfsResult = await uploadToGridFS(file.buffer, file.originalname, file.mimetype, {
    recordId: record._id.toString(),
    documentType: 'company-profile',
    uploadedBy: editorName,
  });

  record.companyProfile = {
    fileName: file.originalname,
    originalName: file.originalname,
    name: file.originalname,
    fileType: fileType,
    fileUrl: '',
    path: '',
    gridfsId: gridfsResult.gridfsId,
    contentType: gridfsResult.contentType,
    fileSize: file.size,
    size: file.size,
    uploadedAt: new Date(),
    uploadedBy: editorName,
    recordId: record._id,
  };

  record.updatedBy = editorName;
  record.updatedOn = new Date();

  // Record audit history entry
  record.statusHistory = record.statusHistory || [];
  record.statusHistory.push({
    status: record.status || 0,
    description: `Company Profile document uploaded: ${file.originalname}`,
    eventType: 'document_upload',
    updatedBy: editorName,
    updatedOn: new Date(),
  });

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

const updateConditions = async (id, payload = {}, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }

  // Multi-condition Conditions Required checklist (Analytics Info)
  if (Array.isArray(payload.conditionChecklist)) {
    const checklist = prepareConditionChecklist(payload.conditionChecklist);
    const onHoldEnabled = checklist.some((entry) => entry.key === 'onHold' && entry.enabled);

    let deadlineDate = null;
    if (onHoldEnabled) {
      if (!payload.onHoldDeadline) {
        throw new AppError('Deadline date is mandatory when On Hold is enabled.', 400);
      }
      deadlineDate = new Date(payload.onHoldDeadline);
      if (isNaN(deadlineDate.getTime())) {
        throw new AppError('Please provide a valid deadline date for On Hold.', 400);
      }
    }

    record.conditionChecklist = checklist;
    record.onHoldDeadline = deadlineDate;
    record.updatedBy = editorName;
    record.updatedOn = new Date();

    const enabled = checklist.filter((entry) => entry.enabled);
    const summary = enabled.length === 0
      ? 'Conditions Required cleared.'
      : `Conditions Required updated: ${enabled
        .map((entry) => `${getAnalyticsConditionLabel(entry.key)} — ${entry.reason}`)
        .join(' | ')}${onHoldEnabled ? ` (On Hold deadline: ${deadlineDate.toISOString().slice(0, 10)})` : ''}`;

    record.statusHistory = record.statusHistory || [];
    record.statusHistory.push({
      status: record.status || 0,
      description: summary,
      eventType: 'conditions_update',
      updatedBy: editorName,
      updatedOn: new Date(),
      conditionChecklist: checklist,
    });

    const saved = await record.save();
    return normalizeRequestRecord(saved);
  }

  // Legacy single-select CR status logic (unchanged)
  let statusCode = null;

  if (payload.crStatus !== undefined && payload.crStatus !== null && payload.crStatus !== '') {
    statusCode = toCrStatusCode(payload.crStatus);
    if (!statusCode && payload.crStatus !== 'NA') {
      throw new AppError('Invalid CR Status. Value must be an integer between 1 and 12.', 400);
    }
  } else if (payload.activeCondition !== undefined && payload.activeCondition !== null) {
    const raw = String(payload.activeCondition).trim();
    if (raw && raw !== 'NA') {
      statusCode = toCrStatusCode(raw);
      if (!statusCode) {
        throw new AppError(`Invalid condition: ${raw}`, 400);
      }
    }
  } else if (payload.conditionsRequired && typeof payload.conditionsRequired === 'object') {
    const trueKeys = Object.entries(payload.conditionsRequired)
      .filter(([k, v]) => Boolean(v) && CR_KEY_TO_CODE[k])
      .map(([k]) => k);

    if (trueKeys.length > 1) {
      throw new AppError('Only one condition can be active at a time.', 400);
    }

    if (trueKeys.length === 1) {
      statusCode = CR_KEY_TO_CODE[trueKeys[0]];
    }
  }

  // Validate On-Hold mandatory deadline date (On-Hold is code 2)
  let deadlineDate = null;
  if (statusCode === 2) {
    if (!payload.onHoldDeadline) {
      throw new AppError('Deadline date is mandatory when On-Hold condition is selected.', 400);
    }
    deadlineDate = new Date(payload.onHoldDeadline);
    if (isNaN(deadlineDate.getTime())) {
      throw new AppError('Please provide a valid deadline date for On-Hold status.', 400);
    }
  }

  // Prepare updated conditionsRequired object (mutually exclusive)
  const updatedConditions = {};
  Object.keys(CR_KEY_TO_CODE).forEach((k) => {
    updatedConditions[k] = statusCode ? CR_KEY_TO_CODE[k] === statusCode : false;
  });

  const activeLabel = statusCode ? getCrStatusLabel(statusCode) : '';

  record.conditionsRequired = updatedConditions;
  record.activeCondition = activeLabel;
  // Strictly store numeric status value (1-10 or null) in database
  record.crStatus = statusCode;
  record.onHoldDeadline = deadlineDate;
  record.updatedBy = editorName;
  record.updatedOn = new Date();

  // Record history ONLY when a CR Status toggle is switched ON (statusCode set).
  // Switching a toggle OFF (statusCode null) must NOT create any history record.
  if (statusCode) {
    record.statusHistory = record.statusHistory || [];
    record.statusHistory.push({
      status: record.status || 0,
      description: activeLabel,
      eventType: 'cr_status_update',
      updatedBy: editorName,
      updatedOn: new Date(),
      crStatus: statusCode,
    });
  }

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

const updateRemarks = async (id, remarks, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }

  const remarkText = String(remarks !== undefined ? remarks : '').trim();
  record.remarks = remarkText;
  if (remarkText) {
    record.remarksHistory = record.remarksHistory || [];
    record.remarksHistory.push({
      remark: remarkText,
      crStatus: toCrStatusCode(record.crStatus),
      updatedBy: editorName,
      updatedOn: new Date(),
    });
  }
  record.updatedBy = editorName;
  record.updatedOn = new Date();

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

const updateCrStatus = async (id, payload, editorName, file) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }

  let rawStatus;
  let remarkText;

  if (typeof payload === 'object' && payload !== null) {
    rawStatus = payload.crStatus !== undefined ? payload.crStatus : payload.status;
    remarkText = payload.remarks !== undefined ? payload.remarks : payload.description;
  } else {
    rawStatus = payload;
  }

  let statusCode = null;
  if (rawStatus !== undefined && rawStatus !== null && rawStatus !== '') {
    statusCode = toCrStatusCode(rawStatus);
    if (!statusCode && rawStatus !== 'NA') {
      throw new AppError('CR Status must be an integer between 1 and 12.', 400);
    }
  }

  const activeLabel = statusCode ? getCrStatusLabel(statusCode) : '';

  // Store numeric status value (1-10 or null) in database
  record.crStatus = statusCode;
  record.activeCondition = activeLabel;

  // Synchronize conditionsRequired
  const updatedConditions = {};
  Object.keys(CR_KEY_TO_CODE).forEach((k) => {
    updatedConditions[k] = statusCode ? CR_KEY_TO_CODE[k] === statusCode : false;
  });
  record.conditionsRequired = updatedConditions;

  // Store remarks if provided
  if (remarkText !== undefined && remarkText !== null) {
    const trimmed = String(remarkText).trim();
    record.remarks = trimmed;
    if (trimmed) {
      record.remarksHistory = record.remarksHistory || [];
      record.remarksHistory.push({
        remark: trimmed,
        crStatus: statusCode,
        updatedBy: editorName,
        updatedOn: new Date(),
      });
    }
  }

  // Record status transition in statusHistory for audit trail visibility
  if (statusCode) {
    record.statusHistory = record.statusHistory || [];
    record.statusHistory.push({
      status: record.status || 0,
      description: `CR Status set to ${activeLabel}${remarkText ? ': ' + String(remarkText).trim() : ''}`,
      eventType: 'cr_status_update',
      updatedBy: editorName,
      updatedOn: new Date(),
      crStatus: statusCode,
    });
  }

  record.updatedBy = editorName;
  record.updatedOn = new Date();

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

const streamAnalyticsDocument = async (id, docType, res, { download = false } = {}) => {
  const record = await RequestInfo.findById(id).lean();
  if (!record) {
    throw new AppError('Analytics record not found', 404);
  }

  const type = String(docType || '').toLowerCase().replace(/[-_]/g, '');
  let docObj = null;
  let defaultName = 'document';

  if (type === 'requestletter') {
    docObj = record.requestLetter;
    defaultName = 'request-letter';
  } else if (type === 'urlletter') {
    docObj = record.urlLetter;
    defaultName = 'url-letter';
  } else if (type === 'companyprofile') {
    docObj = record.companyProfile;
    defaultName = 'company-profile';
  } else {
    throw new AppError('Invalid document type requested', 400);
  }

  if (!docObj) {
    throw new AppError(`No ${docType} document found for this record`, 404);
  }

  // ── GridFS path: stream from MongoDB ──
  if (docObj.gridfsId) {
    const filename = docObj.fileName || docObj.originalName || docObj.name || `${defaultName}`;
    const mimeType = docObj.contentType || getMimeType(filename, 'application/octet-stream');
    return streamFromGridFS(docObj.gridfsId, filename, mimeType, res, download);
  }

  // ── GridFS metadata lookup fallback (for records uploaded to GridFS but missing gridfsId link) ──
  const gridfsFile = await findGridFSFileByMetadata(record._id.toString(), defaultName);
  if (gridfsFile) {
    // Auto-heal: save the found gridfsId back to the parent record
    const fieldKey = type === 'requestletter' ? 'requestLetter'
      : type === 'urlletter' ? 'urlLetter' : 'companyProfile';
    await RequestInfo.updateOne(
      { _id: record._id },
      { $set: {
        [`${fieldKey}.gridfsId`]: gridfsFile._id,
        [`${fieldKey}.contentType`]: gridfsFile.contentType || '',
      } }
    );
    const filename = docObj.fileName || docObj.originalName || docObj.name || gridfsFile.filename || `${defaultName}`;
    const mimeType = gridfsFile.contentType || gridfsFile.metadata?.contentType || getMimeType(filename, 'application/octet-stream');
    return streamFromGridFS(gridfsFile._id, filename, mimeType, res, download);
  }

  // ── Legacy fallback: stream from local filesystem ──
  const storedPath = docObj.path || docObj.fileUrl;
  if (!storedPath) {
    throw new AppError(`No ${docType} document found for this record`, 404);
  }

  const absolutePath = await resolveAnalyticsDocumentPath(storedPath, {
    id: record._id?.toString(),
    docType,
  });

  if (!absolutePath) {
    throw new AppError('Document file not found on server', 404);
  }

  const ext = path.extname(absolutePath);
  const filename = docObj.fileName || docObj.originalName || docObj.name || `${defaultName}${ext}`;
  const mimeType = getMimeType(filename, docObj.fileType || 'application/octet-stream');

  const stat = fs.statSync(absolutePath);

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Disposition', buildContentDisposition(filename, download));
  res.setHeader('Content-Length', stat.size);
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  return new Promise((resolve, reject) => {
    const fileStream = fs.createReadStream(absolutePath);
    fileStream.on('error', (streamError) => {
      console.error(`[AnalyticsDocument] Failed to read ${docType} document`, {
        id: record._id?.toString(),
        storedPath,
        absolutePath,
        error: streamError.message,
      });
      if (!res.headersSent) {
        reject(new AppError('Failed to read document', 500));
      }
    });
    res.on('finish', resolve);
    res.on('error', reject);
    fileStream.pipe(res);
  });
};

const deleteAnalyticsDocument = async (id, docType, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }

  // Normalise docType → field key
  const type = String(docType || '').toLowerCase().replace(/[-_]/g, '');
  let fieldKey = null;
  let docLabel = '';

  if (type === 'requestletter') {
    fieldKey = 'requestLetter';
    docLabel = 'Request Letter';
  } else if (type === 'urlletter') {
    fieldKey = 'urlLetter';
    docLabel = 'URL Letter';
  } else if (type === 'companyprofile') {
    fieldKey = 'companyProfile';
    docLabel = 'Company Profile';
  } else {
    throw new AppError('Invalid document type. Must be request-letter, url-letter, or company-profile.', 400);
  }

  const docObj = record[fieldKey];
  const gridfsId = docObj?.gridfsId;
  const storedPath = docObj?.path || docObj?.fileUrl || '';
  const originalName = docObj?.fileName || docObj?.originalName || docObj?.name || '';

  if (!storedPath && !gridfsId) {
    throw new AppError(`No ${docLabel} document found on this record.`, 404);
  }

  // Delete from GridFS if present
  if (gridfsId) {
    try { await deleteFromGridFS(gridfsId); } catch (e) {
      console.warn(`[deleteAnalyticsDocument] GridFS delete failed:`, e.message);
    }
  }

  // Also try to delete legacy local file (best-effort)
  if (storedPath) {
    try {
      const absolutePath = await resolveAnalyticsDocumentPath(storedPath, { id: record._id?.toString(), docType });
      if (absolutePath) await fs.promises.unlink(absolutePath);
    } catch (unlinkErr) {
      console.warn(`[deleteAnalyticsDocument] File unlink failed (${unlinkErr.code}), clearing DB record anyway`);
    }
  }

  // Clear the sub-document fields in MongoDB
  if (fieldKey === 'companyProfile') {
    record.companyProfile = {
      fileName: '', originalName: '', name: '', fileType: '',
      fileUrl: '', path: '', gridfsId: null, contentType: '',
      fileSize: 0, size: 0, uploadedAt: null, uploadedBy: '', recordId: null,
    };
  } else {
    record[fieldKey] = {
      fileName: '', name: '', fileUrl: '', path: '',
      gridfsId: null, contentType: '',
      fileSize: 0, size: 0, uploadedAt: null, uploadedBy: '',
    };
  }

  record.updatedBy = editorName;
  record.updatedOn = new Date();

  // Record deletion in audit history
  record.statusHistory = record.statusHistory || [];
  record.statusHistory.push({
    status: record.status || 0,
    description: `${docLabel} document deleted${originalName ? `: ${originalName}` : ''}`,
    eventType: 'document_delete',
    updatedBy: editorName,
    updatedOn: new Date(),
  });

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};


const deleteStatusHistory = async (id, historyId) => {
  if (!id || !historyId) {
    throw new AppError('Record ID and History ID are required', 400);
  }
  const record = await RequestInfo.findById(id);
  if (!record) {
    throw new AppError('Record not found', 404);
  }
  const historyIndex = (record.statusHistory || []).findIndex(
    (item, idx) =>
      (item._id && String(item._id) === String(historyId)) ||
      (item.id && String(item.id) === String(historyId)) ||
      (item.updatedOn && String(new Date(item.updatedOn).getTime()) === String(historyId)) ||
      String(idx) === String(historyId)
  );
  if (historyIndex === -1) {
    throw new AppError('Audit history record not found', 404);
  }
  record.statusHistory.splice(historyIndex, 1);
  await record.save();
  return { success: true, message: 'Audit history record deleted successfully.' };
};

const addMessageDispatch = async (id, payload = {}, editorName) => {
  const record = await RequestInfo.findById(id);
  if (!record) throw new AppError('Record not found', 404);

  const senderName = String(payload.senderName || '').trim();
  const templateName = String(payload.templateName || '').trim();
  const messageContent = payload.messageContent ?? '';

  if (!senderName) throw new AppError('Sender name is required.', 400);
  if (!templateName) throw new AppError('Template is required.', 400);
  if (!String(messageContent).trim()) throw new AppError('Message content is required.', 400);

  const description = `Sender Name: ${senderName}\n\n${messageContent}`;

  record.statusHistory = record.statusHistory || [];
  record.statusHistory.push({
    status: record.status || 0,
    description,
    eventType: 'message_dispatch_updated',
    updatedBy: editorName,
    updatedOn: new Date(),
    senderName,
    templateName,
    messageContent,
    requestId: record._id,
  });

  record.updatedBy = editorName;
  record.updatedOn = new Date();

  const saved = await record.save();
  return normalizeRequestRecord(saved);
};

module.exports = {
  getRequestInfos,
  getRequestInfoById,
  createRequestInfo,
  updateRequestInfo,
  softDeleteRequestInfo,
  updateRequestStatus,
  getStatusHistory,
  uploadRequestLetter,
  uploadUrlLetter,
  uploadCompanyProfile,
  updateConditions,
  updateRemarks,
  updateCrStatus,
  addMessageDispatch,
  streamAnalyticsDocument,
  deleteAnalyticsDocument,
  deleteStatusHistory,
  getAnalyticsQueueCounts,
  ANALYTICS_QUEUE_MAP,
};
