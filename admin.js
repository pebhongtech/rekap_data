function renderAdminView() {
  const profile = records.adminProfile;
  $('#admin-profile-name').textContent = profile.name || 'Admin komplek';
  const contact = [profile.role, profile.phone, profile.email].filter(Boolean).join(' · ');
  $('#admin-profile-contact').textContent = contact || 'Lengkapi profil dan informasi kontak Anda.';
  const photo = $('#admin-photo-display');
  photo.innerHTML = profile.photo ? `<img src="${profile.photo}" alt="Foto ${escapeHTML(profile.name)}">` : escapeHTML(initials(profile.name));

  $('#complex-admin-list').innerHTML = records.complexes.length ? records.complexes.map((complex) => {
    const activeCount = records.residents.filter((person) => person.complexCode === complex.code && person.active !== false).length;
    const violationCount = [...records.violations, ...records.madrasahViolations].filter((record) => (record.complexCode || legacyComplexCode(record.complex)) === complex.code).length;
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


