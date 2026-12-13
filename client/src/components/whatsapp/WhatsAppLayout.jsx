import React, { useState, useEffect } from 'react';
import SenderDetails from './SenderDetails';
import MessageTemplates from './MessageTemplates';
import ChatHistory from './ChatHistory';
import './whatsapp.css';

const templates = {
  'Job Request': 'Hello {client},\n\nI am {sender}. We have an exciting job opportunity that may interest you. Please let me know if you would like more details.\n\nRegards,\n{sender}',
  'Business Introduction': 'Hello {client},\n\nI am {sender}. I wanted to introduce our services and explore how we can work together.\n\nBest regards,\n{sender}',
  'Follow Up Message': 'Hello {client},\n\nThis is {sender} following up on our previous conversation. Please let me know if you have any questions.\n\nThanks,\n{sender}',
  'Meeting Request': 'Hello {client},\n\nI am {sender}. Could we schedule a quick meeting to discuss further?\n\nRegards,\n{sender}',
  'Thanking': 'Hello {client},\n\nThank you for your time and support. It was great connecting with you.\n\nBest,\n{sender}',
  'Custom': '',
};

const WhatsAppLayout = () => {
  const [senderName, setSenderName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [senderNumber, setSenderNumber] = useState('');
  const [clientNumber, setClientNumber] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('Custom');

  useEffect(() => {
    if (selectedTemplate === 'Custom') { setMessage(''); return; }
    let text = templates[selectedTemplate] || '';
    text = text.replace(/{sender}/g, senderName || 'Sender');
    text = text.replace(/{client}/g, 'Client');
    setMessage(text);
  }, [selectedTemplate]);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState([]);

  const loadTemplate = () => {
    let text = templates[selectedTemplate] || '';
    text = text.replace(/{sender}/g, senderName || 'Sender');
    text = text.replace(/{client}/g, 'Client');
    setMessage(text);
  };

  const clearMessage = () => setMessage('');

  const copyMessage = async () => {
    try { await navigator.clipboard.writeText(message); } catch (e) {}
  };

  const validatePhone = (num) => /^\d{7,15}$/.test((num || '').replace(/\D/g, ''));

  const sendWhatsApp = () => {
    if (!validatePhone(clientNumber)) { alert('Invalid client phone number'); return; }
    const encoded = encodeURIComponent(message);
    const url = `https://wa.me/${countryCode.replace('+', '')}${clientNumber}?text=${encoded}`;
    window.open(url, '_blank');
    setHistory((h) => [...h, { type: 'sent', text: message, time: new Date().toLocaleString() }]);
  };

  const addReceived = (text) => {
    setHistory((h) => [...h, { type: 'received', text, time: new Date().toLocaleString() }]);
  };

  const clearHistory = () => setHistory([]);

  return (
    <div className="whatsapp-page">
      <div className="wa-header">WhatsApp</div>
      <div className="wa-grid">
        <SenderDetails
          senderName={senderName} setSenderName={setSenderName}
          countryCode={countryCode} setCountryCode={setCountryCode}
          senderNumber={senderNumber} setSenderNumber={setSenderNumber}
          clientNumber={clientNumber} setClientNumber={setClientNumber}
        />
        <MessageTemplates
          selectedTemplate={selectedTemplate} setSelectedTemplate={setSelectedTemplate}
          templates={Object.keys(templates)}
          message={message} setMessage={setMessage}
          loadTemplate={loadTemplate} clearMessage={clearMessage} copyMessage={copyMessage}
          charCount={message.length}
        />
      </div>
      <div className="wa-send">
        <button className="wa-btn-send" onClick={sendWhatsApp}>Send via WhatsApp</button>
      </div>
      <ChatHistory history={history} addReceived={addReceived} clearHistory={clearHistory} />
    </div>
  );
};

export default WhatsAppLayout;

