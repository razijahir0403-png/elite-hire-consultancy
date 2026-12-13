import React, { useRef, useCallback } from 'react';

const RichTextEditor = ({ value, onChange, className = '' }) => {
  const editorRef = useRef(null);

  const format = useCallback((command, value = null) => {
    document.execCommand(command, false, value);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  }, [onChange]);

  const handlePaste = (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const handleInput = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  return (
    <div
      ref={editorRef}
      className={`min-h-[200px] max-h-[400px] overflow-y-auto rounded-xl border border-[#D8E9E2] dark:border-[#475569] bg-white dark:bg-[#1E293B] text-[#111827] dark:text-[#F8FAFC] p-3 sm:p-4 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#00B96B] dark:focus:ring-emerald-500 transition-all ${className}`}
      contentEditable
      suppressContentEditableWarning
      onInput={handleInput}
      onPaste={handlePaste}
      dangerouslySetInnerHTML={{ __html: value || '' }}
    />
  );
};

const FormatToolbar = ({ onFormat }) => {
  return (
    <div className="flex items-center space-x-1 px-2 py-1.5 bg-[#F8FAFC] dark:bg-[#121212] border-b border-[#D8E9E2] dark:border-[#475569] rounded-t-xl">
      <button onClick={() => onFormat('bold')} className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors" title="Bold">
        <b size={14} />
      </button>
      <button onClick={() => onFormat('italic')} className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors" title="Italic">
        <i size={14} />
      </button>
      <button onClick={() => onFormat('underline')} className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors" title="Underline">
        <u size={14} />
      </button>
      <div className="w-px h-4 bg-[#B8C0CC] dark:bg-[#475569] mx-1" />
      <button onClick={() => onFormat('insertUnorderedList')} className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors" title="Bullet List">
        <svg size={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="3.5" cy="6" r="1" fill="currentColor" />
          <circle cx="3.5" cy="12" r="1" fill="currentColor" />
          <circle cx="3.5" cy="18" r="1" fill="currentColor" />
          <line x1="7" y1="6" x2="19" y2="6" stroke="currentColor" />
          <line x1="7" y1="12" x2="19" y2="12" stroke="currentColor" />
          <line x1="7" y1="18" x2="19" y2="18" stroke="currentColor" />
        </svg>
      </button>
      <button onClick={() => onFormat('insertOrderedList')} className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors" title="Numbered List">
        <svg size={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="7" y1="6" x2="19" y2="6" stroke="currentColor" />
          <line x1="7" y1="12" x2="19" y2="12" stroke="currentColor" />
          <line x1="7" y1="18" x2="19" y2="18" stroke="currentColor" />
          <path d="M5 6h14M5 12h14M5 18h14" stroke="currentColor" />
        </svg>
      </button>
      <div className="w-px h-4 bg-[#B8C0CC] dark:bg-[#475569] mx-1" />
      <button
        onClick={() => {
          const url = window.prompt('Enter link URL:');
          if (url) onFormat('createLink', url);
        }}
        className="p-1.5 rounded-lg text-[#374151] dark:text-[#E2E8F0] hover:bg-[#E2E9E2] dark:hover:bg-[#1E293B] transition-colors" title="Insert Link"
      >
        <svg size={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke="currentColor" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.72-1.71" stroke="currentColor" />
        </svg>
      </button>
    </div>
  );
};

export { RichTextEditor, FormatToolbar };

