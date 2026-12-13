import React, { useState, useCallback, useEffect } from 'react';
import { Search, RefreshCw, Archive as ArchiveIcon, Trash2, Mail as MailIcon, AlertCircle as AlertIcon, Star as StarIcon, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'react-toastify';
import api from '../../api';
import EmptyState from './EmptyState';
import { SkeletonRow, SkeletonList } from './SkeletonLoader';
import EmailListRow from './EmailListRow';

const FOLDER_API_PATHS = {
  inbox: '/gmail/mail/inbox',
  sent: '/gmail/mail/sent',
  drafts: '/gmail/mail/drafts',
  starred: '/gmail/mail/starred',
  spam: '/gmail/mail/spam',
  trash: '/gmail/mail/trash',
  snoozed: '/gmail/mail/inbox',
  important: '/gmail/mail/inbox',
  labels: '/gmail/mail/inbox',
};

const EmailList = ({ folder, onEmailSelect, onCompose, onConnect, folderCounts, gmailConnected: propGmailConnected }) => {
  const [emails, setEmails] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isSelectAll, setIsSelectAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageToken, setPageToken] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [resultSize, setResultSize] = useState(0);
  const [error, setError] = useState(null);
  const [gmailConnected, setGmailConnected] = useState(propGmailConnected ?? null);
  const [bulkActionModal, setBulkActionModal] = useState(null);

  const fetchEmails = useCallback(async (reset = true, token = null, q = null, signal) => {
    setLoading(true);
    setError(null);
    try {
      const apiPath = FOLDER_API_PATHS[folder] || '/gmail/mail/inbox';
      const params = {
        maxResults: 20,
        pageToken: token,
        q: q || searchQuery || undefined,
      };
      if (folder === 'inbox') params.labelIds = ['INBOX'];
      if (folder === 'sent') params.labelIds = ['SENT'];
      if (folder === 'drafts') params.labelIds = ['DRAFT'];
      if (folder === 'starred') params.labelIds = ['STARRED'];
      if (folder === 'spam') params.labelIds = ['SPAM'];
      if (folder === 'trash') params.labelIds = ['TRASH'];
      if (folder === 'snoozed') params.labelIds = ['SNOOZED'];
      if (folder === 'important') params.labelIds = ['IMPORTANT'];

      const { data } = await api.get(apiPath, { params, signal });
      if (signal?.aborted) return;

      const newEmails = Array.isArray(data?.data?.messages) ? data.data.messages : [];

      if (reset) {
        setEmails(newEmails);
        setPageToken(data.data.nextPageToken || null);
        setHasMore(Boolean(data.data.nextPageToken));
        setResultSize(data.data.resultSizeEstimate || 0);
        setSelectedIds([]);
        setIsSelectAll(false);
      } else {
        setEmails((prev) => [...prev, ...newEmails]);
        setPageToken(data.data.nextPageToken || null);
        setHasMore(Boolean(data.data.nextPageToken));
      }

      if (typeof data.data?.gmailConnected === 'boolean') {
        setGmailConnected(data.data.gmailConnected);
      }
    } catch (err) {
      if (signal?.aborted || err.name === 'CanceledError') return;
      console.error('Failed to fetch emails:', err);
      setError(err.response?.data?.message || 'Failed to load emails');
      toast.error(err.response?.data?.message || 'Failed to load emails');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [folder, searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    fetchEmails(true, null, searchQuery, controller.signal);
    return () => controller.abort();
  }, [folder, fetchEmails, searchQuery]);

  useEffect(() => {
    setGmailConnected(propGmailConnected ?? null);
  }, [propGmailConnected]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchEmails(true, null, searchQuery);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    fetchEmails(true, null, searchQuery);
  };

  const handleLoadMore = () => {
    if (hasMore && pageToken && !loading) {
      fetchEmails(false, pageToken, searchQuery);
    }
  };

  const toggleSelection = (id, checked) => {
    setSelectedIds((prev) =>
      checked ? [...prev, id] : prev.filter((i) => i !== id)
    );
  };

  const toggleSelectAll = () => {
    const allIds = emails.map((e) => e.id).filter(Boolean);
    if (isSelectAll || selectedIds.length === allIds.length) {
      setSelectedIds([]);
      setIsSelectAll(false);
    } else {
      setSelectedIds([...allIds]);
      setIsSelectAll(true);
    }
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setIsSelectAll(false);
  };

  const executeBulkAction = async (action) => {
    if (selectedIds.length === 0) return;
    setBulkActionModal(null);
    try {
      const promises = selectedIds.map((id) => {
        switch (action) {
          case 'archive':
            return api.patch(`/gmail/mail/messages/${id}/archive`);
          case 'delete':
            return api.patch(`/gmail/mail/messages/${id}/trash`);
          case 'mark-read':
            return api.patch(`/gmail/mail/messages/${id}/read`);
          case 'mark-unread':
            return api.patch(`/gmail/mail/messages/${id}/unread`);
          case 'mark-spam':
            return api.patch(`/gmail/mail/messages/${id}/spam`);
          case 'star':
            return api.patch(`/gmail/mail/messages/${id}/star`);
          case 'unstar':
            return api.patch(`/gmail/mail/messages/${id}/unstar`);
          default:
            return Promise.resolve();
        }
      });
      await Promise.all(promises);
      toast.success(`${selectedIds.length} email${selectedIds.length === 1 ? '' : 's'} ${action}ed`);
      clearSelection();
      fetchEmails(true);
    } catch (err) {
      console.error(`Bulk ${action} failed:`, err);
      toast.error(err.response?.data?.message || `Failed to ${action} emails`);
    }
  };

  const openBulkModal = (action) => {
    setBulkActionModal(action);
  };

  const canBulkAction = selectedIds.length > 0;

  const isAnyUnread = emails.some((e) => e.labels?.includes('UNREAD'));

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#F8FAFC] dark:bg-[#121212]">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 bg-white dark:bg-[#1E293B] border-b border-[#D8E9E2] dark:border-[#475569] z-10 flex-shrink-0">
        {selectedIds.length > 0 ? (
          <div className="flex items-center space-x-3">
            <span className="text-xs font-bold text-[#111827] dark:text-[#F8FAFC]">
              {selectedIds.length} selected
            </span>
            <button
              onClick={() => openBulkModal('archive')}
              className="text-xs font-bold text-[#07566A] dark:text-[#00D98B] hover:underline"
            >
              Archive
            </button>
            <button
              onClick={() => openBulkModal('delete')}
              className="text-xs font-bold text-[#BE123C] dark:text-[#FB7185] hover:underline"
            >
              Delete
            </button>
            <button
              onClick={() => openBulkModal('mark-read')}
              className="text-xs font-bold text-[#07566A] dark:text-[#00D98B] hover:underline"
            >
              Mark read
            </button>
            <button
              onClick={() => openBulkModal('mark-spam')}
              className="text-xs font-bold text-[#BE123C] dark:text-[#FB7185] hover:underline"
            >
              Mark spam
            </button>
            <button
              onClick={clearSelection}
              className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] hover:underline"
            >
              Clear selection
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-3">
            <button
              onClick={onCompose}
              className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-[#07566A] text-white text-xs font-extrabold hover:bg-[#043845] shadow-xs transition-colors"
            >
              <MailIcon size={14} />
              <span>Compose</span>
            </button>
            <div className="flex-1 max-w-[500px] sm:max-w-[600px] md:max-w-[650px]">
              <form onSubmit={handleSearch} className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#526B70] dark:text-[#9CA3AF]" />
                <input
                  type="text"
                  placeholder="Search emails"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-[#B8C0CC] dark:border-[#475569] bg-white dark:bg-[#121212] text-[#111827] dark:text-[#F8FAFC] text-xs focus:outline-none focus:ring-2 focus:ring-[#00B96B] dark:focus:ring-emerald-500 transition-colors"
                />
                <button
                  type="submit"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#07566A] dark:text-[#00D98B] font-bold text-xs"
                >
                  Search
                </button>
              </form>
            </div>
            <button
              onClick={handleRefresh}
              className={`p-2 rounded-xl text-[#374151] dark:text-[#E2E8F0] transition-colors ${
                refreshing
                  ? 'animate-spin text-[#00B96B]'
                  : 'hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827]'
              }`}
              title="Refresh"
              aria-label="Refresh"
            >
              <RefreshCw size={16} />
            </button>
          </div>
        )}
      </div>

      {/* Bulk Action Confirmation Modal */}
      {bulkActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/80 backdrop-blur-sm" onClick={() => setBulkActionModal(null)}>
          <div className="bg-white dark:bg-[#1E293B] rounded-2xl border border-[#B8C0CC] dark:border-[#475569] p-5 sm:p-6 max-w-sm shadow-xl">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-[#FFFFFF] mb-3">
              {bulkActionModal === 'delete' ? 'Delete emails?' : `Mark as ${bulkActionModal.replace('-', ' ')}?`}
            </h3>
            <p className="text-xs text-[#526B70] dark:text-[#9CA3AF] mb-5">
              This will {bulkActionModal === 'delete' ? 'move to trash' : bulkActionModal} {selectedIds.length} email{selectedIds.length === 1 ? '' : 's'}.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={() => setBulkActionModal(null)}
                className="flex-1 py-2.5 rounded-xl border border-[#B8C0CC] dark:border-[#475569] text-[#374151] dark:text-[#E2E8F0] text-xs font-bold hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => executeBulkAction(bulkActionModal)}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                  bulkActionModal === 'delete'
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-[#07566A] text-white hover:bg-[#043845]'
                }`}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {loading && emails.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64">
            <SkeletonList count={5} />
          </div>
        ) : gmailConnected === false ? (
          <EmptyState
            title="Connect your Gmail account"
            description="Sign in with Google to access your Gmail inbox."
            icon={MailIcon}
            actionLabel="Connect Gmail"
            onAction={onConnect}
          />
        ) : error && emails.length === 0 ? (
          <EmptyState
            title="Unable to load emails"
            description={error}
            icon={AlertIcon}
            actionLabel="Try again"
            onAction={() => fetchEmails(true)}
          />
        ) : emails.length === 0 ? (
          <EmptyState
            title="No emails found"
            description={searchQuery ? 'No emails match your search.' : 'Your mailbox is empty.'}
            icon={MailIcon}
            actionLabel="Compose email"
            onAction={onCompose}
          />
        ) : (
          <>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-[#526B70] dark:text-[#9CA3AF] uppercase tracking-wider">
                {resultSize} email{resultSize !== 1 ? 's' : ''}
              </span>
              {hasMore && (
                <button
                  onClick={handleLoadMore}
                  disabled={loading}
                  className="text-xs font-bold text-[#07566A] dark:text-[#00D98B] hover:underline flex items-center space-x-1"
                >
                  Load more
                  {loading && <RefreshCw size={12} className="animate-spin" />}
                </button>
              )}
            </div>

            <div className="space-y-1">
              {emails.map((email) => {
                const isSelected = selectedIds.includes(email.id);
                const isStarred = email.labels?.includes('STARRED');
                const isUnread = email.labels?.includes('UNREAD');
                return (
                  <EmailListRow
                    key={email.id}
                    email={email}
                    isSelected={isSelected}
                    isStarred={isStarred}
                    isUnread={isUnread}
                    onSelect={toggleSelection}
                    onToggleStar={(id, starred) => {
                      setSelectedIds((prev) => prev.filter((i) => i !== id));
                      const action = starred ? 'star' : 'unstar';
                      api
                        .patch(`/gmail/mail/messages/${id}/${action}`)
                        .then(() => {
                          toast.success(starred ? 'Starred' : 'Unstarred');
                          fetchEmails(true);
                        })
                        .catch((err) =>
                          toast.error(err.response?.data?.message || 'Failed to update star')
                        );
                    }}
                    onOpen={onEmailSelect}
                    onArchive={(id) => {
                      api
                        .patch(`/gmail/mail/messages/${id}/archive`)
                        .then(() => {
                          toast.success('Archived');
                          setSelectedIds((prev) => prev.filter((i) => i !== id));
                          fetchEmails(true);
                        })
                        .catch((err) =>
                          toast.error(err.response?.data?.message || 'Failed to archive')
                        );
                    }}
                    onDelete={(id) => {
                      if (!window.confirm('Move this email to trash?')) return;
                      api
                        .patch(`/gmail/mail/messages/${id}/trash`)
                        .then(() => {
                          toast.success('Moved to trash');
                          setSelectedIds((prev) => prev.filter((i) => i !== id));
                          fetchEmails(true);
                        })
                        .catch((err) =>
                          toast.error(err.response?.data?.message || 'Failed to delete')
                        );
                    }}
                    onMarkRead={(id, markRead) => {
                      const action = markRead ? 'read' : 'unread';
                      api
                        .patch(`/gmail/mail/messages/${id}/${action}`)
                        .then(() => {
                          toast.success(markRead ? 'Marked as read' : 'Marked as unread');
                          fetchEmails(true);
                        })
                        .catch((err) =>
                          toast.error(err.response?.data?.message || 'Failed to update read status')
                        );
                    }}
                    onMarkSpam={(id) => {
                      api
                        .patch(`/gmail/mail/messages/${id}/spam`)
                        .then(() => {
                          toast.success('Moved to spam');
                          setSelectedIds((prev) => prev.filter((i) => i !== id));
                          fetchEmails(true);
                        })
                        .catch((err) =>
                          toast.error(err.response?.data?.message || 'Failed to mark as spam')
                        );
                    }}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default EmailList;

