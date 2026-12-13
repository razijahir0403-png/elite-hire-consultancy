import React from 'react';

const SkeletonLine = ({ width = '100%', height = '14px', className = '' }) => {
  return (
    <div
      className={`animate-pulse bg-[#E2E9E2] dark:bg-[#26354A] rounded-sm ${className}`}
      style={{ width, height }}
    />
  );
};

const SkeletonAvatar = ({ className = '' }) => {
  return (
    <div
      className={`animate-pulse bg-[#E2E9E2] dark:bg-[#26354A] rounded-full ${className}`}
      style={{ width: '40px', height: '40px' }}
    />
  );
};

const SkeletonRow = () => {
  return (
    <div className="flex items-center space-x-3 py-4 px-4 border-b border-[#D8E9E2] dark:border-[#273548]">
      <SkeletonAvatar className="flex-shrink-0" />
      <div className="flex-1 space-y-2 min-w-0">
        <SkeletonLine width="60%" />
        <SkeletonLine width="40%" />
      </div>
      <SkeletonLine width="20%" height="14px" />
    </div>
  );
};

const SkeletonList = ({ count = 5 }) => {
  return (
    <div className="space-y-0">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonRow key={i} />
      ))}
    </div>
  );
};

const SkeletonEmailView = () => {
  return (
    <div className="space-y-6 p-6">
      <div className="space-y-4">
        <SkeletonLine width="30%" height="24px" />
        <SkeletonLine width="50%" height="20px" />
        <SkeletonLine width="100%" height="16px" />
        <SkeletonLine width="70%" height="14px" className="mt-2" />
      </div>
      <div className="space-y-3">
        <SkeletonLine width="100%" height="16px" className="mb-4" />
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonLine key={i} width={i % 2 === 0 ? '100%' : '60%'} height="16px" />
          ))}
        </div>
      </div>
    </div>
  );
};

export { SkeletonLine, SkeletonAvatar, SkeletonRow, SkeletonList, SkeletonEmailView };

