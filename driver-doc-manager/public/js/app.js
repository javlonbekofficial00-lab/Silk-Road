// SILK ROAD SAFETY - Application Logic Layer
let sessionCode = sessionStorage.getItem('silk_road_session_code');
let driversList = [];
let companiesList = [];

// Session check
if (!sessionCode) {
  sessionStorage.removeItem('silk_road_session_code');
  window.location.href = 'login.html';
}

// Document loaded entry point
document.addEventListener('DOMContentLoaded', () => {
  setupApp();
  setupEventListeners();
  setupTabListeners();
});

// Setup application profile and load initial database
async function setupApp() {
  try {
    // Load companies
    companiesList = await api.getCompanies(sessionCode);
    renderCompanyFilters();
    renderCompanySelectDropdown();

    // Load drivers and update dashboard
    await refreshDashboard();
  } catch (error) {
    showToast(error.message, 'danger');
    // If decryption error, clear session and go to login
    if (error.message.includes('xavfsizlik') || error.message.includes('kirish')) {
      logout();
    }
  }
}

// Refresh all sections of the dashboard
async function refreshDashboard() {
  driversList = await api.getDrivers(sessionCode);
  updateCounters();
  renderDriversTable(driversList);
  renderNotifications();
  renderCompaniesGrid();
}

// Calculate days remaining from today to expiry date
function getDaysRemaining(dateString) {
  if (!dateString) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const expiry = new Date(dateString);
  expiry.setHours(0, 0, 0, 0);
  
  const diffTime = expiry - today;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

// Map expiry date to class, badge text, and color
function getExpiryStatus(expiryDate, status) {
  if (status === "Mavjud emas") {
    return {
      class: 'status-missing',
      text: 'Mavjud emas',
      color: 'var(--text-muted)',
      days: null
    };
  }

  const days = getDaysRemaining(expiryDate);
  if (days === null) {
    return {
      class: 'status-missing',
      text: status === 'Kutilmoqda' ? 'Kutilmoqda' : 'Muddatsiz / Kiritilmagan',
      color: status === 'Kutilmoqda' ? 'var(--warning)' : 'var(--text-secondary)',
      days: null
    };
  }

  const formattedDate = new Date(expiryDate).toLocaleDateString('uz-UZ', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  if (days < 0) {
    return {
      class: 'status-expired',
      text: `Muddati tugagan (${Math.abs(days)} kun avval) - ${formattedDate}`,
      color: 'var(--danger)',
      days: days
    };
  } else if (days === 0) {
    return {
      class: 'status-expired',
      text: `Bugun tugaydi! - ${formattedDate}`,
      color: 'var(--danger)',
      days: 0
    };
  } else if (days <= 30) {
    return {
      class: 'status-warning',
      text: `${days} kun qoldi - ${formattedDate}`,
      color: 'var(--warning)',
      days: days
    };
  } else {
    return {
      class: 'status-active',
      text: `${days} kun qoldi - ${formattedDate}`,
      color: 'var(--success)',
      days: days
    };
  }
}

// Render company list in filter dropdown
function renderCompanyFilters() {
  const filterSelect = document.getElementById('filterCompany');
  const savedVal = filterSelect.value;
  
  let html = '<option value="">Barcha Kompaniyalar</option>';
  companiesList.forEach(company => {
    html += `<option value="${company}">${company}</option>`;
  });
  filterSelect.innerHTML = html;
  filterSelect.value = savedVal;
}

// Render company list in add/edit driver modal
function renderCompanySelectDropdown() {
  const companySelect = document.getElementById('driverCompanyField');
  let html = '';
  companiesList.forEach(company => {
    html += `<option value="${company}">${company}</option>`;
  });
  companySelect.innerHTML = html;
}

// Update stats boxes
function updateCounters() {
  document.getElementById('statTotalDrivers').textContent = driversList.length;
  document.getElementById('statActiveCompanies').textContent = companiesList.length;

  let expiredCount = 0;
  let warningCount = 0;

  driversList.forEach(driver => {
    // Check all documents for expired or warning dates
    Object.values(driver.documents).forEach(doc => {
      if (doc.expiryDate) {
        const days = getDaysRemaining(doc.expiryDate);
        if (days !== null) {
          if (days <= 0) {
            expiredCount++;
          } else if (days <= 30) {
            warningCount++;
          }
        }
      }
    });
  });

  document.getElementById('statExpiredDocs').textContent = expiredCount;
  document.getElementById('statWarningDocs').textContent = warningCount;
}

// Render Table of Drivers
function renderDriversTable(drivers) {
  const tbody = document.getElementById('driversTableBody');
  tbody.innerHTML = '';

  if (drivers.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" class="table-empty">
          <i class="fa-solid fa-truck-ramp-box"></i>
          <p>Haydovchilar ma'lumotlari topilmadi</p>
        </td>
      </tr>
    `;
    return;
  }

  drivers.forEach(driver => {
    const tr = document.createElement('tr');
    
    // Evaluate 4 critical documents: CDL, Truck Registration, Medical Card, Annual Inspection
    const docStatuses = {
      cdl: getExpiryStatus(driver.documents.cdl.expiryDate, driver.documents.cdl.status),
      registration: getExpiryStatus(driver.documents.truck_registration.expiryDate, driver.documents.truck_registration.status),
      medical: getExpiryStatus(driver.documents.medical_certificate.expiryDate, driver.documents.medical_certificate.status),
      inspection: getExpiryStatus(driver.documents.annual_inspection.expiryDate, driver.documents.annual_inspection.status)
    };

    // Helper to format short inline pills
    const getBadgeHtml = (title, statusObj) => {
      let icon = 'fa-circle-check';
      if (statusObj.class === 'status-expired') icon = 'fa-circle-xmark';
      if (statusObj.class === 'status-warning') icon = 'fa-triangle-exclamation';
      if (statusObj.class === 'status-missing') icon = 'fa-circle-minus';
      
      const badgeText = statusObj.days !== null
        ? (statusObj.days < 0 ? `${Math.abs(statusObj.days)} kun avval tugagan` : `${statusObj.days} kun qoldi`)
        : statusObj.text.split(' - ')[0];

      return `
        <span class="inline-badge-pill ${statusObj.class}">
          <i class="fa-solid ${icon}"></i>
          <strong>${title}:</strong> ${badgeText}
        </span>
      `;
    };

    const formattedHiringDate = driver.hiringDate 
      ? new Date(driver.hiringDate).toLocaleDateString('uz-UZ') 
      : 'Kiritilmagan';

    tr.innerHTML = `
      <td>
        <div class="driver-cell">
          <span class="driver-name-text">${driver.name}</span>
          <span class="driver-contact-text">
            <i class="fa-solid fa-truck"></i> ${driver.truckNumber || 'Texnika biriktirilmagan'} &nbsp;|&nbsp; 
            <i class="fa-solid fa-phone"></i> ${driver.phone || 'Tel yo\'q'}
          </span>
          <span class="driver-date-text">Hired: ${formattedHiringDate}</span>
        </div>
      </td>
      <td>
        <span class="company-tag">${driver.company}</span>
      </td>
      <td>
        <div class="critical-badges-wrapper">
          ${getBadgeHtml('CDL', docStatuses.cdl)}
          ${getBadgeHtml('Registration', docStatuses.registration)}
          ${getBadgeHtml('Medical Card', docStatuses.medical)}
          ${getBadgeHtml('Inspection', docStatuses.inspection)}
        </div>
      </td>
      <td>
        <div class="actions-cell">
          <button class="action-icon-btn view-btn" onclick="openDriverDetailModal('${driver.id}')" title="Hujjatlarni ko'rish (17 ta)">
            <i class="fa-regular fa-folder-open"></i>
            <span>Ko'rish</span>
          </button>
          
          <button class="action-icon-btn edit-btn" onclick="openEditDriverModal('${driver.id}')" title="Tahrirlash">
            <i class="fa-regular fa-pen-to-square"></i>
          </button>
          
          <button class="action-icon-btn delete-btn" onclick="deleteDriver('${driver.id}')" title="O'chirish">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// Generate the alerts side-bar (Bildirishnomalar)
function renderNotifications() {
  const notificationList = document.getElementById('notificationList');
  notificationList.innerHTML = '';

  const alerts = [];

  driversList.forEach(driver => {
    Object.keys(driver.documents).forEach(docKey => {
      const doc = driver.documents[docKey];
      if (doc.expiryDate && doc.status !== 'Mavjud emas') {
        const days = getDaysRemaining(doc.expiryDate);
        if (days !== null && days <= 30) {
          alerts.push({
            driverId: driver.id,
            driverName: driver.name,
            company: driver.company,
            docKey: docKey,
            docName: doc.name,
            days: days,
            expiryDate: doc.expiryDate
          });
        }
      }
    });
  });

  // Sort: Expired items first (days <= 0), then ascending by days left
  alerts.sort((a, b) => {
    if (a.days <= 0 && b.days > 0) return -1;
    if (a.days > 0 && b.days <= 0) return 1;
    return a.days - b.days;
  });

  if (alerts.length === 0) {
    notificationList.innerHTML = `
      <div class="empty-notifications">
        <i class="fa-solid fa-shield-check text-success"></i>
        <p>Barcha hujjatlar xavfsiz holatda. Muddati yaqinlashgan hujjatlar yo'q!</p>
      </div>
    `;
    return;
  }

  alerts.forEach(alert => {
    const card = document.createElement('div');
    const isExpired = alert.days <= 0;
    card.className = `notification-card ${isExpired ? 'expired' : 'warning'}`;

    const dateFormatted = new Date(alert.expiryDate).toLocaleDateString('uz-UZ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });

    let alertMessage = '';
    if (isExpired) {
      alertMessage = `Muddati <strong>${Math.abs(alert.days)} kun avval</strong> tugagan! (${dateFormatted})`;
    } else if (alert.days === 0) {
      alertMessage = `Muddati <strong>BUGUN</strong> tugaydi! (${dateFormatted})`;
    } else {
      alertMessage = `Amal qilish muddatiga <strong>${alert.days} kun</strong> qoldi! (${dateFormatted})`;
    }

    card.innerHTML = `
      <div class="notif-header">
        <span class="notif-badge">${isExpired ? 'MUDDATI O\'TGAN' : 'YAQINDA TUGAYDI'}</span>
        <button class="notif-edit-btn" onclick="openEditDriverModal('${alert.driverId}')" title="Hujjatni yangilash">
          <i class="fa-solid fa-pen-to-square"></i> Yangilash
        </button>
      </div>
      <h4 class="notif-title">${alert.docName}</h4>
      <div class="notif-driver">Haydovchi: <strong>${alert.driverName}</strong> (${alert.company})</div>
      <div class="notif-alert-desc"><i class="fa-solid fa-triangle-exclamation"></i> ${alertMessage}</div>
    `;
    notificationList.appendChild(card);
  });
}

// Filter Drivers list based on UI selections
function filterDriversList() {
  const searchVal = document.getElementById('searchDriver').value.toLowerCase().trim();
  const companyVal = document.getElementById('filterCompany').value;
  const statusVal = document.getElementById('filterStatus').value;

  const filtered = driversList.filter(driver => {
    // Name filter
    const matchesSearch = driver.name.toLowerCase().includes(searchVal);
    
    // Company filter
    const matchesCompany = !companyVal || driver.company === companyVal;

    // Status filter
    let matchesStatus = true;
    if (statusVal) {
      const docStates = Object.values(driver.documents).map(doc => {
        if (doc.status === 'Mavjud emas') return 'missing';
        if (!doc.expiryDate) return 'valid';
        const days = getDaysRemaining(doc.expiryDate);
        if (days === null) return 'valid';
        if (days <= 0) return 'expired';
        if (days <= 30) return 'warning';
        return 'valid';
      });

      if (statusVal === 'expired') {
        matchesStatus = docStates.includes('expired');
      } else if (statusVal === 'warning') {
        matchesStatus = docStates.includes('warning');
      } else if (statusVal === 'active') {
        // Safe only if no warnings and no expired documents
        matchesStatus = !docStates.includes('expired') && !docStates.includes('warning');
      }
    }

    return matchesSearch && matchesCompany && matchesStatus;
  });

  renderDriversTable(filtered);
}

// --- MODALS FUNCTIONS ---

// Tab switching logic
function setupTabListeners() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      // Deactivate all
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      
      // Activate selected
      btn.classList.add('active');
      const tabId = btn.getAttribute('data-tab');
      document.getElementById(tabId).classList.add('active');
    });
  });
}

// Reset modal tabs to first tab
function resetModalTabs() {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  
  document.querySelector('.tab-btn[data-tab="tab-personal"]').classList.add('active');
  document.getElementById('tab-personal').classList.add('active');
}

// Open modal for adding new driver
function openAddDriverModal() {
  document.getElementById('modalTitle').textContent = "Yangi Haydovchi Qo'shish";
  document.getElementById('driverIdField').value = '';
  document.getElementById('driverForm').reset();
  resetModalTabs();
  
  document.getElementById('driverModal').style.display = 'flex';
}

// Open modal for editing driver details
function openEditDriverModal(id) {
  const driver = driversList.find(d => d.id === id);
  if (!driver) return;

  document.getElementById('modalTitle').textContent = "Haydovchi ma'lumotlarini tahrirlash";
  document.getElementById('driverIdField').value = driver.id;
  
  // Personal Info fields
  document.getElementById('driverNameField').value = driver.name;
  document.getElementById('driverCompanyField').value = driver.company;
  document.getElementById('driverTruckField').value = driver.truckNumber || '';
  document.getElementById('driverPhoneField').value = driver.phone || '';
  document.getElementById('driverEmailField').value = driver.email || '';
  document.getElementById('driverHiringDateField').value = driver.hiringDate || '';

  // Helper to map values back into the form fields
  const setFormFields = (prefix, docObj) => {
    if (document.getElementById(`doc_${prefix}_num`)) {
      document.getElementById(`doc_${prefix}_num`).value = docObj.number || '';
    }
    if (document.getElementById(`doc_${prefix}_expiry`)) {
      document.getElementById(`doc_${prefix}_expiry`).value = docObj.expiryDate || '';
    }
    if (document.getElementById(`doc_${prefix}_status`)) {
      document.getElementById(`doc_${prefix}_status`).value = docObj.status || 'Mavjud';
    }
  };

  const docs = driver.documents;
  setFormFields('cdl', docs.cdl);
  setFormFields('truck_reg', docs.truck_registration);
  setFormFields('medical', docs.medical_certificate);
  setFormFields('annual', docs.annual_inspection);
  
  setFormFields('coi', docs.coi);
  setFormFields('ifta', docs.ifta);
  setFormFields('mc', docs.mc_authority);
  setFormFields('kyu', docs.kyu);
  setFormFields('ny_hut', docs.ny_hut);
  setFormFields('nm', docs.nm_permit);
  setFormFields('ct', docs.ct_permit);
  
  setFormFields('lease', docs.lease_agreement);
  setFormFields('drug', docs.drug_test);
  setFormFields('eld', docs.eld_manual);
  setFormFields('accident', docs.accident_kit);
  setFormFields('trailer', docs.trailer_receipt);
  setFormFields('dvir', docs.dvir);
  setFormFields('paper_log', docs.paper_log);

  resetModalTabs();
  document.getElementById('driverModal').style.display = 'flex';
}

// Close driver modal
function closeDriverModal() {
  document.getElementById('driverModal').style.display = 'none';
}

// Save Driver form submission (Create or Update)
async function saveDriverForm(e) {
  e.preventDefault();

  const driverId = document.getElementById('driverIdField').value;
  
  // Helper to retrieve document values from form
  const getDocFromForm = (prefix, defaultName) => {
    return {
      name: defaultName,
      number: document.getElementById(`doc_${prefix}_num`) ? document.getElementById(`doc_${prefix}_num`).value.trim() : "",
      expiryDate: document.getElementById(`doc_${prefix}_expiry`) ? document.getElementById(`doc_${prefix}_expiry`).value : "",
      status: document.getElementById(`doc_${prefix}_status`) ? document.getElementById(`doc_${prefix}_status`).value : "Mavjud"
    };
  };

  const driverData = {
    name: document.getElementById('driverNameField').value.trim(),
    company: document.getElementById('driverCompanyField').value,
    truckNumber: document.getElementById('driverTruckField').value.trim(),
    phone: document.getElementById('driverPhoneField').value.trim(),
    email: document.getElementById('driverEmailField').value.trim(),
    hiringDate: document.getElementById('driverHiringDateField').value,
    documents: {
      cdl: getDocFromForm('cdl', "CDL (Commercial driver licences)"),
      truck_registration: getDocFromForm('truck_reg', "1. Truck Registration (IRP Cab Card)"),
      medical_certificate: getDocFromForm('medical', "12. Medical Examiners Certificate"),
      annual_inspection: getDocFromForm('annual', "9. Truck Annual Inspection"),
      
      coi: getDocFromForm('coi', "2. Certificate of Insurance (bobtail and cargo)"),
      ifta: getDocFromForm('ifta', "3. IFTA Certificate/License"),
      mc_authority: getDocFromForm('mc', "4. MC Authority"),
      kyu: getDocFromForm('kyu', "5. Kentucky License (KYU)"),
      ny_hut: getDocFromForm('ny_hut', "6. New York HUT Permit"),
      nm_permit: getDocFromForm('nm', "7. New Mexico Permit"),
      ct_permit: getDocFromForm('ct', "8. CT Permit"),
      
      lease_agreement: getDocFromForm('lease', "10. Lease Agreement (If it is available)"),
      drug_test: getDocFromForm('drug', "11. Drug Test Receipt/Result"),
      eld_manual: getDocFromForm('eld', "13. US Fast ELD Manual"),
      accident_kit: getDocFromForm('accident', "14. Accident Kit, Report"),
      trailer_receipt: getDocFromForm('trailer', "15. Empty Trailer Delivery Receipt"),
      dvir: getDocFromForm('dvir', "16. Driver's Daily Vehicle Inspection Report"),
      paper_log: getDocFromForm('paper_log', "17. Paper Log Book")
    }
  };

  try {
    if (driverId) {
      // Update existing record
      await api.updateDriver(sessionCode, driverId, driverData);
      showToast("Haydovchi hujjatlari muvaffaqiyatli saqlandi!", 'success');
    } else {
      // Add new record
      await api.addDriver(sessionCode, driverData);
      showToast("Yangi haydovchi muvaffaqiyatli qo'shildi!", 'success');
    }
    
    closeDriverModal();
    await refreshDashboard();
  } catch (error) {
    showToast(error.message, 'danger');
  }
}

// Delete Driver
async function deleteDriver(id) {
  const driver = driversList.find(d => d.id === id);
  if (!driver) return;

  if (confirm(`Rostdan ham haydovchi ${driver.name} ni tizimdan o'chira olasizmi?\nUnga tegishli barcha 17 ta hujjat ma'lumotlari butunlay yo'q qilinadi!`)) {
    try {
      await api.deleteDriver(sessionCode, id);
      showToast("Haydovchi tizimdan o'chirildi.", 'success');
      await refreshDashboard();
    } catch (error) {
      showToast(error.message, 'danger');
    }
  }
}

// Open Driver Details Modal showing all 17 documents
function openDriverDetailModal(id) {
  const driver = driversList.find(d => d.id === id);
  if (!driver) return;

  document.getElementById('detailDriverName').textContent = driver.name;
  document.getElementById('detailDriverCompany').textContent = driver.company;
  document.getElementById('detailDriverTruck').textContent = driver.truckNumber || 'Kiritilmagan';
  document.getElementById('detailDriverHiringDate').textContent = driver.hiringDate 
    ? new Date(driver.hiringDate).toLocaleDateString('uz-UZ') 
    : 'Kiritilmagan';
  document.getElementById('detailDriverPhone').textContent = driver.phone || 'Kiritilmagan';
  document.getElementById('detailDriverEmail').textContent = driver.email || 'Kiritilmagan';

  const tbody = document.getElementById('detailDocsTableBody');
  tbody.innerHTML = '';

  // Order array to list CDL and then 1 to 17 documents in precise numerical sequence
  const orderKeys = [
    { key: 'cdl', title: 'CDL (Commercial driver licences)' },
    { key: 'truck_registration', title: '1. Truck Registration (IRP Cab Card)' },
    { key: 'coi', title: '2. Certificate of Insurance (bobtail and cargo)' },
    { key: 'ifta', title: '3. IFTA Certificate/License' },
    { key: 'mc_authority', title: '4. MC Authority' },
    { key: 'kyu', title: '5. Kentucky License (KYU)' },
    { key: 'ny_hut', title: '6. New York HUT Permit' },
    { key: 'nm_permit', title: '7. New Mexico Permit' },
    { key: 'ct_permit', title: '8. CT Permit' },
    { key: 'annual_inspection', title: '9. Truck Annual Inspection' },
    { key: 'lease_agreement', title: '10. Lease Agreement (If it is available)' },
    { key: 'drug_test', title: '11. Drug Test Receipt/Result' },
    { key: 'medical_certificate', title: '12. Medical Examiners Certificate' },
    { key: 'eld_manual', title: '13. US Fast ELD Manual' },
    { key: 'accident_kit', title: '14. Accident Kit, Report' },
    { key: 'trailer_receipt', title: '15. Empty Trailer Delivery Receipt' },
    { key: 'dvir', title: '16. Driver\'s Daily Vehicle Inspection Report' },
    { key: 'paper_log', title: '17. Paper Log Book' }
  ];

  orderKeys.forEach(item => {
    const doc = driver.documents[item.key];
    const statusObj = getExpiryStatus(doc.expiryDate, doc.status);
    
    let badgeHtml = `<span class="detail-badge ${statusObj.class}">${doc.status}</span>`;
    
    // If warning or expired, add dynamic countdown detail
    if (doc.status !== 'Mavjud emas') {
      badgeHtml = `<span class="detail-badge ${statusObj.class}">${statusObj.text.split(' - ')[0]}</span>`;
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="doc-title-cell">
        <strong>${item.title}</strong>
      </td>
      <td>
        <span class="doc-number-text">${doc.number || '<span class="text-muted">Kiritilmagan</span>'}</span>
      </td>
      <td>
        <span class="doc-expiry-text">${doc.expiryDate ? new Date(doc.expiryDate).toLocaleDateString('uz-UZ') : '<span class="text-muted">Muddatsiz / Yo\'q</span>'}</span>
      </td>
      <td style="text-align: center;">
        ${badgeHtml}
      </td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('driverDetailModal').style.display = 'flex';
}

function closeDriverDetailModal() {
  document.getElementById('driverDetailModal').style.display = 'none';
}

// Open Security Modal
function openSecurityModal() {
  document.getElementById('securityForm').reset();
  document.getElementById('securityModal').style.display = 'flex';
}

function closeSecurityModal() {
  document.getElementById('securityModal').style.display = 'none';
}

// Change access code submission
async function saveSecurityForm(e) {
  e.preventDefault();
  const currentVal = document.getElementById('currentCodeField').value;
  const newVal = document.getElementById('newCodeField').value;
  const confirmVal = document.getElementById('confirmNewCodeField').value;

  if (newVal !== confirmVal) {
    showToast("Yangi kodlar mos kelmadi!", "danger");
    return;
  }

  if (newVal.length < 4) {
    showToast("Yangi kod kamida 4 belgidan iborat bo'lsin!", "danger");
    return;
  }

  try {
    const result = await api.changeAccessCode(currentVal, newVal);
    if (result.success) {
      sessionStorage.setItem('silk_road_session_code', newVal);
      sessionCode = newVal;
      showToast("Xavfsizlik kodi muvaffaqiyatli yangilandi va ma'lumotlar qayta shifrlandi!", "success");
      closeSecurityModal();
    }
  } catch (error) {
    showToast(error.message, "danger");
  }
}

// Company Modal controls
function openCompanyModal() {
  document.getElementById('companyForm').reset();
  document.getElementById('companyModal').style.display = 'flex';
}

function closeCompanyModal() {
  document.getElementById('companyModal').style.display = 'none';
}

async function saveCompanyForm(e) {
  e.preventDefault();
  const cName = document.getElementById('companyNameField').value.trim();

  try {
    const result = await api.addCompany(sessionCode, cName);
    if (result.success) {
      companiesList = result.companies;
      renderCompanyFilters();
      renderCompanySelectDropdown();
      showToast("Kompaniya muvaffaqiyatli qo'shildi!", "success");
      closeCompanyModal();
      await refreshDashboard();
    }
  } catch (error) {
    showToast(error.message, "danger");
  }
}

// --- SYSTEM UTILITIES ---

// Toast Notifications control
let toastTimeout;
function showToast(message, type = 'success', duration = 4000) {
  const toast = document.getElementById('toastNotification');
  const toastIcon = document.getElementById('toastIcon');
  const toastMsg = document.getElementById('toastMessage');

  clearTimeout(toastTimeout);
  toastMsg.innerHTML = message.replace(/\n/g, '<br>');
  toast.className = `toast show ${type}`;
  
  if (type === 'success') {
    toastIcon.className = 'fa-solid fa-circle-check';
  } else if (type === 'danger') {
    toastIcon.className = 'fa-solid fa-circle-exclamation';
  } else if (type === 'warning') {
    toastIcon.className = 'fa-solid fa-triangle-exclamation';
  }

  toastTimeout = setTimeout(() => {
    toast.classList.remove('show');
  }, duration);
}

// Event Listeners initialization
function setupEventListeners() {
  // Logout
  document.getElementById('logoutBtn').addEventListener('click', logout);

  // Filters triggers
  document.getElementById('searchDriver').addEventListener('input', filterDriversList);
  document.getElementById('filterCompany').addEventListener('change', filterDriversList);
  document.getElementById('filterStatus').addEventListener('change', filterDriversList);
  document.getElementById('searchCompany').addEventListener('input', renderCompaniesGrid);

  // Modal open/close actions
  document.getElementById('addDriverBtn').addEventListener('click', openAddDriverModal);
  document.getElementById('closeDriverModalBtn').addEventListener('click', closeDriverModal);
  document.getElementById('cancelDriverModalBtn').addEventListener('click', closeDriverModal);

  document.getElementById('changeCodeBtn').addEventListener('click', openSecurityModal);
  document.getElementById('closeSecurityModalBtn').addEventListener('click', closeSecurityModal);
  document.getElementById('cancelSecurityModalBtn').addEventListener('click', closeSecurityModal);

  document.getElementById('addCompanyTriggerBtn').addEventListener('click', openCompanyModal);
  document.getElementById('addCompanyTriggerBtn2').addEventListener('click', openCompanyModal);
  document.getElementById('closeCompanyModalBtn').addEventListener('click', closeCompanyModal);
  document.getElementById('cancelCompanyModalBtn').addEventListener('click', closeCompanyModal);

  document.getElementById('closeDetailModalBtn').addEventListener('click', closeDriverDetailModal);
  document.getElementById('closeDetailModalBtn2').addEventListener('click', closeDriverDetailModal);

  // Top level tabs switching
  const navDriversTab = document.getElementById('navDriversTab');
  const navCompaniesTab = document.getElementById('navCompaniesTab');
  const driversSection = document.getElementById('driversSection');
  const companiesSection = document.getElementById('companiesSection');

  navDriversTab.addEventListener('click', () => {
    navDriversTab.classList.add('active');
    navCompaniesTab.classList.remove('active');
    driversSection.classList.add('active');
    companiesSection.classList.remove('active');
  });

  navCompaniesTab.addEventListener('click', () => {
    navCompaniesTab.classList.add('active');
    navDriversTab.classList.remove('active');
    companiesSection.classList.add('active');
    driversSection.classList.remove('active');
    renderCompaniesGrid();
  });

  // Form submits binding
  document.getElementById('driverForm').addEventListener('submit', saveDriverForm);
  document.getElementById('securityForm').addEventListener('submit', saveSecurityForm);
  document.getElementById('companyForm').addEventListener('submit', saveCompanyForm);

  // Close modals when clicking outside contents
  window.addEventListener('click', (e) => {
    const driverModal = document.getElementById('driverModal');
    const securityModal = document.getElementById('securityModal');
    const companyModal = document.getElementById('companyModal');
    const detailModal = document.getElementById('driverDetailModal');
    
    if (e.target === driverModal) closeDriverModal();
    if (e.target === securityModal) closeSecurityModal();
    if (e.target === companyModal) closeCompanyModal();
    if (e.target === detailModal) closeDriverDetailModal();
  });
}

// Render Companies Grid view
function renderCompaniesGrid() {
  const grid = document.getElementById('companiesGrid');
  const searchVal = document.getElementById('searchCompany').value.toLowerCase().trim();
  grid.innerHTML = '';

  const filteredCompanies = companiesList.filter(company => 
    company.toLowerCase().includes(searchVal)
  );

  if (filteredCompanies.length === 0) {
    grid.innerHTML = `
      <div class="empty-notifications" style="grid-column: span 3; padding: 60px;">
        <i class="fa-solid fa-city" style="font-size: 40px; color: var(--text-muted); margin-bottom: 12px; display: block;"></i>
        <p>Qidiruv bo'yicha kompaniyalar topilmadi</p>
      </div>
    `;
    return;
  }

  filteredCompanies.forEach(companyName => {
    // Calculate driver counts and alert states for this company
    const companyDrivers = driversList.filter(d => d.company === companyName);
    const totalDrivers = companyDrivers.length;
    
    let expiredCount = 0;
    let warningCount = 0;

    companyDrivers.forEach(driver => {
      Object.values(driver.documents).forEach(doc => {
        if (doc.expiryDate && doc.status !== 'Mavjud emas') {
          const days = getDaysRemaining(doc.expiryDate);
          if (days !== null) {
            if (days <= 0) {
              expiredCount++;
            } else if (days <= 30) {
              warningCount++;
            }
          }
        }
      });
    });

    const card = document.createElement('div');
    card.className = `company-card ${expiredCount > 0 ? 'border-danger' : (warningCount > 0 ? 'border-warning' : '')}`;
    
    // Status text details
    let alertStatusHtml = `<span class="c-badge safe"><i class="fa-solid fa-circle-check"></i> Xavfsiz</span>`;
    if (expiredCount > 0) {
      alertStatusHtml = `<span class="c-badge expired"><i class="fa-solid fa-circle-xmark"></i> ${expiredCount} ta muddati o'tgan</span>`;
    } else if (warningCount > 0) {
      alertStatusHtml = `<span class="c-badge warning"><i class="fa-solid fa-triangle-exclamation"></i> ${warningCount} ta kam kun qolgan</span>`;
    }

    card.innerHTML = `
      <div class="company-card-header">
        <div class="c-icon"><i class="fa-solid fa-building-flag"></i></div>
        <h3>${companyName}</h3>
      </div>
      
      <div class="company-card-stats">
        <div class="stat-item">
          <span class="val">${totalDrivers}</span>
          <span class="lbl">Jami haydovchilar</span>
        </div>
        <div class="stat-item-status">
          ${alertStatusHtml}
        </div>
      </div>
      
      <div class="company-card-actions">
        <button class="btn btn-secondary flex-1" onclick="viewCompanyDrivers('${companyName.replace(/'/g, "\\'")}')">
          <i class="fa-solid fa-users"></i> Haydovchilarni ko'rish
        </button>
        <button class="action-icon-btn delete-btn" onclick="deleteCompanyRecord('${companyName.replace(/'/g, "\\'")}')" title="Kompaniyani o'chirish">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    `;
    grid.appendChild(card);
  });
}

// Switch to drivers list filtered by company name
function viewCompanyDrivers(companyName) {
  // Set filters
  document.getElementById('filterCompany').value = companyName;
  document.getElementById('searchDriver').value = '';
  document.getElementById('filterStatus').value = '';
  
  // Switch visual tabs
  document.getElementById('navDriversTab').classList.add('active');
  document.getElementById('navCompaniesTab').classList.remove('active');
  document.getElementById('driversSection').classList.add('active');
  document.getElementById('companiesSection').classList.remove('active');
  
  // Trigger filter
  filterDriversList();
}

// Delete company and all drivers under it
async function deleteCompanyRecord(companyName) {
  const companyDrivers = driversList.filter(d => d.company === companyName);
  const driverCount = companyDrivers.length;
  
  const confirmText = driverCount > 0 
    ? `DIQQAT! "${companyName}" kompaniyasini o'chirib tashlasangiz, uning ichidagi jami ${driverCount} ta haydovchi ham tizimdan butunlay o'chib ketadi!\n\nKompaniyani va uning barcha haydovchilarini o'chirishni tasdiqlaysizmi?`
    : `Rostdan ham "${companyName}" kompaniyasini ro'yxatdan o'chirasizmi?`;
    
  if (confirm(confirmText)) {
    try {
      const result = await api.deleteCompany(sessionCode, companyName);
      if (result.success) {
        companiesList = result.companies;
        renderCompanyFilters();
        renderCompanySelectDropdown();
        showToast(`"${companyName}" kompaniyasi muvaffaqiyatli o'chirildi!`, "success");
        await refreshDashboard();
      }
    } catch (error) {
      showToast(error.message, "danger");
    }
  }
}

// Logout session clear
function logout() {
  sessionStorage.removeItem('silk_road_session_code');
  window.location.href = 'login.html';
}
