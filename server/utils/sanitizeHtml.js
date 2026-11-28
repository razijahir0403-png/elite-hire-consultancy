const sanitizeHtml = require('sanitize-html');

const sanitizeEmailHtml = (html) => {
  if (!html) return '';
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat([
      'img',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'br',
      'hr',
    ]),
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      img: ['src', 'alt', 'width', 'height', 'style'],
      a: ['href', 'title', 'target', 'rel'],
      table: ['border', 'cellpadding', 'cellspacing', 'style'],
      th: ['colspan', 'rowspan', 'style'],
      td: ['colspan', 'rowspan', 'style'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      img: ['http', 'https'],
      a: ['http', 'https', 'mailto'],
    },
    transformTags: {
      img: (tagName, attribs) => {
        if (!attribs.src || !attribs.src.match(/^https?:/i)) {
          attribs.src = '';
        }
        return { tagName, attribs };
      },
    },
  });
};

module.exports = { sanitizeEmailHtml };
