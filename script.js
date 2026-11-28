const STORAGE_KEY = 'ruang-tertib-records-v1';
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const DEFAULT_COMPLEXES = ['A', 'B', 'C', 'D', 'E', 'F'].map((code) => ({ code, name: `Komplek ${code}` }));
const CHART_COLORS = ['#31966a', '#79bd83', '#e7a258', '#7b91cc', '#c27ac0', '#4eb8ae'];
const today = new Date();
const dateISO = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const todayISO = dateISO(today);
const sampleData = {
  violations: [
    { id: 'v-1', name: 'Raka Pratama', complex: 'Melati A-12', type: 'Parkir sembarangan', date: todayISO, note: 'Kendaraan menghalangi akses jalan warga.', photo: '' },
    { id: 'v-2', name: 'Dewi Lestari', complex: 'Anggrek B-07', type: 'Kebisingan', date: dateISO(new Date(today.getTime() - 86400000 * 2)), note: 'Musik terdengar melewati batas waktu malam.', photo: '' },
    { id: 'v-3', name: 'Bima Saputra', complex: 'Kenanga C-03', type: 'Sampah tidak pada tempatnya', date: dateISO(new Date(today.getTime() - 86400000 * 4)), note: 'Sampah diletakkan di luar jadwal pengangkutan.', photo: '' }
  ],
  permits: [
    { id: 'p-1', name: 'Nadia Putri', complex: 'Melati A-08', description: 'Izin renovasi teras', estimate: '3 hari', status: 'Menunggu', createdAt: todayISO },
    { id: 'p-2', name: 'Fajar Ramadhan', complex: 'Anggrek B-02', description: 'Izin acara keluarga', estimate: '1 hari', status: 'Disetujui', createdAt: dateISO(new Date(today.getTime() - 86400000)) }
  ]
};

function legacyComplexCode(value) {
  const match = String(value || '').match(/\b([A-F])(?:[-\s]|$)/i);
  return match ? match[1].toUpperCase() : '';
}

function loadRecords() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return {
        ...structuredClone(sampleData),
        complexes: structuredClone(DEFAULT_COMPLEXES),
        residents: [],
        adminProfile: { name: 'Admin komplek', role: 'Pengelola data', phone: '', email: '', photo: '' }
      };
    }
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.violations) || !Array.isArray(parsed.permits)) throw new Error('Format data tidak sesuai.');
    parsed.complexes = Array.isArray(parsed.complexes) ? parsed.complexes : structuredClone(DEFAULT_COMPLEXES);
    parsed.residents = Array.isArray(parsed.residents) ? parsed.residents : [];
    parsed.adminProfile = parsed.adminProfile || { name: 'Admin komplek', role: 'Pengelola data', phone: '', email: '', photo: '' };
    const residentMap = new Map(parsed.residents.map((person) => [`${person.name.trim().toLocaleLowerCase('id-ID')}|${person.complexCode}`, person]));
    [...parsed.violations, ...parsed.permits].forEach((record) => {
      const code = record.complexCode || legacyComplexCode(record.complex);
      record.complexCode = code;
      const key = `${String(record.name || '').trim().toLocaleLowerCase('id-ID')}|${code}`;
      let person = residentMap.get(key);
      if (!person && record.name && code) {
        person = { id: `resident-${Date.now()}-${parsed.residents.length}`, name: record.name, phone: '', complexCode: code, active: true, photo: '' };
        parsed.residents.push(person);
        residentMap.set(key, person);
      }
      if (person) record.residentId = record.residentId || person.id;
    });
    return parsed;
  } catch (error) {
    console.error('Gagal membaca data Ruang Tertib dari penyimpanan lokal.', error);
    return {
      ...structuredClone(sampleData),
      complexes: structuredClone(DEFAULT_COMPLEXES),
      residents: [],
      adminProfile: { name: 'Admin komplek', role: 'Pengelola data', phone: '', email: '', photo: '' }
    };
  }
}

let records = loadRecords();
let activeView = 'dashboard';
let activeCategory = 'violations';
let editingId = null;
let draftPhoto = '';
let adminModalMode = '';
let adminEditingId = null;
let adminDraftPhoto = '';
let toastTimer;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const icon = (name, className = 'ui-icon') => `<svg class="${className}" aria-hidden="true" focusable="false"><use href="#icon-${name}"></use></svg>`;
const formatDate = (value) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00`));
};
const getComplex = (code) => records.complexes.find((complex) => complex.code === code);
const complexLabel = (record) => {
  const code = record.complexCode || legacyComplexCode(record.complex);
  return code ? getComplex(code)?.name || `Komplek ${code}` : record.complex || '—';
};
const initials = (name) => String(name || 'AD').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

function persistRecords() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    return true;
  } catch (error) {
    console.error('Gagal menyimpan data Ruang Tertib.', error);
    showToast('Penyimpanan gagal. Foto mungkin terlalu besar atau ruang perangkat penuh.', true);
    return false;
  }
}

function showToast(message, isError = false) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.toggle('error-toast', isError);
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function updateDateLabels() {
  const date = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(today);
  $('#today-label').textContent = date;
  $('#current-date').textContent = date;
}

function ensureSampleResidents() {
  const residentMap = new Map(records.residents.map((person) => [`${person.name.trim().toLocaleLowerCase('id-ID')}|${person.complexCode}`, person]));
  [...records.violations, ...records.permits].forEach((record) => {
    const code = record.complexCode || legacyComplexCode(record.complex);
    if (!code || !record.name) return;
    const key = `${record.name.trim().toLocaleLowerCase('id-ID')}|${code}`;
    let person = residentMap.get(key);
    if (!person) {
      person = { id: `resident-${Date.now()}-${records.residents.length}`, name: record.name, phone: '', complexCode: code, active: true, photo: '' };
      records.residents.push(person);
      residentMap.set(key, person);
    }
    record.complexCode = code;
    record.residentId = record.residentId || person.id;
  });
}

function updateDashboard() {
  ensureSampleResidents();
  const all = [...records.violations, ...records.permits];
  const total = all.length;
  $('#metric-total').textContent = total;
  $('#metric-violations').textContent = records.violations.length;
  $('#metric-permits').textContent = records.permits.length;
  $('#metric-complexes').textContent = records.complexes.length;
  $('#metric-violation-share').textContent = `${total ? Math.round(records.violations.length / total * 100) : 0}% dari catatan`;
  $('#metric-permit-share').textContent = `${total ? Math.round(records.permits.length / total * 100) : 0}% dari catatan`;
  $('#sidebar-violations').textContent = records.violations.length;
  $('#sidebar-permits').textContent = records.permits.length;
  $('#tab-violation-count').textContent = records.violations.length;
  $('#tab-permit-count').textContent = records.permits.length;
  $('#sidebar-admin-name').textContent = records.adminProfile.name || 'Admin komplek';
  $('#sidebar-admin-role').textContent = records.adminProfile.role || 'Pengelola data';
  const avatar = $('#sidebar-avatar');
  avatar.innerHTML = records.adminProfile.photo ? `<img src="${records.adminProfile.photo}" alt="">` : escapeHTML(initials(records.adminProfile.name));
  updateComplexSelectors();
  renderViolationChart();
  renderMonthlySummary();
  renderRecent();
  renderAdminView();
}

function updateComplexSelectors() {
  const options = records.complexes.map((complex) => `<option value="${escapeHTML(complex.code)}">${escapeHTML(complex.name)}</option>`).join('');
  const chartFilter = $('#complex-chart-filter');
  const monthlyFilter = $('#monthly-complex-filter');
  const residentFilter = $('#resident-complex-filter');
  const recordFilter = $('#records-complex-filter');
  const previous = {
    chart: chartFilter.value, monthly: monthlyFilter.value,
    resident: residentFilter.value, record: recordFilter?.value || 'all'
  };
  chartFilter.innerHTML = `<option value="all">Semua komplek</option>${options}`;
  monthlyFilter.innerHTML = `<option value="all">Semua komplek</option>${options}`;
  residentFilter.innerHTML = `<option value="all">Semua komplek</option>${options}`;
  if (recordFilter) recordFilter.innerHTML = `<option value="all">Semua komplek</option>${options}`;
  if ([...chartFilter.options].some((option) => option.value === previous.chart)) chartFilter.value = previous.chart;
  if ([...monthlyFilter.options].some((option) => option.value === previous.monthly)) monthlyFilter.value = previous.monthly;
  if ([...residentFilter.options].some((option) => option.value === previous.resident)) residentFilter.value = previous.resident;
  if (recordFilter && [...recordFilter.options].some((option) => option.value === previous.record)) recordFilter.value = previous.record;
}

function renderViolationChart() {
  const selected = $('#complex-chart-filter').value;
  const chartRecords = records.violations.filter((record) => selected === 'all' || (record.complexCode || legacyComplexCode(record.complex)) === selected);
  const counts = records.complexes.map((complex) => ({
    ...complex,
    count: chartRecords.filter((record) => (record.complexCode || legacyComplexCode(record.complex)) === complex.code).length
  }));
  const total = counts.reduce((sum, item) => sum + item.count, 0);
  $('#donut-total').innerHTML = `<strong>${total}</strong><small>laporan</small>`;
  const donut = $('#complex-donut');
  let step = 0;
  const parts = counts.map((item, index) => ({ ...item, color: CHART_COLORS[index % CHART_COLORS.length] })).filter((item) => item.count > 0).map((item) => {
    const start = step;
    step += item.count / total * 100;
    return `${item.color} ${start}% ${step}%`;
  });
  donut.style.background = total ? `conic-gradient(${parts.join(', ')})` : '#eaf1eb';
  $('#complex-legend').innerHTML = counts.map((item, index) => `
    <div class="legend-row"><span class="legend-swatch" style="background:${CHART_COLORS[index % CHART_COLORS.length]}"></span><span>${escapeHTML(item.name)}</span><strong>${item.count}</strong></div>`).join('');
  const max = Math.max(1, ...counts.map((item) => item.count));
  $('#violation-chart').innerHTML = counts.length ? counts.map((item) => `
    <div class="bar-row"><span class="bar-label">${escapeHTML(item.name)}</span><span class="bar-track"><span class="bar-fill" style="display:block;width:${item.count ? Math.max(4, item.count / max * 100) : 0}%"></span></span><span class="bar-value">${item.count}</span></div>`).join('') : '<p class="recent-empty">Tambahkan komplek untuk melihat diagram.</p>';
}

function renderMonthlySummary() {
  const month = $('#monthly-filter').value || todayISO.slice(0, 7);
  const allTime = $('#monthly-period').value === 'all';
  const complexCode = $('#monthly-complex-filter').value || 'all';
  const grouped = new Map();
  records.violations.filter((record) => allTime || String(record.date || '').startsWith(month))
    .filter((record) => complexCode === 'all' || (record.complexCode || legacyComplexCode(record.complex)) === complexCode)
    .forEach((record) => {
      const person = records.residents.find((item) => item.id === record.residentId);
      const key = record.residentId || `${String(record.name).trim().toLocaleLowerCase('id-ID')}|${record.complexCode || legacyComplexCode(record.complex)}`;
      const summary = grouped.get(key) || { name: record.name, complexCode: record.complexCode || legacyComplexCode(record.complex), count: 0, types: new Map(), latest: '' };
      summary.count += 1;
      summary.types.set(record.type || 'Lainnya', (summary.types.get(record.type || 'Lainnya') || 0) + 1);
      if (record.date > summary.latest) summary.latest = record.date;
      if (person) summary.name = person.name;
      grouped.set(key, summary);
    });
  const rows = [...grouped.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id'));
  const total = rows.reduce((sum, item) => sum + item.count, 0);
  const topRows = rows.slice(0, 5);
  const maxCount = Math.max(1, rows[0]?.count || 0);
  const leader = rows[0];
  $('#monthly-total-count').textContent = total;
  $('#monthly-resident-count').textContent = rows.length;
  $('#monthly-top-person').textContent = leader?.name || '—';
  $('#monthly-top-count').textContent = leader?.count || 0;
  $('#monthly-top-complex').textContent = leader ? (getComplex(leader.complexCode)?.name || leader.complexCode || 'Komplek belum diatur') : '—';
  $('#monthly-chart-count').textContent = `${topRows.length} warga teratas`;
  $('#monthly-chart').innerHTML = topRows.map((item) => {
    const complex = getComplex(item.complexCode);
    const width = Math.max(4, item.count / maxCount * 100);
    return `<div class="monthly-bar-row" role="listitem">
      <span class="monthly-bar-person"><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(complex?.name || item.complexCode || 'Komplek belum diatur')}</small></span>
      <span class="monthly-bar-track" aria-hidden="true"><span class="monthly-bar-fill" style="width:${width}%"></span></span>
      <strong class="monthly-bar-value">${item.count}</strong>
    </div>`;
  }).join('');
  $('#monthly-summary-body').innerHTML = rows.map((item, index) => {
    const types = [...item.types.entries()].sort((a, b) => b[1] - a[1]).map(([type, count]) => `${escapeHTML(type)} (${count})`).join(', ');
    const complex = getComplex(item.complexCode);
    return `<tr><td class="number-cell">${index + 1}</td><td class="name-cell"><strong>${escapeHTML(item.name)}</strong></td><td>${escapeHTML(complex?.name || item.complexCode || '—')}</td><td><span class="total-pill">${item.count}</span></td><td>${types}</td><td>${formatDate(item.latest)}</td></tr>`;
  }).join('');
  $('#monthly-detail-count').textContent = `${rows.length} warga`;
  $('#monthly-filter').disabled = allTime;
  $('#monthly-dashboard').classList.toggle('hidden', rows.length === 0);
  $('#monthly-details').classList.toggle('hidden', rows.length === 0);
  $('#monthly-empty').classList.toggle('hidden', rows.length > 0);
}

function renderRecent() {
  const latest = [
    ...records.violations.map((record) => ({ ...record, category: 'violations', label: record.type, sortDate: record.date })),
    ...records.permits.map((record) => ({ ...record, category: 'permits', label: record.description, sortDate: record.createdAt || '' }))
  ].sort((a, b) => String(b.sortDate).localeCompare(String(a.sortDate))).slice(0, 4);
  const container = $('#recent-list');
  if (!latest.length) {
    container.innerHTML = '<p class="recent-empty">Belum ada catatan. Tambahkan data pertama Anda.</p>';
    return;
  }
  container.innerHTML = latest.map((record) => `
    <div class="recent-item">
      <span class="recent-type ${record.category === 'permits' ? 'permit-type' : ''}">${icon(record.category === 'permits' ? 'shield-check' : 'alert')}</span>
      <span class="recent-main"><strong>${escapeHTML(record.name)} · ${escapeHTML(record.label)}</strong><small>${escapeHTML(complexLabel(record))} · ${record.category === 'permits' ? 'Perizinan' : 'Pelanggaran'}</small></span>
      <time class="recent-date">${formatDate(record.sortDate)}</time>
    </div>`).join('');
}

function renderTable() {
  const isViolation = activeCategory === 'violations';
  const list = records[activeCategory];
  const keyword = $('#search-input').value.trim().toLocaleLowerCase('id-ID');
  const selectedComplex = $('#records-complex-filter').value || 'all';
  const filtered = list.filter((record) => {
    const values = [...Object.values(record), complexLabel(record)];
    return (selectedComplex === 'all' || (record.complexCode || legacyComplexCode(record.complex)) === selectedComplex)
      && values.some((value) => typeof value === 'string' && value.toLocaleLowerCase('id-ID').includes(keyword));
  });
  const head = isViolation
    ? ['No', 'Nama', 'Komplek', 'Pelanggaran', 'Tanggal kejadian', 'Keterangan', 'Foto', 'Aksi']
    : ['No', 'Nama', 'Komplek', 'Keterangan izin', 'Estimasi', 'Status', 'Aksi'];
  $('#table-head').innerHTML = `<tr>${head.map((title) => `<th>${title}</th>`).join('')}</tr>`;
  $('#table-caption').textContent = isViolation ? 'Daftar laporan pelanggaran warga' : 'Daftar permohonan perizinan warga';
  $('#table-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'data' : 'data'}`;
  $('#showing-count').textContent = filtered.length;
  const complexName = selectedComplex === 'all' ? '' : getComplex(selectedComplex)?.name || `Komplek ${selectedComplex}`;
  $('#records-title').textContent = `${isViolation ? 'Rekap pelanggaran' : 'Rekap perizinan'}${complexName ? ` · ${complexName}` : ''}`;
  $('#tab-violations').classList.toggle('active', isViolation);
  $('#tab-permits').classList.toggle('active', !isViolation);
  $('#tab-violations').setAttribute('aria-selected', String(isViolation));
  $('#tab-permits').setAttribute('aria-selected', String(!isViolation));
  const recordCrumb = isViolation ? 'Pelanggaran' : 'Perizinan';
  if (activeView === 'records') $('#breadcrumb-current').textContent = complexName ? `${recordCrumb} · ${complexName}` : recordCrumb;
  $('#table-add-button').innerHTML = `${icon('plus')} Tambah`;

  const body = $('#table-body');
  body.innerHTML = '';
  filtered.forEach((record, index) => {
    const row = document.createElement('tr');
    const fields = isViolation
      ? [
          `<td class="number-cell">${index + 1}</td>`,
          `<td class="name-cell"><strong>${escapeHTML(record.name)}</strong><small>Warga komplek</small></td>`,
          `<td>${escapeHTML(complexLabel(record))}</td>`,
          `<td><span class="incident-tag">${escapeHTML(record.type)}</span></td>`,
          `<td>${formatDate(record.date)}</td>`,
          `<td title="${escapeHTML(record.note)}">${escapeHTML(record.note || '—')}</td>`,
          `<td>${record.photo ? `<img class="photo-thumb" src="${record.photo}" alt="Foto kejadian ${escapeHTML(record.name)}" title="Lihat foto">` : '<span class="photo-empty">Tidak ada</span>'}</td>`
        ]
      : [
          `<td class="number-cell">${index + 1}</td>`,
          `<td class="name-cell"><strong>${escapeHTML(record.name)}</strong><small>Warga komplek</small></td>`,
          `<td>${escapeHTML(complexLabel(record))}</td>`,
          `<td>${escapeHTML(record.description)}</td>`,
          `<td>${escapeHTML(record.estimate)}</td>`,
          `<td><span class="status-tag">${escapeHTML(record.status || 'Menunggu')}</span></td>`
        ];
    fields.push(`<td><div class="row-actions"><button class="action-button edit" data-action="edit" data-id="${escapeHTML(record.id)}" aria-label="Edit catatan">${icon('edit')}</button><button class="action-button delete" data-action="delete" data-id="${escapeHTML(record.id)}" aria-label="Hapus catatan">${icon('trash')}</button></div></td>`);
    row.innerHTML = fields.join('');
    body.appendChild(row);
  });
  const empty = filtered.length === 0;
  $('#empty-state').classList.toggle('hidden', !empty);
  $('#records-view .table-wrap').classList.toggle('hidden', empty);
  $('#table-head').parentElement.classList.toggle('hidden', empty);
}

function switchView(view, category = activeCategory) {
  activeView = view;
  if (category) activeCategory = category;
  $('#dashboard-view').classList.toggle('hidden', view !== 'dashboard');
  $('#summary-view').classList.toggle('hidden', view !== 'summary');
  $('#records-view').classList.toggle('hidden', view !== 'records');
  $('#admin-view').classList.toggle('hidden', view !== 'admin');
  $$('.nav-link').forEach((button) => {
    const selected = button.dataset.view === view && (!button.dataset.category || button.dataset.category === activeCategory);
    button.classList.toggle('active', selected);
  });
  $('#breadcrumb-current').textContent = view === 'dashboard' ? 'Dashboard'
    : view === 'summary' ? 'Ringkasan pelanggaran'
      : view === 'admin' ? 'Kelola komplek'
        : activeCategory === 'violations' ? 'Pelanggaran' : 'Perizinan';
  if (view === 'records') renderTable();
  if (view === 'admin') renderAdminView();
  $('#sidebar').classList.remove('open');
}

function openComplexRecords(complexCode) {
  $('#records-complex-filter').value = complexCode;
  $('#search-input').value = '';
  switchView('records', 'violations');
}

function setCategory(category) {
  activeCategory = category;
  $('#search-input').value = '';
  switchView('records', category);
}

function fieldMarkup({ name, label, type = 'text', required = false, full = false, value = '', placeholder = '', options, hint }) {
  const safeValue = escapeHTML(value);
  const requiredMark = required ? '<span class="required"> *</span>' : '';
  let control;
  if (options) {
    control = `<select name="${name}" ${required ? 'required' : ''}>${options.map((option) => {
      const optionValue = typeof option === 'string' ? option : option.value;
      const optionLabel = typeof option === 'string' ? option : option.label;
      return `<option value="${escapeHTML(optionValue)}" ${optionValue === value ? 'selected' : ''}>${escapeHTML(optionLabel)}</option>`;
    }).join('')}</select>`;
  } else if (type === 'textarea') {
    control = `<textarea name="${name}" placeholder="${escapeHTML(placeholder)}" ${required ? 'required' : ''}>${safeValue}</textarea>`;
  } else if (type === 'file') {
    control = `<input name="${name}" type="file" accept="image/*"><small class="form-hint">${hint || ''}</small>`;
  } else {
    control = `<input name="${name}" type="${type}" value="${safeValue}" placeholder="${escapeHTML(placeholder)}" ${required ? 'required' : ''} ${type === 'date' ? `max="${todayISO}"` : ''}>`;
  }
  return `<div class="form-field ${full ? 'full-width' : ''}"><label for="field-${name}">${label}${requiredMark}</label>${control}</div>`;
}

function openForm(category = activeCategory, record = null) {
  activeCategory = category;
  editingId = record ? record.id : null;
  draftPhoto = record?.photo || '';
  $('#modal-title').textContent = `${record ? 'Edit' : 'Tambah'} ${category === 'violations' ? 'pelanggaran' : 'perizinan'}`;
  $('#modal-description').textContent = category === 'violations'
    ? 'Lengkapi detail kejadian. Foto bersifat opsional dan dapat diunggah dari perangkat.'
    : 'Catat kebutuhan izin warga dan estimasi waktu penyelesaian.';
  $('#save-button').textContent = record ? 'Simpan perubahan' : 'Simpan catatan';

  const residents = records.residents.filter((person) => person.active !== false || person.id === record?.residentId);
  const residentOptions = residents.length
    ? residents.map((person) => ({ value: person.id, label: `${person.name} — ${getComplex(person.complexCode)?.name || `Komplek ${person.complexCode}`}` }))
    : [{ value: '', label: 'Belum ada warga — tambahkan di Kelola komplek' }];
  const currentResident = record?.residentId || residents[0]?.id || '';
  const fields = category === 'violations'
    ? [
        { name: 'residentId', label: 'Nama warga · komplek', required: true, full: true, value: currentResident, options: residentOptions },
        { name: 'type', label: 'Jenis pelanggaran', required: true, value: record?.type || '', placeholder: 'Contoh: Parkir sembarangan' },
        { name: 'date', label: 'Tanggal kejadian', type: 'date', required: true, value: record?.date || todayISO },
        { name: 'note', label: 'Keterangan', type: 'textarea', full: true, value: record?.note || '', placeholder: 'Jelaskan kejadian secara singkat...' },
        { name: 'photo', label: 'Upload foto', type: 'file', full: true, hint: 'Format gambar, maksimal 2 MB.' }
      ]
    : [
        { name: 'residentId', label: 'Nama warga · komplek', required: true, full: true, value: currentResident, options: residentOptions },
        { name: 'description', label: 'Keterangan izin', type: 'textarea', full: true, required: true, value: record?.description || '', placeholder: 'Contoh: Izin renovasi rumah' },
        { name: 'estimate', label: 'Estimasi', required: true, value: record?.estimate || '', placeholder: 'Contoh: 2 hari / 1 minggu' },
        { name: 'status', label: 'Status izin', options: ['Menunggu', 'Disetujui', 'Selesai'], value: record?.status || 'Menunggu' }
      ];
  $('#form-fields').innerHTML = fields.map(fieldMarkup).join('');
  fields.forEach((field) => {
    const control = $(`[name="${field.name}"]`);
    if (control) control.id = `field-${field.name}`;
  });
  $('#photo-preview-wrap').classList.toggle('hidden', !draftPhoto);
  if (draftPhoto) $('#photo-preview').src = draftPhoto;
  $('#form-error').classList.add('hidden');
  $('#modal-backdrop').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  const firstInput = $('#form-fields input:not([type="file"]), #form-fields textarea');
  if (firstInput) firstInput.focus();
}

function closeForm() {
  $('#modal-backdrop').classList.add('hidden');
  document.body.style.overflow = '';
  $('#record-form').reset();
  editingId = null;
  draftPhoto = '';
}

function handlePhotoChange(file) {
  const error = $('#form-error');
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    error.textContent = 'File harus berupa gambar.';
    error.classList.remove('hidden');
    return;
  }
  if (file.size > MAX_PHOTO_BYTES) {
    error.textContent = 'Ukuran foto maksimal 2 MB agar dapat tersimpan di perangkat.';
    error.classList.remove('hidden');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    draftPhoto = String(reader.result);
    $('#photo-preview').src = draftPhoto;
    $('#photo-preview-wrap').classList.remove('hidden');
    error.classList.add('hidden');
  };
  reader.onerror = () => {
    error.textContent = 'Foto tidak dapat dibaca. Silakan pilih file lain.';
    error.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
}

function saveForm(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const get = (name) => String(formData.get(name) || '').trim();
  const resident = records.residents.find((person) => person.id === get('residentId') && (person.active !== false || person.id === records[activeCategory].find((item) => item.id === editingId)?.residentId));
  const record = activeCategory === 'violations'
    ? { residentId: resident?.id || '', name: resident?.name || '', complexCode: resident?.complexCode || '', complex: resident ? `Komplek ${resident.complexCode}` : '', type: get('type'), date: get('date'), note: get('note'), photo: draftPhoto }
    : { residentId: resident?.id || '', name: resident?.name || '', complexCode: resident?.complexCode || '', complex: resident ? `Komplek ${resident.complexCode}` : '', description: get('description'), estimate: get('estimate'), status: get('status') };
  const requiredFields = activeCategory === 'violations'
    ? [record.residentId, record.type, record.date]
    : [record.residentId, record.description, record.estimate];
  if (requiredFields.some((value) => !value)) {
    $('#form-error').textContent = 'Mohon isi seluruh kolom yang wajib diisi.';
    $('#form-error').classList.remove('hidden');
    return;
  }
  if (activeCategory === 'violations' && record.date > todayISO) {
    $('#form-error').textContent = 'Tanggal kejadian tidak boleh melewati hari ini.';
    $('#form-error').classList.remove('hidden');
    return;
  }

  const list = records[activeCategory];
  const previous = list.find((item) => item.id === editingId);
  if (activeCategory === 'violations') {
    const duplicate = list.find((item) => item.id !== editingId
      && item.residentId === record.residentId
      && String(item.type || '').trim().toLocaleLowerCase('id-ID') === record.type.trim().toLocaleLowerCase('id-ID')
      && item.date === record.date
      && String(item.note || '').trim().toLocaleLowerCase('id-ID') === record.note.trim().toLocaleLowerCase('id-ID'));
    if (duplicate) {
      $('#form-error').textContent = 'Laporan yang sama untuk warga, jenis, tanggal, dan keterangan ini sudah tercatat.';
      $('#form-error').classList.remove('hidden');
      return;
    }
  }
  const previousSnapshot = previous ? { ...previous } : null;
  const wasEditing = Boolean(previous);
  if (previous) Object.assign(previous, record);
  else list.unshift({ ...record, id: `${activeCategory === 'violations' ? 'v' : 'p'}-${Date.now()}`, ...(activeCategory === 'permits' ? { createdAt: todayISO } : {}) });
  if (!persistRecords()) {
    if (previous && previousSnapshot) Object.assign(previous, previousSnapshot);
    else list.shift();
    return;
  }
  closeForm();
  updateDashboard();
  if (activeView === 'records') renderTable();
  showToast(wasEditing ? 'Perubahan berhasil disimpan.' : 'Catatan baru berhasil ditambahkan.');
}

function deleteRecord(id) {
  const list = records[activeCategory];
  const record = list.find((item) => item.id === id);
  if (!record || !window.confirm(`Hapus catatan ${record.name}? Tindakan ini tidak dapat dibatalkan.`)) return;
  const previous = [...list];
  records[activeCategory] = list.filter((item) => item.id !== id);
  if (!persistRecords()) {
    records[activeCategory] = previous;
    return;
  }
  updateDashboard();
  renderTable();
  showToast('Catatan berhasil dihapus.');
}

function exportCSV() {
  const isViolation = activeCategory === 'violations';
  const headers = isViolation
    ? ['No', 'Nama', 'Komplek', 'Pelanggaran', 'Tanggal kejadian', 'Keterangan', 'Foto terlampir']
    : ['No', 'Nama', 'Komplek', 'Keterangan izin', 'Estimasi', 'Status'];
  const rows = records[activeCategory].map((record, index) => isViolation
    ? [index + 1, record.name, complexLabel(record), record.type, record.date, record.note, record.photo ? 'Ya' : 'Tidak']
    : [index + 1, record.name, complexLabel(record), record.description, record.estimate, record.status || 'Menunggu']);
  const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `rekap-${activeCategory === 'violations' ? 'pelanggaran' : 'perizinan'}-${todayISO}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('File CSV berhasil diunduh.');
}

function importDateToISO(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  if (typeof value === 'number' && window.XLSX?.SSF) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed?.y && parsed?.m && parsed?.d) return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
  }
  const text = String(value || '').trim();
  const numericDate = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (numericDate) return `${numericDate[3]}-${numericDate[2].padStart(2, '0')}-${numericDate[1].padStart(2, '0')}`;
  return '';
}

function parseIndonesianDate(text) {
  const months = {
    januari: '01', februari: '02', maret: '03', april: '04', mei: '05', juni: '06',
    juli: '07', agustus: '08', september: '09', oktober: '10', november: '11', desember: '12'
  };
  const match = String(text || '').toLocaleLowerCase('id-ID').match(/(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+(\d{4})/);
  return match ? `${match[3]}-${months[match[2]]}-${match[1].padStart(2, '0')}` : '';
}

function normalizeDuplicatePart(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('id-ID');
}

function violationDuplicateKey(record) {
  return [
    record.complexCode,
    normalizeDuplicatePart(record.name),
    normalizeDuplicatePart(record.type),
    record.date || '',
    normalizeDuplicatePart(record.note)
  ].join('|');
}

function parseComplexWorksheet(workbook, sheetName) {
  const match = sheetName.match(/\bKOMPLEK\s*([A-F])\b/i);
  if (!match) return [];
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: true, defval: '' });
  const headerIndex = rows.findIndex((row) => {
    const headers = row.map((cell) => String(cell || '').trim().toLocaleUpperCase('id-ID'));
    return headers.some((cell) => cell === 'NAMA') && headers.some((cell) => cell.startsWith('PELANGGARAN'));
  });
  if (headerIndex < 0) return [];
  const headers = rows[headerIndex].map((cell) => String(cell || '').trim().toLocaleUpperCase('id-ID'));
  const nameColumn = headers.findIndex((cell) => cell === 'NAMA');
  const typeColumn = headers.findIndex((cell) => cell.startsWith('PELANGGARAN'));
  const dateColumn = headers.findIndex((cell) => cell.includes('TGL') || cell.includes('TANGGAL') || cell.includes('HARI'));
  const noteColumn = headers.findIndex((cell) => cell.includes('KETERANGAN'));
  const complexCode = match[1].toUpperCase();
  const parsed = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const name = String(row[nameColumn] || '').trim();
    const type = String(row[typeColumn] || '').trim();
    if (!name || !type) continue;
    parsed.push({
      name,
      complexCode,
      complex: `Komplek ${complexCode}`,
      type,
      date: dateColumn >= 0 ? importDateToISO(row[dateColumn]) : '',
      note: noteColumn >= 0 ? String(row[noteColumn] || '').trim() : '',
      photo: ''
    });
  }
  return parsed;
}

function parseMencuriWorksheet(workbook, sheetName) {
  if (!/mencuri/i.test(sheetName)) return [];
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: true, defval: '' });
  const parsed = [];
  let eventDate = '';
  let periodLabel = 'Awal November (perkiraan)';
  let columnLabels = [];
  let readingNames = false;
  for (const row of rows) {
    const textCells = row.map((cell) => String(cell || '').trim());
    const rowText = textCells.join(' ');
    const headingDate = parseIndonesianDate(rowText);
    if (headingDate) {
      eventDate = headingDate;
      periodLabel = rowText.trim();
      readingNames = false;
      columnLabels = [];
      continue;
    }
    if (/PELANGGARAN\s+MENCURI/i.test(rowText)) {
      eventDate = '';
      periodLabel = 'Awal November (perkiraan)';
      readingNames = false;
      columnLabels = [];
      continue;
    }
    const headerIndex = textCells.findIndex((cell) => /^(DI TKP|MENYUSUL|NAMA)$/i.test(cell));
    if (headerIndex >= 0) {
      columnLabels = textCells.slice(headerIndex).map((cell) => cell || 'Menyusul');
      readingNames = true;
      continue;
    }
    if (!readingNames || !Number.isFinite(Number(row[0]))) continue;
    for (let column = 1; column < row.length; column += 1) {
      const name = String(row[column] || '').trim();
      if (!name || /^\d+$/.test(name)) continue;
      const category = columnLabels[column - 1] || 'Menyusul';
      parsed.push({
        name,
        complexCode: 'E',
        complex: 'Komplek E',
        type: 'Mencuri',
        date: eventDate,
        note: `Sheet ${sheetName} · ${periodLabel} · ${category}`,
        photo: ''
      });
    }
  }
  return parsed;
}

function isPristineDemoData() {
  return records.violations.length === sampleData.violations.length
    && records.permits.length === sampleData.permits.length
    && records.violations.every((record, index) => {
      const sample = sampleData.violations[index];
      return record.id === sample.id && record.name === sample.name && record.complex === sample.complex
        && record.type === sample.type && record.note === sample.note && record.photo === sample.photo;
    })
    && records.permits.every((record, index) => {
      const sample = sampleData.permits[index];
      return record.id === sample.id && record.name === sample.name && record.complex === sample.complex
        && record.description === sample.description && record.estimate === sample.estimate
        && record.status === sample.status;
    });
}

async function importWorkbook(file) {
  if (!window.XLSX) {
    showToast('Fitur impor XLSX belum termuat. Periksa koneksi internet lalu muat ulang halaman.', true);
    return;
  }
  if (!file || file.size > 20 * 1024 * 1024) {
    showToast('Pilih file XLSX hingga 20 MB.', true);
    return;
  }
  let workbook;
  try {
    workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  } catch (error) {
    console.error('Gagal membaca workbook XLSX.', error);
    showToast('File XLSX tidak dapat dibaca. Pastikan workbook tidak rusak.', true);
    return;
  }
  const imported = [];
  try {
    workbook.SheetNames.forEach((sheetName) => {
      imported.push(...parseComplexWorksheet(workbook, sheetName));
      imported.push(...parseMencuriWorksheet(workbook, sheetName));
    });
  } catch (error) {
    console.error('Gagal memetakan baris laporan dari workbook.', error);
    showToast('Struktur workbook tidak dapat dipetakan. Data belum diubah.', true);
    return;
  }
  if (!imported.length) {
    showToast('Tidak ditemukan baris laporan yang sesuai pada workbook ini.', true);
    return;
  }

  const unique = [];
  const incomingKeys = new Set();
  let duplicateCount = 0;
  imported.forEach((record) => {
    const key = violationDuplicateKey(record);
    if (incomingKeys.has(key)) duplicateCount += 1;
    else {
      incomingKeys.add(key);
      unique.push(record);
    }
  });
  const replacingDemo = isPristineDemoData();
  const existing = replacingDemo ? [] : records.violations;
  const existingKeys = new Set(existing.map(violationDuplicateKey));
  const additions = unique.filter((record) => {
    const key = violationDuplicateKey(record);
    if (existingKeys.has(key)) {
      duplicateCount += 1;
      return false;
    }
    existingKeys.add(key);
    return true;
  });
  const missingDates = additions.filter((record) => !record.date).length;
  const summary = [
    `Workbook: ${file.name}`,
    `Baris laporan terbaca: ${imported.length}`,
    `Akan ditambahkan: ${additions.length}`,
    `Duplikat persis dilewati: ${duplicateCount}`,
    `Tanggal kosong/perkiraan: ${missingDates}`,
    replacingDemo ? 'Data contoh dashboard akan diganti.' : 'Data lama akan dipertahankan (impor digabung).',
    '',
    'Lanjutkan impor ke penyimpanan lokal browser ini?'
  ].join('\n');
  if (!window.confirm(summary)) return;

  const snapshot = structuredClone(records);
  if (replacingDemo) {
    records.violations = [];
    records.permits = [];
    records.residents = [];
  }
  records.complexes = [...records.complexes];
  additions.forEach((item, index) => {
    let resident = records.residents.find((person) => person.complexCode === item.complexCode
      && normalizeDuplicatePart(person.name) === normalizeDuplicatePart(item.name));
    if (!resident) {
      resident = { id: `resident-xlsx-${Date.now()}-${index}`, name: item.name, phone: '', complexCode: item.complexCode, active: true, photo: '' };
      records.residents.push(resident);
    } else {
      resident.active = true;
    }
    records.violations.push({
      ...item,
      id: `xlsx-${Date.now()}-${index}`,
      residentId: resident.id
    });
  });
  if (!persistRecords()) {
    records = snapshot;
    return;
  }
  updateDashboard();
  if (activeView === 'records') renderTable();
  showToast(`${additions.length} laporan diimpor. Data tetap tersimpan lokal di browser ini.`);
}

function printCurrentView() {
  window.print();
}

function renderAdminView() {
  const profile = records.adminProfile;
  $('#admin-profile-name').textContent = profile.name || 'Admin komplek';
  const contact = [profile.role, profile.phone, profile.email].filter(Boolean).join(' · ');
  $('#admin-profile-contact').textContent = contact || 'Lengkapi profil dan informasi kontak Anda.';
  const photo = $('#admin-photo-display');
  photo.innerHTML = profile.photo ? `<img src="${profile.photo}" alt="Foto ${escapeHTML(profile.name)}">` : escapeHTML(initials(profile.name));

  $('#complex-admin-list').innerHTML = records.complexes.length ? records.complexes.map((complex) => {
    const activeCount = records.residents.filter((person) => person.complexCode === complex.code && person.active !== false).length;
    const violationCount = records.violations.filter((record) => (record.complexCode || legacyComplexCode(record.complex)) === complex.code).length;
    const permitCount = records.permits.filter((record) => (record.complexCode || legacyComplexCode(record.complex)) === complex.code).length;
    return `<article class="complex-admin-card">
      <button class="complex-open-button" data-complex-open="${escapeHTML(complex.code)}" aria-label="Lihat data ${escapeHTML(complex.name)}">
        <span class="complex-letter">${escapeHTML(complex.code)}</span>
        <span class="complex-admin-copy"><strong>${escapeHTML(complex.name)}</strong><small>${activeCount} warga aktif · ${violationCount} pelanggaran · ${permitCount} izin</small></span>
        <span class="complex-open-icon">${icon('arrow-right')}</span>
      </button>
      <button class="action-button delete" data-complex-remove="${escapeHTML(complex.code)}" aria-label="Hapus ${escapeHTML(complex.name)}" title="Hapus komplek">${icon('trash')}</button>
    </article>`;
  }).join('') : '<p class="recent-empty">Belum ada komplek. Tambahkan komplek pertama.</p>';

  const complexCode = $('#resident-complex-filter').value || 'all';
  const residents = records.residents.filter((person) => complexCode === 'all' || person.complexCode === complexCode)
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  $('#resident-admin-list').innerHTML = residents.length ? residents.map((person) => `
    <article class="resident-admin-row ${person.active === false ? 'resident-inactive' : ''}">
      <span class="resident-avatar">${person.photo ? `<img src="${person.photo}" alt="">` : escapeHTML(initials(person.name))}</span>
      <span class="resident-admin-copy"><strong>${escapeHTML(person.name)}</strong><small>${escapeHTML(getComplex(person.complexCode)?.name || `Komplek ${person.complexCode}`)}${person.phone ? ` · ${escapeHTML(person.phone)}` : ''}</small></span>
      <span class="resident-state ${person.active === false ? 'inactive-state' : ''}">${person.active === false ? 'Nonaktif' : 'Aktif'}</span>
      <button class="action-button" data-resident-edit="${escapeHTML(person.id)}" aria-label="Edit warga ${escapeHTML(person.name)}">${icon('edit')}</button>
      <button class="action-button" data-resident-toggle="${escapeHTML(person.id)}" aria-label="${person.active === false ? 'Aktifkan' : 'Nonaktifkan'} ${escapeHTML(person.name)}">${icon(person.active === false ? 'user-check' : 'user-minus')}</button>
    </article>`).join('') : '<p class="recent-empty">Belum ada warga terdaftar pada filter ini.</p>';
}

function openAdminModal(mode, record = null) {
  adminModalMode = mode;
  adminEditingId = record?.id || null;
  adminDraftPhoto = mode === 'profile' ? records.adminProfile.photo || '' : record?.photo || '';
  let title = '';
  let description = '';
  let fields = [];
  if (mode === 'profile') {
    const profile = records.adminProfile;
    title = 'Edit profil admin';
    description = 'Informasi ini ditampilkan di dashboard perangkat Anda.';
    fields = [
      { name: 'name', label: 'Nama admin', required: true, value: profile.name || '', placeholder: 'Nama lengkap' },
      { name: 'role', label: 'Jabatan', value: profile.role || '', placeholder: 'Contoh: Admin keamanan' },
      { name: 'phone', label: 'Nomor HP', type: 'tel', value: profile.phone || '', placeholder: '08xxxxxxxxxx' },
      { name: 'email', label: 'Email', type: 'email', value: profile.email || '', placeholder: 'nama@email.com' },
      { name: 'photo', label: 'Foto profil', type: 'file', full: true, hint: 'Format gambar, maksimal 1 MB.' }
    ];
  } else if (mode === 'complex') {
    title = 'Tambah komplek';
    description = 'Gunakan kode unik agar warga dan laporan mudah dikelompokkan.';
    fields = [
      { name: 'code', label: 'Kode komplek', required: true, placeholder: 'Contoh: G' },
      { name: 'name', label: 'Nama komplek', required: true, placeholder: 'Contoh: Komplek G' }
    ];
  } else {
    title = record ? 'Edit data warga' : 'Tambah warga';
    description = 'Nama terdaftar sekali per komplek dan dipilih saat membuat laporan.';
    const complexOptions = records.complexes.map((complex) => ({ value: complex.code, label: complex.name }));
    fields = [
      { name: 'name', label: 'Nama lengkap', required: true, value: record?.name || '', placeholder: 'Nama sesuai daftar warga' },
      { name: 'complexCode', label: 'Komplek', required: true, value: record?.complexCode || records.complexes[0]?.code || '', options: complexOptions },
      { name: 'phone', label: 'Nomor HP (opsional)', type: 'tel', value: record?.phone || '', placeholder: '08xxxxxxxxxx' }
    ];
  }
  $('#admin-modal-title').textContent = title;
  $('#admin-modal-description').textContent = description;
  $('#admin-form-fields').innerHTML = fields.map(fieldMarkup).join('');
  fields.forEach((field) => {
    const control = $(`#admin-form-fields [name="${field.name}"]`);
    if (control) control.id = `admin-field-${field.name}`;
  });
  $('#admin-photo-preview-wrap').classList.toggle('hidden', !adminDraftPhoto);
  if (adminDraftPhoto) $('#admin-photo-preview').src = adminDraftPhoto;
  $('#admin-form-error').classList.add('hidden');
  $('#admin-modal-backdrop').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeAdminModal() {
  $('#admin-modal-backdrop').classList.add('hidden');
  document.body.style.overflow = '';
  $('#admin-form').reset();
  adminModalMode = '';
  adminEditingId = null;
  adminDraftPhoto = '';
}

function readAdminPhoto(file) {
  if (!file) return;
  const error = $('#admin-form-error');
  if (!file.type.startsWith('image/')) {
    error.textContent = 'File foto harus berupa gambar.';
    error.classList.remove('hidden');
    return;
  }
  if (file.size > 1024 * 1024) {
    error.textContent = 'Ukuran foto maksimal 1 MB.';
    error.classList.remove('hidden');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    adminDraftPhoto = String(reader.result);
    $('#admin-photo-preview').src = adminDraftPhoto;
    $('#admin-photo-preview-wrap').classList.remove('hidden');
    error.classList.add('hidden');
  };
  reader.onerror = () => {
    error.textContent = 'Foto tidak dapat dibaca. Silakan pilih file lain.';
    error.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
}

function saveAdminForm(event) {
  event.preventDefault();
  const savedMode = adminModalMode;
  const formData = new FormData(event.currentTarget);
  const get = (name) => String(formData.get(name) || '').trim();
  const snapshot = structuredClone(records);
  if (adminModalMode === 'profile') {
    if (!get('name')) {
      $('#admin-form-error').textContent = 'Nama admin wajib diisi.';
      $('#admin-form-error').classList.remove('hidden');
      return;
    }
    records.adminProfile = { name: get('name'), role: get('role'), phone: get('phone'), email: get('email'), photo: adminDraftPhoto };
  } else if (adminModalMode === 'complex') {
    const code = get('code').toUpperCase();
    const name = get('name');
    if (!/^[A-Z0-9]{1,6}$/.test(code) || !name) {
      $('#admin-form-error').textContent = 'Isi kode (1–6 huruf/angka) dan nama komplek dengan benar.';
      $('#admin-form-error').classList.remove('hidden');
      return;
    }
    if (records.complexes.some((complex) => complex.code.toLocaleLowerCase('id-ID') === code.toLocaleLowerCase('id-ID'))) {
      $('#admin-form-error').textContent = 'Kode komplek tersebut sudah digunakan.';
      $('#admin-form-error').classList.remove('hidden');
      return;
    }
    records.complexes.push({ code, name });
    records.complexes.sort((a, b) => a.code.localeCompare(b.code, 'id', { numeric: true }));
  } else {
    const name = get('name');
    const complexCode = get('complexCode');
    const duplicate = records.residents.find((person) => person.id !== adminEditingId
      && person.complexCode === complexCode && person.name.trim().toLocaleLowerCase('id-ID') === name.toLocaleLowerCase('id-ID'));
    if (!name || !getComplex(complexCode)) {
      $('#admin-form-error').textContent = 'Nama dan komplek harus diisi.';
      $('#admin-form-error').classList.remove('hidden');
      return;
    }
    if (duplicate) {
      $('#admin-form-error').textContent = 'Nama warga sudah ada pada komplek tersebut. Aktifkan kembali dari daftar warga, atau edit datanya.';
      $('#admin-form-error').classList.remove('hidden');
      return;
    }
      const person = records.residents.find((item) => item.id === adminEditingId);
      if (person) Object.assign(person, { name, complexCode, phone: get('phone'), photo: adminDraftPhoto, active: true });
      else records.residents.push({ id: `resident-${Date.now()}`, name, complexCode, phone: get('phone'), photo: adminDraftPhoto, active: true });
  }
  if (!persistRecords()) {
    records = snapshot;
    return;
  }
  closeAdminModal();
  updateDashboard();
  showToast(savedMode === 'complex' ? 'Komplek berhasil ditambahkan.' : savedMode === 'profile' ? 'Profil berhasil diperbarui.' : 'Data warga berhasil disimpan.');
}

function removeComplex(code) {
  const inUse = records.residents.some((person) => person.complexCode === code)
    || records.violations.some((record) => (record.complexCode || legacyComplexCode(record.complex)) === code)
    || records.permits.some((record) => (record.complexCode || legacyComplexCode(record.complex)) === code);
  if (inUse) {
    showToast('Komplek tidak dapat dihapus karena masih terhubung dengan warga atau riwayat. Pindahkan warga terlebih dahulu.', true);
    return;
  }
  const complex = getComplex(code);
  if (!complex || !window.confirm(`Hapus ${complex.name}?`)) return;
  const snapshot = [...records.complexes];
  records.complexes = records.complexes.filter((item) => item.code !== code);
  if (!persistRecords()) {
    records.complexes = snapshot;
    return;
  }
  updateDashboard();
  showToast('Komplek berhasil dihapus.');
}

function toggleResident(id) {
  const person = records.residents.find((item) => item.id === id);
  if (!person) return;
  const nextActive = person.active === false;
  if (nextActive && records.residents.some((item) => item.id !== id
    && item.complexCode === person.complexCode && item.name.toLocaleLowerCase('id-ID') === person.name.toLocaleLowerCase('id-ID'))) {
    showToast('Tidak dapat mengaktifkan: nama yang sama sudah aktif di komplek ini.', true);
    return;
  }
  const previous = person.active;
  person.active = nextActive;
  if (!persistRecords()) {
    person.active = previous;
    return;
  }
  updateDashboard();
  showToast(nextActive ? 'Warga diaktifkan kembali.' : 'Warga dinonaktifkan. Riwayat lama tetap tersimpan.');
}

function bindEvents() {
  $$('.nav-link').forEach((button) => button.addEventListener('click', () => {
    switchView(button.dataset.view, button.dataset.category || activeCategory);
  }));
  $$('[data-category]').filter((button) => button.classList.contains('tab-button')).forEach((button) => button.addEventListener('click', () => setCategory(button.dataset.category)));
  $$('[data-go]').forEach((button) => button.addEventListener('click', () => {
    const destination = button.dataset.go;
    if (destination === 'violations' || destination === 'permits') setCategory(destination);
    else switchView(destination);
  }));
  $$('[data-add-category]').forEach((button) => button.addEventListener('click', () => openForm(button.dataset.addCategory)));
  $('#add-button').addEventListener('click', () => openForm(activeCategory));
  $('#table-add-button').addEventListener('click', () => openForm(activeCategory));
  $('#empty-add-button').addEventListener('click', () => openForm(activeCategory));
  $('#search-input').addEventListener('input', renderTable);
  $('#records-complex-filter').addEventListener('change', renderTable);
  $('#complex-chart-filter').addEventListener('change', renderViolationChart);
  $('#monthly-filter').addEventListener('change', renderMonthlySummary);
  $('#monthly-period').addEventListener('change', renderMonthlySummary);
  $('#monthly-complex-filter').addEventListener('change', renderMonthlySummary);
  $('#resident-complex-filter').addEventListener('change', renderAdminView);
  $('#export-button').addEventListener('click', exportCSV);
  $('#import-button').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (file) await importWorkbook(file);
    event.target.value = '';
  });
  $('#pdf-button').addEventListener('click', printCurrentView);
  $('#record-form').addEventListener('submit', saveForm);
  $('#form-fields').addEventListener('change', (event) => {
    if (event.target.name === 'photo') handlePhotoChange(event.target.files[0]);
  });
  $('#remove-photo').addEventListener('click', () => {
    draftPhoto = '';
    $('#photo-preview-wrap').classList.add('hidden');
    const photoInput = $('[name="photo"]');
    if (photoInput) photoInput.value = '';
  });
  $('#table-body').addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const record = records[activeCategory].find((item) => item.id === button.dataset.id);
    if (!record) return;
    if (button.dataset.action === 'edit') openForm(activeCategory, record);
    if (button.dataset.action === 'delete') deleteRecord(record.id);
  });
  $('#modal-close').addEventListener('click', closeForm);
  $('#cancel-button').addEventListener('click', closeForm);
  $('#modal-backdrop').addEventListener('click', (event) => {
    if (event.target === $('#modal-backdrop')) closeForm();
  });
  $('#mobile-menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  $('#profile-shortcut').addEventListener('click', () => {
    switchView('admin');
    openAdminModal('profile');
  });
  $('#edit-profile-button').addEventListener('click', () => openAdminModal('profile'));
  $('#add-complex-button').addEventListener('click', () => openAdminModal('complex'));
  $('#add-resident-button').addEventListener('click', () => openAdminModal('resident'));
  $('#complex-admin-list').addEventListener('click', (event) => {
    const removeButton = event.target.closest('[data-complex-remove]');
    if (removeButton) {
      removeComplex(removeButton.dataset.complexRemove);
      return;
    }
    const openButton = event.target.closest('[data-complex-open]');
    if (openButton) openComplexRecords(openButton.dataset.complexOpen);
  });
  $('#resident-admin-list').addEventListener('click', (event) => {
    const edit = event.target.closest('[data-resident-edit]');
    const toggle = event.target.closest('[data-resident-toggle]');
    if (edit) openAdminModal('resident', records.residents.find((person) => person.id === edit.dataset.residentEdit));
    if (toggle) toggleResident(toggle.dataset.residentToggle);
  });
  $('#admin-form').addEventListener('submit', saveAdminForm);
  $('#admin-form-fields').addEventListener('change', (event) => {
    if (event.target.name === 'photo') readAdminPhoto(event.target.files[0]);
  });
  $('#admin-remove-photo').addEventListener('click', () => {
    adminDraftPhoto = '';
    $('#admin-photo-preview-wrap').classList.add('hidden');
    const photoInput = $('#admin-form-fields [name="photo"]');
    if (photoInput) photoInput.value = '';
  });
  $('#admin-modal-close').addEventListener('click', closeAdminModal);
  $('#admin-cancel-button').addEventListener('click', closeAdminModal);
  $('#admin-modal-backdrop').addEventListener('click', (event) => {
    if (event.target === $('#admin-modal-backdrop')) closeAdminModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#modal-backdrop').classList.contains('hidden')) closeForm();
    if (event.key === 'Escape' && !$('#admin-modal-backdrop').classList.contains('hidden')) closeAdminModal();
  });
}

updateDateLabels();
$('#monthly-filter').value = todayISO.slice(0, 7);
ensureSampleResidents();
updateDashboard();
persistRecords();
bindEvents();
renderTable();
