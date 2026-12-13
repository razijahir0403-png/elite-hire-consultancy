import React from 'react';
import { Star, Paperclip, ChevronRight, Clock, Mail as MailIcon, Archive, Trash2 as TrashIcon, AlertCircle as AlertIcon } from 'lucide-react';

const formatEmailDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isToday) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

const getSenderInitials = (from) => {
  if (!from) return '?';
  const email = from.split('<')[1]?.replace('>', '') || from.split('@')[0] || from;
  const parts = email.split('.');
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return email.substring(0, 2).toUpperCase();
};

const getSenderName = (from) => {
  if (!from) return '';
  const match = from.match(/^(.+)<[^>]+>$/);
  return match ? match[1].trim() : from.split('@')[0];
};

const EmailListRow = ({
  email,
  isSelected,
  isStarred,
  isUnread,
  onSelect,
  onToggleStar,
  onOpen,
  onArchive,
  onDelete,
  onMarkRead,
  onMarkSpam,
  className = '',
}) => {
  const { id, subject = '', from = '', snippet = '', date, labels = [], attachments = [] } = email;
  const hasAttachment = attachments && attachments.length > 0;
  const isRead = !isUnread;

  return (
    <div
      className={`group flex items-center space-x-3 px-3.5 py-3 sm:py-3.5 rounded-xl cursor-pointer border border-transparent transition-all duration-200 ${isSelected ? 'bg-[#D5F5E7] dark:bg-[#0E3D48] border-[#00B96B]' : 'hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:border-[#B8C0CC] dark:hover:border-[#475569]'} ${isUnread ? 'font-bold' : 'font-normal'} ${className}`}
      onClick={(e) => {
        if (!e.target.closest('[data-action]')) onOpen(email);
      }}
    >
      {/* Checkbox */}
      <input
        type="checkbox"
        checked={isSelected}
        onChange={(e) => {
          e.stopPropagation();
          onSelect(email.id, isSelected);
        }}
        className="w-4 h-4 rounded border-[#B8C0CC] dark:border-[#475569] text-[#00B96B] dark:text-emerald-400 focus:ring-2 focus:ring-[#00B96B] dark:focus:ring-emerald-500 cursor-pointer flex-shrink-0 mt-0.5"
        data-action
      />

      {/* Star */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onToggleStar(email.id, !isStarred);
        }}
        className={`p-1.5 rounded-lg transition-colors ${
          isStarred
            ? 'text-[#FBBF24] dark:text-[#FBBF24] bg-[#FFF1F2] dark:bg-[#FB7185]/20'
            : 'text-[#374151] dark:text-[#E2E8F0] hover:text-[#FBBF24] dark:hover:text-[#FBBF24] hover:bg-[#F8FAFC] dark:hover:bg-[#121212]'
        }`}
        data-action
      >
        <Star size={14} fill={isStarred ? 'currentColor' : 'none'} stroke={isStarred ? 'currentColor' : 'currentColor'} strokeWidth={2} />
      </button>

      {/* Attachment indicator */}
      {hasAttachment && (
        <div className="w-1.5 h-1.5 rounded-full bg-[#526B70] dark:bg-[#9CA3AF] flex-shrink-0 mt-0.5" />
      )}

      {/* Email content */}
      <div className="flex-1 min-w-0 overflow-hidden">
        <div className="flex items-center space-x-2 mb-1">
          <div className="w-7 h-7 rounded-lg bg-[#F8FAFC] dark:bg-[#121212] border border-[#B8C0CC] dark:border-[#475569] flex items-center justify-center text-[10px] font-bold text-[#07566A] dark:text-[#00D98B] flex-shrink-0">
            {getSenderInitials(from)}
          </div>
          <span className="text-xs font-bold text-[#111827] dark:text-[#FFFFFF] truncate block">
            {getSenderName(from)}
          </span>
          <span className="ml-auto text-[10px] text-[#526B70] dark:text-[#9CA3AF] font-normal whitespace-nowrap">
            {formatEmailDate(date)}
          </span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="text-xs text-[#374151] dark:text-[#9CA3AF] truncate block font-normal leading-tight">
            {subject || '(No Subject)'}
          </span>
          <span className="ml-auto text-[10px] text-[#526B70] dark:text-[#6B7280] font-normal whitespace-nowrap">
            {labels.includes('UNREAD') ? 'Unread' : ''}
          </span>
        </div>
        <p className="text-[11px] text-[#526B70] dark:text-[#6B7280] truncate block mt-0.5 font-normal leading-tight">
          {snippet || 'No preview available'}
        </p>
      </div>

      {/* Action buttons on hover */}
      <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity" data-action>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onArchive(email.id);
          }}
          className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] dark:hover:text-[#FFFFFF] transition-colors"
          title="Archive"
          aria-label="Archive"
        >
          <Archive size={13} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete(email.id);
          }}
          className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] dark:hover:text-[#FFFFFF] transition-colors"
          title="Delete"
          aria-label="Delete"
        >
          <TrashIcon size={13} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onMarkSpam(email.id);
          }}
          className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] dark:hover:text-[#FFFFFF] transition-colors"
          title="Mark as Spam"
          aria-label="Mark as Spam"
        >
          <AlertIcon size={13} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onMarkRead(email.id, !isRead);
          }}
          className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] dark:hover:text-[#FFFFFF] transition-colors"
          title={isRead ? 'Mark as Unread' : 'Mark as Read'}
          aria-label={isRead ? 'Mark as Unread' : 'Mark as Read'}
        >
          <MailIcon size={13} />
        </button>
      </div>

      {/* Chevron for mobile */}
      <ChevronRight size={14} className="text-[#B8C0CC] dark:text-[#475569] flex-shrink-0 mt-0.5 hidden sm:block" />
    </div>
  );
};

export default EmailListRow;

