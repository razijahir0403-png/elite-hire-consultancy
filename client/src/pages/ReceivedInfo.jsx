import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  Home,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  X,
  FileText,
  Download,
  Eye
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import api from '../api';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import { exportReceivedInfoToExcel } from '../utils/exportReceivedInfoExcel';
import {
  isValidContactNumber,
  normalizeContactNumber,
  sanitizeContactNumberInput,
} from '../utils/contactNumber';
import { isValidEmail, normalizeEmail } from '../utils/email';
import { formatDateDDMMYYYY } from '../utils/dateFormatter';
import { RECEIVED_INFO_STATUS_OPTIONS, RECEIVED_INFO_STATUS_COLORS } from '../utils/statusMaster';
import SearchableDropdown from '../components/SearchableDropdown';

// Status options for Received Info (from centralized integer mapping)
const statusOptions = RECEIVED_INFO_STATUS_OPTIONS;

const getReceivedStatusBadge = (status) => {
  // Handle both integer (new) and string (legacy) status values
  let statusInt = status;
  let label = 'NA';
  
  if (status !== undefined && status !== null && status !== '') {
    if (typeof status === 'number' || (typeof status === 'string' && !isNaN(Number(status)))) {
      statusInt = Number(status);
      if (Number.isInteger(statusInt) && statusInt >= 1 && statusInt <= 16) {
        // Find label from centralized mapping
        const opt = RECEIVED_INFO_STATUS_OPTIONS.find((o) => o.value === statusInt);
        label = opt ? opt.label : String(statusInt);
      } else {
        label = String(status);
      }
    } else {
      label = String(status);
    }
  }
  
  // Use centralized color mapping
  const colorClass = RECEIVED_INFO_STATUS_COLORS[statusInt] || 'bg-slate-50 text-slate-600 border-slate-200';

  return (
    <span className={`px-2 py-0.5 border text-[10px] rounded-lg font-bold inline-block ${colorClass}`}>
      {label}
    </span>
  );
};

const ReceivedInfo = () => {
  // State for received records & meta
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [vendorFilter, setVendorFilter] = useState('');
  const [ageFilter, setAgeFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();

  // Sorting state
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  // Modals visibility state
  const [isAddEditOpen, setIsAddEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);

  // Form selections and data fields
  const [activeRecord, setActiveRecord] = useState(null);
  const [formData, setFormData] = useState({
    requestId: '',
    companyName: '',
    domain: '',
    location: '',
    email: '',
    mobileNumber: '',
    resourceName: '',
    vendor: '',
    logDescription: '',
    status: '',
    initialStatus: '',
  });
  const [formErrors, setFormErrors] = useState({});

  const vendorOptions = ['HR Circle', 'Talvixa', 'Job Updates', 'MagicBus', 'Other Vendor'];

  // Fetch list of records from backend API
  const fetchRecords = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/received-info', {
        params: {
          page,
          limit,
          search,
          status: statusFilter,
          vendor: vendorFilter,
          age: ageFilter === 'All' ? '' : ageFilter,
          location: locationFilter,
          sortBy,
          sortOrder
        }
      });
      setRecords(data.records);
      setTotalPages(data.pagination.totalPages);
      setTotalRecords(data.pagination.totalRecords);
    } catch (error) {
      console.error('Error loading received info:', error);
      toast.error('Failed to load received info records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [page, limit, statusFilter, vendorFilter, ageFilter, locationFilter, sortBy, sortOrder]);

  // Handle Search submit
  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchRecords();
  };

  // Trigger sort modification
  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const hasActiveFilters = Boolean(search || statusFilter || vendorFilter || ageFilter !== 'All' || locationFilter);

  const fetchAllRecordsForExport = async () => {
    const pageSize = 100;
    const filterParams = {
      search,
      status: statusFilter,
      vendor: vendorFilter,
      age: ageFilter === 'All' ? '' : ageFilter,
      location: locationFilter,
      sortBy,
      sortOrder,
    };
    const allRecords = [];
    let currentPage = 1;
    let pagesToFetch = 1;

    do {
      const { data } = await api.get('/received-info', {
        params: {
          page: currentPage,
          limit: pageSize,
          ...filterParams,
        },
      });
      allRecords.push(...(data.records || []));
      pagesToFetch = data.pagination?.totalPages || 1;
      currentPage += 1;
    } while (currentPage <= pagesToFetch);

    return allRecords;
  };

  const handleExportExcel = async () => {
    if (totalRecords === 0) {
      toast.info('No records to export.');
      return;
    }

    setExporting(true);
    try {
      const exportRecords = await fetchAllRecordsForExport();
      if (exportRecords.length === 0) {
        toast.info('No records to export.');
        return;
      }

      const filenamePrefix = hasActiveFilters ? 'received-info-filtered' : 'received-info-all';
      await exportReceivedInfoToExcel(exportRecords, filenamePrefix);
      toast.success(
        hasActiveFilters
          ? `Exported ${exportRecords.length} filtered record(s) to Excel.`
          : `Exported ${exportRecords.length} record(s) to Excel.`
      );
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to export records.');
    } finally {
      setExporting(false);
    }
  };

  // Reset all filters
  const resetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setVendorFilter('');
    setAgeFilter('All');
    setLocationFilter('');
    setPage(1);
  };

  // Open View Details modal
  const handleViewClick = (record) => {
    setActiveRecord(record);
    setIsViewOpen(true);
  };

  // Open Create Form modal
  const handleAddClick = () => {
    setActiveRecord(null);
    setFormData({
      requestId: '',
      companyName: '',
      domain: '',
      location: '',
      email: '',
      mobileNumber: '',
      resourceName: '',
      vendor: '',
      logDescription: '',
      status: 1,
      initialStatus: 1,
    });
    setFormErrors({});
    setIsAddEditOpen(true);
  };

  // Open Edit Form modal
  const handleEditClick = (record) => {
    setActiveRecord(record);
    const currentSt = record.status || record.initialStatus || record.currentStatus || 1;
    setFormData({
      requestId: record.requestId || '',
      companyName: record.companyName || '',
      domain: record.domain || '',
      location: record.location || '',
      email: record.email || '',
      mobileNumber: normalizeContactNumber(record.mobileNumber),
      resourceName: record.resourceName || '',
      vendor: record.vendor || '',
      logDescription: record.logDescription || '',
      status: Number(currentSt),
      initialStatus: Number(currentSt),
    });
    setFormErrors({});
    setIsAddEditOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!formData.companyName.trim()) {
      errors.companyName = 'Company name is required';
    }
    if (!formData.domain.trim()) {
      errors.domain = 'Domain is required';
    }
    if (!formData.location.trim()) {
      errors.location = 'Location is required';
    }
    if (!formData.resourceName.trim()) {
      errors.resourceName = 'Resource name is required';
    }
    if (!isValidEmail(formData.email)) {
      errors.email = 'Please enter a valid email address';
    }
    if (!isValidContactNumber(formData.mobileNumber)) {
      errors.mobileNumber = 'Mobile number must be exactly 10 digits';
    }
    if (!formData.vendor) {
      errors.vendor = 'Vendor selection is required';
    }
    if (!formData.status && !formData.initialStatus) {
      errors.initialStatus = 'Workflow status is required';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Create or Update record handler
  const handleAddEditSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Please fix the highlighted form errors.');
      return;
    }

    // Convert status to integer (formData stores number from dropdown, fallback to 1 for 'New Info')
    const currentSt = formData.status || formData.initialStatus || 1;
    const statusInt = Number(currentSt);
    const payload = {
      ...formData,
      companyName: formData.companyName.trim(),
      domain: formData.domain.trim(),
      location: formData.location.trim(),
      email: normalizeEmail(formData.email),
      mobileNumber: formData.mobileNumber,
      resourceName: formData.resourceName.trim(),
      vendor: formData.vendor,
      logDescription: formData.logDescription.trim(),
      status: statusInt,
      initialStatus: statusInt,
    };

    try {
      if (activeRecord) {
        // Edit record
        await api.put(`/received-info/${activeRecord._id}`, payload);
        toast.success('Record modified successfully!');
      } else {
        // Create record: exclude empty requestId so backend computes sequential value
        const { requestId, ...submitData } = payload;
        await api.post('/received-info', submitData);
        toast.success('Record created successfully!');
      }
      setIsAddEditOpen(false);
      fetchRecords();
    } catch (error) {
      const errorMsg = error.response?.data?.message || 'Error processing record.';
      toast.error(errorMsg);
    }
  };

  // Open Delete confirmation dialog
  const handleDeleteClick = (record) => {
    setActiveRecord(record);
    setIsDeleteOpen(true);
  };

  // Delete record
  const confirmDelete = async () => {
    try {
      await api.delete(`/received-info/${activeRecord._id}`);
      toast.success('Record deleted.');
      setIsDeleteOpen(false);
      fetchRecords();
    } catch (error) {
      toast.error('Failed to remove record.');
    }
  };

  // Open Audit Trail page (separate full page)
  const handleAuditTrailClick = (e, record) => {
    if (e) e.stopPropagation();
    if (!record || !record._id) {
      toast.error('Invalid record. Cannot open audit trail.');
      return;
    }
    navigate(`/dashboard/received-info/${record._id}/audit-trail`, { state: { record } });
  };

  return (
    <div className="space-y-6">
      {/* Top action section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Received Sourcing Log</h1>
          <p className="text-xs text-slate-500">Configure parameters, verify incoming request leads, and manage records</p>
        </div>
        <button
          onClick={handleAddClick}
          className="flex items-center justify-center space-x-2 px-5 py-2.5 bg-gradient-to-r from-[#00D98B] to-[#00B96B] hover:from-[#00E99A] hover:to-[#00D98B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-[0_4px_14px_rgba(0,217,139,0.3)] active:scale-[0.98] transition-all uppercase tracking-wider"
        >
          <Plus size={16} />
          <span>Add Info</span>
        </button>
      </div>

      {/* Filter and Search Form */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 items-end">
          {/* Search Box */}
          <div className="space-y-1.5 col-span-1 sm:col-span-2">
            <label className="text-xs text-slate-500 font-bold uppercase tracking-wider">Search Keyword</label>
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
              />
              <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
            </div>
          </div>

          {/* Status filter */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-500 font-bold uppercase tracking-wider">Filter Status</label>
            <SearchableDropdown
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              options={statusOptions}
              placeholder="All Statuses"
              emptyOptionLabel="All Statuses"
              emptyOptionValue=""
              buttonClassName="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs font-medium"
              searchPlaceholder="Search status..."
            />
          </div>

          {/* Vendor filter */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-500 font-bold uppercase tracking-wider">Filter Vendor</label>
            <select
              value={vendorFilter}
              onChange={(e) => { setVendorFilter(e.target.value); setPage(1); }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
            >
              <option value="">Select</option>
              {vendorOptions.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-500 font-bold uppercase tracking-wider">Age</label>
            <select
              value={ageFilter}
              onChange={(e) => { setAgeFilter(e.target.value); setPage(1); }}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
            >
              <option value="All">All</option>
              <option value="Today">Today</option>
              <option value="> 5 Days">&gt; 5 Days</option>
              <option value="> 15 Days">&gt; 15 Days</option>
              <option value="> 25 Days">&gt; 25 Days</option>
            </select>
          </div>

          {/* Actions & Clear */}
          <div className="flex items-center space-x-2">
            <button
              type="submit"
              className="flex-1 py-2 bg-[#07566A] hover:bg-[#064757] text-white rounded-xl text-xs font-bold transition-all shadow-sm active:scale-[0.98]"
            >
              Search
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="p-2 bg-red-50 border border-red-200 text-red-600 hover:bg-red-600 hover:text-white rounded-xl transition-all shadow-xs"
                title="Clear Filters"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Entries Control & Total Count Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm text-xs">
        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <div className="flex items-center space-x-2">
            <span className="text-slate-500 font-medium">Show</span>
            <select
              value={limit}
              onChange={(e) => {
                setLimit(parseInt(e.target.value));
                setPage(1);
              }}
              className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-brand-800 font-bold"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="text-slate-500 font-medium">entries</span>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting || totalRecords === 0}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-[11px] font-bold uppercase tracking-wide transition-all shadow-sm w-full sm:w-auto"
            title={hasActiveFilters ? 'Export filtered records to Excel' : 'Export all records to Excel'}
          >
            {exporting ? <Spinner size="small" /> : <Download size={14} />}
            <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
          </button>
          <div className="text-slate-500 text-[11px] font-bold tracking-wide uppercase text-center bg-slate-50 sm:bg-transparent border border-slate-150 sm:border-0 px-3 py-2 rounded-xl sm:p-0">
            Total Records: <span className="font-extrabold text-brand-800 bg-brand-50 px-2.5 py-1 rounded-lg border border-brand-100">{totalRecords}</span>
          </div>
        </div>
      </div>

      {/* Main Records Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        {loading ? (
          <div className="py-20 flex items-center justify-center">
            <Spinner />
          </div>
        ) : records.length === 0 ? (
          <div className="py-20 text-center space-y-2">
            <FileText size={48} className="text-slate-300 mx-auto" />
            <p className="text-slate-500 text-sm font-semibold">No received logs in this database</p>
            <p className="text-xs text-slate-400">Try modifying your query or adding new records.</p>
          </div>
        ) : (
          <div className="responsive-table-container w-full max-w-full overflow-x-auto">
            <table className="w-max min-w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#07566A] text-white text-[10px] uppercase font-extrabold tracking-wider">
                  <th onClick={() => handleSort('requestId')} className="px-6 py-4 cursor-pointer hover:text-[#00D98B] whitespace-nowrap min-w-[130px]">
                    <div className="flex items-center space-x-1">
                      <span>Request ID</span>
                      {sortBy === 'requestId' && (sortOrder === 'asc' ? <ChevronUp size={12} className="text-[#00D98B]" /> : <ChevronDown size={12} className="text-[#00D98B]" />)}
                    </div>
                  </th>
                  <th onClick={() => handleSort('domain')} className="px-6 py-4 cursor-pointer hover:text-[#00D98B] whitespace-nowrap min-w-[140px]">
                    <div className="flex items-center space-x-1">
                      <span>Domain Vertical</span>
                      {sortBy === 'domain' && (sortOrder === 'asc' ? <ChevronUp size={12} className="text-[#00D98B]" /> : <ChevronDown size={12} className="text-[#00D98B]" />)}
                    </div>
                  </th>
                  <th onClick={() => handleSort('companyName')} className="px-6 py-4 cursor-pointer hover:text-[#00D98B] whitespace-nowrap min-w-[160px]">
                    <div className="flex items-center space-x-1">
                      <span>Company Name</span>
                      {sortBy === 'companyName' && (sortOrder === 'asc' ? <ChevronUp size={12} className="text-[#00D98B]" /> : <ChevronDown size={12} className="text-[#00D98B]" />)}
                    </div>
                  </th>
                  <th className="px-6 py-4 whitespace-nowrap min-w-[130px]">Location</th>
                  <th className="px-6 py-4 whitespace-nowrap min-w-[180px]">Resource Info</th>
                  <th className="px-6 py-4 whitespace-nowrap min-w-[110px]">Vendor</th>
                  <th className="px-6 py-4 whitespace-nowrap min-w-[130px]">Status</th>
                  <th className="px-6 py-4 whitespace-nowrap min-w-[220px]">Log Description</th>
                  <th onClick={() => handleSort('createdAt')} className="px-6 py-4 cursor-pointer hover:text-[#00D98B] whitespace-nowrap min-w-[140px]">
                    <div className="flex items-center space-x-1">
                      <span>Created Date</span>
                      {sortBy === 'createdAt' && (sortOrder === 'asc' ? <ChevronUp size={12} className="text-[#00D98B]" /> : <ChevronDown size={12} className="text-[#00D98B]" />)}
                    </div>
                  </th>
                  <th className="px-6 py-4 text-right whitespace-nowrap min-w-[150px]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white text-xs">
                {records.map((r) => (
                  <tr key={r._id} className={`transition-colors ${r.ageInDays >= 25 ? 'warning-row' : 'hover:bg-[#D9FFF0]/25'}`}>
                    <td className="px-6 py-4 font-extrabold text-brand-800 whitespace-nowrap min-w-[130px]">{r.requestId}</td>
                    <td className="px-6 py-4 font-bold text-slate-900 whitespace-nowrap min-w-[140px]">{r.domain}</td>
                    <td className="px-6 py-4 text-slate-700 font-medium whitespace-nowrap min-w-[160px]">{r.companyName || '—'}</td>
                    <td className="px-6 py-4 text-slate-600 whitespace-nowrap min-w-[130px]">{r.location}</td>
                    <td className="px-6 py-4 text-slate-600 whitespace-nowrap min-w-[180px]">
                      <div className="font-semibold text-slate-800">{r.resourceName || '—'}</div>
                      {r.email && (
                        <div className="text-[10px] text-slate-500 whitespace-nowrap font-normal">
                          {r.email}
                        </div>
                      )}
                      <div className="text-[10px] text-slate-450">{normalizeContactNumber(r.mobileNumber) || '—'}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap min-w-[110px]">
                      <span className="inline-flex px-2 py-0.5 text-[10px] font-bold rounded-lg bg-slate-100 text-slate-800 uppercase tracking-wide border border-slate-200">
                        {r.vendor || 'NA'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap min-w-[130px]">
                      {getReceivedStatusBadge(r.status)}
                    </td>
                    <td className="px-6 py-4 text-slate-700 whitespace-pre-wrap min-w-[220px] break-words text-xs">
                      {r.logDescription || 'NA'}
                    </td>
                    <td className="px-6 py-4 text-slate-500 whitespace-nowrap min-w-[140px]">
                      <div className="text-[10px] text-slate-700 font-medium">{formatDateDDMMYYYY(r.createdAt)}</div>
                      <div className="text-[9px] text-slate-400">By {r.updatedBy}</div>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap min-w-[150px]">
                      <div className="flex items-center justify-end space-x-1.5">
                        {/* View Action */}
                        <button
                          type="button"
                          onClick={() => handleViewClick(r)}
                          className="p-1.5 bg-slate-50 border border-slate-200 hover:border-slate-400 rounded-lg transition-all text-slate-500"
                          title="View Details"
                        >
                          <Eye size={13} />
                        </button>
                        {/* Edit Action */}
                        <button
                          onClick={() => handleEditClick(r)}
                          className="p-1.5 bg-slate-50 border border-slate-200 hover:border-brand-300 hover:text-brand-800 hover:bg-brand-50 rounded-lg transition-all text-slate-500"
                          title="Edit Main Fields"
                        >
                          <Edit2 size={13} />
                        </button>
                        {/* Delete Action */}
                        {isAdmin && (
                          <button
                            onClick={() => handleDeleteClick(r)}
                            className="p-1.5 bg-slate-50 border border-slate-200 hover:border-red-300 hover:text-red-650 hover:bg-red-50 rounded-lg transition-all text-slate-500"
                            title="Delete Lead"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                        {/* Audit Trail */}
                        <button
                          onClick={(e) => handleAuditTrailClick(e, r)}
                          className="p-1.5 bg-slate-50 border border-slate-200 hover:border-blue-300 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-all text-slate-500"
                          title="Open Sourcing Audit Trail"
                        >
                          <Home size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Paginations */}
        {!loading && records.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 border-t border-slate-200 bg-slate-50/50">
            <span className="text-xs text-slate-500 text-center sm:text-left">
              Showing <span className="font-semibold text-slate-800">{(page - 1) * limit + 1}</span> to{' '}
              <span className="font-semibold text-slate-800">
                {Math.min(page * limit, totalRecords)}
              </span>{' '}
              of <span className="font-semibold text-slate-800">{totalRecords}</span> entries
            </span>
            <div className="flex items-center justify-center space-x-1.5 w-full sm:w-auto">
              <button
                onClick={() => setPage(p => Math.max(p - 1, 1))}
                disabled={page === 1}
                className="p-1.5 bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all shadow-xs"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-xs font-bold px-3 py-1 bg-slate-105 border border-slate-200 text-slate-700 rounded-lg">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(p + 1, totalPages))}
                disabled={page === totalPages}
                className="p-1.5 bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all shadow-xs"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 1. CREATE / EDIT LEAD MODAL */}
      <Modal
        isOpen={isAddEditOpen}
        onClose={() => setIsAddEditOpen(false)}
        title={activeRecord ? `Modify Lead Request: ${formData.requestId}` : 'Add Sourcing Lead'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleAddEditSubmit} className="space-y-4 text-slate-800">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Company Name *</label>
            <input
              type="text"
              required
              value={formData.companyName}
              onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
            />
            {formErrors.companyName && (
              <p className="text-[10px] text-red-600 mt-1">{formErrors.companyName}</p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Domain Vertical *</label>
            <input
              type="text"
              required
              value={formData.domain}
              onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
            />
            {formErrors.domain && (
              <p className="text-[10px] text-red-600 mt-1">{formErrors.domain}</p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Location *</label>
            <input
              type="text"
              required
              value={formData.location}
              onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
            />
            {formErrors.location && (
              <p className="text-[10px] text-red-600 mt-1">{formErrors.location}</p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Resource Name *</label>
            <input
              type="text"
              required
              value={formData.resourceName}
              onChange={(e) => setFormData({ ...formData, resourceName: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
            />
            {formErrors.resourceName && (
              <p className="text-[10px] text-red-600 mt-1">{formErrors.resourceName}</p>
            )}
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Email</label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
            />
            {formErrors.email && (
              <p className="text-[10px] text-red-600 mt-1">{formErrors.email}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Mobile Number</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={10}
                value={formData.mobileNumber}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    mobileNumber: sanitizeContactNumberInput(e.target.value),
                  })
                }
                className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
              />
              {formErrors.mobileNumber && (
                <p className="text-[10px] text-red-600 mt-1">{formErrors.mobileNumber}</p>
              )}
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Vendor *</label>
              <select
                value={formData.vendor}
                onChange={(e) => setFormData({ ...formData, vendor: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs"
              >
                <option value="">Select</option>
                {vendorOptions.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
              {formErrors.vendor && (
                <p className="text-[10px] text-red-600 mt-1">{formErrors.vendor}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Workflow Status *</label>
              <SearchableDropdown
                value={formData.status || formData.initialStatus || ''}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : Number(e.target.value);
                  setFormData({ ...formData, status: val, initialStatus: val });
                }}
                options={statusOptions}
                placeholder="Select Workflow Status"
                emptyOptionLabel="Select Workflow Status"
                emptyOptionValue=""
                buttonClassName="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs font-medium"
                searchPlaceholder="Search workflow status..."
              />
              {(formErrors.status || formErrors.initialStatus) && (
                <p className="text-[10px] text-red-600 mt-1">{formErrors.status || formErrors.initialStatus}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Log Description</label>
            <textarea
              rows={3}
              value={formData.logDescription}
              onChange={(e) => setFormData({ ...formData, logDescription: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-brand-800 focus:ring-1 focus:ring-brand-800 text-xs animate-none"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAddEditOpen(false)}
              className="w-full sm:flex-1 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-bold transition-all shadow-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-full sm:flex-1 py-2.5 bg-gradient-to-r from-[#00D98B] to-[#00B96B] hover:from-[#00E99A] hover:to-[#00D98B] text-[#07566A] font-extrabold text-xs rounded-xl shadow-[0_4px_14px_rgba(0,217,139,0.3)] active:scale-[0.98] transition-all"
            >
              {activeRecord ? 'Save Changes' : 'Add Info'}
            </button>
          </div>
        </form>
      </Modal>

      {/* 2. CONFIRM DELETE MODAL */}
      <Modal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        title="Confirm Lead Deletion"
      >
        <div className="space-y-4 text-slate-800">
          <p className="text-xs text-slate-600 leading-relaxed">
            Are you sure you want to delete lead? <span className="font-extrabold text-brand-850">{activeRecord?.requestId}</span>
          </p>
          <div className="flex items-center space-x-3 pt-2">
            <button
              onClick={() => setIsDeleteOpen(false)}
              className="flex-1 py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs font-bold shadow-sm"
            >
              Cancel
            </button>
            <button
              onClick={confirmDelete}
              className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-glow-brand"
            >
              Delete Lead
            </button>
          </div>
        </div>
      </Modal>

      {/* 3. VIEW LEAD MODAL */}
      <Modal
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        title={activeRecord ? `Lead Details: ${activeRecord.requestId}` : 'Lead Details'}
        maxWidth="max-w-md"
      >
        {activeRecord && (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase">Request ID</p>
                <p className="font-extrabold text-brand-800 text-sm">{activeRecord.requestId}</p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase">Status</p>
                <div className="mt-0.5">
                  {getReceivedStatusBadge(activeRecord.status)}
                </div>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase">Domain Vertical</p>
                <p className="font-bold text-slate-900">{activeRecord.domain || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase">Company Name</p>
                <p className="font-semibold text-slate-800">{activeRecord.companyName || '—'}</p>
              </div>
            </div>

            <div className="space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-150">
              <p><span className="font-bold text-slate-500">Location:</span> {activeRecord.location || '—'}</p>
              <p><span className="font-bold text-slate-500">Resource Name:</span> {activeRecord.resourceName || '—'}</p>
              <p><span className="font-bold text-slate-500">Email:</span> {activeRecord.email || '—'}</p>
              <p><span className="font-bold text-slate-500">Mobile:</span> {normalizeContactNumber(activeRecord.mobileNumber) || '—'}</p>
              <p><span className="font-bold text-slate-500">Vendor:</span> <span className="inline-flex px-2 py-0.5 text-[10px] font-bold rounded-lg bg-slate-100 text-slate-800 uppercase tracking-wide border border-slate-200">{activeRecord.vendor || 'NA'}</span></p>
              <p><span className="font-bold text-slate-500">Created:</span> {formatDateDDMMYYYY(activeRecord.createdAt)}</p>
              <p><span className="font-bold text-slate-500">Updated By:</span> {activeRecord.updatedBy || '—'}</p>
            </div>

            {activeRecord.logDescription && (
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">Log Description</p>
                <p className="text-slate-700 whitespace-pre-wrap">{activeRecord.logDescription}</p>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsViewOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ReceivedInfo;

