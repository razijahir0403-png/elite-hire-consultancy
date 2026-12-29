export const MESSAGE_DISPATCH_TEMPLATES = [
  {
    key: 'template1',
    label: 'Template 1 – Job Request',
    build: (_senderName, requestId) => `Request ID: ${requestId}

Dear HR Team,

Greetings from Eleventis – Trainings & Development Hub!

We are reaching out to your esteemed organization regarding potential job opportunities for our trained and verified candidates who are actively seeking employment.

We currently have candidates from various educational backgrounds and skill sets who are prepared to take up suitable roles in your organization.

Kindly share your available vacancies, eligibility criteria, job descriptions, and other relevant details.

While replying this Message Kindly Mention the Request ID Number.`,
  },
  {
    key: 'template2',
    label: 'Template 2 – Business Introduction',
    build: (senderName) => `Hi, this is ${senderName} From Eleventis Trainings and Development Hub. We provide placement consultancy and training services. We would be happy to collaborate with your organization. Please let us know if you have any requirements.`,
  },
  {
    key: 'template3',
    label: 'Template 3 – Follow-up Message',
    build: (senderName) => `Hi, this is ${senderName} From Eleventis. We are following up on our previous communication. Kindly share an update regarding the same. Thank you.`,
  },
  {
    key: 'template4',
    label: 'Template 4 – Meeting Request',
    build: () => 'We would like to schedule a meeting to discuss a possible collaboration. Kindly let us know your convenient date and time.',
  },
  {
    key: 'template5',
    label: 'Template 5 – Thanking',
    build: () => 'Thank you for your valuable response. We appreciate your time and support. Looking forward to working together.',
  },
];

export const getMessageDispatchContent = (templateKey, senderName, requestId) => {
  const template = MESSAGE_DISPATCH_TEMPLATES.find((item) => item.key === templateKey);
  return template ? template.build(senderName, requestId) : '';
};

export const getMessageDispatchTemplateLabel = (templateKey) =>
  MESSAGE_DISPATCH_TEMPLATES.find((item) => item.key === templateKey)?.label || '';