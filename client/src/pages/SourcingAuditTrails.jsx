import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  ArrowLeft,
  Search,
  RotateCw,
  Clock,
  User,
  Calendar,
  Building2,
  Handshake,
  MapPin,
  Mail,
  Phone,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  List,
  GitCommit,
  AlertCircle,
  FileText,
  FileCode,
  CheckSquare,
  MessageSquare,
  Download,
  Eye,
  Upload,
  FileQuestion,
  Edit2,
  Check,
  AlertTriangle,
  X,
  Trash2,
  Send
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../hooks/useAuth';
import Modal from '../components/Modal';
import EmbeddedDocPreview from '../components/EmbeddedDocPreview';
import Spinner from '../components/Spinner';
import StatusBadge from '../components/StatusBadge';
import SearchableDropdown from '../components/SearchableDropdown';
import { recruitmentFilterOptions, getStatusLabel, isWorkflowStatusHistory, RECRUITMENT_STATUS } from '../utils/statusMaster';
import { ANALYTICS_CONDITIONS, getCrStatusLabel } from '../utils/crStatusMaster';
import { MESSAGE_DISPATCH_TEMPLATES, getMessageDispatchContent, getMessageDispatchTemplateLabel } from '../utils/messageDispatchTemplates';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY, formatDeadlineDate } from '../utils/dateFormatter';
import {
  viewAnalyticsDocument,
  downloadAnalyticsDocument,
  getAnalyticsDocumentUrl,
} from '../utils/analyticsDocument';

const getConditionChecklist = (checklist) => {
  const map = new Map((Array.isArray(checklist) ? checklist : []).map((item) => [item.key, item]));
  return ANALYTICS_CONDITIONS.map((condition) => {
    const saved = map.get(condition.key);
    return {
      key: condition.key,
      label: condition.label,
      desc: condition.desc,
      enabled: saved ? Boolean(saved.enabled) : false,
      reason: saved ? saved.reason || '' : '',
    };
  });
};

const MAX_FILE_SIZE = 150 * 1024; // 150 KB (153,600 bytes)

/** Check if a document sub-object has an uploaded file (GridFS or legacy local). */
const hasUploadedDoc = (docObj) =>
  !!(docObj?.fileId || docObj?.gridfsId || docObj?.fileUrl || docObj?.path);

const toDateInputValue = (dateInput) => {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const SourcingAuditTrails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin } = useAuth();

  // Active record information (from location state if available, or fetched from API)
  const [record, setRecord] = useState(location.state?.record || null);
  const [historyList, setHistoryList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('desc'); // 'desc' = newest first, 'asc' = oldest first
  const [viewMode, setViewMode] = useState('table'); // 'table' (default) or 'timeline'
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Action Section Modals State
  const [isRequestLetterOpen, setIsRequestLetterOpen] = useState(false);
  const [isUrlLetterOpen, setIsUrlLetterOpen] = useState(false);
  const [isCompanyProfileOpen, setIsCompanyProfileOpen] = useState(false);
  const [isPortalLinkOpen, setIsPortalLinkOpen] = useState(false);
  const [portalLinkSetting, setPortalLinkSetting] = useState({ name: 'Portal Link', status: 1 });
  const [portalLinkForm, setPortalLinkForm] = useState({ name: 'Portal Link', status: 1 });
  const [savingPortalLink, setSavingPortalLink] = useState(false);
  const [portalLinkModalTab, setPortalLinkModalTab] = useState('messageDispatch');
  const [messageDispatchForm, setMessageDispatchForm] = useState({ senderName: '', templateKey: '', message: '' });
  const [hasLoadedMessage, setHasLoadedMessage] = useState(false);
  const [savingMessageDispatch, setSavingMessageDispatch] = useState(false);
  const messageDispatchSubmitRef = useRef(false);
  const messageDispatchSavedRef = useRef(false);
  const [isConditionsOpen, setIsConditionsOpen] = useState(false);
  const [isRemarksOpen, setIsRemarksOpen] = useState(false);
  // History Delete Confirmation State (Admin only)
  const [isDeleteHistoryOpen, setIsDeleteHistoryOpen] = useState(false);
  const [deletingHistoryItem, setDeletingHistoryItem] = useState(null);
  const [confirmingHistoryDelete, setConfirmingHistoryDelete] = useState(false);


  // Document Delete Confirmation State
  const [isDeleteDocumentOpen, setIsDeleteDocumentOpen] = useState(false);
  // Embedded Document Preview State
  const [previewDoc, setPreviewDoc] = useState(null); // { docType, fileName, apiUrl, onDownload }
  const [deletingDocType, setDeletingDocType] = useState(null); // 'request-letter' | 'url-letter' | 'company-profile'
  const [deletingDocumentName, setDeletingDocumentName] = useState('');
  const [confirmingDocumentDelete, setConfirmingDocumentDelete] = useState(false);

  // Action Section Upload & Form States
  const [requestLetterFile, setRequestLetterFile] = useState(null);
  const [requestLetterError, setRequestLetterError] = useState('');
  const [uploadingRequestLetter, setUploadingRequestLetter] = useState(false);

  const [urlLetterFile, setUrlLetterFile] = useState(null);
  const [urlLetterError, setUrlLetterError] = useState('');
  const [uploadingUrlLetter, setUploadingUrlLetter] = useState(false);

  const [companyProfileFile, setCompanyProfileFile] = useState(null);
  const [companyProfileError, setCompanyProfileError] = useState('');
  const [uploadingCompanyProfile, setUploadingCompanyProfile] = useState(false);

  // Conditions Required multi-selection state (any number of conditions enabled)
  const [enabledConditionKeys, setEnabledConditionKeys] = useState([]);
  const [conditionDrafts, setConditionDrafts] = useState({}); // key -> { reason, deadline }
  const [reasonErrors, setReasonErrors] = useState({});
  const [onHoldDeadlineError, setOnHoldDeadlineError] = useState('');
  const [savingConditions, setSavingConditions] = useState(false);

  const conditionChecklist = useMemo(() => getConditionChecklist(record?.conditionChecklist), [record?.conditionChecklist]);
  const enabledConditions = useMemo(() => conditionChecklist.filter((entry) => entry.enabled), [conditionChecklist]);
  const enabledConditionCount = enabledConditions.length;
  const enabledConditionNames = enabledConditions.map((entry) => entry.label);
  const enabledConditionName = enabledConditionNames.join(', ');
  const selectedConditionLabel = enabledConditionKeys
    .map((key) => ANALYTICS_CONDITIONS.find((condition) => condition.key === key)?.label)
    .filter(Boolean)
    .join(', ');

  // Remarks state: read-only by default when existing remarks present
  const [remarks, setRemarks] = useState('');
  const [isEditingRemarks, setIsEditingRemarks] = useState(false);
  const [savingRemarks, setSavingRemarks] = useState(false);

  // Fetch record and history
  const fetchData = async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const historyPromise = api.get(`/analytics/history/${id}`);
      const recordPromise = api.get(`/analytics/${id}`).catch(() => null);

      const [historyRes, recordRes] = await Promise.all([historyPromise, recordPromise]);

      setHistoryList(historyRes.data || []);

      if (recordRes?.data) {
        setRecord(recordRes.data);
      }

      if (isManualRefresh) {
        toast.success('Audit trails refreshed');
      }
    } catch (err) {
      console.error('Error fetching sourcing audit trails:', err);
      const errMsg = err.response?.data?.message || 'Failed to load sourcing audit trails.';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchData();
    } else {
      setError('Invalid record ID.');
      setLoading(false);
    }
  }, [id]);

  // Listen for audit trail updates from sidebar Update Status
  useEffect(() => {
    const handleAuditTrailUpdate = () => {
      if (id) {
        fetchData();
      }
    };
    window.addEventListener('audit-trail-updated', handleAuditTrailUpdate);
    return () => {
      window.removeEventListener('audit-trail-updated', handleAuditTrailUpdate);
    };
  }, [id]);

  // Load the saved Portal Link status when the Audit Trail screen loads
  useEffect(() => {
    const fetchPortalLinkSetting = async () => {
      try {
        const { data } = await api.get('/portal-link');
        if (data) {
          setPortalLinkSetting({ name: data.name || 'Portal Link', status: data.status ? 1 : 0 });
        }
      } catch (error) {
        console.error('Error fetching portal link setting:', error);
      }
    };
    fetchPortalLinkSetting();
  }, []);

  // Reset page when search or status filter changes
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, sortOrder]);

  // Determine if active On-Hold warning should be displayed
  const isOnHoldWarningVisible = useMemo(() => {
    if (!record) return false;
    // Check if CR Status, activeCondition, conditionsRequired or the new checklist is On-Hold
    const checklistOnHold = conditionChecklist.find((entry) => entry.key === 'onHold')?.enabled;
    const isHoldStatus =
      record.crStatus === 'On-Hold' ||
      record.activeCondition === 'On-Hold' ||
      record.conditionsRequired?.onHold ||
      checklistOnHold;

    if (!isHoldStatus || !record.onHoldDeadline) {
      return false;
    }

    const deadline = new Date(record.onHoldDeadline);
    if (isNaN(deadline.getTime())) {
      return false;
    }

    // Active until end of the deadline day
    const deadlineEndOfDay = new Date(deadline);
    deadlineEndOfDay.setHours(23, 59, 59, 999);
    return new Date() < deadlineEndOfDay;
  }, [record?.crStatus, record?.activeCondition, record?.onHoldDeadline, record?.conditionsRequired?.onHold, conditionChecklist]);

  // Determine if the Urgent Request popup should be displayed for this record
  const isUrgentRequestVisible = useMemo(() => {
    if (!record) return false;
    const checklistUrgent = conditionChecklist.find((entry) => entry.key === 'urgentRequest')?.enabled;
    return (
      record.crStatus === 'Urgent Request' ||
      record.activeCondition === 'Urgent Request' ||
      record.conditionsRequired?.urgentRequest === true ||
      checklistUrgent
    );
  }, [record?.crStatus, record?.activeCondition, record?.conditionsRequired?.urgentRequest, conditionChecklist]);

  // Latest updated remark for the selected record
  const latestRemark = useMemo(() => {
    if (Array.isArray(record?.remarksHistory) && record.remarksHistory.length > 0) {
      const sorted = [...record.remarksHistory].sort(
        (a, b) => new Date(b.updatedOn || 0) - new Date(a.updatedOn || 0)
      );
      if (sorted[0]?.remark && sorted[0].remark.trim()) {
        return sorted[0].remark.trim();
      }
    }
    return record?.remarks ? record.remarks.trim() : '';
  }, [record?.remarks, record?.remarksHistory]);

  // Filtered & Sorted history list
  const filteredHistory = useMemo(() => {
    let result = Array.isArray(historyList)
      ? historyList.filter(
        (item) => isWorkflowStatusHistory(item) || item?.eventType === 'cr_status_update' || item?.eventType === 'conditions_update' || item?.eventType === 'message_dispatch_updated'
      )
      : [];

    if (statusFilter !== '') {
      result = result.filter((item) => Number(item.status) === Number(statusFilter));
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((item) => {
        const descMatch = (item.description || '').toLowerCase().includes(q);
        const userMatch = (item.updatedBy || '').toLowerCase().includes(q);
        const statusLabel = getStatusLabel('recruitment', item.status).toLowerCase();
        const statusMatch = statusLabel.includes(q);
        const dateMatch = formatDateTimeDDMMYYYY(item.updatedOn).toLowerCase().includes(q);
        return descMatch || userMatch || statusMatch || dateMatch;
      });
    }

    result.sort((a, b) => {
      const timeA = new Date(a.updatedOn).getTime() || 0;
      const timeB = new Date(b.updatedOn).getTime() || 0;
      return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
    });

    return result;
  }, [historyList, statusFilter, search, sortOrder]);

  // Pagination calculation
  const totalFiltered = filteredHistory.length;
  const totalPages = Math.ceil(totalFiltered / limit) || 1;
  const paginatedHistory = useMemo(() => {
    const start = (page - 1) * limit;
    return filteredHistory.slice(start, start + limit);
  }, [filteredHistory, page, limit]);

  const hasActiveFilters = Boolean(search.trim() || statusFilter !== '');

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setSortOrder('desc');
    setPage(1);
  };

  const handleBack = () => {
    navigate('/dashboard/analytics');
  };

  // File size validation helper (max 150 KB)
  const handleFileSelect = (e, setFile, setErrorMsg) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      const err = 'File size must not exceed 150 KB.';
      setErrorMsg(err);
      toast.error(err);
      e.target.value = '';
      setFile(null);
      return;
    }

    setErrorMsg('');
    setFile(file);
  };

  // Upload Request Letter
  const handleUploadRequestLetter = async () => {
    if (!requestLetterFile) {
      toast.error('Please select a file to upload');
      return;
    }
    if (requestLetterFile.size > MAX_FILE_SIZE) {
      toast.error('File size must not exceed 150 KB.');
      return;
    }

    setUploadingRequestLetter(true);
    const formData = new FormData();
    formData.append('document', requestLetterFile);

    try {
      const { data } = await api.post(`/analytics/${id}/request-letter`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setRecord(data);
      setRequestLetterFile(null);
      setRequestLetterError('');
      setPreviewDoc(null);
      toast.success('Request Letter document uploaded successfully');
      await fetchData(true);
    } catch (err) {
      console.error('Request letter upload error:', err);
      toast.error(err.response?.data?.message || 'Failed to upload Request Letter');
    } finally {
      setUploadingRequestLetter(false);
    }
  };

  // Upload URL Letter
  const handleUploadUrlLetter = async () => {
    if (!urlLetterFile) {
      toast.error('Please select a file to upload');
      return;
    }
    if (urlLetterFile.size > MAX_FILE_SIZE) {
      toast.error('File size must not exceed 150 KB.');
      return;
    }

    setUploadingUrlLetter(true);
    const formData = new FormData();
    formData.append('document', urlLetterFile);

    try {
      const { data } = await api.post(`/analytics/${id}/url-letter`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setRecord(data);
      setUrlLetterFile(null);
      setUrlLetterError('');
      setPreviewDoc(null);
      toast.success('URL Letter document uploaded successfully');
      await fetchData(true);
    } catch (err) {
      console.error('URL letter upload error:', err);
      toast.error(err.response?.data?.message || 'Failed to upload URL Letter');
    } finally {
      setUploadingUrlLetter(false);
    }
  };

  // Upload Company Profile
  const handleUploadCompanyProfile = async () => {
    if (!companyProfileFile) {
      toast.error('Please select a file to upload');
      return;
    }
    if (companyProfileFile.size > MAX_FILE_SIZE) {
      toast.error('File size must not exceed 150 KB.');
      return;
    }

    setUploadingCompanyProfile(true);
    const formData = new FormData();
    formData.append('document', companyProfileFile);

    try {
      const { data } = await api.post(`/analytics/${id}/company-profile`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setRecord(data);
      setCompanyProfileFile(null);
      setCompanyProfileError('');
      setPreviewDoc(null);
      toast.success('Company Profile document uploaded successfully');
      await fetchData(true);
    } catch (err) {
      console.error('Company Profile upload error:', err);
      toast.error(err.response?.data?.message || 'Failed to upload Company Profile');
    } finally {
      setUploadingCompanyProfile(false);
    }
  };

  // Open Document Delete Confirmation
  const handleDeleteDocument = (docType, docName) => {
    setDeletingDocType(docType);
    setDeletingDocumentName(docName || docType);
    setIsDeleteDocumentOpen(true);
  };

  // Permanently delete document from both DB and file storage
  const confirmDeleteDocument = async () => {
    if (!deletingDocType) return;
    setConfirmingDocumentDelete(true);
    try {
      const { data } = await api.delete(`/analytics/${id}/document/${deletingDocType}`);
      setRecord(data);
      setIsDeleteDocumentOpen(false);
      setDeletingDocType(null);
      setDeletingDocumentName('');
      toast.success('Document deleted successfully.');
      setPreviewDoc(null);
      await fetchData(true);
    } catch (err) {
      console.error('Document delete error:', err);
      toast.error(err.response?.data?.message || 'Failed to delete document.');
    } finally {
      setConfirmingDocumentDelete(false);
    }
  };

  // Open Conditions Required modal with the saved selection and drafts
  const handleOpenConditionsModal = () => {
    const saved = Array.isArray(record?.conditionChecklist) ? record.conditionChecklist : [];
    const drafts = {};
    const enabledKeys = [];

    saved.forEach((item) => {
      if (!item || !item.key) return;
      if (item.enabled) {
        enabledKeys.push(item.key);
        drafts[item.key] = {
          reason: item.reason || '',
          deadline: item.key === 'onHold' ? toDateInputValue(record?.onHoldDeadline) : '',
        };
      } else if (item.reason) {
        // Keep disabled reasons so switching back to them restores the input
        drafts[item.key] = { reason: item.reason, deadline: '' };
      }
    });

    if (enabledKeys.includes('onHold') && record?.onHoldDeadline) {
      drafts.onHold = { ...(drafts.onHold || { reason: '' }), deadline: toDateInputValue(record.onHoldDeadline) };
    }

    setConditionDrafts(drafts);
    setEnabledConditionKeys(enabledKeys);
    setReasonErrors({});
    setOnHoldDeadlineError('');
    setIsConditionsOpen(true);
  };

  // Open Portal Link / Message Dispatch modal with the current saved values
  const handleOpenPortalLink = () => {
    setPortalLinkForm({ name: portalLinkSetting.name, status: portalLinkSetting.status });
    setMessageDispatchForm({ senderName: '', templateKey: '', message: '' });
    setHasLoadedMessage(false);
    setPortalLinkModalTab('messageDispatch');
    messageDispatchSubmitRef.current = false;
    messageDispatchSavedRef.current = false;
    setIsPortalLinkOpen(true);
  };

  // Save the Portal Link status to the database
  const handleSavePortalLink = async () => {
    setSavingPortalLink(true);
    try {
      const { data } = await api.put('/portal-link', {
        name: portalLinkForm.name,
        status: portalLinkForm.status,
      });
      // Update the card only after a successful save
      setPortalLinkSetting({ name: data.name || 'Portal Link', status: data.status ? 1 : 0 });
      setIsPortalLinkOpen(false);
      toast.success('Portal Link settings saved.');
    } catch (error) {
      console.error('Portal link save error:', error);
      toast.error(error.response?.data?.message || 'Failed to save Portal Link settings.');
    } finally {
      setSavingPortalLink(false);
    }
  };

  // Load the selected template into the message textarea (does not save)
  const handleLoadMessageTemplate = () => {
    if (!messageDispatchForm.templateKey) {
      toast.error('Please select a template first.');
      return;
    }
    if (!messageDispatchForm.senderName.trim()) {
      toast.error('Please enter the sender name first.');
      return;
    }

    const content = getMessageDispatchContent(
      messageDispatchForm.templateKey,
      messageDispatchForm.senderName.trim(),
      record?.idnumber || record?._id || ''
    );

    setMessageDispatchForm((prev) => ({ ...prev, message: content }));
    setHasLoadedMessage(true);
  };

  // Clear only the message, keeping the sender name and template unchanged
  const handleClearMessage = () => {
    setMessageDispatchForm((prev) => ({ ...prev, message: '' }));
    setHasLoadedMessage(false);
  };

  // Save the edited message as a new Table History entry, then update the workflow status
  const handleMarkMessageDispatchDone = async () => {
    if (savingMessageDispatch || messageDispatchSubmitRef.current) return;

    if (!messageDispatchForm.senderName.trim()) {
      toast.error('Sender name is required.');
      return;
    }
    if (!messageDispatchForm.templateKey) {
      toast.error('Please select a template.');
      return;
    }
    if (!messageDispatchForm.message.trim()) {
      toast.error('Message content is required.');
      return;
    }

    messageDispatchSubmitRef.current = true;
    setSavingMessageDispatch(true);
    try {
      // 1. Save the message dispatch history entry first
      if (!messageDispatchSavedRef.current) {
        const { data } = await api.post(`/analytics/${id}/message-dispatch`, {
          senderName: messageDispatchForm.senderName.trim(),
          templateName: getMessageDispatchTemplateLabel(messageDispatchForm.templateKey),
          messageContent: messageDispatchForm.message,
        });

        messageDispatchSavedRef.current = true;
        setRecord(data);
        if (Array.isArray(data?.statusHistory)) {
          setHistoryList(data.statusHistory);
        } else {
          await fetchData(true);
        }
      }

      // 2. Only after the message dispatch is saved, update the workflow status
      const { data: updatedRecord } = await api.put(`/analytics/update-status/${id}`, {
        status: RECRUITMENT_STATUS.MESSAGE_DISPATCH_REQUIRED,
        description: 'Message dispatch saved. Workflow status updated to Message Dispatch Required.',
      });

      setRecord(updatedRecord);
      if (Array.isArray(updatedRecord?.statusHistory)) {
        setHistoryList(updatedRecord.statusHistory);
      } else {
        await fetchData(true);
      }
      setPage(1);

      // Refresh the Analytics Info table / audit trail listeners
      window.dispatchEvent(new CustomEvent('audit-trail-updated', { detail: updatedRecord }));

      toast.success('Message dispatch saved and workflow status updated to Message Dispatch Required.');
      setIsPortalLinkOpen(false);
      setMessageDispatchForm({ senderName: '', templateKey: '', message: '' });
      setHasLoadedMessage(false);
      setPortalLinkModalTab('messageDispatch');
      messageDispatchSavedRef.current = false;
    } catch (error) {
      console.error('Message dispatch / status update error:', error);
      if (messageDispatchSavedRef.current) {
        toast.error(
          `Message dispatch saved, but failed to update the workflow status. ${error.response?.data?.message || ''}`.trim()
        );
      } else {
        toast.error(error.response?.data?.message || 'Failed to save message dispatch.');
      }
    } finally {
      messageDispatchSubmitRef.current = false;
      setSavingMessageDispatch(false);
    }
  };

  const canMarkMessageDispatchDone =
    messageDispatchForm.senderName.trim() &&
    Boolean(messageDispatchForm.templateKey) &&
    hasLoadedMessage &&
    messageDispatchForm.message.trim() &&
    !savingMessageDispatch;

  // Update the draft (reason/deadline) for a condition without affecting the selection
  const updateConditionDraft = (key, patch) => {
    setConditionDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || { reason: '', deadline: '' }), ...patch },
    }));
  };

  // Multi-select toggle: enabling a condition adds it without affecting the others;
  // disabling it removes only that condition.
  const handleToggleCondition = (key) => {
    if (enabledConditionKeys.includes(key)) {
      setEnabledConditionKeys((prev) => prev.filter((enabledKey) => enabledKey !== key));
      setReasonErrors((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      if (key === 'onHold') setOnHoldDeadlineError('');
      return;
    }

    setEnabledConditionKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setReasonErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (key === 'onHold') setOnHoldDeadlineError('');
  };

  const handleReasonChange = (key, value) => {
    updateConditionDraft(key, { reason: value });
    setReasonErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleDeadlineChange = (value) => {
    updateConditionDraft('onHold', { deadline: value });
    setOnHoldDeadlineError('');
  };

  // Reset the selections, drafts and validation errors
  const handleClearAllConditions = () => {
    setEnabledConditionKeys([]);
    setConditionDrafts({});
    setReasonErrors({});
    setOnHoldDeadlineError('');
  };

  // Save Conditions Required (multiple selection, one reason per enabled condition)
  const handleSaveConditions = async () => {
    const errors = {};

    enabledConditionKeys.forEach((key) => {
      const draft = conditionDrafts[key] || { reason: '', deadline: '' };
      if (!draft.reason.trim()) {
        errors[key] = 'Reason is mandatory.';
      }
    });

    if (enabledConditionKeys.includes('onHold') && !conditionDrafts.onHold?.deadline) {
      errors.onHold = 'Deadline date is mandatory when On Hold is enabled.';
    }

    if (Object.keys(errors).length > 0) {
      setReasonErrors(errors);
      setOnHoldDeadlineError(errors.onHold || '');
      toast.error('Please provide a reason for every selected condition and a deadline date for On Hold.');
      return;
    }

    setSavingConditions(true);
    try {
      const checklist = ANALYTICS_CONDITIONS.map((condition) => {
        const isEnabled = enabledConditionKeys.includes(condition.key);
        return {
          key: condition.key,
          enabled: isEnabled,
          reason: isEnabled ? (conditionDrafts[condition.key]?.reason || '').trim() : '',
        };
      });

      const { data } = await api.put(`/analytics/${id}/conditions`, {
        conditionChecklist: checklist,
        onHoldDeadline: enabledConditionKeys.includes('onHold') ? (conditionDrafts.onHold?.deadline || null) : null,
      });

      setRecord(data);

      // Immediately reflect the new conditions history in the Audit Trail
      if (Array.isArray(data?.statusHistory)) {
        setHistoryList(data.statusHistory);
      } else {
        await fetchData(true);
      }
      setPage(1);

      const savedConditionLabels = enabledConditionKeys
        .map((key) => ANALYTICS_CONDITIONS.find((condition) => condition.key === key)?.label)
        .filter(Boolean);

      toast.success(
        savedConditionLabels.length > 0
          ? `Conditions saved: ${savedConditionLabels.join(', ')}.`
          : 'Conditions Required cleared.'
      );
      setIsConditionsOpen(false);
    } catch (err) {
      console.error('Conditions update error:', err);
      toast.error(err.response?.data?.message || 'Failed to update conditions');
    } finally {
      setSavingConditions(false);
    }
  };

  // Open Remarks Modal (read-only if existing remarks exist)
  const handleOpenRemarksModal = () => {
    const existing = record?.remarks ? record.remarks.trim() : '';
    setRemarks(existing);
    setIsEditingRemarks(!existing);
    setIsRemarksOpen(true);
  };

  // Delete History Record Handler (Admin only)
  const handleDeleteHistoryClick = (hist) => {
    setDeletingHistoryItem(hist);
    setIsDeleteHistoryOpen(true);
  };

  const handleConfirmDeleteHistory = async () => {
    if (!deletingHistoryItem || confirmingHistoryDelete) return;
    const historyId = deletingHistoryItem?._id || deletingHistoryItem?.id || (deletingHistoryItem?.updatedOn ? String(new Date(deletingHistoryItem.updatedOn).getTime()) : null);
    if (!historyId) {
      toast.error('Invalid history record ID');
      return;
    }
    setConfirmingHistoryDelete(true);
    try {
      await api.delete(`/analytics/history/${id}/${historyId}`);
      toast.success('Audit history record deleted successfully.');
      setIsDeleteHistoryOpen(false);
      setDeletingHistoryItem(null);
      await fetchData(true);
    } catch (err) {
      console.error('Delete history error:', err);
      toast.error(err.response?.data?.message || 'Failed to delete audit history record');
    } finally {
      setConfirmingHistoryDelete(false);
    }
  };

  // Save Remarks
  const handleSaveRemarks = async () => {
    setSavingRemarks(true);
    try {
      const { data } = await api.put(`/analytics/${id}/remarks`, {
        remarks: remarks.trim(),
      });
      setRecord(data);
      toast.success(record?.remarks ? 'Remarks updated successfully' : 'Remarks saved successfully');
      setIsEditingRemarks(false);
    } catch (err) {
      console.error('Remarks update error:', err);
      toast.error(err.response?.data?.message || 'Failed to save remarks');
    } finally {
      setSavingRemarks(false);
    }
  };

  // Cancel Remarks editing
  const handleCancelRemarksEdit = () => {
    setRemarks(record?.remarks ? record.remarks.trim() : '');
    setIsEditingRemarks(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Navigation Section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <button
            onClick={handleBack}
            className="p-2.5 bg-white border border-[#D8E9E2] hover:bg-[#D5F5E7] text-[#07566A] rounded-xl transition-all shadow-xs group flex items-center space-x-1.5"
            title="Back to Analytics Info"
          >
            <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-0.5" />
            <span className="text-xs font-bold hidden sm:inline">Back to Analytics Info</span>
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center space-x-2">
              <span>Sourcing Audit Trails</span>
              {record?.idnumber && (
                <span className="px-2.5 py-0.5 text-xs font-extrabold rounded-lg bg-[#D5F5E7] text-[#07566A] border border-[#00B96B]/30">
                  {record.idnumber}
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500">
              Detailed chronological status transition logs, actions, and audit trail records
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 self-end sm:self-auto">
          <button
            onClick={() => fetchData(true)}
            disabled={refreshing || loading}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl transition-all shadow-xs disabled:opacity-50"
            title="Refresh Audit Trails"
          >
            <RotateCw size={14} className={refreshing ? 'animate-spin text-[#00B96B]' : 'text-slate-500'} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {/* View Mode Toggle: Timeline vs Table */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode('timeline')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === 'timeline'
                ? 'bg-white text-[#07566A] shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
                }`}
              title="Timeline View"
            >
              <GitCommit size={14} />
              <span className="hidden md:inline">Timeline</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${viewMode === 'table'
                ? 'bg-white text-[#07566A] shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
                }`}
              title="Table View"
            >
              <List size={14} />
              <span className="hidden md:inline">Table</span>
            </button>
          </div>
        </div>
      </div>

      {/* 1. DETAILS SECTION (Candidate / Record Details Summary Card) */}
      {record && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm transition-all">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center space-x-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#07566A] to-[#043845] flex items-center justify-center text-white font-extrabold text-sm shadow-xs flex-shrink-0">
                <Building2 size={20} />
              </div>
              <div>
                <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                  <h2 className="text-base font-extrabold text-slate-800 tracking-tight">
                    {record.companyName || 'Candidate Record'}
                  </h2>
                  <span className="text-xs text-slate-400 font-medium">•</span>
                  <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                    {record.domain || 'N/A'}
                  </span>
                </div>
                <div className="flex items-center space-x-3 text-xs text-slate-500 mt-1 flex-wrap gap-y-1">
                  {record.location && (
                    <span className="flex items-center space-x-1">
                      <MapPin size={12} className="text-slate-400" />
                      <span>{record.location}</span>
                    </span>
                  )}
                  {record.resourcePerson && (
                    <span className="flex items-center space-x-1">
                      <User size={12} className="text-slate-400" />
                      <span>Assigned to: <strong className="text-slate-700">{record.resourcePerson}</strong></span>
                    </span>
                  )}
                  {record.portalLink && (
                    <a
                      href={record.portalLink.startsWith('http') ? record.portalLink : `https://${record.portalLink}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1 text-[#00B96B] hover:underline font-semibold"
                    >
                      <ExternalLink size={12} />
                      <span>Portal Link</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Conditions Required Summary & Total Logs */}
            <div className="flex items-center space-x-3 flex-wrap gap-y-2">
              <div className="flex flex-col sm:items-end">
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Conditions Required
                </span>
                <div className="mt-1">
                  {enabledConditionName ? (
                    <span className="px-2.5 py-1 text-xs font-extrabold rounded-lg bg-[#D9FFF0] text-[#047857] border border-[#00D98B]/40 shadow-2xs inline-block max-w-[220px] truncate align-middle" title={enabledConditionName}>
                      {enabledConditionName}
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 text-xs font-bold rounded-lg bg-slate-100 text-slate-500 border border-slate-200 inline-block">
                      -
                    </span>
                  )}
                </div>
              </div>

              <div className="h-8 w-px bg-slate-200 hidden sm:block" />

              <div className="flex flex-col sm:items-end">
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                  Remarks
                </span>
                <div className="mt-1">
                  {latestRemark ? (
                    <span
                      className="px-2.5 py-1 text-xs font-extrabold rounded-lg bg-[#D9FFF0] text-[#047857] border border-[#00D98B]/40 shadow-2xs inline-block max-w-[160px] sm:max-w-[220px] truncate align-middle cursor-help"
                      title={latestRemark}
                    >
                      {latestRemark}
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 text-xs font-extrabold rounded-lg bg-[#D9FFF0] text-[#047857] border border-[#00D98B]/40 shadow-2xs inline-block">
                      -
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* On-Hold Active Warning Banner */}
          {isOnHoldWarningVisible && (
            <div className="mt-4 p-3.5 bg-gradient-to-r from-amber-50 via-amber-50/90 to-amber-100/60 border border-amber-300 rounded-xl flex items-center space-x-3 text-amber-900 shadow-2xs animate-fade-in">
              <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700 flex-shrink-0">
                <AlertTriangle size={18} className="animate-pulse" />
              </div>
              <div className="overflow-hidden">
                <p className="text-xs font-black tracking-tight text-amber-950 text-yellow-600">
                  Current item is on-hold until {formatDeadlineDate(record.onHoldDeadline)}.
                </p>
                <p className="text-[11px] text-amber-800 font-medium mt-0.5 text-yellow-600">
                  Active deadline registered in Conditions Required. Sourcing actions are temporarily paused.
                </p>
              </div>
            </div>
          )}

          {/* Urgent Request Active Popup (record-specific, On-Hold style) */}
          {isUrgentRequestVisible && (
            <div className="mt-4 p-3.5 bg-gradient-to-r from-red-50 via-red-50/90 to-red-100/60 border border-red-300 rounded-xl space-y-2 text-red-900 shadow-2xs animate-fade-in">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-red-100 border border-red-300 flex items-center justify-center text-red-600 flex-shrink-0">
                  <AlertTriangle size={18} className="animate-pulse" />
                </div>
                <div className="overflow-hidden">
                  <p className="text-xs font-black tracking-tight text-red-700">
                    Urgent Request raised for this record.
                  </p>
                  <p className="text-[11px] text-red-700 font-medium mt-0.5">
                    High-priority sourcing request requiring immediate attention.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Conditions Required Summary */}
          <div className="mt-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h4 className="text-xs font-black uppercase tracking-wider text-[#07566A]">
                Conditions Required
              </h4>
              <span className="text-[11px] text-slate-500 font-medium max-w-[220px] truncate text-right" title={enabledConditionName || undefined}>
                {enabledConditionName || '-'}
              </span>
            </div>
            {enabledConditions.length === 0 ? (
              <p className="text-xs text-slate-500">None active</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {enabledConditions.map((item) => (
                  <div key={item.key} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#07566A]">{item.label}</span>
                      {item.key === 'onHold' && (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md">
                          On Hold
                        </span>
                      )}
                    </div>
                    {item.reason && <p className="mt-1 text-xs text-slate-600">{item.reason}</p>}
                    {item.key === 'onHold' && record.onHoldDeadline && (
                      <p className="mt-1 text-[11px] text-amber-800">
                        Deadline: {formatDeadlineDate(record.onHoldDeadline)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Contact & Metadata Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 text-xs">
            <div className="flex items-center space-x-2 text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
              <Mail size={13} className="text-[#00B96B] flex-shrink-0" />
              <div className="overflow-hidden">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Email</span>
                <span className="truncate block font-medium text-slate-700">{record.email || '—'}</span>
              </div>
            </div>
            <div className="flex items-center space-x-2 text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
              <Phone size={13} className="text-[#00B96B] flex-shrink-0" />
              <div className="overflow-hidden">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Contact</span>
                <span className="truncate block font-medium text-slate-700">{record.contactNumber || '—'}</span>
              </div>
            </div>
            <div className="flex items-center space-x-2 text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
              <Calendar size={13} className="text-[#00B96B] flex-shrink-0" />
              <div className="overflow-hidden">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Created On</span>
                <span className="truncate block font-medium text-slate-700">
                  {formatDateDDMMYYYY(record.createdAt || record.createdOn) || '—'}
                </span>
              </div>
            </div>
            <div className="flex items-center space-x-2 text-slate-600 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
              <Clock size={13} className="text-[#00B96B] flex-shrink-0" />
              <div className="overflow-hidden">
                <span className="text-[10px] text-slate-400 block font-semibold uppercase">Last Updated</span>
                <span className="truncate block font-medium text-slate-700">
                  {formatDateTimeDDMMYYYY(record.updatedOn) || '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. ACTION SECTION – TABS */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm transition-all">
        <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-slate-100">
          <div className="flex items-center space-x-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00B96B] ring-4 ring-[#00B96B]/20" />
            <h3 className="text-xs font-black uppercase tracking-wider text-[#07566A]">
              Action Section
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
            Quick documentation, profile, and condition management
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* 1. Request Letter */}
          <button
            type="button"
            onClick={() => {
              setRequestLetterFile(null);
              setRequestLetterError('');
              setIsRequestLetterOpen(true);
            }}
            className="flex flex-col items-center justify-start p-3.5 rounded-xl border border-slate-200 hover:border-[#00B96B] bg-slate-50/70 hover:bg-[#D5F5E7]/40 text-[#07566A] transition-all group shadow-2xs hover:shadow-xs active:scale-[0.98] cursor-pointer"
          >
            <div className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 group-hover:border-[#00B96B]/50 flex items-center justify-center text-[#07566A] group-hover:text-[#00B96B] mb-2 shadow-2xs transition-colors">
              <FileText size={18} />
            </div>
            <span className="text-xs font-bold text-center">Request Letter</span>
            <span className="text-[10px] text-slate-400 font-medium mt-0.5">
              {hasUploadedDoc(record?.requestLetter) ? 'Document Available' : 'No Docs'}
            </span>
          </button>

          {/* 2. URL Letter */}
          <button
            type="button"
            onClick={() => {
              setUrlLetterFile(null);
              setUrlLetterError('');
              setIsUrlLetterOpen(true);
            }}
            className="flex flex-col items-center justify-start p-3.5 rounded-xl border border-slate-200 hover:border-[#00B96B] bg-slate-50/70 hover:bg-[#D5F5E7]/40 text-[#07566A] transition-all group shadow-2xs hover:shadow-xs active:scale-[0.98] cursor-pointer"
          >
            <div className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 group-hover:border-[#00B96B]/50 flex items-center justify-center text-[#07566A] group-hover:text-[#00B96B] mb-2 shadow-2xs transition-colors">
              <FileCode size={18} />
            </div>
            <span className="text-xs font-bold text-center">URL Letter</span>
            <span className="text-[10px] text-slate-400 font-medium mt-0.5">
              {hasUploadedDoc(record?.urlLetter) ? 'Document Available' : 'No Docs'}
            </span>
          </button>

          {/* 3. Tie-Up Proposal */}
          <button
            type="button"
            onClick={() => {
              setCompanyProfileFile(null);
              setCompanyProfileError('');
              setIsCompanyProfileOpen(true);
            }}
            className="flex flex-col items-center justify-start p-3.5 rounded-xl border border-slate-200 hover:border-[#00B96B] bg-slate-50/70 hover:bg-[#D5F5E7]/40 text-[#07566A] transition-all group shadow-2xs hover:shadow-xs active:scale-[0.98] cursor-pointer"
          >
            <div className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 group-hover:border-[#00B96B]/50 flex items-center justify-center text-[#07566A] group-hover:text-[#00B96B] mb-2 shadow-2xs transition-colors">
              <Handshake size={18} />
            </div>
            <span className="text-xs font-bold text-center">Tie-Up Proposal</span>
            <span className="text-[10px] text-slate-400 font-medium mt-0.5">
              {hasUploadedDoc(record?.companyProfile) ? 'Document Available' : 'No Docs'}
            </span>
          </button>

          {/* 4. Message Dispatch Updater */}
          <button
            type="button"
            onClick={handleOpenPortalLink}
            className="flex flex-col items-center justify-start p-3.5 rounded-xl border border-slate-200 hover:border-[#00B96B] bg-slate-50/70 hover:bg-[#D5F5E7]/40 text-[#07566A] transition-all group shadow-2xs hover:shadow-xs active:scale-[0.98] cursor-pointer"
          >
            <div className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 group-hover:border-[#00B96B]/50 flex items-center justify-center text-[#07566A] group-hover:text-[#00B96B] mb-2 shadow-2xs transition-colors">
              <Send size={18} />
            </div>
            <span className="text-xs font-bold text-center">Message Dispatch Updater</span>
          </button>

          {/* 5. Conditions Required */}
          <button
            type="button"
            onClick={handleOpenConditionsModal}
            className="flex flex-col items-center justify-start p-3.5 rounded-xl border border-slate-200 hover:border-[#00B96B] bg-slate-50/70 hover:bg-[#D5F5E7]/40 text-[#07566A] transition-all group shadow-2xs hover:shadow-xs active:scale-[0.98] cursor-pointer"
          >
            <div className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 group-hover:border-[#00B96B]/50 flex items-center justify-center text-[#07566A] group-hover:text-[#00B96B] mb-2 shadow-2xs transition-colors">
              <CheckSquare size={18} />
            </div>
            <span className="text-xs font-bold text-center">Conditions Required</span>
            <span className="text-[10px] text-[#00B96B] font-semibold mt-0.5 truncate max-w-[120px]" title={enabledConditionName || undefined}>
              {enabledConditionName || '-'}
            </span>
          </button>

          {/* 6. Remarks */}
          <button
            type="button"
            onClick={handleOpenRemarksModal}
            className="flex flex-col items-center justify-start p-3.5 rounded-xl border border-slate-200 hover:border-[#00B96B] bg-slate-50/70 hover:bg-[#D5F5E7]/40 text-[#07566A] transition-all group shadow-2xs hover:shadow-xs active:scale-[0.98] cursor-pointer"
          >
            <div className="w-9 h-9 shrink-0 rounded-xl bg-white border border-slate-200 group-hover:border-[#00B96B]/50 flex items-center justify-center text-[#07566A] group-hover:text-[#00B96B] mb-2 shadow-2xs transition-colors">
              <MessageSquare size={18} />
            </div>
            <span className="text-xs font-bold text-center">Remarks</span>
            <span className="text-[10px] text-slate-400 font-medium mt-0.5 truncate max-w-[120px]">
              {record?.remarks ? 'Has Remarks' : 'Add Note'}
            </span>
          </button>
        </div>
      </div>

      {/* 3. SEARCH AUDIT LOG SECTION */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 items-end">
          {/* Search Box */}
          <div className="space-y-1 sm:col-span-2">
            <label className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
              Search Audit Logs
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search description, updated by, status..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
              />
              <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
            </div>
          </div>

          {/* Status Filter */}
          <div className="space-y-1">
            <label className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
              Filter by Status
            </label>
            <SearchableDropdown
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={recruitmentFilterOptions}
              placeholder="All Statuses"
              emptyOptionLabel="All Statuses"
              emptyOptionValue=""
              buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs focus:outline-none focus:border-brand-800 font-medium"
              searchPlaceholder="Search status..."
            />
          </div>

          {/* Sort Order Toggle */}
          <div className="space-y-1">
            <label className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
              Sort Order
            </label>
            <div className="flex items-center space-x-2">
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-xs focus:outline-none focus:border-brand-800"
              >
                <option value="desc">Newest First</option>
                <option value="asc">Oldest First</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition-all"
                  title="Reset filters"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Loading State */}
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center space-y-3">
            <Spinner />
            <span className="text-xs text-slate-500 font-medium">Loading sourcing audit trails...</span>
          </div>
        ) : error ? (
          /* Error State */
          <div className="py-20 px-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <AlertCircle size={24} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">Unable to load audit trails</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{error}</p>
            </div>
            <div className="flex items-center justify-center space-x-3 pt-2">
              <button
                onClick={() => fetchData()}
                className="px-4 py-2 bg-[#07566A] text-white text-xs font-bold rounded-xl shadow-xs hover:bg-[#043845] transition-all"
              >
                Retry
              </button>
              <button
                onClick={handleBack}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50 transition-all"
              >
                Return to Analytics
              </button>
            </div>
          </div>
        ) : filteredHistory.length === 0 ? (
          hasActiveFilters ? (
            /* Filtered empty state */
            <div className="py-16 px-6 text-center space-y-3">
              <div className="w-10 h-10 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                <Search size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">No Matching Audit Records</h3>
                <p className="text-xs text-slate-400 mt-1">
                  No audit trail logs match your filter criteria. Try adjusting your search or status filter.
                </p>
              </div>
              <button
                onClick={resetFilters}
                className="mt-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            /* Empty State - No logs */
            <div className="py-20 px-6 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                <Clock size={24} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">No Audit Trail Records</h3>
                <p className="text-xs text-slate-400 mt-1">
                  There are no workflow status transition logs recorded for this candidate yet.
                </p>
              </div>
              <button
                onClick={handleBack}
                className="mt-2 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-[#07566A] text-xs font-bold rounded-xl transition-all shadow-xs"
              >
                Back to Analytics Info
              </button>
            </div>
          )
        ) : viewMode === 'timeline' ? (
          /* 1. TIMELINE VIEW */
          <div className="p-6 sm:p-8">
            <div className="relative border-l-2 border-[#00B96B]/30 pl-6 sm:pl-8 ml-3 space-y-8 text-slate-800">
              {paginatedHistory.map((hist, idx) => {
                const globalIndex = sortOrder === 'desc'
                  ? totalFiltered - ((page - 1) * limit + idx)
                  : (page - 1) * limit + idx + 1;
                const isLatest = sortOrder === 'desc' && page === 1 && idx === 0;

                return (
                  <div key={hist._id || idx} className="relative group">
                    {/* Node Circle on Timeline */}
                    <div
                      className={`absolute -left-[31px] sm:-left-[39px] top-1.5 w-4 h-4 rounded-full border-2 border-white shadow-sm flex items-center justify-center transition-transform group-hover:scale-125 ${isLatest
                        ? 'bg-[#00B96B] ring-4 ring-[#00B96B]/20 animate-pulse'
                        : 'bg-[#07566A]'
                        }`}
                    />

                    {/* Timeline Item Content Card */}
                    <div className="bg-slate-50/70 hover:bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs transition-all space-y-3">
                      {/* Header: Status badge, Transition #, and Timestamp */}
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-slate-200/60">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          {hist.eventType === 'conditions_update' ? (
                            <span className="px-2.5 py-1 text-xs font-extrabold rounded-lg bg-[#EAF8F3] text-[#07566A] border border-[#00B96B]/40 shadow-2xs inline-block">
                              Conditions Updated
                            </span>
                          ) : hist.eventType === 'message_dispatch_updated' ? (
                            <span className="px-2.5 py-1 text-xs font-extrabold rounded-lg bg-[#EEF2FF] text-[#1E3A8A] border border-[#60A5FA]/40 shadow-2xs inline-block">
                              Message dispatch updated
                            </span>
                          ) : hist.eventType === 'cr_status_update' ? (
                            <span className="px-2.5 py-1 text-xs font-extrabold rounded-lg bg-[#D9FFF0] text-[#047857] border border-[#00D98B]/40 shadow-2xs inline-block">
                              {getCrStatusLabel(hist.crStatus) !== 'NA'
                                ? getCrStatusLabel(hist.crStatus)
                                : hist.description || 'CR Status'}
                            </span>
                          ) : (
                            <StatusBadge status={hist.status} type="recruitment" />
                          )}
                          {isLatest && (
                            <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide rounded-md bg-[#D9FFF0] text-[#047857] border border-[#00D98B]/30">
                              Latest State
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 font-bold">
                            Transition #{globalIndex}
                          </span>
                        </div>

                        <div className="flex items-center space-x-2">
                          <div className="flex items-center space-x-1.5 text-xs text-slate-500 font-medium">
                            <Calendar size={13} className="text-[#00B96B]" />
                            <span>{formatDateTimeDDMMYYYY(hist.updatedOn)}</span>
                          </div>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteHistoryClick(hist)}
                              className="p-1 bg-slate-50 border border-slate-200 hover:border-red-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all text-slate-400 cursor-pointer ml-1"
                              title="Delete History Record"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Description / Reasoning Note */}
                      <div className="space-y-1">
                        <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                          Transition Note / Reasoning
                        </span>
                        <p className="text-xs text-slate-700 bg-white p-3 rounded-xl border border-slate-200 leading-relaxed font-normal whitespace-pre-wrap">
                          {hist.description || 'No detailed note provided.'}
                        </p>
                      </div>

                      {/* Footer: User who executed this transition */}
                      <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                        <div className="flex items-center space-x-1.5">
                          <User size={12} className="text-slate-400" />
                          <span>
                            Updated by: <strong className="text-slate-800 font-bold">{hist.updatedBy || 'System'}</strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* 2. TABLE VIEW */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                  {/* <th className="py-3 px-4">#</th> */}
                  <th className="py-3 px-4">Workflow / Conditions / CR Status</th>
                  <th className="py-3 px-4">Description / Comment</th>
                  <th className="py-3 px-4">Updated By</th>
                  <th className="py-3 px-4">Date & Time</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {paginatedHistory.map((hist, idx) => {
                  const globalIndex = sortOrder === 'desc'
                    ? totalFiltered - ((page - 1) * limit + idx)
                    : (page - 1) * limit + idx + 1;
                  const isLatest = sortOrder === 'desc' && page === 1 && idx === 0;

                  return (
                    <tr key={hist._id || idx} className="hover:bg-slate-50/80 transition-colors">
                      {/* <td className="py-3.5 px-4 font-bold text-slate-500">
                        {globalIndex}
                        {isLatest && (
                          <span className="ml-1.5 inline-block w-2 h-2 rounded-full bg-[#00B96B]" title="Latest" />
                        )}
                      </td> */}

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-xs text-slate-600">
                          {hist.eventType === 'conditions_update'
                            ? 'Conditions Updated'
                            : hist.eventType === 'message_dispatch_updated'
                              ? 'Message dispatch updated'
                              : hist.eventType === 'cr_status_update'
                                ? (getCrStatusLabel(hist.crStatus) !== 'NA'
                                  ? getCrStatusLabel(hist.crStatus)
                                  : hist.description || 'CR Status')
                                : getStatusLabel('recruitment', hist.status)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="text-xs text-slate-700 leading-relaxed font-normal whitespace-pre-wrap">
                          {hist.description}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-800">
                        {hist.updatedBy || 'System'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 font-medium">
                        {formatDateTimeDDMMYYYY(hist.updatedOn)}
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleDeleteHistoryClick(hist)}
                            className="p-1.5 bg-slate-50 border border-slate-200 hover:border-red-300 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all text-slate-400"
                            title="Delete History Record"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Pagination Controls */}
        {!loading && totalFiltered > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 border-t border-slate-200 bg-slate-50/50">
            <span className="text-xs text-slate-500 text-center sm:text-left">
              Showing <span className="font-semibold text-slate-800">{(page - 1) * limit + 1}</span> to{' '}
              <span className="font-semibold text-slate-800">
                {Math.min(page * limit, totalFiltered)}
              </span>{' '}
              of <span className="font-semibold text-slate-800">{totalFiltered}</span> audit logs
              {hasActiveFilters && ` (filtered from ${historyList.length} total)`}
            </span>

            <div className="flex items-center space-x-2">
              <div className="flex items-center space-x-1">
                <button
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  disabled={page === 1}
                  className="p-1.5 bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all shadow-xs"
                  title="Previous Page"
                >
                  <ChevronLeft size={14} />
                </button>

                {/* Page indicator pill */}
                <span className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-[#07566A]">
                  Page {page} of {totalPages}
                </span>

                <button
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  disabled={page >= totalPages}
                  className="p-1.5 bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all shadow-xs"
                  title="Next Page"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              {/* Items per page selector */}
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 font-medium focus:outline-none"
              >
                <option value={5}>5 / page</option>
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* ACTION SECTION MODALS                                                     */}
      {/* ========================================================================= */}

      {/* 1. REQUEST LETTER MODAL */}
      <Modal
        isOpen={isRequestLetterOpen}
        onClose={() => {
          setPreviewDoc(null);
          setIsRequestLetterOpen(false);
        }}
        title={previewDoc?.docType === 'request-letter' ? 'Request Letter – Preview' : 'Request Letter'}
        maxWidth={previewDoc?.docType === 'request-letter' ? 'max-w-4xl' : 'max-w-lg'}
      >
        {previewDoc?.docType === 'request-letter' ? (
          <EmbeddedDocPreview
            fileName={previewDoc.fileName}
            apiUrl={previewDoc.apiUrl}
            onClose={() => setPreviewDoc(null)}
            onDownload={previewDoc.onDownload}
          />
        ) : (
          <div className="space-y-5 text-slate-800">
            {/* Current Document View */}
            <div>
              <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
                Uploaded Document
              </h4>
              {hasUploadedDoc(record?.requestLetter) ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
                  <div className="flex items-center space-x-3 overflow-hidden">
                    <div className="w-10 h-10 rounded-xl bg-[#D9FFF0] border border-[#00D98B]/30 flex items-center justify-center text-[#047857] flex-shrink-0">
                      <FileText size={20} />
                    </div>
                    <div className="overflow-hidden">
                      <h5 className="text-xs font-bold text-slate-800 truncate" title={record.requestLetter.fileName || record.requestLetter.name}>
                        {record.requestLetter.fileName || record.requestLetter.name || 'Request-Letter'}
                      </h5>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {(record.requestLetter.fileSize || record.requestLetter.size)
                          ? `${((record.requestLetter.fileSize || record.requestLetter.size) / 1024).toFixed(1)} KB`
                          : 'Attached'}{' '}
                        • {formatDateDDMMYYYY(record.requestLetter.uploadedAt)}
                        {record.requestLetter.uploadedBy && ` • By ${record.requestLetter.uploadedBy}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          docType: 'request-letter',
                          fileName: record.requestLetter.fileName || record.requestLetter.name || 'Request-Letter',
                          apiUrl: `/analytics/${record?._id}/document/request-letter?t=${record?.requestLetter?.uploadedAt ? new Date(record.requestLetter.uploadedAt).getTime() : Date.now()}`,
                          onDownload: () =>
                            downloadAnalyticsDocument(
                              record?._id,
                              'request-letter',
                              record.requestLetter.fileName || record.requestLetter.name || 'Request-Letter'
                            ),
                        })
                      }
                      className="p-2 bg-white border border-slate-200 hover:bg-[#D5F5E7] text-[#07566A] rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                      title="View Document"
                    >
                      <Eye size={14} />
                      <span className="hidden sm:inline">View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadAnalyticsDocument(
                          record?._id,
                          'request-letter',
                          record.requestLetter.fileName || record.requestLetter.name || 'Request-Letter'
                        )
                      }
                      className="p-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                      title="Download Document"
                    >
                      <Download size={14} />
                      <span className="hidden sm:inline">Download</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteDocument(
                            'request-letter',
                            record.requestLetter.fileName || record.requestLetter.name || 'Request-Letter'
                          )
                        }
                        className="p-2 bg-white border border-slate-200 hover:bg-red-50 hover:border-red-300 text-slate-500 hover:text-red-600 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                        title="Delete Document"
                      >
                        <Trash2 size={14} />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-6 px-4 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-center space-y-1.5">
                  <div className="w-9 h-9 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                    <FileQuestion size={18} />
                  </div>
                  <p className="text-xs font-extrabold text-slate-600">No Docs Uploaded</p>
                  <p className="text-[11px] text-slate-400">There is currently no Request Letter attached to this record.</p>
                </div>
              )}
            </div>

            {/* Upload Section - Available only to Admin users */}
            {isAdmin ? (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    {hasUploadedDoc(record?.requestLetter) ? 'Replace Request Letter' : 'Upload Request Letter'}
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Max size: <strong className="text-slate-600">150 KB</strong>
                  </span>
                </div>

                <div className="space-y-2">
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                    onChange={(e) => handleFileSelect(e, setRequestLetterFile, setRequestLetterError)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#D5F5E7] file:text-[#07566A] hover:file:bg-[#00D98B]/20 cursor-pointer border border-slate-200 rounded-xl p-1.5 bg-slate-50"
                  />
                  {requestLetterError && (
                    <p className="text-xs text-red-600 font-semibold">{requestLetterError}</p>
                  )}
                  {requestLetterFile && !requestLetterError && (
                    <div className="flex items-center justify-between text-xs text-slate-600 bg-[#EAF8F3] p-2.5 rounded-xl border border-[#00B96B]/30">
                      <span className="truncate font-medium">{requestLetterFile.name}</span>
                      <span className="font-bold text-[#00B96B] flex-shrink-0 ml-2">
                        {(requestLetterFile.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end space-x-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsRequestLetterOpen(false)}
                    className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleUploadRequestLetter}
                    disabled={!requestLetterFile || !!requestLetterError || uploadingRequestLetter}
                    className="flex items-center space-x-1.5 px-4 py-2 bg-gradient-to-r from-[#00D98B] to-[#00B96B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-xs hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <Upload size={14} className={uploadingRequestLetter ? 'animate-bounce' : ''} />
                    <span>{uploadingRequestLetter ? 'Uploading...' : 'Upload Document'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsRequestLetterOpen(false)}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 2. URL LETTER MODAL */}
      <Modal
        isOpen={isUrlLetterOpen}
        onClose={() => {
          setPreviewDoc(null);
          setIsUrlLetterOpen(false);
        }}
        title={previewDoc?.docType === 'url-letter' ? 'URL Letter – Preview' : 'URL Letter'}
        maxWidth={previewDoc?.docType === 'url-letter' ? 'max-w-4xl' : 'max-w-lg'}
      >
        {previewDoc?.docType === 'url-letter' ? (
          <EmbeddedDocPreview
            fileName={previewDoc.fileName}
            apiUrl={previewDoc.apiUrl}
            onClose={() => setPreviewDoc(null)}
            onDownload={previewDoc.onDownload}
          />
        ) : (
          <div className="space-y-5 text-slate-800">
            {/* Current Document View */}
            <div>
              <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
                Uploaded Document
              </h4>
              {hasUploadedDoc(record?.urlLetter) ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
                  <div className="flex items-center space-x-3 overflow-hidden">
                    <div className="w-10 h-10 rounded-xl bg-[#D9FFF0] border border-[#00D98B]/30 flex items-center justify-center text-[#047857] flex-shrink-0">
                      <FileCode size={20} />
                    </div>
                    <div className="overflow-hidden">
                      <h5 className="text-xs font-bold text-slate-800 truncate" title={record.urlLetter.fileName || record.urlLetter.name}>
                        {record.urlLetter.fileName || record.urlLetter.name || 'URL-Letter'}
                      </h5>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {(record.urlLetter.fileSize || record.urlLetter.size)
                          ? `${((record.urlLetter.fileSize || record.urlLetter.size) / 1024).toFixed(1)} KB`
                          : 'Attached'}{' '}
                        • {formatDateDDMMYYYY(record.urlLetter.uploadedAt)}
                        {record.urlLetter.uploadedBy && ` • By ${record.urlLetter.uploadedBy}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          docType: 'url-letter',
                          fileName: record.urlLetter.fileName || record.urlLetter.name || 'URL-Letter',
                          apiUrl: `/analytics/${record?._id}/document/url-letter?t=${record?.urlLetter?.uploadedAt ? new Date(record.urlLetter.uploadedAt).getTime() : Date.now()}`,
                          onDownload: () =>
                            downloadAnalyticsDocument(
                              record?._id,
                              'url-letter',
                              record.urlLetter.fileName || record.urlLetter.name || 'URL-Letter'
                            ),
                        })
                      }
                      className="p-2 bg-white border border-slate-200 hover:bg-[#D5F5E7] text-[#07566A] rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                      title="View Document"
                    >
                      <Eye size={14} />
                      <span className="hidden sm:inline">View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadAnalyticsDocument(
                          record?._id,
                          'url-letter',
                          record.urlLetter.fileName || record.urlLetter.name || 'URL-Letter'
                        )
                      }
                      className="p-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                      title="Download Document"
                    >
                      <Download size={14} />
                      <span className="hidden sm:inline">Download</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteDocument(
                            'url-letter',
                            record.urlLetter.fileName || record.urlLetter.name || 'URL-Letter'
                          )
                        }
                        className="p-2 bg-white border border-slate-200 hover:bg-red-50 hover:border-red-300 text-slate-500 hover:text-red-600 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                        title="Delete Document"
                      >
                        <Trash2 size={14} />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-6 px-4 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-center space-y-1.5">
                  <div className="w-9 h-9 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                    <FileQuestion size={18} />
                  </div>
                  <p className="text-xs font-extrabold text-slate-600">No Docs Uploaded</p>
                  <p className="text-[11px] text-slate-400">There is currently no URL Letter attached to this record.</p>
                </div>
              )}
            </div>

            {/* Upload Section - Available only to Admin users */}
            {isAdmin ? (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    {hasUploadedDoc(record?.urlLetter) ? 'Replace URL Letter' : 'Upload URL Letter'}
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Max size: <strong className="text-slate-600">150 KB</strong>
                  </span>
                </div>

                <div className="space-y-2">
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                    onChange={(e) => handleFileSelect(e, setUrlLetterFile, setUrlLetterError)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#D5F5E7] file:text-[#07566A] hover:file:bg-[#00D98B]/20 cursor-pointer border border-slate-200 rounded-xl p-1.5 bg-slate-50"
                  />
                  {urlLetterError && (
                    <p className="text-xs text-red-600 font-semibold">{urlLetterError}</p>
                  )}
                  {urlLetterFile && !urlLetterError && (
                    <div className="flex items-center justify-between text-xs text-slate-600 bg-[#EAF8F3] p-2.5 rounded-xl border border-[#00B96B]/30">
                      <span className="truncate font-medium">{urlLetterFile.name}</span>
                      <span className="font-bold text-[#00B96B] flex-shrink-0 ml-2">
                        {(urlLetterFile.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end space-x-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsUrlLetterOpen(false)}
                    className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleUploadUrlLetter}
                    disabled={!urlLetterFile || !!urlLetterError || uploadingUrlLetter}
                    className="flex items-center space-x-1.5 px-4 py-2 bg-gradient-to-r from-[#00D98B] to-[#00B96B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-xs hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <Upload size={14} className={uploadingUrlLetter ? 'animate-bounce' : ''} />
                    <span>{uploadingUrlLetter ? 'Uploading...' : 'Upload Document'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsUrlLetterOpen(false)}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 3. COMPANY PROFILE MODAL */}
      <Modal
        isOpen={isCompanyProfileOpen}
        onClose={() => {
          setPreviewDoc(null);
          setIsCompanyProfileOpen(false);
        }}
        title={previewDoc?.docType === 'company-profile' ? 'Company Profile – Preview' : 'Company Profile'}
        maxWidth={previewDoc?.docType === 'company-profile' ? 'max-w-4xl' : 'max-w-lg'}
      >
        {previewDoc?.docType === 'company-profile' ? (
          <EmbeddedDocPreview
            fileName={previewDoc.fileName}
            apiUrl={previewDoc.apiUrl}
            onClose={() => setPreviewDoc(null)}
            onDownload={previewDoc.onDownload}
          />
        ) : (
          <div className="space-y-5 text-slate-800">
            {/* Current Document View */}
            <div>
              <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
                Uploaded Document
              </h4>
              {hasUploadedDoc(record?.companyProfile) ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
                  <div className="flex items-center space-x-3 overflow-hidden">
                    <div className="w-10 h-10 rounded-xl bg-[#D9FFF0] border border-[#00D98B]/30 flex items-center justify-center text-[#047857] flex-shrink-0">
                      <FileText size={20} />
                    </div>
                    <div className="overflow-hidden">
                      <h5 className="text-xs font-bold text-slate-800 truncate" title={record.companyProfile.fileName || record.companyProfile.name}>
                        {record.companyProfile.fileName || record.companyProfile.name || 'Company-Profile'}
                      </h5>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {(record.companyProfile.fileSize || record.companyProfile.size)
                          ? `${((record.companyProfile.fileSize || record.companyProfile.size) / 1024).toFixed(1)} KB`
                          : 'Attached'}{' '}
                        • {formatDateDDMMYYYY(record.companyProfile.uploadedAt)}
                        {record.companyProfile.uploadedBy && ` • By ${record.companyProfile.uploadedBy}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDoc({
                          docType: 'company-profile',
                          fileName: record.companyProfile.fileName || record.companyProfile.name || 'Company-Profile',
                          apiUrl: `/analytics/${record?._id}/document/company-profile?t=${record?.companyProfile?.uploadedAt ? new Date(record.companyProfile.uploadedAt).getTime() : Date.now()}`,
                          onDownload: () =>
                            downloadAnalyticsDocument(
                              record?._id,
                              'company-profile',
                              record.companyProfile.fileName || record.companyProfile.name || 'Company-Profile'
                            ),
                        })
                      }
                      className="p-2 bg-white border border-slate-200 hover:bg-[#D5F5E7] text-[#07566A] rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                      title="View Document"
                    >
                      <Eye size={14} />
                      <span className="hidden sm:inline">View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadAnalyticsDocument(
                          record?._id,
                          'company-profile',
                          record.companyProfile.fileName || record.companyProfile.name || 'Company-Profile'
                        )
                      }
                      className="p-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                      title="Download Document"
                    >
                      <Download size={14} />
                      <span className="hidden sm:inline">Download</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteDocument(
                            'company-profile',
                            record.companyProfile.fileName || record.companyProfile.name || 'Company-Profile'
                          )
                        }
                        className="p-2 bg-white border border-slate-200 hover:bg-red-50 hover:border-red-300 text-slate-500 hover:text-red-600 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center space-x-1 cursor-pointer"
                        title="Delete Document"
                      >
                        <Trash2 size={14} />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="py-6 px-4 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-center space-y-1.5">
                  <div className="w-9 h-9 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                    <FileQuestion size={18} />
                  </div>
                  <p className="text-xs font-extrabold text-slate-600">No Docs Uploaded</p>
                  <p className="text-[11px] text-slate-400">There is currently no Company Profile document attached to this record.</p>
                </div>
              )}
            </div>

            {/* Upload Section - Available only to Admin users */}
            {isAdmin ? (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    {hasUploadedDoc(record?.companyProfile) ? 'Replace Company Profile' : 'Upload Company Profile'}
                  </label>
                  <span className="text-[11px] font-semibold text-slate-400">
                    Max size: <strong className="text-slate-600">150 KB</strong>
                  </span>
                </div>

                <div className="space-y-2">
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                    onChange={(e) => handleFileSelect(e, setCompanyProfileFile, setCompanyProfileError)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-[#D5F5E7] file:text-[#07566A] hover:file:bg-[#00D98B]/20 cursor-pointer border border-slate-200 rounded-xl p-1.5 bg-slate-50"
                  />
                  {companyProfileError && (
                    <p className="text-xs text-red-600 font-semibold">{companyProfileError}</p>
                  )}
                  {companyProfileFile && !companyProfileError && (
                    <div className="flex items-center justify-between text-xs text-slate-600 bg-[#EAF8F3] p-2.5 rounded-xl border border-[#00B96B]/30">
                      <span className="truncate font-medium">{companyProfileFile.name}</span>
                      <span className="font-bold text-[#00B96B] flex-shrink-0 ml-2">
                        {(companyProfileFile.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end space-x-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCompanyProfileOpen(false)}
                    className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleUploadCompanyProfile}
                    disabled={!companyProfileFile || !!companyProfileError || uploadingCompanyProfile}
                    className="flex items-center space-x-1.5 px-4 py-2 bg-gradient-to-r from-[#00D98B] to-[#00B96B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-xs hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    <Upload size={14} className={uploadingCompanyProfile ? 'animate-bounce' : ''} />
                    <span>{uploadingCompanyProfile ? 'Uploading...' : 'Upload Document'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsCompanyProfileOpen(false)}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 4. PORTAL LINK / MESSAGE DISPATCH MODAL */}
      <Modal
        isOpen={isPortalLinkOpen}
        onClose={() => setIsPortalLinkOpen(false)}
        title={portalLinkModalTab === 'messageDispatch' ? 'Eleventis Message Dispatch Updater' : 'Portal Link Settings'}
        maxWidth={portalLinkModalTab === 'messageDispatch' ? 'max-w-3xl' : 'max-w-md'}
      >
        <div className="space-y-4 text-slate-800">
          <div className="flex items-center gap-1 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setPortalLinkModalTab('messageDispatch')}
              className={`px-3 py-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-all ${portalLinkModalTab === 'messageDispatch'
                ? 'border-[#00B96B] text-[#047857]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
            >
              Message Dispatch
            </button>
            <button
              type="button"
              onClick={() => setPortalLinkModalTab('portalLink')}
              className={`px-3 py-2 text-xs font-extrabold uppercase tracking-wider border-b-2 transition-all ${portalLinkModalTab === 'portalLink'
                ? 'border-[#00B96B] text-[#047857]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
            >
              Portal Link
            </button>
          </div>

          {portalLinkModalTab === 'messageDispatch' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Sender Name *</label>
                <input
                  type="text"
                  placeholder="Enter sender name"
                  value={messageDispatchForm.senderName}
                  onChange={(e) => setMessageDispatchForm((prev) => ({ ...prev, senderName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Choose a Template *</label>
                <select
                  value={messageDispatchForm.templateKey}
                  onChange={(e) => setMessageDispatchForm((prev) => ({ ...prev, templateKey: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
                >
                  <option value="">Select a template</option>
                  {MESSAGE_DISPATCH_TEMPLATES.map((template) => (
                    <option key={template.key} value={template.key}>{template.label}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={handleLoadMessageTemplate}
                  className="flex-1 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold shadow-sm transition-all"
                >
                  Load Template
                </button>
                <button
                  type="button"
                  onClick={handleClearMessage}
                  className="flex-1 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold shadow-sm transition-all"
                >
                  Clear Message
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                  Message Content (editable)
                </label>
                <textarea
                  rows={12}
                  value={messageDispatchForm.message}
                  onChange={(e) => setMessageDispatchForm((prev) => ({ ...prev, message: e.target.value }))}
                  placeholder="Load a template or write your message..."
                  className="w-full px-3.5 py-3 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs leading-relaxed resize-y"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsPortalLinkOpen(false)}
                  disabled={savingMessageDispatch}
                  className="w-full sm:flex-1 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-bold shadow-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleMarkMessageDispatchDone}
                  disabled={!canMarkMessageDispatchDone}
                  className="w-full sm:flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-gradient-to-r from-[#00D98B] to-[#00B96B] hover:from-[#00E99A] hover:to-[#00D98B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-[0_4px_14px_rgba(0,217,139,0.3)] transition-all uppercase tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {savingMessageDispatch ? <Spinner size="small" /> : null}
                  <span>{savingMessageDispatch ? 'Saving...' : 'Mark as done'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* First row: Portal Link */}
              <div>
                {/* <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                  Portal Link
                </label> */}
                <div className="flex items-center justify-center">
                  {record?.portalLink ? (
                    <a
                      href={
                        /^https?:\/\//i.test(record.portalLink)
                          ? record.portalLink
                          : `https://${record.portalLink}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#00B96B] hover:text-[#00D98B] hover:underline cursor-pointer transition-colors"
                      title={record.portalLink}
                    >
                      <ExternalLink size={15} className="text-[#00B96B]" />
                      <span>{portalLinkForm.name}</span>
                    </a>
                  ) : (
                    <span className="text-sm font-semibold text-slate-400">
                      No portal link available for this record
                    </span>
                  )}
                </div>
              </div>

              {/* Second row: Status toggle */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">
                    Status
                  </label>
                  <span
                    className={`text-xs font-extrabold uppercase tracking-wider ${portalLinkForm.status ? 'text-[#047857]' : 'text-red-600'
                      }`}
                  >
                    {portalLinkForm.status ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPortalLinkForm((f) => ({ ...f, status: f.status ? 0 : 1 }))
                  }
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 cursor-pointer ${portalLinkForm.status ? 'bg-[#00B96B]' : 'bg-red-500'
                    }`}
                  aria-label="Toggle Portal Link status"
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${portalLinkForm.status ? 'translate-x-6' : 'translate-x-1'
                      }`}
                  />
                </button>
              </div>

              {/* Bottom row: Save / Cancel */}
              <div className="flex items-center space-x-3 pt-2">
                <button
                  onClick={() => setIsPortalLinkOpen(false)}
                  disabled={savingPortalLink}
                  className="flex-1 py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-bold shadow-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSavePortalLink}
                  disabled={savingPortalLink}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-gradient-to-r from-[#00D98B] to-[#00B96B] hover:from-[#00E99A] hover:to-[#00D98B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-[0_4px_14px_rgba(0,217,139,0.3)] transition-all uppercase tracking-wider disabled:opacity-50"
                >
                  {savingPortalLink ? <Spinner size="small" /> : null}
                  <span>Save</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* 5. CONDITIONS REQUIRED MODAL (TEN CONDITIONS WITH INDIVIDUAL REASONS) */}
      <Modal
        isOpen={isConditionsOpen}
        onClose={() => setIsConditionsOpen(false)}
        title="Conditions Required"
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4 text-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-2 border-b border-slate-100">
            <p className="text-xs text-slate-500">
              Select any number of conditions for record <strong className="text-slate-800">{record?.idnumber}</strong>. Each selected condition requires a reason (and a deadline for On Hold).
            </p>
            <div className="flex items-center space-x-2 text-xs">
              <span className="text-[11px] text-slate-400">
                Enabled:{' '}
                <strong className="text-[#00B96B]">
                  {selectedConditionLabel || 'None'}
                </strong>
              </span>
              {enabledConditionKeys.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllConditions}
                  className="text-[11px] font-bold text-slate-400 hover:text-red-600 hover:underline"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          {/* Toggle Switches in Two Columns (single column on mobile) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
            {ANALYTICS_CONDITIONS.map((cond) => {
              const isEnabled = enabledConditionKeys.includes(cond.key);
              return (
                <div
                  key={cond.key}
                  onClick={() => handleToggleCondition(cond.key)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer ${isEnabled
                    ? 'bg-[#EAF8F3] border-[#00B96B] shadow-2xs'
                    : 'bg-slate-50/70 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="overflow-hidden min-w-0">
                      <span className={`text-xs font-bold block truncate ${isEnabled ? 'text-[#07566A]' : 'text-slate-800'}`}>
                        {cond.label}
                      </span>
                      <span className="text-[10px] text-slate-400 block truncate mt-0.5">
                        {cond.desc}
                      </span>
                    </div>

                    {/* Multi-select Toggle Switch Button */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleCondition(cond.key);
                      }}
                      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${isEnabled ? 'bg-[#00B96B]' : 'bg-slate-300'
                        }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${isEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                      />
                    </button>
                  </div>

                  {isEnabled && (
                    <div className="mt-3 pt-3 border-t border-[#00B96B]/20" onClick={(e) => e.stopPropagation()}>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Reason <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        value={conditionDrafts[cond.key]?.reason || ''}
                        onChange={(e) => handleReasonChange(cond.key, e.target.value)}
                        placeholder={`Enter reason for ${cond.label}`}
                        rows={2}
                        className={`w-full px-3 py-2 bg-white border rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-1 ${reasonErrors[cond.key]
                          ? 'border-red-400 focus:ring-red-400'
                          : 'border-slate-200 focus:border-brand-800 focus:ring-brand-800'
                        }`}
                      />
                      {reasonErrors[cond.key] && (
                        <p className="mt-1 text-xs text-red-600 font-semibold">{reasonErrors[cond.key]}</p>
                      )}

                      {/* Mandatory On-Hold Deadline Date Picker (shown only when On Hold is enabled) */}
                      {cond.key === 'onHold' && cond.enabled && (
                        <div className="mt-3 p-3 bg-amber-50/90 border border-amber-300 rounded-xl space-y-2">
                          <div className="flex items-center space-x-2 text-amber-900">
                            <Calendar size={15} className="text-amber-600 flex-shrink-0" />
                            <label className="text-xs font-black uppercase tracking-wider">
                              On-Hold Deadline Date <span className="text-red-500">*</span>
                            </label>
                          </div>
                          <input
                            type="date"
                            value={conditionDrafts.onHold?.deadline || ''}
                            min={toDateInputValue(new Date())}
                            onChange={(e) => {
                              handleDeadlineChange(e.target.value);
                            }}
                            className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-slate-800 text-xs focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                          />
                          {onHoldDeadlineError && (
                            <p className="text-xs text-red-600 font-semibold">{onHoldDeadlineError}</p>
                          )}
                          <p className="text-[11px] text-amber-800">
                            Mandatory: A warning stating <span className="font-semibold">&quot;Current item is on-hold until [Selected Deadline Date]&quot;</span> will display in the details section until this date is reached.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-500 font-medium">
              {selectedConditionLabel || 'No condition selected'}
            </span>
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setIsConditionsOpen(false)}
                className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveConditions}
                disabled={savingConditions}
                className="flex items-center space-x-1.5 px-4 py-2 bg-gradient-to-r from-[#00D98B] to-[#00B96B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-xs hover:shadow-sm disabled:opacity-50 transition-all cursor-pointer"
              >
                <Check size={14} className={savingConditions ? 'animate-spin' : ''} />
                <span>{savingConditions ? 'Saving...' : 'Save Conditions'}</span>
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* 6. REMARKS MODAL (READ-ONLY BY DEFAULT & EDIT WORKFLOW) */}
      <Modal
        isOpen={isRemarksOpen}
        onClose={() => setIsRemarksOpen(false)}
        title="Remarks"
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-slate-800">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Candidate Sourcing Remarks
              </label>
              {!isEditingRemarks && record?.remarks && (
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 border border-slate-200">
                  Read-Only Mode
                </span>
              )}
            </div>

            {/* Read-only view vs Editable textarea */}
            {!isEditingRemarks ? (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 leading-relaxed font-normal whitespace-pre-wrap min-h-[90px] select-text">
                {remarks || <span className="text-slate-400 italic">No remarks recorded yet.</span>}
              </div>
            ) : (
              <textarea
                rows={4}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Enter audit remarks, verification notes, or observations..."
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-800 text-xs leading-relaxed"
                autoFocus
              />
            )}
          </div>

          {/* Previous Remarks History if available */}
          {Array.isArray(record?.remarksHistory) && record.remarksHistory.length > 0 && (
            <div>
              <h5 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                Remarks History ({record.remarksHistory.length})
              </h5>
              <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                {record.remarksHistory
                  .slice()
                  .reverse()
                  .map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs space-y-1"
                    >
                      <p className="text-slate-700 whitespace-pre-wrap">{item.remark}</p>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                        <span>By: <strong className="text-slate-600">{item.updatedBy || 'User'}</strong></span>
                        <span>{formatDateTimeDDMMYYYY(item.updatedOn)}</span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Action buttons depending on mode */}
          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
            {!isEditingRemarks ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsRemarksOpen(false)}
                  className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingRemarks(true)}
                  className="flex items-center space-x-1.5 px-4 py-2 bg-[#07566A] hover:bg-[#043845] text-white font-extrabold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  <Edit2 size={13} />
                  <span>Edit</span>
                </button>
              </>
            ) : (
              <>
                {record?.remarks ? (
                  <button
                    type="button"
                    onClick={handleCancelRemarksEdit}
                    className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all"
                  >
                    Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsRemarksOpen(false)}
                    className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold rounded-xl transition-all"
                  >
                    Close
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveRemarks}
                  disabled={savingRemarks}
                  className="flex items-center space-x-1.5 px-4 py-2 bg-gradient-to-r from-[#00D98B] to-[#00B96B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-xs hover:shadow-sm disabled:opacity-50 transition-all cursor-pointer"
                >
                  <Check size={14} className={savingRemarks ? 'animate-spin' : ''} />
                  <span>{savingRemarks ? 'Saving...' : record?.remarks ? 'Save' : 'Save'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </Modal>

      {/* DOCUMENT DELETE CONFIRMATION MODAL */}
      <Modal
        isOpen={isDeleteDocumentOpen}
        onClose={() => {
          if (!confirmingDocumentDelete) {
            setIsDeleteDocumentOpen(false);
            setDeletingDocType(null);
            setDeletingDocumentName('');
          }
        }}
        title="Delete Document"
        maxWidth="max-w-md"
      >
        <div className="space-y-5 text-slate-800">
          {/* Warning Icon + Message */}
          <div className="flex items-start space-x-4 p-4 bg-red-50 border border-red-200 rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-red-100 border border-red-200 flex items-center justify-center text-red-600 flex-shrink-0">
              <Trash2 size={20} />
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-red-800 mb-1">Permanent Deletion Warning</p>
              <p className="text-xs text-red-700 leading-relaxed">
                Are you sure you want to permanently delete this document?
              </p>
              {deletingDocumentName && (
                <p className="mt-2 text-[11px] font-semibold text-slate-600 bg-white border border-red-200 px-2.5 py-1.5 rounded-lg truncate">
                  {deletingDocumentName}
                </p>
              )}
            </div>
          </div>


          {/* Action Buttons */}
          <div className="flex items-center space-x-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsDeleteDocumentOpen(false);
                setDeletingDocType(null);
                setDeletingDocumentName('');
              }}
              disabled={confirmingDocumentDelete}
              className="flex-1 py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmDeleteDocument}
              disabled={confirmingDocumentDelete}
              className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-1.5"
            >
              <Trash2 size={13} className={confirmingDocumentDelete ? 'animate-bounce' : ''} />
              <span>{confirmingDocumentDelete ? 'Deleting...' : 'Delete Document'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* DELETE HISTORY RECORD CONFIRMATION MODAL */}
      <Modal
        isOpen={isDeleteHistoryOpen}
        onClose={() => {
          if (!confirmingHistoryDelete) {
            setIsDeleteHistoryOpen(false);
            setDeletingHistoryItem(null);
          }
        }}
        title="Delete History Record"
        maxWidth="max-w-md"
      >
        <div className="space-y-5 text-slate-800">
          <div className="flex items-start space-x-4 p-4 bg-red-50 border border-red-200 rounded-2xl">
            <div className="w-10 h-10 rounded-xl bg-red-100 border border-red-200 flex items-center justify-center text-red-600 flex-shrink-0">
              <Trash2 size={20} />
            </div>
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-red-800 mb-1">Permanent Deletion Warning</p>
              <p className="text-xs text-red-700 leading-relaxed font-semibold">
                Are you sure you want to permanently delete ?
              </p>
              {deletingHistoryItem?.description && (
                <p className="mt-2 text-[11px] font-medium text-slate-600 bg-white border border-red-200 px-2.5 py-1.5 rounded-lg truncate">
                  {deletingHistoryItem.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsDeleteHistoryOpen(false);
                setDeletingHistoryItem(null);
              }}
              disabled={confirmingHistoryDelete}
              className="flex-1 py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteHistory}
              disabled={confirmingHistoryDelete}
              className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              <Trash2 size={13} className={confirmingHistoryDelete ? 'animate-bounce' : ''} />
              <span>{confirmingHistoryDelete ? 'Deleting...' : 'Delete'}</span>
            </button>
          </div>
        </div>
      </Modal>

    </div>
  );
};

export default SourcingAuditTrails;

