const mongoose = require('mongoose');
const softDeletePlugin = require('./plugins/softDeletePlugin');
const { RECRUITMENT_STATUS_MAX } = require('../utils/statusMaster');

const conditionChecklistItemSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    enabled: { type: Boolean, default: false },
    reason: { type: String, default: '', trim: true },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    description: {
      type: String,
      default: '',
    },
    updatedBy: {
      type: String,
      default: 'System',
    },
    updatedOn: {
      type: Date,
      default: Date.now,
    },
    eventType: {
      type: String,
      default: 'workflow_status',
    },
    crStatus: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    conditionChecklist: {
      type: [conditionChecklistItemSchema],
      default: [],
    },
    senderName: {
      type: String,
      default: '',
    },
    templateName: {
      type: String,
      default: '',
    },
    messageContent: {
      type: String,
      default: '',
    },
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
  },
  { _id: true }
);

const requestInfoSchema = new mongoose.Schema(
  {
    idnumber: {
      type: String,
      required: [true, 'Please provide an ID number'],
      unique: true,
      trim: true,
    },
    companyName: {
      type: String,
      required: [true, 'Please provide a company name'],
      trim: true,
    },
    domain: {
      type: String,
      required: [true, 'Please provide a domain'],
      trim: true,
    },
    location: {
      type: String,
      required: [true, 'Please provide a location'],
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      validate: {
        validator(v) {
          if (!v) return true;
          return /^\S+@\S+\.\S+$/.test(v);
        },
        message: 'Please provide a valid email address',
      },
    },
    contactNumber: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator(v) {
          if (!v) return true;
          return /^\d{10}$/.test(v);
        },
        message: 'Mobile number must be exactly 10 digits',
      },
    },
    resourcePerson: {
      type: String,
      trim: true,
      default: '',
    },
    portalLink: {
      type: String,
      trim: true,
    },
    status: {
      type: Number,
      required: [true, 'Please choose a status'],
      default: 0,
      min: 0,
      max: RECRUITMENT_STATUS_MAX,
    },
    crStatus: {
      type: mongoose.Schema.Types.Mixed, // Stores Number (1-10); Mixed ensures backwards compatibility with legacy strings
      default: null,
    },
    documents: [
      {
        fileName: { type: String, default: '', trim: true },
        fileUrl: { type: String, default: '', trim: true },
        fileSize: { type: Number, default: 0 },
        uploadedAt: { type: Date, default: Date.now },
        uploadedBy: { type: String, default: '', trim: true },
      },
    ],
    requestLetter: {
      fileName: { type: String, default: '', trim: true },
      name: { type: String, default: '', trim: true },
      fileUrl: { type: String, default: '', trim: true },
      path: { type: String, default: '', trim: true },
      gridfsId: { type: mongoose.Schema.Types.ObjectId, default: null }, // GridFS file _id
      contentType: { type: String, default: '', trim: true },
      fileSize: { type: Number, default: 0 },
      size: { type: Number, default: 0 },
      uploadedAt: { type: Date },
      uploadedBy: { type: String, default: '', trim: true },
    },
    urlLetter: {
      fileName: { type: String, default: '', trim: true },
      name: { type: String, default: '', trim: true },
      fileUrl: { type: String, default: '', trim: true },
      path: { type: String, default: '', trim: true },
      gridfsId: { type: mongoose.Schema.Types.ObjectId, default: null }, // GridFS file _id
      contentType: { type: String, default: '', trim: true },
      fileSize: { type: Number, default: 0 },
      size: { type: Number, default: 0 },
      uploadedAt: { type: Date },
      uploadedBy: { type: String, default: '', trim: true },
    },
    companyProfile: {
      fileName: { type: String, default: '', trim: true },
      originalName: { type: String, default: '', trim: true },
      name: { type: String, default: '', trim: true },
      fileType: { type: String, default: '', trim: true },
      fileUrl: { type: String, default: '', trim: true },
      path: { type: String, default: '', trim: true },
      gridfsId: { type: mongoose.Schema.Types.ObjectId, default: null }, // GridFS file _id
      contentType: { type: String, default: '', trim: true },
      fileSize: { type: Number, default: 0 },
      size: { type: Number, default: 0 },
      uploadedAt: { type: Date },
      uploadedBy: { type: String, default: '', trim: true },
      recordId: { type: mongoose.Schema.Types.ObjectId, ref: 'RequestInfo' },
    },
    conditionsRequired: {
      dataUploaded: { type: Boolean, default: false },
      onHold: { type: Boolean, default: false },
      emailSent: { type: Boolean, default: false },
      sentFollowupMessage: { type: Boolean, default: false },
      vfpCompleted: { type: Boolean, default: false },
      docVerified: { type: Boolean, default: false },
      reqDocSubmitted: { type: Boolean, default: false },
      urRequest: { type: Boolean, default: false },
      cancelled: { type: Boolean, default: false },
      completed: { type: Boolean, default: false },
      paymentCompleted: { type: Boolean, default: false },
      urgentRequest: { type: Boolean, default: false },
    },
    activeCondition: {
      type: String,
      trim: true,
      default: '',
    },
    onHoldDeadline: {
      type: Date,
      default: null,
    },
    conditionChecklist: {
      type: [conditionChecklistItemSchema],
      default: [],
    },
    remarks: {
      type: String,
      default: '',
      trim: true,
    },
    remarksHistory: [
      {
        remark: { type: String, required: true },
        crStatus: { type: Number, default: null },
        updatedBy: { type: String, required: true },
        updatedOn: { type: Date, default: Date.now },
      },
    ],
    description: {
      type: String,
      trim: true,
    },
    updatedBy: {
      type: String,
      required: true,
    },
    updatedOn: {
      type: Date,
      default: Date.now,
    },
    statusHistory: [statusHistorySchema],
  },
  {
    timestamps: true,
    collection: 'requestinfos',
  }
);

requestInfoSchema.plugin(softDeletePlugin);

requestInfoSchema.index({ companyName: 1 });
requestInfoSchema.index({ status: 1 });
requestInfoSchema.index({ createdAt: -1 });
requestInfoSchema.index({ isDeleted: 1, status: 1, updatedOn: -1 });
requestInfoSchema.index({ isDeleted: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('RequestInfo', requestInfoSchema);
