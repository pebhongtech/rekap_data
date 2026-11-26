const STORAGE_KEY = 'ruang-tertib-records-v1';
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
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

function loadRecords() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sampleData));
    return structuredClone(sampleData);
  }
  try {
    const parsed = JSON.parse(saved);
    if (!parsed || !Array.isArray(parsed.violations) || !Array.isArray(parsed.permits)) throw new Error('Format data tidak sesuai.');
    return parsed;
  } catch (error) {
    console.error('Gagal membaca data Ruang Tertib dari penyimpanan lokal.', error);
    return structuredClone(sampleData);
  }
}

let records = loadRecords();
let activeView = 'dashboard';
let activeCategory = 'violations';
let editingId = null;
let draftPhoto = '';
let toastTimer;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const formatDate = (value) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}T00:00:00`));
};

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

function updateDashboard() {
  const all = [...records.violations, ...records.permits];
  const total = all.length;
  const complexes = new Set(all.map((record) => record.complex.trim().toLowerCase()).filter(Boolean)).size;
  $('#metric-total').textContent = total;
  $('#metric-violations').textContent = records.violations.length;
  $('#metric-permits').textContent = records.permits.length;
  $('#metric-complexes').textContent = complexes;
  $('#metric-violation-share').textContent = `${total ? Math.round(records.violations.length / total * 100) : 0}% dari catatan`;
  $('#metric-permit-share').textContent = `${total ? Math.round(records.permits.length / total * 100) : 0}% dari catatan`;
  $('#sidebar-violations').textContent = records.violations.length;
  $('#sidebar-permits').textContent = records.permits.length;
  $('#tab-violation-count').textContent = records.violations.length;
  $('#tab-permit-count').textContent = records.permits.length;
  renderViolationChart();
  renderRecent();
}

function renderViolationChart() {
  const counts = records.violations.reduce((result, record) => {
    const label = record.type || 'Lainnya';
    result[label] = (result[label] || 0) + 1;
    return result;
  }, {});
  const data = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const chart = $('#violation-chart');
  if (!data.length) {
    chart.innerHTML = '<p class="recent-empty">Belum ada laporan untuk diringkas.</p>';
    return;
  }
  const max = Math.max(...data.map(([, count]) => count));
  chart.innerHTML = data.map(([label, count]) => `
    <div class="bar-row">
      <span class="bar-label" title="${escapeHTML(label)}">${escapeHTML(label)}</span>
      <span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.max(4, count / max * 100)}%"></span></span>
      <span class="bar-value">${count}</span>
    </div>`).join('');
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
      <span class="recent-type ${record.category === 'permits' ? 'permit-type' : ''}">${record.category === 'permits' ? '✓' : '!'}</span>
      <span class="recent-main"><strong>${escapeHTML(record.name)} · ${escapeHTML(record.label)}</strong><small>${escapeHTML(record.complex)} · ${record.category === 'permits' ? 'Perizinan' : 'Pelanggaran'}</small></span>
      <time class="recent-date">${formatDate(record.sortDate)}</time>
    </div>`).join('');
}

function renderTable() {
  const isViolation = activeCategory === 'violations';
  const list = records[activeCategory];
  const keyword = $('#search-input').value.trim().toLocaleLowerCase('id-ID');
  const filtered = list.filter((record) => Object.values(record).some((value) => typeof value === 'string' && value.toLocaleLowerCase('id-ID').includes(keyword)));
  const head = isViolation
    ? ['No', 'Nama', 'Komplek', 'Pelanggaran', 'Tanggal kejadian', 'Keterangan', 'Foto', 'Aksi']
    : ['No', 'Nama', 'Komplek', 'Keterangan izin', 'Estimasi', 'Status', 'Aksi'];
  $('#table-head').innerHTML = `<tr>${head.map((title) => `<th>${title}</th>`).join('')}</tr>`;
  $('#table-caption').textContent = isViolation ? 'Daftar laporan pelanggaran warga' : 'Daftar permohonan perizinan warga';
  $('#table-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'data' : 'data'}`;
  $('#showing-count').textContent = filtered.length;
  $('#records-title').textContent = isViolation ? 'Rekap pelanggaran' : 'Rekap perizinan';
  $('#tab-violations').classList.toggle('active', isViolation);
  $('#tab-permits').classList.toggle('active', !isViolation);
  $('#tab-violations').setAttribute('aria-selected', String(isViolation));
  $('#tab-permits').setAttribute('aria-selected', String(!isViolation));
  $('#breadcrumb-current').textContent = activeView === 'dashboard' ? 'Dashboard' : isViolation ? 'Pelanggaran' : 'Perizinan';
  $('#table-add-button').innerHTML = '<span class="plus">+</span> Tambah';

  const body = $('#table-body');
  body.innerHTML = '';
  filtered.forEach((record, index) => {
    const row = document.createElement('tr');
    const fields = isViolation
      ? [
          `<td class="number-cell">${index + 1}</td>`,
          `<td class="name-cell"><strong>${escapeHTML(record.name)}</strong><small>Warga komplek</small></td>`,
          `<td>${escapeHTML(record.complex)}</td>`,
          `<td><span class="incident-tag">${escapeHTML(record.type)}</span></td>`,
          `<td>${formatDate(record.date)}</td>`,
          `<td title="${escapeHTML(record.note)}">${escapeHTML(record.note || '—')}</td>`,
          `<td>${record.photo ? `<img class="photo-thumb" src="${record.photo}" alt="Foto kejadian ${escapeHTML(record.name)}" title="Lihat foto">` : '<span class="photo-empty">Tidak ada</span>'}</td>`
        ]
      : [
          `<td class="number-cell">${index + 1}</td>`,
          `<td class="name-cell"><strong>${escapeHTML(record.name)}</strong><small>Warga komplek</small></td>`,
          `<td>${escapeHTML(record.complex)}</td>`,
          `<td>${escapeHTML(record.description)}</td>`,
          `<td>${escapeHTML(record.estimate)}</td>`,
          `<td><span class="status-tag">${escapeHTML(record.status || 'Menunggu')}</span></td>`
        ];
    fields.push(`<td><div class="row-actions"><button class="action-button edit" data-action="edit" data-id="${escapeHTML(record.id)}" aria-label="Edit catatan">✎</button><button class="action-button delete" data-action="delete" data-id="${escapeHTML(record.id)}" aria-label="Hapus catatan">×</button></div></td>`);
    row.innerHTML = fields.join('');
    body.appendChild(row);
  });
  const empty = filtered.length === 0;
  $('#empty-state').classList.toggle('hidden', !empty);
  $('.table-wrap').classList.toggle('hidden', empty);
  $('#table-head').parentElement.classList.toggle('hidden', empty);
}

function switchView(view, category = activeCategory) {
  activeView = view;
  if (category) activeCategory = category;
  $('#dashboard-view').classList.toggle('hidden', view !== 'dashboard');
  $('#records-view').classList.toggle('hidden', view !== 'records');
  $$('.nav-link').forEach((button) => {
    const selected = button.dataset.view === view && (!button.dataset.category || button.dataset.category === activeCategory);
    button.classList.toggle('active', selected);
  });
  $('#breadcrumb-current').textContent = view === 'dashboard' ? 'Dashboard' : activeCategory === 'violations' ? 'Pelanggaran' : 'Perizinan';
  if (view === 'records') renderTable();
  $('#sidebar').classList.remove('open');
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
    control = `<select name="${name}" ${required ? 'required' : ''}>${options.map((option) => `<option value="${escapeHTML(option)}" ${option === value ? 'selected' : ''}>${escapeHTML(option)}</option>`).join('')}</select>`;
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

  const fields = category === 'violations'
    ? [
        { name: 'name', label: 'Nama warga', required: true, value: record?.name || '', placeholder: 'Contoh: Andi Pratama' },
        { name: 'complex', label: 'Komplek / alamat', required: true, value: record?.complex || '', placeholder: 'Contoh: Melati A-12' },
        { name: 'type', label: 'Jenis pelanggaran', required: true, value: record?.type || '', placeholder: 'Contoh: Parkir sembarangan' },
        { name: 'date', label: 'Tanggal kejadian', type: 'date', required: true, value: record?.date || todayISO },
        { name: 'note', label: 'Keterangan', type: 'textarea', full: true, value: record?.note || '', placeholder: 'Jelaskan kejadian secara singkat...' },
        { name: 'photo', label: 'Upload foto', type: 'file', full: true, hint: 'Format gambar, maksimal 2 MB.' }
      ]
    : [
        { name: 'name', label: 'Nama warga', required: true, value: record?.name || '', placeholder: 'Contoh: Andi Pratama' },
        { name: 'complex', label: 'Komplek / alamat', required: true, value: record?.complex || '', placeholder: 'Contoh: Melati A-12' },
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
  const record = activeCategory === 'violations'
    ? { name: get('name'), complex: get('complex'), type: get('type'), date: get('date'), note: get('note'), photo: draftPhoto }
    : { name: get('name'), complex: get('complex'), description: get('description'), estimate: get('estimate'), status: get('status') };
  const requiredFields = activeCategory === 'violations'
    ? [record.name, record.complex, record.type, record.date]
    : [record.name, record.complex, record.description, record.estimate];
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
    ? [index + 1, record.name, record.complex, record.type, record.date, record.note, record.photo ? 'Ya' : 'Tidak']
    : [index + 1, record.name, record.complex, record.description, record.estimate, record.status || 'Menunggu']);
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
  $('#export-button').addEventListener('click', exportCSV);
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
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#modal-backdrop').classList.contains('hidden')) closeForm();
  });
}

updateDateLabels();
updateDashboard();
bindEvents();
renderTable();
