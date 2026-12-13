import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Mail,
  Star,
  Send,
  Archive,
  Trash2,
  Tag,
  Plus,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Inbox as InboxIcon,
} from 'lucide-react';

const GmailSidebar = ({
  isOpen,
  toggleSidebar,
  folderCounts,
  onCompose,
}) => {
  const location = useLocation();

  const folderItems = [
    { name: 'Inbox', path: '/dashboard/mail/inbox', icon: InboxIcon, count: folderCounts?.inbox ?? 0 },
    { name: 'Starred', path: '/dashboard/mail/starred', icon: Star, count: folderCounts?.starred ?? 0 },
    { name: 'Snoozed', path: '/dashboard/mail/snoozed', icon: AlertCircle, count: folderCounts?.snoozed ?? 0 },
    { name: 'Sent', path: '/dashboard/mail/sent', icon: Send, count: folderCounts?.sent ?? 0 },
    { name: 'Drafts', path: '/dashboard/mail/drafts', icon: Mail, count: folderCounts?.drafts ?? 0 },
    { name: 'Important', path: '/dashboard/mail/important', icon: Mail, count: folderCounts?.important ?? 0 },
    { name: 'Spam', path: '/dashboard/mail/spam', icon: AlertCircle, count: folderCounts?.spam ?? 0 },
    { name: 'Trash', path: '/dashboard/mail/trash', icon: Trash2, count: folderCounts?.trash ?? 0 },
    { name: 'Labels', path: '/dashboard/mail/labels', icon: Tag, count: 0 },
  ];

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#043845]/50 dark:bg-black/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={toggleSidebar}
        />
      )}

      {/* Gmail Sidebar Panel */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-white dark:bg-[#1E293B] border-r border-[#B8C0CC] dark:border-[#475569] transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:flex lg:flex-col lg:h-screen shadow-sm ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#B8C0CC] dark:border-[#475569] bg-white dark:bg-[#1E293B]">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#07566A] to-[#043845] flex items-center justify-center text-white font-extrabold text-sm shadow-sm">
              <Mail size={20} />
            </div>
            <div className="overflow-hidden">
              <h1 className="text-sm font-black tracking-tight text-[#111827] dark:text-[#FFFFFF] truncate">
                Mail
              </h1>
              <p className="text-[8px] text-[#00B96B] dark:text-emerald-400 font-extrabold uppercase tracking-widest truncate mt-0.5">
                Tool Gmail
              </p>
            </div>
          </div>
          {window.innerWidth < 1024 && (
            <button
              onClick={toggleSidebar}
              className="lg:hidden p-1.5 rounded-xl text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] dark:hover:text-[#FFFFFF] transition-colors border border-transparent hover:border-[#B8C0CC] dark:hover:border-[#475569]"
            >
              <ChevronLeft size={18} />
            </button>
          )}
        </div>

        {/* Compose Button */}
        <div className="px-4 py-3 border-b border-[#B8C0CC] dark:border-[#475569] bg-white dark:bg-[#1E293B]">
          <button
            onClick={onCompose}
            className="flex w-full items-center space-x-2.5 px-3 py-2.5 rounded-xl bg-[#07566A] text-white text-xs font-extrabold hover:bg-[#043845] shadow-xs transition-colors flex-shrink-0"
          >
            <Plus size={14} />
            <span>Compose</span>
          </button>
        </div>

        {/* Folders */}
        <nav className="flex-1 px-3 py-3 overflow-y-auto">
          <div className="space-y-0.5">
            {folderItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              const showCount = item.count > 0;

              return (
                <NavLink
                  key={item.name}
                  to={item.path}
                  onClick={() => {
                    if (window.innerWidth < 1024) toggleSidebar();
                  }}
                  className={({ isActive: active }) =>
                    `flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-bold tracking-wide transition-all duration-200 border border-transparent group ${
                      active
                        ? 'bg-[#D5F5E7] dark:bg-[#0E3D48] text-[#07566A] dark:text-emerald-300 border-[#00B96B] shadow-xs'
                        : 'text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] hover:text-[#111827] dark:hover:text-[#FFFFFF] hover:border-[#B8C0CC] dark:hover:border-[#475569]'
                    }`
                  }
                >
                  <Icon size={16} className={`transition-colors ${isActive ? 'text-[#00B96B] dark:text-emerald-400' : 'text-[#374151] dark:text-[#E2E8F0] group-hover:text-[#111827] dark:group-hover:text-[#FFFFFF]'}`} />
                  <span className="truncate">{item.name}</span>
                  {showCount && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[10px] font-black leading-none text-white bg-[#07566A] rounded-full shadow-xs">
                      {item.count > 99 ? '99+' : item.count}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#B8C0CC] dark:border-[#475569] bg-white dark:bg-[#1E293B] flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-[#00B96B] animate-ping" />
            <span className="text-[10px] font-extrabold text-[#111827] dark:text-[#F8FAFC] tracking-wider uppercase">
              Online
            </span>
          </div>
          <button
            className="p-1.5 rounded-xl text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors"
            title="More"
          >
            <MoreHorizontal size={16} />
          </button>
        </div>
      </aside>

      {/* Mobile close button shown when sidebar is closed */}
      {isOpen && window.innerWidth >= 1024 && (
        <button
          className="fixed left-[260px] top-4 z-50 p-2 rounded-xl bg-white dark:bg-[#1E293B] border border-[#B8C0CC] dark:border-[#475569] shadow-lg transition-all hover:bg-[#F8FAFC] dark:hover:bg-[#26354A] lg:hidden"
          onClick={toggleSidebar}
          title="Close sidebar"
        >
          <ChevronRight size={18} />
        </button>
      )}
    </>
  );
};

export default GmailSidebar;

