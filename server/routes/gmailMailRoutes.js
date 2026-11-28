const express = require('express');
const router = express.Router();
const multer = require('multer');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});
const {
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
} = require('../controllers/gmailMailController');
const { protect } = require('../middleware/authMiddleware');

// All mailbox routes require authentication
router.use(protect);

// Message listing by folder
router.get('/messages', listMessages);
router.get('/inbox', getInbox);
router.get('/sent', getSent);
router.get('/drafts', getDrafts);
router.get('/starred', getStarred);
router.get('/spam', getSpam);
router.get('/trash', getTrash);
router.get('/all', getAllMail);

// Message search
router.get('/search', searchMessages);

// Folder counts
router.get('/counts', getFolderCounts);

// Message details and body
router.get('/messages/:messageId', getMessage);
router.get('/messages/:messageId/body', getMessageBody);
router.get('/threads/:threadId', getThread);

// Attachment download
router.get('/messages/:messageId/attachments/:attachmentId', getAttachment);

// Message state changes
router.patch('/messages/:messageId/read', markRead);
router.patch('/messages/:messageId/unread', markUnread);
router.patch('/messages/:messageId/star', starMessage);
router.patch('/messages/:messageId/unstar', unstarMessage);
router.patch('/messages/:messageId/archive', archiveMessage);
router.patch('/messages/:messageId/trash', moveToTrash);
router.patch('/messages/:messageId/restore', restoreFromTrash);
router.patch('/messages/:messageId/spam', moveToSpam);
router.patch('/messages/:messageId/unspam', removeFromSpam);

// Labels
router.get('/labels', listLabels);
router.post('/labels', createLabel);
router.post('/messages/:messageId/labels', applyLabels);
router.delete('/messages/:messageId/labels', removeLabels);

// Compose and send
router.post('/send', upload.array('attachments', 10), sendEmail);
router.post('/messages/:messageId/reply', reply);
router.post('/messages/:messageId/reply-all', replyAll);
router.post('/messages/:messageId/forward', forward);

// Drafts
router.post('/drafts', upload.array('attachments', 10), createDraft);
router.put('/drafts/:draftId', upload.array('attachments', 10), updateDraft);
router.delete('/drafts/:draftId', deleteDraft);
router.post('/drafts/:draftId/send', sendDraft);

module.exports = router;
