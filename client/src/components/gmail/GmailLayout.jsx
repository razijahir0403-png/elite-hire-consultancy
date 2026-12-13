import React, { useState,useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Mail, Inbox as InboxIcon, Sidebar as SidebarIcon, X } from 'lucide-react';
import api from '../../api';
import { useAuth } from '../../hooks/useAuth';
import { toast } from 'react-toastify';
import GmailSidebar from './GmailSidebar';
import EmailList from './EmailList';
import EmailView from './EmailView';
import ComposeWindow from './ComposeWindow';

const FOLDER_TITLES = {
  inbox: 'Inbox',
  sent: 'Sent',
  drafts: 'Drafts',
  starred: 'Starred',
  spam: 'Spam',
  trash: 'Trash',
  labels: 'Labels',
  snoozed: 'Snoozed',
  important: 'Important',
};

const GmailLayout = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [view, setView] = useState('list'); // 'list' | 'view'
  const [composeOpen, setComposeOpen] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [folderCounts, setFolderCounts] = useState({});
  const [gmailConnected, setGmailConnected] = useState(null);
  const [connecting, setConnecting] = useState(false);

  const currentFolder = location.pathname.split('/dashboard/mail/')[1] || 'inbox';

  const fetchFolderCounts = useCallback(async () => {
    try {
      const { data } = await api.get('/gmail/mail/counts');
      if (data?.success) {
        setFolderCounts({
          inbox: data.data.inbox ?? 0,
          sent: data.data.sent ?? 0,
          drafts: data.data.drafts ?? 0,
          starred: data.data.starred ?? 0,
          spam: data.data.spam ?? 0,
          trash: data.data.trash ?? 0,
        });
        setGmailConnected(data.data.gmailConnected ?? null);
      }
    } catch (err) {
      console.error('Failed to fetch folder counts:', err);
    }
  }, []);

  const handleEmailSelect = (email) => {
    setSelectedEmail(email);
    setView('view');
  };

  const handleBackToList = () => {
    setSelectedEmail(null);
    setView('list');
  };

  const handleCompose = (initialData = {}) => {
    setComposeOpen(true);
  };

  const handleEmailUpdated = () => {
    setSelectedEmail(null);
    setView('list');
  };
  const handleConnect = async () => {
    if (!user) {
      toast.error('Please log in to connect Gmail.');
      navigate('/login');
      return;
    }
    if (connecting) return;
    setConnecting(true);
    try {
      const { data } = await api.get('/gmail/connect');
      if (data?.authUrl) {
        window.location.href = data.authUrl;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to connect Gmail. Please try again.');
      setConnecting(false);
    }
  };

  const isMobile = window.innerWidth < 1024;

  useEffect(() => {
    fetchFolderCounts();
  }, [fetchFolderCounts]);

  useEffect(() => {
    if (location.pathname === '/dashboard/mail') {
      navigate('/dashboard/mail/inbox');
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const gmailStatus = searchParams.get('gmail');
    const gmailMessage = searchParams.get('message');
    const gmailEmail = searchParams.get('email');

    if (gmailStatus === 'connected') {
      toast.success(`Gmail connected${gmailEmail ? ` (${gmailEmail})` : ''}.`, {
        position: 'top-right',
        autoClose: 5000,
      });
      fetchFolderCounts();
    } else if (gmailStatus === 'error') {
      toast.error(gmailMessage || 'Failed to connect Gmail. Please try again.', {
        position: 'top-right',
        autoClose: 8000,
      });
    }

    // Clean URL without query params
    if (gmailStatus) {
      const newUrl = location.pathname;
      window.history.replaceState({}, '', newUrl);
    }
  }, [location]);

  // Clear selected email when switching folders
  useEffect(() => {
    setSelectedEmail(null);
    setView('list');
  }, [location.pathname]);

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8FAFC] dark:bg-[#121212]">
      {/* Gmail Sidebar */}
      <GmailSidebar
        isOpen={sidebarOpen}
        toggleSidebar={() => setSidebarOpen((prev) => !prev)}
        folderCounts={folderCounts}
        onCompose={handleCompose}
      />

      {/* Main Content Area */}
      <div className={`flex flex-col flex-1 h-screen overflow-hidden relative transition-all duration-300 ${isMobile && sidebarOpen ? 'translate-x-[280px] lg:translate-x-0' : ''}`}>
        {/* Mini header for mobile */}
        {isMobile && sidebarOpen && (
          <div className="lg:hidden px-4 py-3 bg-white dark:bg-[#1E293B] border-b border-[#D8E9E2] dark:border-[#475569] flex items-center justify-between z-20">
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-2 rounded-xl text-[#374151] dark:text-[#E2E8F0] hover:bg-[#F8FAFC] dark:hover:bg-[#121212] transition-colors"
              title="Close"
            >
              <X size={18} />
            </button>
            <h2 className="text-base font-black text-[#111827] dark:text-[#FFFFFF] flex-1">
              {FOLDER_TITLES[currentFolder] || 'Mail'}
            </h2>
            <button
              onClick={handleCompose}
              className="p-2 rounded-xl bg-[#07566A] text-white hover:bg-[#043845] transition-colors"
              title="Compose"
            >
              <Mail size={18} />
            </button>
          </div>
        )}

        {/* Content */}
        <div className={`flex-1 h-full overflow-hidden relative ${view === 'view' && !isMobile ? 'flex' : ''}`}>
          {view === 'list' ? (
            <EmailList
              folder={currentFolder}
              onEmailSelect={handleEmailSelect}
              onCompose={handleCompose}
              onConnect={handleConnect}
              folderCounts={folderCounts}
              gmailConnected={gmailConnected}
            />
          ) : (
            <EmailView
              email={selectedEmail}
              onBack={handleBackToList}
              onCompose={handleCompose}
              onEmailUpdated={handleEmailUpdated}
              userEmail={user?.email}
            />
          )}
        </div>
      </div>

      {/* Compose Window */}
      <ComposeWindow
        isOpen={composeOpen}
        onClose={() => setComposeOpen(false)}
        onSendSuccess={handleEmailUpdated}
      />
    </div>
  );
};

export default GmailLayout;

