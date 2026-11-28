const { google } = require('googleapis');
const gmailService = require('./gmailService');
const { sanitizeEmailHtml } = require('../utils/sanitizeHtml');
const AppError = require('../utils/AppError');

const MAX_RESULTS_DEFAULT = 20;
const MAX_RESULTS_MAX = 500;

const decodeBase64url = (data) => {
  if (!data) return '';
  const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(base64, 'base64').toString('utf8');
};

const getGmailClient = async (userId) => {
  const accessToken = await gmailService.getValidAccessToken(userId);
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.gmail({ version: 'v1', auth });
};

const handleGmailError = (err, context) => {
  console.error(`[Gmail API] ${context}:`, err.message || err);
  if (err.code === 401 || err.message?.includes('invalid_grant') || err.message?.includes('Token has been expired or revoked')) {
    throw new AppError('Gmail authorization expired. Please reconnect your Gmail account.', 401);
  }
  if (err.code === 403 || err.message?.includes('quota')) {
    throw new AppError('Gmail API quota exceeded. Please try again later.', 403);
  }
  if (err.code === 404 || err.message?.includes('not found')) {
    throw new AppError('Gmail message or thread not found.', 404);
  }
  throw new AppError(`Gmail API error: ${err.message || 'Unknown error'}`, 500);
};

const getHeader = (headers, name) => {
  if (!headers) return '';
  const header = headers.find((h) => h.name && h.name.toLowerCase() === name.toLowerCase());
  return header ? header.value : '';
};

const getHeaderList = (headers, name) => {
  if (!headers) return [];
  const value = getHeader(headers, name);
  if (!value) return [];
  return value.split(',').map((v) => v.trim()).filter(Boolean);
};

const extractBodyAndAttachments = (payload) => {
  let plainText = '';
  let html = '';
  const attachments = [];

  if (!payload) return { plainText, html, attachments };

  const walk = (parts) => {
    if (!parts || !Array.isArray(parts)) return;
    for (const part of parts) {
      try {
        const mimeType = part.mimeType || '';
        const body = part.body || {};

        if (part.filename && body.attachmentId) {
          attachments.push({
            attachmentId: body.attachmentId,
            filename: part.filename || 'attachment',
            mimeType: part.mimeType || 'application/octet-stream',
            size: body.size || 0,
          });
        }

        if (mimeType === 'text/plain' && body.data && !plainText) {
          plainText = decodeBase64url(body.data);
        }

        if (mimeType === 'text/html' && body.data && !html) {
          html = decodeBase64url(body.data);
        }

        if (part.parts && Array.isArray(part.parts)) {
          walk(part.parts);
        }
      } catch (partErr) {
        console.error('[Gmail] Error processing MIME part:', partErr.message || partErr);
      }
    }
  };

  try {
    if (payload.body && payload.body.data && !payload.parts) {
      const mimeType = payload.mimeType || '';
      if (mimeType === 'text/html') {
        html = decodeBase64url(payload.body.data);
      } else {
        plainText = decodeBase64url(payload.body.data);
      }
    } else {
      walk(payload.parts);
    }
  } catch (bodyErr) {
    console.error('[Gmail] Error extracting message body:', bodyErr.message || bodyErr);
  }

  return { plainText, html, attachments };
};

const parseMessage = (message) => {
  if (!message) return null;
  const payload = message.payload || {};
  const headers = payload.headers || [];
  const { plainText, html, attachments } = extractBodyAndAttachments(payload);
  const labelIds = message.labelIds || [];
  const internalDate = message.internalDate ? new Date(parseInt(message.internalDate, 10)) : null;

  return {
    id: message.id,
    messageId: getHeader(headers, 'Message-ID'),
    references: getHeader(headers, 'References'),
    threadId: message.threadId,
    subject: getHeader(headers, 'Subject'),
    from: getHeader(headers, 'From'),
    to: getHeaderList(headers, 'To'),
    cc: getHeaderList(headers, 'Cc'),
    bcc: getHeaderList(headers, 'Bcc'),
    date: internalDate,
    snippet: message.snippet || '',
    labels: labelIds,
    body: {
      plainText,
      html: sanitizeEmailHtml(html),
    },
    attachments,
    sizeEstimate: message.sizeEstimate || 0,
    historyId: message.historyId,
    raw: message.raw,
  };
};

const validateMessageId = (messageId) => {
  if (!messageId || typeof messageId !== 'string' || messageId.trim().length === 0) {
    throw new AppError('Message ID is required', 400);
  }
};

const validatePageParams = (query) => {
  const maxResults = query.maxResults ? Math.min(parseInt(query.maxResults, 10), MAX_RESULTS_MAX) : MAX_RESULTS_DEFAULT;
  const pageToken = query.pageToken || undefined;
  const q = query.q || undefined;
  const labelIds = query.labelIds ? (Array.isArray(query.labelIds) ? query.labelIds : [query.labelIds]) : undefined;
  return { maxResults, pageToken, q, labelIds };
};

const listMessages = async (userId, query) => {
  let gmailConnected = true;
  let gmail;
  try {
    gmail = await getGmailClient(userId);
  } catch (err) {
    if (err.message === 'Gmail not connected') {
      gmailConnected = false;
    } else {
      throw err;
    }
  }

  if (!gmailConnected) {
    return {
      messages: [],
      nextPageToken: null,
      resultSizeEstimate: 0,
      gmailConnected: false,
    };
  }

  const { maxResults, pageToken, q, labelIds } = validatePageParams(query);

  const listResponse = await gmail.users.messages.list({
    userId: 'me',
    maxResults,
    pageToken,
    q,
    labelIds,
  });

  const messages = (listResponse.data.messages || []);

  // Fetch message metadata (headers) for each message to get Subject, From, To, Date
  // messages.list only returns IDs and snippet; metadata format gives us headers efficiently
  const enrichedMessages = await Promise.all(
    messages.map(async (m) => {
      try {
        const detailResponse = await gmail.users.messages.get({
          userId: 'me',
          id: m.id,
          format: 'metadata',
          metadataFields: ['headers'],
        });
        const msg = detailResponse.data;
        const headers = msg.payload?.headers || [];
        return {
          id: msg.id,
          threadId: msg.threadId,
          snippet: msg.snippet || '',
          labelIds: msg.labelIds || [],
          subject: getHeader(headers, 'Subject'),
          from: getHeader(headers, 'From'),
          to: getHeaderList(headers, 'To'),
          date: msg.internalDate ? new Date(parseInt(msg.internalDate, 10)) : null,
        };
      } catch (err) {
        // Fallback to basic info if metadata fetch fails for a single message
        return {
          id: m.id,
          threadId: m.threadId,
          snippet: m.snippet || '',
          labelIds: m.labelIds || [],
          subject: '',
          from: '',
          to: [],
          date: null,
        };
      }
    })
  );

  return {
    messages: enrichedMessages,
    nextPageToken: listResponse.data.nextPageToken,
    resultSizeEstimate: listResponse.data.resultSizeEstimate || 0,
    gmailConnected: true,
  };
};

const getFolderCounts = async (userId) => {
  let gmailConnected = true;
  let gmail;
  try {
    gmail = await getGmailClient(userId);
  } catch (err) {
    if (err.message === 'Gmail not connected') {
      gmailConnected = false;
    } else {
      throw err;
    }
  }

  if (!gmailConnected) {
    return {
      inbox: 0,
      sent: 0,
      drafts: 0,
      starred: 0,
      spam: 0,
      trash: 0,
      all: 0,
      gmailConnected: false,
    };
  }

  const folderLabelMap = {
    inbox: ['INBOX'],
    sent: ['SENT'],
    drafts: ['DRAFT'],
    starred: ['STARRED'],
    spam: ['SPAM'],
    trash: ['TRASH'],
    all: [],
    snoozed: ['SNOOZED'],
    important: ['IMPORTANT'],
  };

  const counts = {};
  for (const [folder, labelIds] of Object.entries(folderLabelMap)) {
    try {
      const response = await gmail.users.messages.list({
        userId: 'me',
        maxResults: 1,
        labelIds: labelIds.length > 0 ? labelIds : undefined,
      });
      counts[folder] = response.data.resultSizeEstimate || 0;
    } catch (err) {
      counts[folder] = 0;
    }
  }

  return {
    ...counts,
    gmailConnected: true,
  };
};

const getMessage = async (userId, messageId) => {
  validateMessageId(messageId);
  const gmail = await getGmailClient(userId);
  const response = await gmail.users.messages.get({
    userId: 'me',
    id: messageId,
    format: 'full',
  });
  return parseMessage(response.data);
};

const getMessageBody = async (userId, messageId) => {
  validateMessageId(messageId);
  let gmail;
  try {
    gmail = await getGmailClient(userId);
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGmailError(err, 'getGmailClient(getMessageBody)');
  }
  let response;
  try {
    response = await gmail.users.messages.get({
      userId: 'me',
      id: messageId,
      format: 'full',
    });
  } catch (err) {
    handleGmailError(err, `messages.get(${messageId})`);
  }
  let parsed;
  try {
    parsed = parseMessage(response.data);
  } catch (err) {
    throw new AppError(`Failed to parse message ${messageId}: ${err.message || 'Unknown error'}`, 500);
  }
  return {
    id: parsed.id,
    body: parsed.body,
    attachments: parsed.attachments,
  };
};

const getThread = async (userId, threadId) => {
  if (!threadId || typeof threadId !== 'string') {
    throw new AppError('Thread ID is required', 400);
  }
  let gmail;
  try {
    gmail = await getGmailClient(userId);
  } catch (err) {
    if (err instanceof AppError) throw err;
    handleGmailError(err, 'getGmailClient(getThread)');
  }
  let response;
  try {
    response = await gmail.users.threads.get({
      userId: 'me',
      id: threadId,
      format: 'full',
    });
  } catch (err) {
    handleGmailError(err, `threads.get(${threadId})`);
  }
  const thread = response.data;
  const messages = (thread.messages || []).map((msg) => {
    try {
      return parseMessage(msg);
    } catch (msgErr) {
      console.error(`[Gmail] Failed to parse message ${msg.id} in thread ${threadId}:`, msgErr.message || msgErr);
      return null;
    }
  }).filter(Boolean);
  return {
    id: thread.id,
    threadId: thread.id,
    messages,
    snippet: thread.snippet || '',
    historyId: thread.historyId,
  };
};

const getAttachment = async (userId, messageId, attachmentId) => {
  validateMessageId(messageId);
  if (!attachmentId || typeof attachmentId !== 'string') {
    throw new AppError('Attachment ID is required', 400);
  }
  const gmail = await getGmailClient(userId);
  const response = await gmail.users.messages.attachments.get({
    userId: 'me',
    messageId,
    id: attachmentId,
  });
  const data = response.data.data || '';
  const buffer = Buffer.from(data.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return buffer;
};

const modifyMessageLabels = async (userId, messageId, { addLabelIds, removeLabelIds }) => {
  validateMessageId(messageId);
  const gmail = await getGmailClient(userId);
  await gmail.users.messages.modify({
    userId: 'me',
    id: messageId,
    resource: {
      addLabelIds: addLabelIds || [],
      removeLabelIds: removeLabelIds || [],
    },
  });
  return { messageId, success: true };
};

const markRead = async (userId, messageId) => {
  return modifyMessageLabels(userId, messageId, { removeLabelIds: ['UNREAD'] });
};

const markUnread = async (userId, messageId) => {
  return modifyMessageLabels(userId, messageId, { addLabelIds: ['UNREAD'] });
};

const starMessage = async (userId, messageId) => {
  return modifyMessageLabels(userId, messageId, { addLabelIds: ['STARRED'] });
};

const unstarMessage = async (userId, messageId) => {
  return modifyMessageLabels(userId, messageId, { removeLabelIds: ['STARRED'] });
};

const archiveMessage = async (userId, messageId) => {
  return modifyMessageLabels(userId, messageId, { removeLabelIds: ['INBOX'] });
};

const moveToTrash = async (userId, messageId) => {
  validateMessageId(messageId);
  const gmail = await getGmailClient(userId);
  await gmail.users.messages.trash({ userId: 'me', id: messageId });
  return { messageId, success: true };
};

const restoreFromTrash = async (userId, messageId) => {
  validateMessageId(messageId);
  const gmail = await getGmailClient(userId);
  await gmail.users.messages.untrash({ userId: 'me', id: messageId });
  return { messageId, success: true };
};

const moveToSpam = async (userId, messageId) => {
  return modifyMessageLabels(userId, messageId, { addLabelIds: ['SPAM'] });
};

const removeFromSpam = async (userId, messageId) => {
  return modifyMessageLabels(userId, messageId, { removeLabelIds: ['SPAM'] });
};

const listLabels = async (userId) => {
  const gmail = await getGmailClient(userId);
  const response = await gmail.users.labels.list({ userId: 'me' });
  return (response.data.labels || []).map((label) => ({
    id: label.id,
    name: label.name,
    type: label.type,
    labelListVisibility: label.labelListVisibility,
    messageListVisibility: label.messageListVisibility,
  }));
};

const createLabel = async (userId, { name, labelListVisibility, messageListVisibility }) => {
  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    throw new AppError('Label name is required', 400);
  }
  const gmail = await getGmailClient(userId);
  const response = await gmail.users.labels.create({
    userId: 'me',
    requestBody: {
      name: name.trim(),
      labelListVisibility: labelListVisibility || 'labelShow',
      messageListVisibility: messageListVisibility || 'show',
    },
  });
  return {
    id: response.data.id,
    name: response.data.name,
    type: response.data.type,
  };
};

const applyLabels = async (userId, messageId, { labelIds }) => {
  return modifyMessageLabels(userId, messageId, { addLabelIds: labelIds || [] });
};

const removeLabels = async (userId, messageId, { labelIds }) => {
  return modifyMessageLabels(userId, messageId, { removeLabelIds: labelIds || [] });
};

const createRawEmail = ({ to, subject, body, html, cc, bcc, attachments = [] }) => {
  const recipient = to || 'undisclosed-recipients:;';
  const emailSubject = subject || '(No Subject)';

  if (!body && !html) throw new AppError('Email body is required', 400);

  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const boundary = '----boundary_' + Date.now();

  let message = '';
  if (cc) message += `Cc: ${cc}\r\n`;
  if (bcc) message += `Bcc: ${bcc}\r\n`;
  message += `To: ${recipient}\r\n`;
  message += `Subject: ${emailSubject}\r\n`;
  message += `MIME-Version: 1.0\r\n`;

  if (hasAttachments) {
    message += `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`;

    message += `--${boundary}\r\n`;
    message += `Content-Type: multipart/alternative; boundary="inner-boundary"\r\n\r\n`;

    message += `--inner-boundary\r\n`;
    message += `Content-Type: text/plain; charset=UTF-8\r\n\r\n`;
    message += `${body || ''}\r\n\r\n`;

    if (html) {
      message += `--inner-boundary\r\n`;
      message += `Content-Type: text/html; charset=UTF-8\r\n\r\n`;
      message += `${html}\r\n\r\n`;
    }

    message += `--inner-boundary--\r\n\r\n`;

    for (const att of attachments) {
      const fileBuffer = att.buffer || att.data;
      const filename = att.filename || att.originalname || att.name || 'attachment';
      const mimeType = att.mimetype || att.type || 'application/octet-stream';
      const base64Content = Buffer.isBuffer(fileBuffer)
        ? fileBuffer.toString('base64')
        : Buffer.from(fileBuffer || '', 'utf8').toString('base64');

      message += `--${boundary}\r\n`;
      message += `Content-Type: ${mimeType}; name="${filename}"\r\n`;
      message += `Content-Transfer-Encoding: base64\r\n`;
      message += `Content-Disposition: attachment; filename="${filename}"\r\n\r\n`;
      message += `${base64Content}\r\n\r\n`;
    }

    message += `--${boundary}--`;
  } else if (html) {
    message += `Content-Type: multipart/alternative; boundary="boundary"\r\n\r\n`;
    message += `--boundary\r\n`;
    message += `Content-Type: text/plain; charset=UTF-8\r\n\r\n`;
    message += `${body || ''}\r\n\r\n`;
    message += `--boundary\r\n`;
    message += `Content-Type: text/html; charset=UTF-8\r\n\r\n`;
    message += `${html}\r\n\r\n`;
    message += `--boundary--`;
  } else {
    message += `Content-Type: text/plain; charset=UTF-8\r\n\r\n`;
    message += `${body}`;
  }

  return Buffer.from(message)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

const sendEmail = async (userId, { to, subject, body, html, cc, bcc, attachments = [], threadId }) => {
  if (!to || typeof to !== 'string' || to.trim().length === 0) {
    throw new AppError('Recipient (to) is required', 400);
  }
  const gmail = await getGmailClient(userId);
  const raw = createRawEmail({ to, subject, body, html, cc, bcc, attachments });
  const sendRequest = {
    userId: 'me',
    requestBody: { raw },
  };
  if (threadId) {
    sendRequest.requestBody.threadId = threadId;
  }
  const response = await gmail.users.messages.send(sendRequest);
  return {
    id: response.data.id,
    threadId: response.data.threadId,
  };
};

const createRawReply = ({ body, html, inReplyTo, references, to, subject }) => {
  if (!body && !html) throw new AppError('Reply body is required', 400);
  let message = '';
  if (inReplyTo) message += `In-Reply-To: ${inReplyTo}\r\n`;
  if (references) message += `References: ${references}\r\n`;
  if (to) message += `To: ${to}\r\n`;
  if (subject) message += `Subject: ${subject}\r\n`;
  message += `MIME-Version: 1.0\r\n`;

  if (html) {
    message += `Content-Type: multipart/alternative; boundary="boundary"\r\n\r\n`;
    message += `--boundary\r\n`;
    message += `Content-Type: text/plain; charset=UTF-8\r\n\r\n`;
    message += `${body || ''}\r\n\r\n`;
    message += `--boundary\r\n`;
    message += `Content-Type: text/html; charset=UTF-8\r\n\r\n`;
    message += `${html}\r\n\r\n`;
    message += `--boundary--`;
  } else {
    message += `Content-Type: text/plain; charset=UTF-8\r\n\r\n`;
    message += `${body}`;
  }

  return Buffer.from(message)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

const reply = async (userId, messageId, { body, html }) => {
  validateMessageId(messageId);
  const original = await getMessage(userId, messageId);
  const inReplyTo = original.messageId || original.id;
  const references = [original.references || '', original.messageId || original.id].filter(Boolean).join(' ');
  const gmail = await getGmailClient(userId);
  const raw = createRawReply({
    body,
    html,
    inReplyTo,
    references,
    to: original.from,
    subject: original.subject.startsWith('Re:') ? original.subject : `Re: ${original.subject}`,
  });
  const response = await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw, threadId: original.threadId },
  });
  return { id: response.data.id, threadId: response.data.threadId };
};

const replyAll = async (userId, messageId, { body, html }) => {
  validateMessageId(messageId);
  const original = await getMessage(userId, messageId);
  const inReplyTo = original.messageId || original.id;
  const references = [original.references || '', original.messageId || original.id].filter(Boolean).join(' ');
  const gmail = await getGmailClient(userId);
  const raw = createRawReply({
    body,
    html,
    inReplyTo,
    references,
    to: original.from,
    cc: original.cc.join(', '),
    subject: original.subject.startsWith('Re:') ? original.subject : `Re: ${original.subject}`,
  });
  const response = await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw, threadId: original.threadId },
  });
  return { id: response.data.id, threadId: response.data.threadId };
};

const forward = async (userId, messageId, { to, body, html }) => {
  validateMessageId(messageId);
  if (!to || typeof to !== 'string') throw new AppError('Recipient (to) is required for forwarding', 400);
  const original = await getMessage(userId, messageId);
  const gmail = await getGmailClient(userId);
  const raw = createRawEmail({
    to,
    subject: original.subject.startsWith('Fwd:') ? original.subject : `Fwd: ${original.subject}`,
    body: body || '',
    html,
  });
  const response = await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw, threadId: original.threadId },
  });
  return { id: response.data.id, threadId: response.data.threadId };
};

const createDraft = async (userId, { to, subject, body, html, cc, bcc, attachments = [] }) => {
  const gmail = await getGmailClient(userId);
  const raw = createRawEmail({ to, subject, body, html, cc, bcc, attachments });
  const response = await gmail.users.drafts.create({
    userId: 'me',
    requestBody: { message: { raw } },
  });
  return {
    id: response.data.id,
    messageId: response.data.message.id,
    threadId: response.data.message.threadId,
  };
};

const updateDraft = async (userId, draftId, { to, subject, body, html, cc, bcc, attachments = [] }) => {
  if (!draftId || typeof draftId !== 'string') throw new AppError('Draft ID is required', 400);
  const gmail = await getGmailClient(userId);
  const raw = createRawEmail({ to, subject, body, html, cc, bcc, attachments });
  const response = await gmail.users.drafts.update({
    userId: 'me',
    id: draftId,
    requestBody: { message: { raw } },
  });
  return {
    id: response.data.id,
    messageId: response.data.message.id,
  };
};

const deleteDraft = async (userId, draftId) => {
  if (!draftId || typeof draftId !== 'string') throw new AppError('Draft ID is required', 400);
  const gmail = await getGmailClient(userId);
  await gmail.users.drafts.delete({ userId: 'me', id: draftId });
  return { draftId, success: true };
};

const sendDraft = async (userId, draftId) => {
  if (!draftId || typeof draftId !== 'string') throw new AppError('Draft ID is required', 400);
  const gmail = await getGmailClient(userId);
  const response = await gmail.users.drafts.send({
    userId: 'me',
    id: draftId,
    requestBody: {},
  });
  return {
    id: response.data.id,
    threadId: response.data.threadId,
  };
};

const searchMessages = async (userId, query) => {
  return listMessages(userId, query);
};

module.exports = {
  listMessages,
  getMessage,
  getMessageBody,
  getThread,
  getAttachment,
  searchMessages,
  markRead,
  markUnread,
  starMessage,
  unstarMessage,
  archiveMessage,
  moveToTrash,
  restoreFromTrash,
  moveToSpam,
  removeFromSpam,
  listLabels,
  createLabel,
  applyLabels,
  removeLabels,
  sendEmail,
  reply,
  replyAll,
  forward,
  createDraft,
  updateDraft,
  deleteDraft,
  sendDraft,
  getFolderCounts,
};
