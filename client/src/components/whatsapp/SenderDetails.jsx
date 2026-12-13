import React from 'react';

const SenderDetails = ({ senderName, setSenderName, countryCode, setCountryCode, senderNumber, setSenderNumber, clientNumber, setClientNumber }) => (
  <div className="wa-panel">
    <h3>Section 01 – Sender Details</h3>
    <div className="wa-row">
      <label>Sender Name</label>
      <input value={senderName} onChange={(e) => setSenderName(e.target.value)} />
    </div>
    <div className="wa-row">
      <label>Country Code</label>
      <input value={countryCode} onChange={(e) => setCountryCode(e.target.value)} />
    </div>
    <div className="wa-row">
      <label>Sender WhatsApp Number</label>
      <input value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} />
    </div>
    <div className="wa-row">
      <label>Client WhatsApp Number</label>
      <input value={clientNumber} onChange={(e) => setClientNumber(e.target.value)} />
    </div>
  </div>
);

export default SenderDetails;

