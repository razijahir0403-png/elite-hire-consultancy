import React from 'react';
import { Download, File, Image, PlayCircle, Volume2, Lock } from 'lucide-react';

const getFileIcon = (mimeType) => {
  if (mimeType.startsWith('image/')) return <Image size={16} />;
  if (mimeType.startsWith('audio/')) return <Volume2 size={16} />;
  if (mimeType.startsWith('video/')) return <PlayCircle size={16} />;
  if (mimeType.includes('pdf')) return <File size={16} />;
  return <File size={16} />;
};

const formatFileSize = (bytes) => {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const AttachmentPreview = ({ attachment, onDownload, className = '' }) => {
  const { filename, mimeType, size, attachmentId, messageId } = attachment;
  const isImage = mimeType?.startsWith('image/');

  const handleDownload = () => {
    if (onDownload) onDownload(messageId, attachmentId, filename);
  };

  return (
    <div
      className={`flex items-center space-x-2 px-3 py-2 rounded-xl border border-[#D8E9E2] dark:border-[#475569] bg-[#F8FAFC] dark:bg-[#121212] text-xs font-semibold cursor-pointer hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors ${className}`}
      onClick={handleDownload}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && handleDownload()}
    >
      {getFileIcon(mimeType)}
      <span className="truncate max-w-[200px]" title={filename}>
        {filename}
      </span>
      <span className="text-[#526B70] dark:text-[#9CA3AF]">
        {formatFileSize(size)}
      </span>
      <Download size={14} className="text-[#00B96B] dark:text-emerald-400" />
    </div>
  );
};

export default AttachmentPreview;
export { formatFileSize };

