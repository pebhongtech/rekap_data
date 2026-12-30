function renderWorkspaceForm() {
  const complexOptions = records.complexes.map((complex) => ({ value: complex.code, label: complex.name }));
  const selectedResident = records.residents.find((person) => person.id === selectedMentorResidentId && person.active !== false);
  const fields = activeRole === 'mentor'
    ? [
        { name: 'name', label: 'Nama santri', required: true, readOnly: true, value: selectedResident?.name || '', placeholder: 'Pilih santri dari direktori di atas' },
        { name: 'complexName', label: 'Komplek', required: true, readOnly: true, value: getComplex(selectedResident?.complexCode)?.name || '', placeholder: 'Terisi setelah memilih santri' },
        { name: 'description', label: 'Keterangan izin', type: 'textarea', full: true, required: true, placeholder: 'Jelaskan keperluan izin' },
        { name: 'estimate', label: 'Estimasi', required: true, placeholder: 'Contoh: 2 hari' }
      ]
    : [
        { name: 'name', label: 'Nama santri', required: true, placeholder: 'Nama lengkap santri' },
        { name: 'className', label: 'Kelas', required: true, placeholder: 'Contoh: 2A' },
        { name: 'complexCode', label: 'Komplek', required: true, options: complexOptions },
        { name: 'type', label: 'Pelanggaran', required: true, placeholder: 'Jenis pelanggaran' },
        { name: 'note', label: 'Keterangan', type: 'textarea', full: true, required: true, placeholder: 'Keterangan pelanggaran' }
      ];
  $('#workspace-fields').innerHTML = fields.map(fieldMarkup).join('');
  fields.forEach((field) => {
    const control = $(`#workspace-fields [name="${field.name}"]`);
    if (control) {
      control.id = `workspace-field-${field.name}`;
      control.closest('.form-field').querySelector('label').htmlFor = control.id;
    }
  });
  $('#workspace-save-button').disabled = activeRole === 'mentor' && !selectedResident;
}

function getAvailableMentorResidents() {
  return records.residents
    .filter((person) => person.active !== false
      && String(person.name || '').trim()
      && normalizeDuplicatePart(person.name) !== 'masukkan nama'
      && getComplex(person.complexCode))
    .sort((a, b) => {
      const complexOrder = records.complexes.findIndex((complex) => complex.code === a.complexCode)
        - records.complexes.findIndex((complex) => complex.code === b.complexCode);
      return complexOrder || a.name.localeCompare(b.name, 'id');
    });
}

function renderMentorResidents() {
  if (activeRole !== 'mentor') return;
  const allResidents = getAvailableMentorResidents();
  const search = normalizeDuplicatePart($('#mentor-resident-search').value);
  const selectedComplex = $('#mentor-complex-filter').value || 'all';
  const residents = allResidents.filter((person) => (selectedComplex === 'all' || person.complexCode === selectedComplex)
    && normalizeDuplicatePart(person.name).includes(search));
  $('#mentor-resident-count').textContent = search || selectedComplex !== 'all'
    ? `${residents.length} dari ${allResidents.length} santri`
    : `${allResidents.length} santri`;

  const groups = records.complexes.map((complex) => ({
    complex,
    residents: residents.filter((person) => person.complexCode === complex.code)
  })).filter((group) => group.residents.length);
  $('#mentor-resident-list').innerHTML = groups.map(({ complex, residents: groupResidents }) => `
    <section class="mentor-complex-group" aria-label="${escapeHTML(complex.name)}">
      <div class="mentor-complex-heading"><strong>${escapeHTML(complex.name)}</strong><span>${groupResidents.length} santri</span></div>
      <div class="mentor-complex-residents">${groupResidents.map((person) => {
        const selected = person.id === selectedMentorResidentId;
        return `<button type="button" class="mentor-resident-card ${selected ? 'selected' : ''}" data-mentor-resident="${escapeHTML(person.id)}" aria-pressed="${selected}" aria-label="Pilih ${escapeHTML(person.name)} dari ${escapeHTML(complex.name)}">
          <span class="mentor-resident-avatar">${escapeHTML(initials(person.name))}</span>
          <span class="mentor-resident-copy"><strong>${escapeHTML(person.name)}</strong><small>${escapeHTML(complex.name)}</small></span>
          <span class="mentor-resident-select">${selected ? icon('user-check') : icon('arrow-right')}</span>
        </button>`;
      }).join('')}</div>
    </section>`).join('');
  const empty = residents.length === 0;
  $('#mentor-resident-empty').classList.toggle('hidden', !empty);
  $('#mentor-resident-list').classList.toggle('hidden', empty);
  if (empty && !allResidents.length) {
    $('#mentor-resident-empty').querySelector('strong').textContent = 'Daftar santri belum tersedia';
    $('#mentor-resident-empty').querySelector('p').textContent = 'Minta Admin menambahkan nama santri di menu Kelola komplek. Mentor hanya dapat melihat dan memilih daftar ini.';
  } else {
    $('#mentor-resident-empty').querySelector('strong').textContent = 'Santri tidak ditemukan';
    $('#mentor-resident-empty').querySelector('p').textContent = 'Ubah kata pencarian atau filter komplek, atau minta Admin memperbarui daftar santri.';
  }
}

function selectMentorResident(id) {
  if (activeRole !== 'mentor') return;
  const resident = getAvailableMentorResidents().find((person) => person.id === id);
  if (!resident) {
    showToast('Santri tidak tersedia. Minta Admin memeriksa daftar komplek.', true);
    return;
  }
  selectedMentorResidentId = resident.id;
  $('#workspace-field-name').value = resident.name;
  $('#workspace-field-complexName').value = getComplex(resident.complexCode)?.name || '';
  $('#workspace-save-button').disabled = false;
  $('#workspace-form-error').classList.add('hidden');
  renderMentorResidents();
  renderMentorPermitHistory(resident.id);
  $('#workspace-field-description').focus({ preventScroll: true });
}

function renderMentorPermitHistory(residentId) {
  const resident = records.residents.find((person) => person.id === residentId);
  const panel = $('#mentor-permit-history');
  panel.classList.toggle('hidden', !resident || activeRole !== 'mentor');
  if (!resident || activeRole !== 'mentor') return;
  const history = records.permits.filter((record) => record.residentId === resident.id
    || (record.complexCode === resident.complexCode
      && normalizeDuplicatePart(record.name) === normalizeDuplicatePart(resident.name)))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 5);
  $('#mentor-history-title').textContent = `${resident.name} · ${getComplex(resident.complexCode)?.name || 'Komplek belum tersedia'}`;
  $('#mentor-permit-history-list').innerHTML = history.length
    ? history.map((record) => {
        const status = record.status || 'Menunggu';
        const statusClass = status === 'Ditolak' ? 'rejected-status' : status === 'Menunggu' ? 'waiting-status' : '';
        return `<article class="mentor-permit-history-row">
          <div><strong>${escapeHTML(record.description)}</strong><small>Estimasi ${escapeHTML(record.estimate)} · ${formatDate(record.createdAt)}</small></div>
          <span class="status-tag ${statusClass}">${escapeHTML(status)}</span>
        </article>`;
      }).join('')
    : '<p class="mentor-history-empty">Belum ada riwayat izin untuk santri ini.</p>';
}

function switchWorkspacePanel(panelName, saveHistory = true) {
  if (!['mentor', 'maarif'].includes(activeRole) || !['request', 'records'].includes(panelName)) return;
  if (panelName === activeWorkspacePanel) return;
  if (saveHistory) recordNavigationState();
  activeWorkspacePanel = panelName;
  const showRecords = panelName === 'records';
  $('#mentor-request-panel').classList.toggle('hidden', showRecords);
  $('#mentor-permits-panel').classList.toggle('hidden', !showRecords);
  $('#mentor-request-tab').classList.toggle('active', !showRecords);
  $('#mentor-request-tab').setAttribute('aria-selected', String(!showRecords));
  $('#mentor-permits-tab').classList.toggle('active', showRecords);
  $('#mentor-permits-tab').setAttribute('aria-selected', String(showRecords));
  if (showRecords) renderWorkspaceRecords();
  updateBackButton();
}

function renderWorkspaceRecords() {
  if (!['mentor', 'maarif'].includes(activeRole)) return;
  const isMentor = activeRole === 'mentor';
  const list = isMentor ? records.permits : records.madrasahViolations;
  const keyword = normalizeDuplicatePart($('#mentor-permits-search').value);
  const selectedComplex = $('#mentor-permits-complex-filter').value || 'all';
  const selectedStatus = isMentor ? $('#mentor-permits-status-filter').value || 'all' : 'all';
  const filtered = list
    .filter((record) => {
      const code = record.complexCode || legacyComplexCode(record.complex);
      const status = record.status || 'Menunggu';
      const searchableValues = isMentor
        ? [record.name, complexLabel(record), record.description, record.estimate, status]
        : [record.name, record.className, complexLabel(record), record.type, record.note];
      const searchable = searchableValues
        .some((value) => normalizeDuplicatePart(value).includes(keyword));
      return searchable
        && (selectedComplex === 'all' || code === selectedComplex)
        && (!isMentor || selectedStatus === 'all' || status === selectedStatus);
    })
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  $('#mentor-permit-count').textContent = list.length;
  $('#mentor-permits-result-count').textContent = `${filtered.length} data`;
  $('#workspace-records-table').setAttribute('aria-label', isMentor ? 'Rekap seluruh data perizinan' : 'Rekap pelanggaran Madrasah');
  $('#mentor-permits-head').innerHTML = `<tr>${(isMentor
    ? ['No', 'Nama santri', 'Komplek', 'Keterangan izin', 'Estimasi', 'Tanggal input', 'Status']
    : ['No', 'Nama santri', 'Kelas', 'Komplek', 'Pelanggaran', 'Keterangan', 'Tanggal input'])
    .map((heading) => `<th>${heading}</th>`).join('')}</tr>`;
  const body = $('#mentor-permits-body');
  body.innerHTML = filtered.map((record, index) => {
    const shared = [
      `<td class="number-cell">${index + 1}</td>`,
      `<td class="name-cell"><strong>${escapeHTML(record.name)}</strong></td>`
    ];
    const fields = isMentor
      ? [
          ...shared,
          `<td>${escapeHTML(complexLabel(record))}</td>`,
          `<td>${escapeHTML(record.description)}</td>`,
          `<td>${escapeHTML(record.estimate)}</td>`,
          `<td>${formatDate(record.createdAt || record.date)}</td>`,
          `<td><span class="status-tag ${record.status === 'Ditolak' ? 'rejected-status' : (record.status || 'Menunggu') === 'Menunggu' ? 'waiting-status' : ''}">${escapeHTML(record.status || 'Menunggu')}</span></td>`
        ]
      : [
          ...shared,
          `<td>${escapeHTML(record.className || '—')}</td>`,
          `<td>${escapeHTML(complexLabel(record))}</td>`,
          `<td>${escapeHTML(record.type || '—')}</td>`,
          `<td title="${escapeHTML(record.note)}">${escapeHTML(record.note || '—')}</td>`,
          `<td>${formatDate(record.createdAt || record.date)}</td>`
        ];
    return `<tr>${fields.join('')}</tr>`;
  }).join('');
  const empty = filtered.length === 0;
  $('#mentor-permits-empty').classList.toggle('hidden', !empty);
  $('.mentor-permits-table-wrap').classList.toggle('hidden', empty);
  $('#mentor-permits-empty-title').textContent = list.length
    ? `Tidak ada ${isMentor ? 'perizinan' : 'pelanggaran Madrasah'} sesuai filter`
    : `Belum ada data ${isMentor ? 'perizinan' : 'pelanggaran Madrasah'}`;
  $('#mentor-permits-empty-description').textContent = list.length
    ? `Coba ubah kata pencarian, komplek${isMentor ? ', atau status' : ''} yang dipilih.`
    : isMentor
      ? 'Data akan muncul di sini setelah ada permohonan. Mentor hanya mengajukan dan melihat status; keputusan izin dilakukan Admin.'
      : 'Data pelanggaran Madrasah yang diinput akan tampil di sini untuk ditinjau kembali.';
}

function getOrCreateResident(name, complexCode) {
  let resident = records.residents.find((person) => person.complexCode === complexCode
    && normalizeDuplicatePart(person.name) === normalizeDuplicatePart(name));
  if (!resident) {
    resident = { id: `resident-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name, phone: '', complexCode, active: true, photo: '' };
    records.residents.push(resident);
  } else {
    resident.name = name;
    resident.active = true;
  }
  return resident;
}

function saveWorkspaceForm(event) {
  event.preventDefault();
  if (!['mentor', 'maarif'].includes(activeRole)) return;
  const formData = new FormData(event.currentTarget);
  const get = (name) => String(formData.get(name) || '').trim();
  const selectedResident = activeRole === 'mentor'
    ? getAvailableMentorResidents().find((person) => person.id === selectedMentorResidentId)
    : null;
  const name = activeRole === 'mentor' ? selectedResident?.name || '' : get('name');
  const complexCode = activeRole === 'mentor' ? selectedResident?.complexCode || '' : get('complexCode');
  const complex = getComplex(complexCode);
  const record = activeRole === 'mentor'
    ? { residentId: selectedResident?.id || '', name, complexCode, complex: complex?.name || '', description: get('description'), estimate: get('estimate'), status: 'Menunggu', createdAt: todayISO }
    : { name, className: get('className'), complexCode, complex: complex?.name || '', type: get('type'), note: get('note'), createdAt: todayISO };
  const required = activeRole === 'mentor'
    ? [record.residentId, record.name, record.complexCode, record.description, record.estimate]
    : [record.name, record.className, record.complexCode, record.type, record.note];
  const error = $('#workspace-form-error');
  if (required.some((value) => !value) || !complex) {
    error.textContent = activeRole === 'mentor'
      ? 'Pilih santri dari direktori, lalu lengkapi keterangan izin dan estimasi.'
      : 'Mohon isi seluruh kolom wajib dan pilih komplek yang tersedia.';
    error.classList.remove('hidden');
    return;
  }
  const keyFor = (item) => activeRole === 'mentor'
    ? [item.name, item.complexCode, item.description, item.estimate].map(normalizeDuplicatePart).join('|')
    : [item.name, item.className, item.complexCode, item.type, item.note].map(normalizeDuplicatePart).join('|');
  const list = activeRole === 'mentor' ? records.permits : records.madrasahViolations;
  const key = keyFor(record);
  if (list.some((item) => keyFor(item) === key)) {
    error.textContent = 'Catatan yang sama sudah pernah dimasukkan.';
    error.classList.remove('hidden');
    return;
  }
  const snapshot = structuredClone(records);
  const resident = activeRole === 'mentor' ? selectedResident : getOrCreateResident(name, complexCode);
  list.unshift({ ...record, residentId: resident.id, id: `${activeRole === 'mentor' ? 'permit' : 'madrasah'}-${Date.now()}` });
  if (!persistRecords()) {
    records = snapshot;
    return;
  }
  event.currentTarget.reset();
  if (activeRole === 'mentor') {
    $('#workspace-field-name').value = selectedResident.name;
    $('#workspace-field-complexName').value = complex?.name || '';
  }
  error.classList.add('hidden');
  updateDashboard();
  if (activeRole === 'mentor') renderMentorPermitHistory(selectedMentorResidentId);
  if (['mentor', 'maarif'].includes(activeRole)) renderWorkspaceRecords();
  showToast(activeRole === 'mentor' ? 'Permohonan izin tercatat dengan status Menunggu.' : 'Pelanggaran Madrasah berhasil dicatat.');
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted && char === '"' && text[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && char === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error('Tanda kutip pada CSV tidak berpasangan.');
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function normalizeHeader(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('id-ID').replace(/[^a-z0-9]/g, '');
}

async function importWorkspaceFile() {
  if (!['mentor', 'maarif'].includes(activeRole) || !selectedWorkspaceFile) return;
  const file = selectedWorkspaceFile;
  if (file.size > 20 * 1024 * 1024) {
    showToast('Ukuran file maksimal 20 MB.', true);
    return;
  }
  let rows;
  try {
    if (/\.csv$/i.test(file.name)) {
      rows = parseCSV(await file.text());
    } else {
      if (!window.XLSX) throw new Error('Pustaka pembaca XLSX belum termuat. Periksa koneksi internet.');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: '' });
    }
    const headers = rows.shift()?.map(normalizeHeader) || [];
    const aliases = activeRole === 'mentor'
      ? { name: ['nama', 'namasantri'], complexCode: ['komplek', 'namakomplek'], description: ['keteranganizin', 'izin', 'keperluanizin'], estimate: ['estimasi', 'perkiraan'] }
      : { name: ['nama', 'namasantri'], className: ['kelas', 'kelassantri'], complexCode: ['komplek', 'namakomplek'], type: ['pelanggaran', 'jenispelanggaran'], note: ['keterangan', 'catatan'] };
    const indexes = Object.fromEntries(Object.entries(aliases).map(([field, names]) => [field, headers.findIndex((header) => names.includes(header))]));
    const missing = Object.entries(indexes).filter(([, index]) => index < 0).map(([field]) => field);
    if (missing.length) throw new Error(`Kolom wajib tidak ditemukan: ${missing.join(', ')}.`);
    const mappedRows = rows.map((row) => Object.fromEntries(Object.entries(indexes).map(([field, index]) => [field, String(row[index] || '').trim()])));
    const imported = mappedRows.filter((record) => Object.values(record).every(Boolean));
    const incompleteRows = mappedRows.length - imported.length;
    if (!imported.length) throw new Error('Tidak ditemukan baris lengkap untuk diimpor.');
    const list = activeRole === 'mentor' ? records.permits : records.madrasahViolations;
    const keyFor = (item) => (activeRole === 'mentor'
      ? [item.name, item.complexCode, item.description, item.estimate]
      : [item.name, item.className, item.complexCode, item.type, item.note]).map(normalizeDuplicatePart).join('|');
    const existing = new Set(list.map(keyFor));
    const unique = [];
    let duplicates = 0;
    imported.forEach((item) => {
      const complexMatch = records.complexes.find((complex) => normalizeHeader(complex.name) === normalizeHeader(item.complexCode)
        || normalizeHeader(complex.code) === normalizeHeader(item.complexCode));
      if (complexMatch) item.complexCode = complexMatch.code;
      if (!complexMatch) throw new Error(`Komplek "${item.complexCode}" tidak ada di daftar komplek.`);
      if (activeRole === 'mentor') {
        const resident = getAvailableMentorResidents().find((person) => person.complexCode === complexMatch.code
          && normalizeDuplicatePart(person.name) === normalizeDuplicatePart(item.name));
        if (!resident) throw new Error(`Nama "${item.name}" tidak ada pada daftar santri ${complexMatch.name}. Minta Admin menambahkan atau mengaktifkan santri tersebut.`);
        item.name = resident.name;
        item.residentId = resident.id;
      }
      const key = keyFor(item);
      if (existing.has(key)) duplicates += 1;
      else {
        existing.add(key);
        unique.push(item);
      }
    });
    if (!unique.length) throw new Error('Semua baris merupakan duplikat; tidak ada data baru.');
    const roleLabel = activeRole === 'mentor' ? 'permohonan izin' : 'pelanggaran Madrasah';
    if (!window.confirm(`File: ${file.name}\nBaris lengkap terbaca: ${imported.length}\nBaris tidak lengkap dilewati: ${incompleteRows}\nAkan ditambahkan: ${unique.length}\nDuplikat dilewati: ${duplicates}\n\nLanjutkan menyimpan ${roleLabel} ke browser ini?`)) return;
    const snapshot = structuredClone(records);
    unique.forEach((item, index) => {
      const resident = activeRole === 'mentor'
        ? records.residents.find((person) => person.id === item.residentId && person.active !== false)
        : getOrCreateResident(item.name, item.complexCode);
      if (!resident) throw new Error(`Santri "${item.name}" tidak lagi tersedia pada daftar aktif.`);
      list.unshift({
        ...item,
        complex: getComplex(item.complexCode)?.name || '',
        residentId: resident.id,
        id: `${activeRole === 'mentor' ? 'permit-file' : 'madrasah-file'}-${Date.now()}-${index}`,
        ...(activeRole === 'mentor' ? { status: 'Menunggu', createdAt: todayISO } : { createdAt: todayISO })
      });
    });
    if (!persistRecords()) {
      records = snapshot;
      return;
    }
    updateDashboard();
    if (['mentor', 'maarif'].includes(activeRole)) renderWorkspaceRecords();
    showToast(`${unique.length} catatan diimpor. Status izin baru tetap Menunggu.`);
    selectedWorkspaceFile = null;
    $('#workspace-file').value = '';
    $('#workspace-file-name').textContent = 'File berhasil diimpor.';
    $('#workspace-import-button').disabled = true;
  } catch (error) {
    console.error('Gagal mengimpor spreadsheet workspace.', error);
    showToast(error.message || 'File tidak dapat diproses. Pastikan format dan kolom sesuai.', true);
  }
}


