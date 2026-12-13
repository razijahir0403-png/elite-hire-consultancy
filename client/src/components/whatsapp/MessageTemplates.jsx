import React from 'react';

const MessageTemplates = ({ selectedTemplate, setSelectedTemplate, templates, message, setMessage, clearMessage, copyMessage, charCount }) => (
  <div className="wa-panel">
    <h3>Section 02 – Select Message Template</h3>
    <div className="wa-row">
      <label>Message Template</label>
      <select className="wa-select" value={selectedTemplate} onChange={(e) => setSelectedTemplate(e.target.value)}>
        {templates.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </div>
    <div className="wa-row">
      <label>Message Content</label>
      <textarea className="message-textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
    </div>
    <div className="wa-actions">
      <button onClick={clearMessage}>Clear Message</button>
      <button onClick={copyMessage}>Copy Message</button>
      <span>{charCount} chars</span>
    </div>
  </div>
);

export default MessageTemplates;
