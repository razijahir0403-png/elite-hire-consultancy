import React, { useState } from 'react';

const ChatHistory = ({ history, addReceived, clearHistory }) => {
  const [receivedText, setReceivedText] = useState('');
  return (
    <div className="wa-panel">
      <h3>Section 04 – Chat History</h3>
      <div className="wa-row">
        <input value={receivedText} onChange={(e) => setReceivedText(e.target.value)} placeholder="Received message" />
        <button onClick={() => { if (receivedText.trim()) { addReceived(receivedText); setReceivedText(''); } }}>Add Received Message</button>
        <button onClick={clearHistory}>Clear History</button>
      </div>
      <div className="wa-chat">
        {history.map((m, i) => (
          <div key={i} className={`wa-bubble ${m.type === 'sent' ? 'sent' : 'received'}`}>
            <div>{m.text}</div>
            <div className="wa-time">{m.type === 'sent' ? 'Sent' : 'Received'} • {m.time}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ChatHistory;

