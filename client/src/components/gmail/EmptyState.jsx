import React from 'react';

const EmptyState = ({ title, description, icon: Icon, actionLabel, onAction }) => {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center p-8 sm:p-12">
      {Icon && (
        <div className="w-16 h-16 rounded-2xl bg-[#F8FAFC] dark:bg-[#121212] border border-[#B8C0CC] dark:border-[#475569] flex items-center justify-center mb-6 text-[#00B96B] dark:text-emerald-400">
          <Icon size={32} />
        </div>
      )}
      <h3 className="text-lg font-extrabold text-[#111827] dark:text-[#FFFFFF] mb-2">{title}</h3>
      <p className="text-[#526B70] dark:text-[#9CA3AF] text-sm mb-6 max-w-sm">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="px-5 py-2.5 rounded-xl bg-[#07566A] text-white text-xs font-extrabold hover:bg-[#043845] dark:bg-[#07566A] dark:text-white dark:hover:bg-[#043845] transition-colors shadow-xs flex items-center space-x-2"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

export default EmptyState;

