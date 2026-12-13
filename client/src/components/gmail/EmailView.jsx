import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Reply,
  Mail as MailIcon,
  Forward,
  Archive,
  Trash2,
  Star,
  Printer,
  MoreVertical,
  X,
  Paperclip,
  Download,
  ChevronRight,
  ChevronDown,
  Edit3,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'react-toastify';
import api from '../../api';
import { formatDateTimeDDMMYYYY } from '../../utils/dateFormatter';
import AttachmentPreview from './AttachmentPreview';

const formatEmailDate = (dateStr) => {
  if (!dateStr) return '';
  return formatDateTimeDDMMYYYY(dateStr);
};

const formatSender = (fromHeader) => {
  if (!fromHeader) return { name: '', email: '' };
  const match = fromHeader.match(/^(.+)<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim(), email: match[2].trim() };
  }
  return { name: '', email: fromHeader.trim() };
};

const EmailView = ({
  email,
  onBack,
  onCompose,
  onEmailUpdated,
  userEmail,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [bodyLoaded, setBodyLoaded] = useState(false);
  const [emailBody, setEmailBody] = useState({ plainText: '', html: '', attachments: [] });
  const [activeAction, setActiveAction] = useState(null);
  const [threadMessages, setThreadMessages] = useState([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [expandedMessageIds, setExpandedMessageIds] = useState(new Set());
  const abortRef = useRef({ body: null, thread: null });
  const currentEmailRef = useRef(null);

  const fetchEmailBody = useCallback(async () => {
    if (!email?.id) return;
    if (currentEmailRef.current !== email.id) return;

    if (abortRef.current.body) {
      abortRef.current.body.abort();
    }
    const abortController = new AbortController();
    abortRef.current.body = abortController;

    setIsLoading(true);
    try {
      const { data } = await api.get(`/gmail/mail/messages/${email.id}/body`, {
        signal: abortController.signal,
      });
      if (data?.success && data.data && !abortController.signal.aborted) {
        setEmailBody(data.data);
      }
    } catch (err) {
      if (abortController.signal.aborted) return;
      console.error('Failed to load email body:', err);
      toast.error(err.response?.data?.message || 'Failed to load email body');
    } finally {
      if (!abortController.signal.aborted) {
        setIsLoading(false);
        setBodyLoaded(true);
        abortRef.current.body = null;
      }
    }
  }, [email?.id]);

  const fetchThread = useCallback(async () => {
    if (!email?.threadId) return;
    if (currentEmailRef.current !== email.id) return;

    if (abortRef.current.thread) {
      abortRef.current.thread.abort();
    }
    const abortController = new AbortController();
    abortRef.current.thread = abortController;

    setThreadLoading(true);
    try {
      const { data } = await api.get(`/gmail/mail/threads/${email.threadId}`, {
        signal: abortController.signal,
      });
      if (data?.success && data.data && !abortController.signal.aborted) {
        const messages = (data.data.messages || []).slice().reverse();
        setThreadMessages(messages);
        const latestId = messages?.[messages.length - 1]?.id;
        setExpandedMessageIds(new Set(latestId ? [latestId] : []));
      }
    } catch (err) {
      if (abortController.signal.aborted) return;
      console.error('Failed to load conversation thread:', err);
      toast.error(err.response?.data?.message || 'Failed to load conversation');
    } finally {
      if (!abortController.signal.aborted) {
        setThreadLoading(false);
        abortRef.current.thread = null;
      }
    }
  }, [email?.threadId]);

  useEffect(() => {
    currentEmailRef.current = email?.id || null;

    const cleanup = () => {
      if (abortRef.current.body) {
        abortRef.current.body.abort();
        abortRef.current.body = null;
      }
      if (abortRef.current.thread) {
        abortRef.current.thread.abort();
        abortRef.current.thread = null;
      }
    };

    if (email?.id || email?.threadId) {
      fetchThread();
      if (email?.id && !email?.threadId) {
        fetchEmailBody();
      }
    }

    return cleanup;
  }, [email, fetchEmailBody, fetchThread]);

  const handleAction = async (action) => {
    if (!email?.id) return;
    setActiveAction(action);
    try {
      const endpointMap = {
        archive: `/gmail/mail/messages/${email.id}/archive`,
        delete: `/gmail/mail/messages/${email.id}/trash`,
        star: `/gmail/mail/messages/${email.id}/star`,
        unstar: `/gmail/mail/messages/${email.id}/unstar`,
        markRead: `/gmail/mail/messages/${email.id}/read`,
        markUnread: `/gmail/mail/messages/${email.id}/unread`,
        spam: `/gmail/mail/messages/${email.id}/spam`,
        unspam: `/gmail/mail/messages/${email.id}/unspam`,
      };

      const { data } = await api.patch(endpointMap[action]);
      if (data?.success) {
        const messages = {
          archive: 'Archived',
          delete: 'Moved to trash',
          star: 'Starred',
          unstar: 'Unstarred',
          markRead: 'Marked as read',
          markUnread: 'Marked as unread',
          spam: 'Moved to spam',
          unspam: 'Removed from spam',
        };
        toast.success(messages[action]);
        onEmailUpdated?.();
        if (action === 'archive' || action === 'delete') {
          onBack();
        }
      }
    } catch (err) {
      console.error(`${action} failed:`, err);
      toast.error(err.response?.data?.message || `Failed to ${action}`);
    } finally {
      setActiveAction(null);
    }
  };

  const handleDownloadAttachment = (messageId, attachmentId, filename) => {
    api
      .get(`/gmail/mail/messages/${messageId}/attachments/${attachmentId}`, {
        responseType: 'blob',
      })
      .then((res) => {
        const url = window.URL.createObjectURL(new Blob([res.data]));
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      })
      .catch((err) => {
        console.error('Failed to download attachment:', err);
        toast.error(err.response?.data?.message || 'Failed to download attachment');
      });
  };

  const labels = email?.labels || [];
  const isStarred = labels.includes('STARRED');
  const isUnread = labels.includes('UNREAD');

  const attachments = emailBody.attachments || [];

  const subject = email?.subject || '';
  const displaySubject = subject ? subject : '(No Subject)';
  const sender = formatSender(email?.from || '');

  const toggleMessage = (messageId) => {
    setExpandedMessageIds((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) {
        next.delete(messageId);
      } else {
        next.add(messageId);
      }
      return next;
    });
  };

  const isMessageExpanded = (messageId) => expandedMessageIds.has(messageId);

  const renderConversationMessage = (msg, index, isLast) => {
    const msgSender = formatSender(msg.from || '');
    const isExpanded = isMessageExpanded(msg.id);
    const msgAttachments = msg.attachments || [];
    const hasAttachments = msgAttachments.length > 0;

    return (
      <div
        key={msg.id}
        className={`mb-6 rounded-xl border border-[#D8E9E2] dark:border-[#475569] bg-white dark:bg-[#1E293B] overflow-hidden transition-all`}
      >
        <div className="px-4 sm:px-6 py-3 bg-[#F8FAFC] dark:bg-[#121212] border-b border-[#D8E9E2] dark:border-[#475569] flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-[#EAF8F3] dark:bg-[#16202E] flex items-center justify-center text-[#00B96B] dark:text-emerald-400 text-xs font-bold flex-shrink-0">
              {msgSender.name ? msgSender.name.charAt(0).toUpperCase() : msgSender.email ? msgSender.email.charAt(0).toUpperCase() : '?'}
            </div>
            <div className="min-w-0 flex flex-col">
              <p className="text-sm font-bold text-[#111827] dark:text-[#FFFFFF] truncate">
                {msgSender.name || msgSender.email || 'Unknown sender'}
              </p>
              <p className="text-[11px] text-[#526B70] dark:text-[#9CA3AF] truncate">
                {msgSender.email || ''}
              </p>
            </div>
          </div>
          <div className="text-right text-[11px] text-[#526B70] dark:text-[#9CA3AF]">
            {formatEmailDate(msg.date)}
          </div>
        </div>

        <div className="p-4 sm:px-6 py-4">
          <div className="flex items-center space-x-3 mb-2">
            <span className="text-[10px] font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider">
              {isLast ? 'Latest message' : 'Previous message'}
            </span>
            {hasAttachments && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold text-[#07566A] dark:text-[#00D98B] bg-[#D5F5E7] dark:bg-[#0E3D48]">
                {msgAttachments.length} attachment{msgAttachments.length > 1 ? 's' : ''}
              </span>
            )}
            <button
              onClick={() => toggleMessage(msg.id)}
              className="p-1 text-[#526B70] dark:text-[#9CA3AF] hover:text-[#07566A] dark:hover:text-[#00D98B] transition-colors"
            >
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          </div>

          {isExpanded && (
            <div className="border-t border-[#D8E9E2] dark:border-[#475569] pt-4">
              {msg.attachments && msg.attachments.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mb-2">
                    Attachments ({msg.attachments.length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {msg.attachments.map((att) => (
                      <AttachmentPreview
                        key={att.attachmentId || att.filename}
                        attachment={{ ...att, messageId: msg.id }}
                        onDownload={handleDownloadAttachment}
                        className="mb-2"
                      />
                    ))}
                  </div>
                </div>
              )}
              <div
                className="rounded-xl border border-[#D8E9E2] dark:border-[#475569] bg-[#F8FAFC] dark:bg-[#121212] p-4 sm:p-6 shadow-xs transition-colors"
                dangerouslySetInnerHTML={{
                  __html:
                    msg.body?.html ||
                    `<div class="text-sm text-[#526B70] dark:text-[#9CA3AF] whitespace-pre-wrap">${msg.body?.plainText || 'No content available'}</div>`,
                }}
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#F8FAFC] dark:bg-[#121212]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 bg-white dark:bg-[#1E293B] border-b border-[#D8E9E2] dark:border-[#475569] z-10 flex-shrink-0">
        <div className="flex items-center space-x-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors"
            title="Back to list"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-[#111827] dark:text-[#FFFFFF] truncate">
              {displaySubject}
            </h2>
            <p className="text-[11px] text-[#526B70] dark:text-[#9CA3AF] truncate">
              {sender.name || sender.email || 'Unknown sender'}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleAction('markUnread')}
            disabled={activeAction}
            className={`p-2 rounded-xl text-xs font-bold transition-colors ${
              isUnread
                ? 'text-[#07566A] dark:text-[#00D98B] bg-[#D5F5E7] dark:bg-[#0E3D48]'
                : 'text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212]'
            }`}
            title={isUnread ? 'Mark as Read' : 'Mark as Unread'}
            aria-label={isUnread ? 'Mark as Read' : 'Mark as Unread'}
          >
            <MailIcon size={14} />
          </button>
          <button
            onClick={() => handleAction(isStarred ? 'unstar' : 'star')}
            disabled={activeAction}
            className={`p-2 rounded-xl text-xs font-bold transition-colors ${
              isStarred
                ? 'text-[#FBBF24] dark:text-[#FBBF24] bg-[#FFF1F2] dark:bg-[#FB7185]/20'
                : 'text-[#374151] dark:text-[#E2E8F0] hover:text-[#FBBF24] dark:hover:text-[#FBBF24] hover:bg-[#F8FAFC] dark:hover:bg-[#121212]'
            }`}
            title={isStarred ? 'Unstar' : 'Star'}
            aria-label={isStarred ? 'Unstar' : 'Star'}
          >
            <Star size={14} fill={isStarred ? 'currentColor' : 'none'} stroke={isStarred ? 'currentColor' : 'currentColor'} strokeWidth={2} />
          </button>
          <button
            onClick={() => handleAction('archive')}
            disabled={activeAction}
            className="p-2 rounded-xl text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] transition-colors"
            title="Archive"
            aria-label="Archive"
          >
            <Archive size={14} />
          </button>
          <button
            onClick={() => handleAction('delete')}
            disabled={activeAction}
            className="p-2 rounded-xl text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] transition-colors"
            title="Delete"
            aria-label="Delete"
          >
            <Trash2 size={14} />
          </button>
          <button
            onClick={() => window.print()}
            className="p-2 rounded-xl text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] transition-colors"
            title="Print"
            aria-label="Print"
          >
            <Printer size={14} />
          </button>
          <button
            onClick={() => setActiveAction('more')}
            className="p-2 rounded-xl text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors"
            title="More actions"
            aria-label="More actions"
          >
            <MoreVertical size={14} />
          </button>
        </div>
      </div>

      {/* More Actions Dropdown */}
      {activeAction === 'more' && (
        <div className="fixed top-[60px] right-4 z-50 w-48 bg-white dark:bg-[#1E293B] border border-[#B8C0CC] dark:border-[#475569] rounded-xl shadow-lg py-2 animate-fade-in-up">
          <button
            onClick={() => {
              handleAction('spam');
              setActiveAction(null);
            }}
            className="flex w-full items-center space-x-3 px-4 py-2.5 text-left text-xs font-bold text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors"
          >
            <AlertCircle size={14} />
            <span>Mark as spam</span>
          </button>
          <button
            onClick={() => {
              handleAction('unspam');
              setActiveAction(null);
            }}
            className="flex w-full items-center space-x-3 px-4 py-2.5 text-left text-xs font-bold text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors"
          >
            <MailIcon size={14} />
            <span>Remove from spam</span>
          </button>
        </div>
      )}

      {/* Email Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {(isLoading || threadLoading) && !bodyLoaded && threadMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64">
            <div className="animate-pulse bg-[#E2E9E2] dark:bg-[#26354A] rounded-sm w-64 h-4 mb-4" />
            <div className="animate-pulse bg-[#E2E9E2] dark:bg-[#26354A] rounded-sm w-full h-24" />
          </div>
        ) : (
          <>
            {/* Conversation messages */}
            <div className="space-y-3">
              {threadMessages.length > 0 ? (
                threadMessages.map((msg, index) => {
                  const isLast = index === threadMessages.length - 1;
                  return renderConversationMessage(msg, index, isLast);
                })
              ) : (
                <div className="max-w-3xl mx-auto">
                  {/* From / To / CC / BCC */}
                  <div className="space-y-3 mb-6">
                    <div className="flex items-start space-x-3">
                      <span className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-1 flex-shrink-0">From</span>
                      <span className="text-sm text-[#111827] dark:text-[#F8FAFC] break-all">{email?.from || 'Unknown'}</span>
                    </div>
                    {email?.to?.length && (
                      <div className="flex items-start space-x-3">
                        <span className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-1 flex-shrink-0">To</span>
                        <span className="text-sm text-[#111827] dark:text-[#F8FAFC] break-all">{email.to.join(', ')}</span>
                      </div>
                    )}
                    {email?.cc?.length && (
                      <div className="flex items-start space-x-3">
                        <span className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-1 flex-shrink-0">Cc</span>
                        <span className="text-sm text-[#111827] dark:text-[#F8FAFC] break-all">{email.cc.join(', ')}</span>
                      </div>
                    )}
                    {email?.bcc?.length && (
                      <div className="flex items-start space-x-3">
                        <span className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-1 flex-shrink-0">Bcc</span>
                        <span className="text-sm text-[#111827] dark:text-[#F8FAFC] break-all">{email.bcc.join(', ')}</span>
                      </div>
                    )}
                    <div className="flex items-start space-x-3">
                      <span className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-1 flex-shrink-0">Date</span>
                      <span className="text-sm text-[#111827] dark:text-[#F8FAFC]">{formatEmailDate(email?.date)}</span>
                    </div>
                  </div>

                  {/* Attachments */}
                  {attachments.length > 0 && (
                    <div className="mb-6 border-t border-[#D8E9E2] dark:border-[#475569] pt-4">
                      <h4 className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mb-3">
                        Attachments ({attachments.length})
                      </h4>
                      <div className="flex flex-wrap gap-3">
                        {attachments.map((att) => (
                          <AttachmentPreview
                            key={att.attachmentId || att.filename}
                            attachment={{
                              ...att,
                              messageId: email.id,
                            }}
                            onDownload={handleDownloadAttachment}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Email Body */}
                  <div
                    className="rounded-xl border border-[#D8E9E2] dark:border-[#475569] bg-white dark:bg-[#1E293B] p-4 sm:p-6 shadow-xs transition-colors"
                    dangerouslySetInnerHTML={{
                      __html:
                        emailBody.html ||
                        `<div class="text-sm text-[#526B70] dark:text-[#9CA3AF] whitespace-pre-wrap">${emailBody.plainText || 'No content available'}</div>`,
                    }}
                  />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Action Bar */}
      <div className="px-4 sm:px-6 py-4 sm:py-5 bg-white dark:bg-[#1E293B] border-t border-[#D8E9E2] dark:border-[#475569] flex flex-col sm:flex-row items-center justify-between space-y-3 sm:space-y-0 space-x-3">
        <div className="flex items-center space-x-3">
          <button
            onClick={() => {
              const original = email;
              const replyTo = original.from || '';
              const replySubject = original.subject.startsWith('Re:') ? original.subject : `Re: ${original.subject}`;
              onCompose({
                to: replyTo,
                subject: replySubject,
                body: `\n\n---------- Replied message ----------\nFrom: ${original.from}\nDate: ${formatEmailDate(original.date)}\nSubject: ${original.subject}\nTo: ${original.to?.join(', ') || ''}\n\n${emailBody.plainText || ''}`,
                isReply: true,
                originalMessageId: original.id,
                threadId: original.threadId,
              });
            }}
            className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-[#07566A] text-white text-xs font-extrabold hover:bg-[#043845] shadow-xs transition-colors flex-1 sm:flex-none justify-center"
          >
            <Reply size={16} />
            <span>Reply</span>
          </button>
          <button
            onClick={() => {
              const original = email;
              onCompose({
                to: original.from || '',
                cc: original.cc?.join(', ') || undefined,
                subject: original.subject.startsWith('Re:') ? original.subject : `Re: ${original.subject}`,
                body: `\n\n---------- Replied message (all recipients) ----------\nFrom: ${original.from}\nDate: ${formatEmailDate(original.date)}\nSubject: ${original.subject}\nTo: ${original.to?.join(', ') || ''}\nCc: ${original.cc?.join(', ') || ''}\n\n${emailBody.plainText || ''}`,
                isReplyAll: true,
                originalMessageId: original.id,
                threadId: original.threadId,
              });
            }}
            className="flex items-center space-x-2 px-4 py-2.5 rounded-xl border border-[#B8C0CC] dark:border-[#475569] text-[#374151] dark:text-[#E2E8F0] text-xs font-bold hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors flex-1 sm:flex-none justify-center"
          >
            <Forward size={16} />
            <span>Reply All</span>
          </button>
          <button
            onClick={() => {
              const original = email;
              onCompose({
                to: '',
                subject: original.subject.startsWith('Fwd:') ? original.subject : `Fwd: ${original.subject}`,
                body: `\n\n---------- Forwarded message ----------\nFrom: ${original.from}\nDate: ${formatEmailDate(original.date)}\nSubject: ${original.subject}\n\n${emailBody.plainText || ''}`,
                isForward: true,
                originalMessageId: original.id,
                threadId: original.threadId,
              });
            }}
            className="flex items-center space-x-2 px-4 py-2.5 rounded-xl border border-[#B8C0CC] dark:border-[#475569] text-[#374151] dark:text-[#E2E8F0] text-xs font-bold hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors flex-1 sm:flex-none justify-center"
          >
            <Forward size={16} />
            <span>Forward</span>
          </button>
        </div>
        <button
          onClick={() => onEmailUpdated?.()}
          className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#07566A] dark:text-[#00D98B] hover:underline transition-colors"
        >
          Refresh
        </button>
      </div>
    </div>
  );
};

export default EmailView;

