const { body, param, query } = require('express-validator');
const { RECRUITMENT_STATUS, RECRUITMENT_STATUS_MAX, RECEIVED_INFO_STATUS_MAX } = require('./statusMaster');

const authValidators = {
  register: [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').trim().isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  ],
  login: [
    body('email').trim().isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
};

const roleValidators = {
  create: [
    body('name').trim().notEmpty().withMessage('Role name is required'),
    body('description').optional().trim(),
    body('permissions').optional().isArray().withMessage('Permissions must be an array'),
  ],
  update: [
    param('id').isMongoId().withMessage('Valid role id is required'),
    body('name').optional().trim().notEmpty().withMessage('Role name cannot be empty'),
    body('description').optional().trim(),
    body('permissions').optional().isArray().withMessage('Permissions must be an array'),
  ],
  idParam: [param('id').isMongoId().withMessage('Valid role id is required')],
};

const optionalContactNumberValidator = (fieldPath = 'contactNumber') =>
  body(fieldPath)
    .optional({ values: 'falsy' })
    .customSanitizer((v) => String(v ?? '').replace(/\D/g, ''))
    .custom((v) => {
      if (!v) return true;
      if (!/^\d{10}$/.test(v)) {
        throw new Error('Mobile number must be exactly 10 digits');
      }
      return true;
    });

const optionalAadhaarValidator = (fieldPath = 'aadhaarNumber') =>
  body(fieldPath)
    .optional({ values: 'falsy' })
    .customSanitizer((v) => String(v ?? '').replace(/\D/g, ''))
    .custom((v) => {
      if (!v) return true;
      if (!/^\d{12}$/.test(v)) {
        throw new Error('Aadhaar Card Number must be exactly 12 digits');
      }
      return true;
    });

const optionalPanValidator = (fieldPath = 'panNumber') =>
  body(fieldPath)
    .optional({ values: 'falsy' })
    .customSanitizer((v) => String(v ?? '').trim().toUpperCase())
    .custom((v) => {
      if (!v) return true;
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(v)) {
        throw new Error('PAN Card Number must be in the format ABCDE1234F');
      }
      return true;
    });

const optionalEmailValidator = (fieldPath = 'email') =>
  body(fieldPath)
    .optional({ values: 'falsy' })
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail();

const requestInfoValidators = {
  create: [
    body('idnumber').optional({ values: 'falsy' }).custom((_value, { req }) => {
      if (req.body.idnumber) {
        throw new Error('Record ID is assigned automatically on create');
      }
      return true;
    }),
    body('companyName').trim().notEmpty().withMessage('Company name is required'),
    body('domain').trim().notEmpty().withMessage('Domain is required'),
    body('location').trim().notEmpty().withMessage('Location is required'),
    optionalEmailValidator(),
    optionalContactNumberValidator(),
    body('resourcePerson').optional({ values: 'falsy' }).trim(),
    body('portalLink').optional().trim(),
    body('status')
      .optional({ values: 'falsy' })
      .isInt({ min: 0, max: RECRUITMENT_STATUS_MAX })
      .toInt()
      .custom((value) => {
        if (value !== undefined && value !== null && value !== '' && value !== RECRUITMENT_STATUS.NEW_INFO) {
          throw new Error('New records must use the initial status "New Info"');
        }
        return true;
      }),
    body('description').optional().trim(),
  ],
  update: [
    param('id').isMongoId().withMessage('Valid record id is required'),
    body('idnumber').optional().trim().notEmpty(),
    body('companyName').optional({ values: 'falsy' }).trim().notEmpty().withMessage('Company name cannot be empty'),
    body('domain').optional({ values: 'falsy' }).trim().notEmpty(),
    body('location').optional({ values: 'falsy' }).trim().notEmpty(),
    optionalEmailValidator(),
    optionalContactNumberValidator(),
    body('resourcePerson').optional({ values: 'falsy' }).trim(),
    body('portalLink').optional({ values: 'falsy' }).trim(),
  ],
  updateStatus: [
    param('id').isMongoId().withMessage('Valid record id is required'),
    body('status')
      .isInt({ min: 0, max: RECRUITMENT_STATUS_MAX })
      .withMessage('Status must be a valid numeric code'),
    body('description').trim().notEmpty().withMessage('Description is required'),
  ],
  updateCrStatus: [
    param('id').isMongoId().withMessage('Valid record id is required'),
    body('crStatus')
      .optional({ values: 'null' })
      .custom((val) => {
        if (val === null || val === undefined || val === '') return true;
        const num = Number(val);
        if (isNaN(num) || !Number.isInteger(num) || num < 1 || num > 10) {
          throw new Error('CR Status must be an integer between 1 and 10');
        }
        return true;
      }),
    body('remarks').optional().trim(),
  ],
  idParam: [param('id').isMongoId().withMessage('Valid record id is required')],
  listQuery: [
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('status')
      .optional({ values: 'falsy' })
      .customSanitizer((v) => String(v))
      .custom((v) => {
        const parts = String(v)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (parts.length === 0) return true;
        for (const part of parts) {
          const num = Number(part);
          if (!Number.isInteger(num) || num < 0 || num > RECRUITMENT_STATUS_MAX) {
            throw new Error('Status must be a valid numeric code');
          }
        }
        return true;
      }),
    query('dataProcess')
      .optional({ values: 'falsy' })
      .trim()
      .isIn([
        '',
        'authentication',
        'affiliation',
        'slaCancellation',
        'onHold',
        'dataReceived',
        'dataDispute',
        'urgentRequest',
        'portalIssue',
      ])
      .withMessage('Invalid data process filter'),
  ],
  updateDataProcess: [
    param('id').isMongoId().withMessage('Valid record id is required'),
    body('authentication').optional({ values: 'falsy' }).isBoolean().withMessage('authentication must be a boolean'),
    body('affiliation').optional({ values: 'falsy' }).isBoolean().withMessage('affiliation must be a boolean'),
    body('slaCancellation').optional({ values: 'falsy' }).isBoolean().withMessage('slaCancellation must be a boolean'),
    body('onHold').optional({ values: 'falsy' }).isBoolean().withMessage('onHold must be a boolean'),
    body('dataReceived').optional({ values: 'falsy' }).isBoolean().withMessage('dataReceived must be a boolean'),
    body('dataDispute').optional({ values: 'falsy' }).isBoolean().withMessage('dataDispute must be a boolean'),
    body('urgentRequest').optional({ values: 'falsy' }).isBoolean().withMessage('urgentRequest must be a boolean'),
    body('portalIssue').optional({ values: 'falsy' }).isBoolean().withMessage('portalIssue must be a boolean'),
  ],
};

const receivedInfoValidators = {
  create: [
    body('requestId').optional({ values: 'falsy' }).custom((_value, { req }) => {
      if (req.body.requestId) {
        throw new Error('Request ID is assigned automatically on create');
      }
      return true;
    }),
    body('companyName').trim().notEmpty().withMessage('Company name is required'),
    body('domain').trim().notEmpty().withMessage('Domain is required'),
    body('location').trim().notEmpty().withMessage('Location is required'),
    body('resourceName').trim().notEmpty().withMessage('Resource name is required'),
    optionalEmailValidator(),
    optionalContactNumberValidator('mobileNumber'),
    body('vendor')
      .trim()
      .notEmpty()
      .withMessage('Vendor is required')
      .isIn(['HR Circle', 'Talvixa', 'Job Updates', 'MagicBus', 'Other Vendor'])
      .withMessage('Invalid vendor selection'),
    body('status')
      .optional()
      .isInt({ min: 1, max: RECEIVED_INFO_STATUS_MAX })
      .toInt()
      .withMessage('Status must be an integer between 1 and 16'),
    body('initialStatus')
      .optional()
      .isInt({ min: 1, max: RECEIVED_INFO_STATUS_MAX })
      .toInt()
      .withMessage('Initial status must be an integer between 1 and 16'),
    body('logDescription').optional().trim(),
  ],
  update: [
    param('id').isMongoId().withMessage('Valid record id is required'),
    body('requestId').optional().trim().notEmpty(),
    body('companyName').optional({ values: 'falsy' }).trim().notEmpty().withMessage('Company name cannot be empty'),
    body('domain').optional({ values: 'falsy' }).trim().notEmpty().withMessage('Domain cannot be empty'),
    body('location').optional({ values: 'falsy' }).trim().notEmpty().withMessage('Location cannot be empty'),
    body('resourceName').optional({ values: 'falsy' }).trim().notEmpty().withMessage('Resource name cannot be empty'),
    optionalEmailValidator(),
    optionalContactNumberValidator('mobileNumber'),
    body('vendor')
      .optional()
      .trim()
      .isIn(['HR Circle', 'Talvixa', 'Job Updates', 'MagicBus', 'Other Vendor'])
      .withMessage('Invalid vendor selection'),
    body('status')
      .optional()
      .isInt({ min: 1, max: RECEIVED_INFO_STATUS_MAX })
      .toInt()
      .withMessage('Status must be an integer between 1 and 16'),
    body('initialStatus')
      .optional()
      .isInt({ min: 1, max: RECEIVED_INFO_STATUS_MAX })
      .toInt()
      .withMessage('Initial status must be an integer between 1 and 16'),
    body('logDescription').optional().trim(),
  ],
  updateStatus: [
    param('id').isMongoId().withMessage('Valid record id is required'),
    body('status')
      .isInt({ min: 1, max: RECEIVED_INFO_STATUS_MAX })
      .withMessage('Status must be an integer between 1 and 16'),
    body('description').optional().trim(),
  ],
  idParam: [param('id').isMongoId().withMessage('Valid record id is required')],
  listQuery: [
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('vendor')
      .optional({ values: 'falsy' })
      .trim()
      .isIn(['HR Circle', 'Talvixa', 'Job Updates', 'MagicBus', 'Other Vendor', ''])
      .withMessage('Invalid vendor selection'),
  ],
};

const activityLogValidators = {
  create: [
    body('action').trim().notEmpty().withMessage('Action is required'),
    body('resourceType').optional().trim(),
    body('resourceId').optional().trim(),
    body('details').optional(),
  ],
  idParam: [param('id').isMongoId().withMessage('Valid activity log id is required')],
};

const userValidators = {
  approveUser: [
    param('id').isMongoId().withMessage('Valid user id is required'),
    body('isApproved').optional().isBoolean().withMessage('isApproved must be a boolean'),
  ],
  update: [
    param('id').isMongoId().withMessage('Valid user id is required'),
    body('name').optional().trim().notEmpty(),
    body('email').optional().trim().isEmail(),
    body('isApproved').optional().isBoolean(),
    body('role').optional().isMongoId(),
  ],
  idParam: [param('id').isMongoId().withMessage('Valid user id is required')],
};

const employeeValidators = {
  create: [
    body('employeeCode').optional({ values: 'falsy' }).custom((_value, { req }) => {
      if (req.body.employeeCode) {
        throw new Error('Employee Code is assigned automatically on create');
      }
      return true;
    }),
    body('employeeName').trim().notEmpty().withMessage('Employee Name is required'),
    body('dob').trim().notEmpty().withMessage('Date of Birth is required').isISO8601().withMessage('Valid Date of Birth is required'),
    body('bloodGroup').optional({ values: 'falsy' }).trim(),
    optionalAadhaarValidator('aadhaarNumber'),
    optionalPanValidator('panNumber'),
    optionalContactNumberValidator('contactNumber'),
    optionalEmailValidator('email'),
    body('homeAddress').optional({ values: 'falsy' }).trim(),
    body('domain').trim().notEmpty().withMessage('Domain is required'),
  ],
  update: [
    param('id').isMongoId().withMessage('Valid employee id is required'),
    body('employeeCode').optional().trim().notEmpty(),
    body('employeeName').optional({ values: 'falsy' }).trim().notEmpty().withMessage('Employee Name cannot be empty'),
    body('dob').optional({ values: 'falsy' }).trim().notEmpty().withMessage('Date of Birth cannot be empty').isISO8601().withMessage('Valid Date of Birth is required'),
    body('bloodGroup').optional({ values: 'falsy' }).trim(),
    optionalAadhaarValidator('aadhaarNumber'),
    optionalPanValidator('panNumber'),
    optionalContactNumberValidator('contactNumber'),
    optionalEmailValidator('email'),
    body('homeAddress').optional({ values: 'falsy' }).trim(),
    body('domain').optional({ values: 'falsy' }).trim().notEmpty().withMessage('Domain cannot be empty'),
  ],
  idParam: [param('id').isMongoId().withMessage('Valid employee id is required')],
  listQuery: [
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('search').optional().trim(),
    query('sortBy').optional().trim(),
    query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('sortOrder must be asc or desc'),
  ],
};

module.exports = {
  authValidators,
  roleValidators,
  requestInfoValidators,
  receivedInfoValidators,
  activityLogValidators,
  userValidators,
  employeeValidators,
};
