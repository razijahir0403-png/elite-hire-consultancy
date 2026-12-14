import React, { useState, useEffect } from 'react';
import SenderDetails from './SenderDetails';
import MessageTemplates from './MessageTemplates';
import ChatHistory from './ChatHistory';
import './whatsapp.css';

const templates = {
  'Job Request': `Request ID: XXXXXXXXX

Dear HR Team,

Greetings from Eleventis – Trainings & Development Hub!

We are reaching out to your esteemed organization regarding potential job opportunities for our trained and verified candidates who are actively seeking employment.

We currently have candidates from various educational backgrounds and skill sets who are prepared to take up suitable roles in your organization.

Kindly share your available vacancies, eligibility criteria, job descriptions, and other relevant details.

While replying this Message Kindly Mention the Request ID Number.`,
  'Business Introduction': `Hi, this is XXXXXXXXXX From Eleventis Trainings and Development Hub. We provide placement consultancy and training services. We would be happy to collaborate with your organization. Please let us know if you have any requirements.`,
  'Follow-up Message': `Hi, this is XXXXXXXX From Eleventis. We are following up on our previous communication. Kindly share an update regarding the same. Thank you.`,
  'Meeting Request': `We would like to schedule a meeting to discuss a possible collaboration. Kindly let us know your convenient date and time.`,
  'Thanking': `Thank you for your valuable response. We appreciate your time and support. Looking forward to working together.`,
  'Custom': '',
};

const applySenderName = (text, senderName) => {
  const name = (senderName || '').trim();
  if (!name) return text;
  return text.replace(/(Request ID: )X{7,}|X{7,}/g, (match, requestIdPrefix) => (requestIdPrefix ? match : name));
};

const removeSenderName = (text, senderName) => {
  const name = (senderName || '').trim();
  if (!name) return text;
  return text.split(name).join('XXXXXXX');
};

const WhatsAppLayout = () => {
  const [senderName, setSenderName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [senderNumber, setSenderNumber] = useState('');
  const [clientNumber, setClientNumber] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('Custom');
  const [rawMessage, setRawMessage] = useState('');
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (selectedTemplate === 'Custom') { setRawMessage(''); return; }
    setRawMessage(templates[selectedTemplate] || '');
  }, [selectedTemplate]);

  const message = applySenderName(rawMessage, senderName);

  const loadTemplate = () => {
    setRawMessage(templates[selectedTemplate] || '');
  };

  const clearMessage = () => setRawMessage('');

  const handleMessageChange = (value) => {
    setRawMessage(removeSenderName(value, senderName));
  };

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
          message={message} setMessage={handleMessageChange}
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

