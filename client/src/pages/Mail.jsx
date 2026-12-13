import React, { Suspense } from 'react';

const GmailLayout = React.lazy(() => import('../components/gmail/GmailLayout'));

const Mail = () => (
  <Suspense fallback={
    <div className="h-screen w-full flex items-center justify-center bg-[#F8FAFC] dark:bg-[#121212]">
      <div className="flex flex-col items-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-[#EAF8F3] dark:bg-[#16202E] border border-[#D8E9E2] dark:border-[#273548] flex items-center justify-center text-[#00B96B] dark:text-emerald-400">
          <svg size={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
            <polyline points="22,6 12,13 2,6" />
          </svg>
        </div>
        <span className="text-sm font-bold text-[#07566A] dark:text-emerald-300">Loading Mail...</span>
      </div>
    </div>
  }>
    <GmailLayout />
  </Suspense>
);

export default Mail;

