const asyncHandler = require('../utils/asyncHandler');
const gmailMailService = require('../services/gmailMailService');

const listMessages = asyncHandler(async (req, res) => {
  const result = await gmailMailService.listMessages(req.user._id, req.query);
  res.json({ success: true, data: result });
});

const getInbox = asyncHandler(async (req, res) => {
  const result = await gmailMailService.listMessages(req.user._id, {
    ...req.query,
    labelIds: ['INBOX'],
  });
  res.json({ success: true, data: result });
});

const getSent = asyncHandler(async (req, res) => {
  const result = await gmailMailService.listMessages(req.user._id, {
    ...req.query,
    labelIds: ['SENT'],
  });
  res.json({ success: true, data: result });
});

const getDrafts = asyncHandler(async (req, res) => {
  const result = await gmailMailService.listMessages(req.user._id, {
    ...req.query,
    labelIds: ['DRAFT'],
  });
  res.json({ success: true, data: result });
});

const getStarred = asyncHandler(async (req, res) => {
  const result = await gmailMailService.listMessages(req.user._id, {
    ...req.query,
    labelIds: ['STARRED'],
  });
  res.json({ success: true, data: result });
});

const getSpam = asyncHandler(async (req, res) => {
  const result = await gmailMailService.listMessages(req.user._id, {
    ...req.query,
    labelIds: ['SPAM'],
  });
  res.json({ success: true, data: result });
});

const getTrash = asyncHandler(async (req, res) => {
  const result = await gmailMailService.listMessages(req.user._id, {
    ...req.query,
    labelIds: ['TRASH'],
  });
  res.json({ success: true, data: result });
});

const getAllMail = asyncHandler(async (req, res) => {
  const result = await gmailMailService.listMessages(req.user._id, {
    ...req.query,
    labelIds: ['ALL'],
  });
  res.json({ success: true, data: result });
});

const getMessage = asyncHandler(async (req, res) => {
  const message = await gmailMailService.getMessage(req.user._id, req.params.messageId);
  res.json({ success: true, data: message });
});

const getMessageBody = asyncHandler(async (req, res) => {
  const body = await gmailMailService.getMessageBody(req.user._id, req.params.messageId);
  res.json({ success: true, data: body });
});

const getThread = asyncHandler(async (req, res) => {
  const thread = await gmailMailService.getThread(req.user._id, req.params.threadId);
  res.json({ success: true, data: thread });
});

const getAttachment = asyncHandler(async (req, res) => {
  const buffer = await gmailMailService.getAttachment(
    req.user._id,
    req.params.messageId,
    req.params.attachmentId
  );
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', 'attachment');
  res.send(buffer);
});

const searchMessages = asyncHandler(async (req, res) => {
  const result = await gmailMailService.searchMessages(req.user._id, req.query);
  res.json({ success: true, data: result });
});

const markRead = asyncHandler(async (req, res) => {
  await gmailMailService.markRead(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message marked as read' });
});

const markUnread = asyncHandler(async (req, res) => {
  await gmailMailService.markUnread(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message marked as unread' });
});

const starMessage = asyncHandler(async (req, res) => {
  await gmailMailService.starMessage(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message starred' });
});

const unstarMessage = asyncHandler(async (req, res) => {
  await gmailMailService.unstarMessage(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message unstarred' });
});

const archiveMessage = asyncHandler(async (req, res) => {
  await gmailMailService.archiveMessage(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message archived' });
});

const moveToTrash = asyncHandler(async (req, res) => {
  await gmailMailService.moveToTrash(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message moved to trash' });
});

const restoreFromTrash = asyncHandler(async (req, res) => {
  await gmailMailService.restoreFromTrash(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message restored from trash' });
});

const moveToSpam = asyncHandler(async (req, res) => {
  await gmailMailService.moveToSpam(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message moved to spam' });
});

const removeFromSpam = asyncHandler(async (req, res) => {
  await gmailMailService.removeFromSpam(req.user._id, req.params.messageId);
  res.json({ success: true, message: 'Message removed from spam' });
});

const listLabels = asyncHandler(async (req, res) => {
  const labels = await gmailMailService.listLabels(req.user._id);
  res.json({ success: true, data: labels });
});

const createLabel = asyncHandler(async (req, res) => {
  const label = await gmailMailService.createLabel(req.user._id, req.body);
  res.json({ success: true, data: label });
});

const applyLabels = asyncHandler(async (req, res) => {
  await gmailMailService.applyLabels(req.user._id, req.params.messageId, req.body);
  res.json({ success: true, message: 'Labels applied' });
});

const removeLabels = asyncHandler(async (req, res) => {
  await gmailMailService.removeLabels(req.user._id, req.params.messageId, req.body);
  res.json({ success: true, message: 'Labels removed' });
});

const sendEmail = asyncHandler(async (req, res) => {
  const result = await gmailMailService.sendEmail(req.user._id, {
    ...req.body,
    attachments: req.files || [],
  });
  res.json({ success: true, data: result });
});

const reply = asyncHandler(async (req, res) => {
  const result = await gmailMailService.reply(req.user._id, req.params.messageId, req.body);
  res.json({ success: true, data: result });
});

const replyAll = asyncHandler(async (req, res) => {
  const result = await gmailMailService.replyAll(req.user._id, req.params.messageId, req.body);
  res.json({ success: true, data: result });
});

const forward = asyncHandler(async (req, res) => {
  const result = await gmailMailService.forward(req.user._id, req.params.messageId, req.body);
  res.json({ success: true, data: result });
});

const createDraft = asyncHandler(async (req, res) => {
  const result = await gmailMailService.createDraft(req.user._id, {
    ...req.body,
    attachments: req.files || [],
  });
  res.json({ success: true, data: result });
});

const updateDraft = asyncHandler(async (req, res) => {
  const result = await gmailMailService.updateDraft(req.user._id, req.params.draftId, {
    ...req.body,
    attachments: req.files || [],
  });
  res.json({ success: true, data: result });
});

const deleteDraft = asyncHandler(async (req, res) => {
  await gmailMailService.deleteDraft(req.user._id, req.params.draftId);
  res.json({ success: true, message: 'Draft deleted' });
});

const sendDraft = asyncHandler(async (req, res) => {
  const result = await gmailMailService.sendDraft(req.user._id, req.params.draftId);
  res.json({ success: true, data: result });
});

const getFolderCounts = asyncHandler(async (req, res) => {
  const result = await gmailMailService.getFolderCounts(req.user._id);
  res.json({ success: true, data: result });
});

module.exports = {
  listMessages,
  getInbox,
  getSent,
  getDrafts,
  getStarred,
  getSpam,
  getTrash,
  getAllMail,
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
