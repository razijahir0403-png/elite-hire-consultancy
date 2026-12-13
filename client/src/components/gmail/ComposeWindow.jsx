import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  Send,
  X,
  Minimize2,
  Maximize2,
  Maximize,
  Paperclip,
  Trash2,
  ArrowLeft,
  ChevronLeft,
  Clock,
  Mail as MailIcon,
} from 'lucide-react';
import { toast } from 'react-toastify';
import api from '../../api';
import { FormatToolbar } from './RichTextEditor';

const isValidEmail = (email) => {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
};

const parseRecipients = (value) => {
  if (!value) return [];
  return value
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean);
};

const ComposeWindow = ({
  isOpen,
  onClose,
  initialData = {},
  onSendSuccess,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [draftId, setDraftId] = useState(null);
  const [autoSaveTimer, setAutoSaveTimer] = useState(null);
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const [to, setTo] = useState(initialData.to || '');
  const [cc, setCc] = useState(initialData.cc || '');
  const [bcc, setBcc] = useState(initialData.bcc || '');
  const [subject, setSubject] = useState(initialData.subject || '');
  const [body, setBody] = useState(initialData.body || '');
const [isReplyMode, setIsReplyMode] = useState(initialData.isReply || false);
const [isReplyAllMode, setIsReplyAllMode] = useState(initialData.isReplyAll || false);
const [isForwardMode, setIsForwardMode] = useState(initialData.isForward || false);
const [originalMessageId, setOriginalMessageId] = useState(initialData.originalMessageId || null);
const [composeThreadId, setComposeThreadId] = useState(initialData.threadId || null);

const fileInputRef = useRef(null);
const editorRef = useRef(null);
const hasUserEdited = useRef(false);
const composeSessionRef = useRef(0);

  // Validate recipients
  const validateRecipients = () => {
    const recipients = [...parseRecipients(to), ...parseRecipients(cc), ...parseRecipients(bcc)];
    const invalid = recipients.filter((r) => !isValidEmail(r));
    if (invalid.length > 0) {
      toast.error(`Invalid email address: ${invalid[0]}`);
      return false;
    }
    if (!to.trim()) {
      toast.error('Please enter a recipient');
      return false;
    }
    if (!subject.trim() && !body.trim()) {
      toast.error('Please enter subject or message body');
      return false;
    }
    return true;
  };

  // Initialize editor content on mount and when initialData changes externally.
  // Does not overwrite the DOM while the user is actively typing.
  useEffect(() => {
    if (editorRef.current && !hasUserEdited.current) {
      editorRef.current.innerHTML = initialData.body || '';
    }
  }, [initialData.body]);

  // Reset all compose state when the window opens (isOpen false -> true).
  // The component stays mounted when hidden (returns null), so state persists
  // across open/close cycles. We must explicitly reset on each open.
  useEffect(() => {
    if (!isOpen) return;

    const sessionId = ++composeSessionRef.current;

    setTo(initialData.to || '');
    setCc(initialData.cc || '');
    setBcc(initialData.bcc || '');
    setSubject(initialData.subject || '');
    setBody(initialData.body || '');
    setIsReplyMode(initialData.isReply || false);
    setIsReplyAllMode(initialData.isReplyAll || false);
    setIsForwardMode(initialData.isForward || false);
    setOriginalMessageId(initialData.originalMessageId || null);
    setComposeThreadId(initialData.threadId || null);
    setAttachments([]);
    setDraftId(null);
    setSending(false);
    setSaving(false);
    hasUserEdited.current = false;

    // Clear any pending autosave from a previous session
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      setAutoSaveTimer(null);
    }

    return () => {
      // If this effect re-runs (isOpen changed), cancel pending autosave
      if (composeSessionRef.current !== sessionId && autoSaveTimer) {
        clearTimeout(autoSaveTimer);
        setAutoSaveTimer(null);
      }
    };
  }, [isOpen, initialData.to, initialData.cc, initialData.bcc, initialData.subject, initialData.body, initialData.isReply, initialData.isReplyAll, initialData.isForward, initialData.originalMessageId, initialData.threadId]);

  const saveDraft = useCallback(async (showToast = true) => {
    if (!to.trim() && !subject.trim() && !body.trim() && attachments.length === 0) return;

    setSaving(true);
    try {
      if (attachments.length > 0) {
        const formData = new FormData();
        formData.append('to', to.trim());
        if (cc.trim()) formData.append('cc', cc.trim());
        if (bcc.trim()) formData.append('bcc', bcc.trim());
        formData.append('subject', subject.trim() || '(No Subject)');
        formData.append('body', body);
        formData.append('html', body);
        attachments.forEach((att) => {
          formData.append('attachments', att.file);
        });

        if (draftId) {
          await api.put(`/gmail/mail/drafts/${draftId}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } else {
          const { data } = await api.post('/gmail/mail/drafts', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          if (data?.success && data.data) {
            setDraftId(data.data.id);
          }
        }
      } else {
        const payload = {
          to: to.trim() || undefined,
          cc: cc.trim() || undefined,
          bcc: bcc.trim() || undefined,
          subject: subject.trim() || '(No Subject)',
          body,
          html: body,
        };

        if (draftId) {
          await api.put(`/gmail/mail/drafts/${draftId}`, payload);
        } else {
          const { data } = await api.post('/gmail/mail/drafts', payload);
          if (data?.success && data.data) {
            setDraftId(data.data.id);
          }
        }
      }
      if (showToast) toast.success('Draft saved');
    } catch (err) {
      console.error('Failed to save draft:', err);
      if (showToast) toast.error(err.response?.data?.message || 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  }, [to, cc, bcc, subject, body, attachments.length, draftId]);

  const handleSend = async (e) => {
    if (e) e.preventDefault();
    if (!validateRecipients()) return;

    setSending(true);
    try {
      const payload = {
        to: to.trim(),
        cc: cc.trim() || undefined,
        bcc: bcc.trim() || undefined,
        subject: subject.trim() || '(No Subject)',
        body,
        html: body,
      };

      const { data } = await api.post('/gmail/mail/send', payload);
      if (data?.success) {
        toast.success('Email sent');
        onSendSuccess?.();
        onClose();
      }
    } catch (err) {
      console.error('Failed to send email:', err);
      toast.error(err.response?.data?.message || 'Failed to send email');
    } finally {
      setSending(false);
      if (autoSaveTimer) {
        clearTimeout(autoSaveTimer);
        setAutoSaveTimer(null);
      }
    }
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    const newAttachments = files.map((file) => ({
      file,
      name: file.name,
      size: file.size,
      type: file.type,
      uploading: false,
    }));
    setAttachments((prev) => [...prev, ...newAttachments]);
    e.target.value = '';
  };

  const removeAttachment = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSendWithAttachments = async (e) => {
    if (e) e.preventDefault();
    if (!validateRecipients()) return;

    setSending(true);
    try {
      const formData = new FormData();
      formData.append('to', to.trim());
      if (cc.trim()) formData.append('cc', cc.trim());
      if (bcc.trim()) formData.append('bcc', bcc.trim());
      formData.append('subject', subject.trim() || '(No Subject)');
      formData.append('body', body);
      formData.append('html', body);
      if (composeThreadId) formData.append('threadId', composeThreadId);
      attachments.forEach((att) => {
        formData.append('attachments', att.file);
      });

      let endpoint;
      if (isReplyMode && originalMessageId) {
        endpoint = `/gmail/mail/messages/${originalMessageId}/reply`;
      } else if (isReplyAllMode && originalMessageId) {
        endpoint = `/gmail/mail/messages/${originalMessageId}/reply-all`;
      } else if (isForwardMode && originalMessageId) {
        endpoint = `/gmail/mail/messages/${originalMessageId}/forward`;
      } else {
        endpoint = '/gmail/mail/send';
      }

      const { data } = await api.post(endpoint, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (data?.success) {
        toast.success('Email sent with attachments');
        onSendSuccess?.();
        onClose();
      }
    } catch (err) {
      console.error('Failed to send email with attachments:', err);
      toast.error(err.response?.data?.message || 'Failed to send email');
    } finally {
      setSending(false);
      if (autoSaveTimer) {
        clearTimeout(autoSaveTimer);
        setAutoSaveTimer(null);
      }
    }
  };

  const hasAttachments = attachments.length > 0;
  const isFormEmpty = !to.trim() && !subject.trim() && !body.trim() && !hasAttachments;
  const hasUnsavedChanges = !isFormEmpty;

  const handleClose = () => {
    if (hasUnsavedChanges && !showCloseConfirm) {
      setShowCloseConfirm(true);
      return;
    }
    setShowCloseConfirm(false);
    onClose();
  };

  const windowClass = isMaximized
    ? 'absolute inset-0 z-60 bg-white dark:bg-[#1E293B] border-none rounded-none shadow-none'
    : 'absolute z-60 w-full bottom-4 left-4 right-4 bg-white dark:bg-[#1E293B] border border-[#B8C0CC] dark:border-[#475569] rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] sm:left-auto sm:right-4 sm:max-w-[600px]';

  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 z-50 bg-black/40 dark:bg-black/60 backdrop-blur-sm" onClick={handleClose}>
      <div
        className={`${windowClass} flex flex-col h-[500px] sm:h-[600px] max-h-[90dvh] transition-all duration-300 transform scale-100 animate-fade-in-up`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 bg-[#F8FAFC] dark:bg-[#121212] border-b border-[#D8E9E2] dark:border-[#475569] rounded-t-2xl">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-[#07566A] flex items-center justify-center text-white text-xs font-bold">
              <MailIcon size={16} />
            </div>
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-[#FFFFFF]">
              New Message
            </h3>
          </div>
          <div className="flex items-center space-x-1">
            <button
              onClick={setIsMinimized}
              className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors"
              title="Minimize"
              aria-label="Minimize"
            >
              <Minimize2 size={14} />
            </button>
            <button
              onClick={() => setIsMaximized((prev) => !prev)}
              className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors"
              title={isMaximized ? 'Restore' : 'Maximize'}
              aria-label={isMaximized ? 'Restore' : 'Maximize'}
            >
              {isMaximized ? <Maximize size={14} /> : <Maximize2 size={14} />}
            </button>
            <button
              onClick={handleClose}
              className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#BE123C] transition-colors"
              title="Close"
              aria-label="Close"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {isMinimized ? (
          <div className="px-4 py-8 text-center">
            <Clock size={32} className="mx-auto mb-3 text-[#526B70] dark:text-[#9CA3AF]" />
            <p className="text-sm text-[#111827] dark:text-[#F8FAFC]">Compose minimized</p>
            <button
              onClick={setIsMinimized}
              className="mt-4 text-xs font-bold text-[#07566A] dark:text-[#00D98B] hover:underline"
            >
              Expand compose
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* Recipients */}
            <div className="space-y-3">
              <div className="flex items-start space-x-2">
                <label className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-2 flex-shrink-0 w-16">To</label>
                <input
                  type="text"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="recipient@example.com"
                  className="flex-1 px-3 py-2.5 rounded-xl border border-[#B8C0CC] dark:border-[#475569] bg-white dark:bg-[#121212] text-[#111827] dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-[#00B96B] dark:focus:ring-emerald-500 transition-colors placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280]"
                />
              </div>
              <button
                onClick={() => setShowCc((prev) => !prev)}
                className={`text-xs font-bold transition-colors ${showCc ? 'text-[#00B96B] dark:text-emerald-400' : 'text-[#526B70] dark:text-[#9CA3AF] hover:text-[#00B96B] dark:hover:text-emerald-400'}`}
              >
                {showCc ? 'Hide Cc' : 'Cc'}
              </button>
              {showCc && (
                <div className="flex items-start space-x-2 mt-2">
                  <label className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-2 flex-shrink-0 w-16">Cc</label>
                  <input
                    type="text"
                    value={cc}
                    onChange={(e) => setCc(e.target.value)}
                    placeholder="recipient@example.com"
                    className="flex-1 px-3 py-2.5 rounded-xl border border-[#B8C0CC] dark:border-[#475569] bg-white dark:bg-[#121212] text-[#111827] dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-[#00B96B] dark:focus:ring-emerald-500 transition-colors placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280]"
                  />
                </div>
              )}
              <button
                onClick={() => setShowBcc((prev) => !prev)}
                className={`text-xs font-bold transition-colors ${showBcc ? 'text-[#00B96B] dark:text-emerald-400' : 'text-[#526B70] dark:text-[#9CA3AF] hover:text-[#00B96B] dark:hover:text-emerald-400'}`}
              >
                {showBcc ? 'Hide Bcc' : 'Bcc'}
              </button>
              {showBcc && (
                <div className="flex items-start space-x-2 mt-2">
                  <label className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-2 flex-shrink-0 w-16">Bcc</label>
                  <input
                    type="text"
                    value={bcc}
                    onChange={(e) => setBcc(e.target.value)}
                    placeholder="recipient@example.com"
                    className="flex-1 px-3 py-2.5 rounded-xl border border-[#B8C0CC] dark:border-[#475569] bg-white dark:bg-[#121212] text-[#111827] dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-[#00B96B] dark:focus:ring-emerald-500 transition-colors placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280]"
                  />
                </div>
              )}
              <div className="flex items-start space-x-2">
                <label className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider mt-2 flex-shrink-0 w-16">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject"
                  className="flex-1 px-3 py-2.5 rounded-xl border border-[#B8C0CC] dark:border-[#475569] bg-white dark:bg-[#121212] text-[#111827] dark:text-[#F8FAFC] text-sm focus:outline-none focus:ring-2 focus:ring-[#00B96B] dark:focus:ring-emerald-500 transition-colors placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280]"
                />
              </div>
            </div>

            {/* Attachments */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider">Attachments</label>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center space-x-1.5 px-3 py-2 rounded-xl border border-[#B8C0CC] dark:border-[#475569] text-[#07566A] dark:text-[#00D98B] text-xs font-bold hover:bg-[#D5F5E7] dark:hover:bg-[#0E3D48] transition-colors"
                >
                  <Paperclip size={14} />
                  <span>Attach files</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
              {attachments.length > 0 && (
                <div className="space-y-1">
                  {attachments.map((att, index) => (
                    <div
                      key={index}
                      className="flex items-center space-x-2 px-3 py-2 rounded-xl border border-[#D8E9E2] dark:border-[#475569] bg-[#F8FAFC] dark:bg-[#121212]"
                    >
                      <span className="text-xs text-[#111827] dark:text-[#F8FAFC] truncate">{att.name}</span>
                      <span className="text-[10px] text-[#526B70] dark:text-[#9CA3AF]">{(att.size / 1024).toFixed(1)} KB</span>
                      <button
                        onClick={() => removeAttachment(index)}
                        className="p-1 text-[#BE123C] dark:text-[#FB7185] hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg"
                        title="Remove attachment"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Body */}
            <div className="border border-[#B8C0CC] dark:border-[#475569] rounded-xl flex flex-col h-64 sm:h-80">
              <FormatToolbar onFormat={(cmd, val) => {
                document.execCommand(cmd, false, val);
                if (editorRef.current) {
                  setBody(editorRef.current.innerHTML);
                }
              }} />
              <div
                ref={editorRef}
                className="flex-1 overflow-y-auto rounded-b-xl bg-white dark:bg-[#1E293B] text-[#111827] dark:text-[#F8FAFC] p-3 sm:p-4 text-sm leading-relaxed focus:outline-none direction-ltr text-left"
                contentEditable
                suppressContentEditableWarning
                dir="ltr"
                onInput={(e) => {
                  hasUserEdited.current = true;
                  setBody(e.target.innerHTML);
                }}
              />
            </div>

            {/* Status indicators */}
            <div className="flex items-center space-x-4 text-[10px]">
              {saving && (
                <span className="flex items-center space-x-1 text-[#07566A] dark:text-[#00D98B] font-bold animate-pulse">
                  Saving draft...
                </span>
              )}
              {!saving && draftId && (
                <span className="text-[#00B96B] dark:text-emerald-400 font-bold">
                  Draft saved
                </span>
              )}
              {sending && (
                <span className="flex items-center space-x-1 text-[#07566A] dark:text-[#00D98B] font-bold animate-pulse">
                  Sending...
                </span>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 bg-[#F8FAFC] dark:bg-[#121212] border-t border-[#D8E9E2] dark:border-[#475569] rounded-b-2xl flex items-center justify-between space-x-3">
          <button
            onClick={saveDraft}
            disabled={saving || isFormEmpty}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 ${
              saving || isFormEmpty
                ? 'border border-[#B8C0CC] dark:border-[#475569] text-[#526B70] dark:text-[#9CA3AF] bg-transparent'
                : 'bg-[#07566A] text-white hover:bg-[#043845] shadow-xs'
            }`}
          >
            {saving ? 'Saving...' : 'Save draft'}
          </button>
          <button
            onClick={handleSendWithAttachments}
            disabled={sending || isFormEmpty}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 ${
              sending || isFormEmpty
                ? 'border border-[#B8C0CC] dark:border-[#475569] text-[#526B70] dark:text-[#9CA3AF] bg-transparent'
                : 'bg-[#00B96B] text-[#043845] hover:bg-[#00D98B] shadow-xs'
            }`}
          >
            {sending ? 'Sending...' : 'Send'}
          </button>
        </div>
      </div>

      {/* Close Confirmation Dialog */}
      {showCloseConfirm && (
        <div className="fixed inset-0 z-60 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={(e) => e.stopPropagation()} />
          <div className="bg-white dark:bg-[#1E293B] border border-[#D8E9E2] dark:border-[#475569] rounded-xl p-6 sm:p-8 w-full max-w-md shadow-xl animate-fade-in-up">
            <h3 className="text-base font-bold text-[#111827] dark:text-[#FFFFFF] mb-2">
              Discard this message?
            </h3>
            <p className="text-sm text-[#526B70] dark:text-[#9CA3AF] mb-6">
              You have unsaved changes. Discard this message?
            </p>
            <div className="flex space-x-3">
              <button
                onClick={() => setShowCloseConfirm(false)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-[#B8C0CC] dark:border-[#475569] text-[#374151] dark:text-[#E2E8F0] text-xs font-bold hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors"
              >
                Keep editing
              </button>
              <button
                onClick={() => {
                  setShowCloseConfirm(false);
                  onClose();
                }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#BE123C] text-white text-xs font-bold hover:bg-[#991B1B] transition-colors"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ComposeWindow;

