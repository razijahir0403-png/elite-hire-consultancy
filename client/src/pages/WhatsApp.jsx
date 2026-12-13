import React, { Suspense } from 'react';

const WhatsAppLayout = React.lazy(() => import('../components/whatsapp/WhatsAppLayout'));

const WhatsApp = () => (
  <Suspense fallback={<div>Loading WhatsApp...</div>}>
    <WhatsAppLayout />
  </Suspense>
);

export default WhatsApp;
