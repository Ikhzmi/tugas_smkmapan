import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Users, UserPlus, Edit3, Trash2, KeyRound, RefreshCw, AlertCircle, X, UserCheck, Camera, Loader2, Search,
  BookOpen, Plus,
} from 'lucide-react';
import { apiListAll, apiPost, apiPatch, apiPut, apiDelete } from '../lib/api';

import { uploadImage } from '../lib/uploadImage';
import useConfirmDialog from '../hooks/useConfirmDialog';
import AdminBusyOverlay from './ui/AdminBusyOverlay';
import Pagination from './ui/Pagination';
import { TableSkeleton, SkeletonLine } from './ui/Skeleton';
import './AdminPeopleManager.css';

const PAGE_SIZE = 8;

// Username awal yang diusulkan saat admin mau membuatkan akun untuk guru lama.
const suggestUsername = (value) => String(value || '')
  .toLowerCase()
  .replace(/[^a-z0-9._-]+/g, '.')
  .replace(/\.{2,}/g, '.')
  .replace(/^[._-]+|[._-]+$/g, '');

const emptyForm = {
  nama: '',
  gelar: '',
  jabatan: '',
  is_principal: false,
  department: '',
  email: '',
  jam_kerja: '',
  foto_url: '',
  buat_akun: true,
  username: '',
  password: '',
  assignments: [],
  assign_class: '',
  assign_subject: '',
};

export default function AdminGuruManager({ onNotify, onDataChange }) {
  const [rows, setRows] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignRows, setAssignRows] = useState([]);
  const [assignClass, setAssignClass] = useState('');
  const [assignSubject, setAssignSubject] = useState('');
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignError, setAssignError] = useState('');
  const [form, setForm] = useState(null); // null | { mode:'add' } | { mode:'edit', id, ... }
  const [resetTarget, setResetTarget] = useState(null); // { user_id, email, nama }
  const [resetPw, setResetPw] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { confirm, confirmDialog } = useConfirmDialog();
  const photoInputRef = useRef(null);
  const accountBoxRef = useRef(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const [teachers, accs, classRows, subjectRows] = await Promise.all([
        apiListAll('/admin/teachers'),
        apiListAll('/admin/accounts').catch(() => []),
        apiListAll('/admin/classes').catch(() => []),
        apiListAll('/admin/subjects').catch(() => []),
      ]);
      setRows(teachers.map((t) => ({ ...t, profile_id: t.user_id })));
      setAccounts(accs);
      setClasses(classRows);
      setSubjects(subjectRows);
    } catch (err) {
      setError('Gagal memuat data guru: ' + err.message);
      setRows([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { queueMicrotask(load); }, [load]);

  const accByProfile = {};
  accounts.forEach((a) => { accByProfile[a.user_id] = a; });

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((t) => [t.nama, t.gelar, t.jabatan, t.department, t.email]
      .some((v) => (v || '').toLowerCase().includes(q)));
  }, [rows, search]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pagedRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const subjectsForClass = (classId) => (classId
    ? subjects.filter((s) => (s.classes || []).some((c) => c.id === classId))
    : []);

  const handleFormAssignClass = (e) => {
    const classId = e.target.value;
    setForm((f) => ({
      ...f,
      assign_class: classId,
      assign_subject: subjectsForClass(classId).some((s) => s.id === f.assign_subject)
        ? f.assign_subject
        : '',
    }));
  };

  const handleAssignClass = (e) => {
    const classId = e.target.value;
    setAssignClass(classId);
    setAssignSubject((prev) => (subjectsForClass(classId).some((s) => s.id === prev) ? prev : ''));
  };

  // Saat bagian akun dibuka di tengah form panjang, dekatkan kolomnya.
  useEffect(() => {
    if (form?.buat_akun) {
      accountBoxRef.current?.scrollIntoView({ block: 'nearest' });
    }
  }, [form?.buat_akun]);

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploading(true);
    setModalError('');
    try {
      const url = await uploadImage('teacher-photos', file);
      setForm((f) => (f ? { ...f, foto_url: url } : f));
    } catch (err) {
      setModalError('Gagal mengunggah foto: ' + err.message);
    } finally {
      setPhotoUploading(false);
    }
  };

  const addFormAssignment = () => {
    const classId = form?.assign_class;
    const subjectId = form?.assign_subject;
    if (!classId || !subjectId) {
      setModalError('Pilih kelas dan mata pelajaran terlebih dahulu.');
      return;
    }
    if (!subjectsForClass(classId).some((s) => s.id === subjectId)) {
      setModalError('Mata pelajaran tersebut tidak terdaftar untuk kelas yang dipilih.');
      return;
    }
    if ((form.assignments || []).some((r) => r.class_id === classId && r.subject_id === subjectId)) {
      setModalError('Kelas dan mapel tersebut sudah ada di daftar penugasan.');
      return;
    }
    const kelas = classes.find((c) => c.id === classId);
    const mapel = subjects.find((s) => s.id === subjectId);
    setForm((f) => ({
      ...f,
      assignments: [...(f.assignments || []), {
        class_id: classId,
        subject_id: subjectId,
        school_class: kelas || null,
        subject: mapel || null,
      }],
      assign_class: '',
      assign_subject: '',
    }));
    setModalError('');
  };

  const removeFormAssignment = (row) => {
    setForm((f) => ({
      ...f,
      assignments: (f.assignments || []).filter((r) => !(r.class_id === row.class_id && r.subject_id === row.subject_id)),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (photoUploading) return;
    if (form.mode === 'edit' && form.assignments_loading) {
      setModalError('Penugasan mengajar masih dimuat. Tunggu sebentar lalu simpan lagi.');
      return;
    }
    setSaving(true);
    setError('');
    setModalError('');
    try {
      const fotoUrl = /^https?:\/\//i.test(form.foto_url || '') ? form.foto_url : null;
      const profil = {
        nama: form.nama.trim(),
        gelar: form.gelar.trim() || null,
        jabatan: form.jabatan.trim() || null,
        department: form.department.trim() || null,
        is_principal: !!form.is_principal,
        email: form.email.trim() || null,
        jam_kerja: form.jam_kerja.trim() || null,
        foto_url: fotoUrl,
      };
      if (form.mode === 'add') {
        const payload = { ...profil, create_account: form.buat_akun };
        if (form.buat_akun) {
          payload.username = form.username.trim().toLowerCase() || undefined;
          payload.password = form.password;
          payload.password_confirmation = form.password;
        }
        const assignments = form.assignments || [];
        const created = await apiPost('/admin/teachers', payload);
        const teacherId = created?.teacher?.id;
        let assignmentWarning = '';
        if (assignments.length && !teacherId) {
          assignmentWarning = 'ID guru baru tidak diterima dari server.';
        } else if (assignments.length) {
          try {
            await apiPut(`/admin/teachers/${teacherId}/assignments`, {
              assignments: assignments.map((r) => ({ class_id: r.class_id, subject_id: r.subject_id })),
            });
          } catch (err) {
            assignmentWarning = err.message;
          }
        }
        setForm(null);
        await load();
        await onDataChange?.();
        if (assignmentWarning) {
          onNotify?.(`Guru baru berhasil dibuat, tetapi penugasan mengajar gagal disimpan: ${assignmentWarning}`);
          if (created?.teacher) {
            setAssignTarget(created.teacher);
            setAssignRows(assignments);
            setAssignError(`Penugasan otomatis gagal disimpan: ${assignmentWarning}. Silakan simpan ulang di sini.`);
          }
        } else {
          onNotify?.(form.buat_akun
            ? `Guru baru${assignments.length ? ` dan ${assignments.length} penugasan mengajar` : ''} beserta akun loginnya berhasil dibuat.`
            : `Data guru baru${assignments.length ? ` dan ${assignments.length} penugasan mengajar` : ''} berhasil ditambahkan.`);
        }
        return;
      } else {
        const assignments = form.assignments || [];
        const payload = { ...profil };
        if (form.buat_akun) {
          payload.create_account = true;
          payload.username = form.username.trim().toLowerCase() || undefined;
          payload.password = form.password;
          payload.password_confirmation = form.password;
        }
        const result = await apiPatch(`/admin/teachers/${form.id}`, payload);
        if (form.buat_akun && !(result?.teacher?.user_id || result?.initial_password)) {
          throw new Error(
            'Data guru tersimpan, tetapi akun login belum dibuat. Server API perlu diperbarui agar fitur ini aktif.',
          );
        }
        const savedTeacher = result?.teacher || { id: form.id, nama: form.nama };
        let assignmentWarning = '';
        if (form.assignments_loaded) {
          try {
            await apiPut(`/admin/teachers/${form.id}/assignments`, {
              assignments: assignments.map((r) => ({ class_id: r.class_id, subject_id: r.subject_id })),
            });
          } catch (err) {
            assignmentWarning = err.message;
          }
        }
        setForm(null);
        await load();
        await onDataChange?.();
        if (assignmentWarning) {
          onNotify?.(`Data guru berhasil diperbarui, tetapi penugasan mengajar gagal disimpan: ${assignmentWarning}`);
          setAssignTarget(savedTeacher);
          setAssignRows(assignments);
          setAssignError(`Penugasan otomatis gagal disimpan: ${assignmentWarning}. Silakan simpan ulang di sini.`);
        } else {
          const base = form.buat_akun
            ? 'Data guru diperbarui dan akun login berhasil dibuat.'
            : 'Data guru berhasil diperbarui.';
          onNotify?.(form.assignments_loaded
            ? `${base.replace(/\.$/, '')} dan penugasan mengajar disimpan.`
            : `${base} Daftar penugasan tidak diubah karena gagal dimuat.`);
        }
        return;
      }
    } catch (err) {
      setError(err.message);
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (row) => {
    const acc = row.profile_id ? accByProfile[row.profile_id] : null;
    confirm({
      title: 'Hapus data guru?',
      message: acc
        ? `Guru "${row.nama}" dan akun login ${acc.email || acc.username} akan dihapus. Data jadwal dan materi miliknya mengikuti kebijakan database (set null / cascade).`
        : `Guru "${row.nama}" akan dihapus dari direktori.`,
      confirmText: 'Hapus Guru',
      tone: 'danger',
      onConfirm: async () => {
        setError('');
        await apiDelete(`/admin/teachers/${row.id}`);
        onNotify?.('Data guru berhasil dihapus.');
        await load();
        await onDataChange?.();
      },
      onError: (err) => setError(err.message),
    });
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setModalError('');
    try {
      await apiPost(`/admin/accounts/${resetTarget.user_id}/reset-password`, {
        password: resetPw,
        password_confirmation: resetPw,
      });
      onNotify?.(`Kata sandi ${resetTarget.email} berhasil direset.`);
      setResetTarget(null);
      setResetPw('');
    } catch (err) {
      setError(err.message);
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEditForm = async (teacher, acc, createAccount = false) => {
    setError('');
    setModalError('');
    const id = teacher.id;
    setForm({
      mode: 'edit',
      id,
      has_account: createAccount ? false : Boolean(acc),
      buat_akun: createAccount,
      username: suggestUsername(teacher.nama),
      password: '',
      nama: teacher.nama || '',
      gelar: teacher.gelar || '',
      jabatan: teacher.jabatan || '',
      is_principal: teacher.is_principal === true,
      department: teacher.department || '',
      email: teacher.email || '',
      jam_kerja: teacher.jam_kerja || '',
      foto_url: teacher.foto_url || '',
      assignments: [],
      assignments_loading: true,
      assignments_loaded: false,
      assignments_error: '',
    });
    try {
      const rows = await apiListAll(`/admin/teachers/${id}/assignments`);
      setForm((f) => (f && f.mode === 'edit' && f.id === id
        ? { ...f, assignments: rows, assignments_loading: false, assignments_loaded: true, assignments_error: '' }
        : f));
    } catch (err) {
      setForm((f) => (f && f.mode === 'edit' && f.id === id
        ? { ...f, assignments_loading: false, assignments_error: err.message }
        : f));
    }
  };

  const openAssignments = async (teacher) => {
    setAssignTarget(teacher);
    setAssignRows([]);
    setAssignClass('');
    setAssignSubject('');
    setAssignError('');
    setAssignLoading(true);
    try {
      const rows = await apiListAll(`/admin/teachers/${teacher.id}/assignments`);
      setAssignRows(rows);
    } catch (err) {
      setAssignError('Gagal memuat penugasan: ' + err.message);
    } finally {
      setAssignLoading(false);
    }
  };

  const addAssignmentRow = () => {
    if (!assignClass || !assignSubject) {
      setAssignError('Pilih kelas dan mata pelajaran terlebih dahulu.');
      return;
    }
    if (!subjectsForClass(assignClass).some((s) => s.id === assignSubject)) {
      setAssignError('Mata pelajaran tersebut tidak terdaftar untuk kelas yang dipilih.');
      return;
    }
    if (assignRows.some((r) => r.class_id === assignClass && r.subject_id === assignSubject)) {
      setAssignError('Kelas dan mapel tersebut sudah ada di daftar penugasan.');
      return;
    }
    const kelas = classes.find((c) => c.id === assignClass);
    const mapel = subjects.find((s) => s.id === assignSubject);
    setAssignRows((prev) => [...prev, {
      id: `baru-${assignClass}-${assignSubject}`,
      class_id: assignClass,
      subject_id: assignSubject,
      school_class: kelas || null,
      subject: mapel || null,
    }]);
    setAssignError('');
  };

  const removeAssignmentRow = (row) => {
    setAssignRows((prev) => prev.filter((r) => !(r.class_id === row.class_id && r.subject_id === row.subject_id)));
  };

  const saveAssignments = async () => {
    if (!assignTarget) return;
    setAssignSaving(true);
    setAssignError('');
    try {
      const saved = await apiPut(`/admin/teachers/${assignTarget.id}/assignments`, {
        assignments: assignRows.map((r) => ({ class_id: r.class_id, subject_id: r.subject_id })),
      });
      setAssignRows(saved);
      onNotify?.(`Penugasan mengajar ${assignTarget.nama} berhasil disimpan.`);
      setAssignTarget(null);
      await onDataChange?.();
    } catch (err) {
      setAssignError(err.message);
    } finally {
      setAssignSaving(false);
    }
  };

  return (
    <div className="cms-panel animate-fade-in">
      <div className="panel-title-strip">
        <div>
          <h3>Data Guru & Akun Login</h3>
          <p>
            Kelola direktori guru/staf sekaligus akun portal guru{' '}
            {loading && !rows.length
              ? <SkeletonLine height={11} width={58} style={{ display: 'inline-block', verticalAlign: 'middle' }} />
              : `(${rows.length} data)`}.
          </p>
        </div>
        <div className="apm-toolbar">
          <button className="btn btn-outline" onClick={load} title="Muat ulang data">
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setError('');
              setModalError('');
              setForm({ mode: 'add', ...emptyForm });
            }}
          >
            <UserPlus size={16} />
            <span>Tambah Guru</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="apm-error-box" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="apm-toolbar mt-4">
        <div className="apm-search-wrap">
          <Search size={15} />
          <input
            className="apm-input"
            placeholder="Cari nama / jabatan / department / email…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            aria-label="Cari guru"
          />
        </div>
        <span className="apm-muted">
          {loading && !rows.length
            ? <SkeletonLine height={11} width={88} style={{ display: 'inline-block', verticalAlign: 'middle' }} />
            : `${filteredRows.length} dari ${rows.length} guru`}
        </span>
      </div>

      {loading ? (
        <div className="mt-4">
          <TableSkeleton rows={6} template="64px 1.4fr 1fr 1fr 1.3fr 170px" withToolbar={false} />
        </div>
      ) : (
        <>
      <div className="cms-table-wrapper mt-4">
        <table className="cms-data-table">
          <thead>
            <tr>
              <th>Foto</th>
              <th>Nama</th>
              <th>Jabatan</th>
              <th>Department</th>
              <th>Akun Login</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr><td colSpan="6" className="text-center py-4">{search ? 'Tidak ada guru yang cocok dengan pencarian.' : 'Belum ada data guru.'}</td></tr>
            ) : (
              pagedRows.map((t) => {
                const acc = t.profile_id ? accByProfile[t.profile_id] : null;
                const foto = t.foto_url || '';
                return (
                  <tr key={t.id}>
                    <td>
                      {foto ? (
                        <img className="apm-avatar" src={foto} alt={t.nama || 'Foto guru'} />
                      ) : (
                        <span className="apm-avatar apm-avatar-empty">{(t.nama || '?').charAt(0)}</span>
                      )}
                    </td>
                    <td>
                      <strong>{t.nama}</strong>
                      {t.gelar ? <span className="apm-muted">, {t.gelar}</span> : null}
                      {t.is_principal ? <span className="apm-badge apm-badge-ok">Kepala Sekolah</span> : null}
                    </td>
                    <td>{t.jabatan || '-'}</td>
                    <td>{t.department || '-'}</td>
                    <td>
                      {acc ? (
                        <span className="apm-badge apm-badge-ok">
                          <UserCheck size={12} />
                          {acc.email || acc.username || 'Akun aktif'}
                        </span>
                      ) : (
                        <span className="apm-badge apm-badge-none">Belum punya akun</span>
                      )}
                    </td>
                    <td>
                      <div className="apm-row-actions">
                        <button
                          className="apm-btn-small"
                          title="Edit data guru"
                          onClick={() => openEditForm(t, acc)}
                        >
                          <Edit3 size={13} />
                          Edit
                        </button>
                        <button
                          className="apm-btn-small"
                          title="Atur kelas dan mapel yang diampu"
                          onClick={() => openAssignments(t)}
                        >
                          <BookOpen size={13} />
                          Penugasan
                        </button>
                        {!acc && (
                          <button
                            className="apm-btn-small"
                            title="Buatkan akun login untuk guru ini"
                            onClick={() => openEditForm(t, acc, true)}
                          >
                            <UserPlus size={13} />
                            Buat Akun
                          </button>
                        )}
                        {acc && (
                          <button
                            className="apm-btn-small"
                            title="Reset kata sandi akun"
                            onClick={() => {
                              setError('');
                              setModalError('');
                              setResetPw('');
                              setResetTarget(acc);
                            }}
                          >
                            <KeyRound size={13} />
                            Reset Sandi
                          </button>
                        )}
                        <button
                          className="btn-icon-delete"
                          title="Hapus guru"
                          onClick={() => handleDelete(t)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        page={currentPage}
        pageCount={pageCount}
        onChange={setPage}
        total={filteredRows.length}
        pageSize={PAGE_SIZE}
        label="guru"
      />
        </>
      )}

      {form && createPortal(
        <div className="apm-modal-overlay" onClick={() => setForm(null)}>
          <div className="apm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="apm-modal-head">
              <h4>{form.mode === 'add' ? 'Tambah Guru Baru' : 'Edit Data Guru'}</h4>
              <button className="apm-modal-close" onClick={() => setForm(null)} aria-label="Tutup">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="apm-modal-form">
              <div className="apm-modal-body">
                {modalError && (
                  <div className="apm-error-box" role="alert" style={{ marginBottom: 16 }}>
                    <AlertCircle size={16} />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="apm-form-grid">
                  <div className="apm-field apm-field-full">
                    <label>Foto guru</label>
                    <div className="apm-photo-field">
                      <div className="apm-photo-preview">
                        {form.foto_url ? (
                          <img src={form.foto_url} alt="Pratinjau foto guru" />
                        ) : (
                          <span className="apm-photo-initial">
                            {(form.nama || '?').trim().charAt(0).toUpperCase() || '?'}
                          </span>
                        )}
                      </div>
                      <div className="apm-photo-actions">
                        <button
                          type="button"
                          className="apm-btn-small"
                          onClick={() => photoInputRef.current?.click()}
                          disabled={photoUploading}
                        >
                          {photoUploading ? <Loader2 size={13} className="apm-spin" /> : <Camera size={13} />}
                          <span>{photoUploading ? 'Mengunggah…' : form.foto_url ? 'Ganti Foto' : 'Unggah Foto'}</span>
                        </button>
                        {form.foto_url && !photoUploading && (
                          <button
                            type="button"
                            className="apm-btn-small apm-btn-danger-soft"
                            onClick={() => setForm((f) => ({ ...f, foto_url: '' }))}
                          >
                            <Trash2 size={13} />
                            <span>Hapus Foto</span>
                          </button>
                        )}
                        <input
                          ref={photoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="apm-file-input"
                          onChange={handlePhoto}
                        />
                        <p className="apm-hint">
                          JPG/PNG/WEBP maks. 5 MB. Foto langsung tampil di direktori guru dan
                          halaman website setelah disimpan.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="apm-field apm-field-full">
                    <label>Nama lengkap *</label>
                    <input className="apm-input" value={form.nama} onChange={set('nama')} placeholder="Mis. Ahmad Fauzi, S.Kom" required />
                  </div>
                  <div className="apm-field">
                    <label>Gelar</label>
                    <input className="apm-input" value={form.gelar} onChange={set('gelar')} placeholder="S.Kom / M.Pd" />
                  </div>
                  <div className="apm-field">
                    <label>Jabatan</label>
                    <input className="apm-input" value={form.jabatan} onChange={set('jabatan')} placeholder="Guru Produktif TKJ" />
                  </div>
                  <div className="apm-field">
                    <label>Department</label>
                    <input className="apm-input" value={form.department} onChange={set('department')} placeholder="Akademik / Kesiswaan" />
                  </div>
                  <div className="apm-field">
                    <label>Email kontak (publik)</label>
                    <input className="apm-input" type="email" value={form.email} onChange={set('email')} placeholder="nama@smkmuh8medan.sch.id" />
                  </div>
                  <div className="apm-field apm-field-full">
                    <label>Jam kerja</label>
                    <input className="apm-input" value={form.jam_kerja} onChange={set('jam_kerja')} placeholder="Senin – Jumat, 07.30 – 15.00" />
                  </div>

                  <label className="apm-checkbox apm-field-full">
                    <input
                      type="checkbox"
                      checked={!!form.is_principal}
                      onChange={(e) => setForm((f) => ({ ...f, is_principal: e.target.checked }))}
                    />
                    Jadikan Kepala Sekolah (nama dan foto tampil di landing page)
                  </label>

                  {(form.mode === 'add' || !form.has_account) && (
                    <>
                      <label className="apm-checkbox apm-field-full">
                        <input
                          type="checkbox"
                          checked={form.buat_akun}
                          onChange={(e) => setForm((f) => ({ ...f, buat_akun: e.target.checked }))}
                        />
                        {form.mode === 'add'
                          ? 'Sekalian buatkan akun login portal guru'
                          : 'Guru ini belum punya akun — buatkan akun login sekarang'}
                      </label>
                      {form.buat_akun && (
                        <div className="apm-account-box apm-field-full" ref={accountBoxRef}>
                          <div className="apm-field">
                            <label>Username akun *</label>
                            <input
                              className="apm-input"
                              value={form.username}
                              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') }))}
                              placeholder="guru.demo"
                              required
                            />
                          </div>
                          <div className="apm-field">
                            <label>Kata sandi awal * (min. 8 karakter)</label>
                            <input className="apm-input" type="text" value={form.password} onChange={set('password')} placeholder="guru2026" required minLength={8} />
                          </div>
                          <div className="apm-hint" style={{ marginTop: 8 }}>
                            Akun dibuat dengan username <code>{form.username || 'username'}</code>,
                            role <code>guru</code>, dan langsung tertaut ke data guru ini.
                            Guru masuk memakai username tersebut.
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  <div className="apm-field apm-field-full apm-form-assign">
                    <label>
                      Penugasan mengajar{form.mode === 'add' ? ' (opsional)' : ''}
                    </label>
                    <p className="apm-hint">
                      {form.mode === 'add'
                        ? 'Tentukan kelas dan mapel yang diampu. Penugasan ini bisa diatur sekarang atau ditambahkan nanti lewat tombol Penugasan.'
                        : 'Ubah daftar kelas dan mapel di bawah, lalu simpan. Menghapus semua baris akan mencabut seluruh penugasan guru ini.'}
                    </p>
                    {form.mode === 'edit' && form.assignments_loading ? (
                      <p className="apm-muted">Memuat penugasan mengajar…</p>
                    ) : form.mode === 'edit' && form.assignments_error ? (
                      <div className="apm-error-box" role="alert">
                        <AlertCircle size={16} />
                        <span>
                          Gagal memuat penugasan: {form.assignments_error}. Daftar penugasan
                          tidak akan diubah saat menyimpan.
                        </span>
                      </div>
                    ) : (
                      <>
                      <div className="apm-form-grid">
                        <div className="apm-field">
                          <label>Kelas</label>
                          <select
                            className="apm-input"
                            value={form.assign_class || ''}
                            onChange={handleFormAssignClass}
                          >
                            <option value="">— Pilih kelas —</option>
                            {classes.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}
                          </select>
                        </div>
                        <div className="apm-field">
                          <label>Mata Pelajaran</label>
                          <select
                            className="apm-input"
                            value={form.assign_subject || ''}
                            onChange={set('assign_subject')}
                            disabled={!form.assign_class}
                          >
                            <option value="">— Pilih mapel —</option>
                            {subjectsForClass(form.assign_class).map((s) => (
                              <option key={s.id} value={s.id}>{s.nama}</option>
                            ))}
                          </select>
                          {form.assign_class && subjectsForClass(form.assign_class).length === 0 && (
                            <span className="apm-hint" style={{ marginTop: 6 }}>
                              Belum ada mapel untuk kelas ini. Atur di menu Mapel.
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="apm-btn-small"
                        onClick={addFormAssignment}
                        disabled={!form.assign_class || !form.assign_subject}
                        style={{ marginTop: 10, alignSelf: 'flex-start' }}
                      >
                        <Plus size={13} />
                        Tambah ke Daftar
                      </button>

                      {(form.assignments || []).length > 0 && (
                        <div className="apm-assign-list">
                          {(form.assignments || []).map((row) => (
                            <div className="apm-assign-row" key={`${row.class_id}-${row.subject_id}`}>
                              <div>
                                <strong>{row.school_class?.nama || 'Kelas'}</strong>
                                <span className="apm-muted"> · {row.subject?.nama || 'Mata pelajaran'}</span>
                              </div>
                              <button
                                type="button"
                                className="apm-btn-small apm-btn-danger-soft"
                                onClick={() => removeFormAssignment(row)}
                                title="Hapus penugasan"
                              >
                                <Trash2 size={13} />
                                Hapus
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      {form.mode === 'edit' && (form.assignments || []).length === 0 && (
                        <p className="apm-muted">
                          Belum ada penugasan mengajar untuk guru ini.
                        </p>
                      )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="apm-modal-actions">
                <button type="button" className="apm-btn-ghost" onClick={() => setForm(null)}>Batal</button>
                <button
                  type="submit"
                  className="apm-btn-solid"
                  disabled={saving || photoUploading || (form.mode === 'edit' && form.assignments_loading)}
                >
                  <Users size={15} />
                  <span>
                    {photoUploading
                      ? 'Menunggu unggahan…'
                      : saving
                        ? 'Menyimpan…'
                        : form.mode === 'add'
                          ? 'Simpan & Buat'
                          : form.buat_akun
                            ? 'Simpan & Buat Akun'
                            : 'Simpan Perubahan'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {resetTarget && createPortal(
        <div className="apm-modal-overlay" onClick={() => setResetTarget(null)}>
          <div className="apm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="apm-modal-head">
              <h4>Reset Kata Sandi</h4>
              <button className="apm-modal-close" onClick={() => setResetTarget(null)} aria-label="Tutup">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleReset} className="apm-modal-form">
              <div className="apm-modal-body">
                {modalError && (
                  <div className="apm-error-box" role="alert" style={{ marginBottom: 16 }}>
                    <AlertCircle size={16} />
                    <span>{modalError}</span>
                  </div>
                )}
                <div className="apm-hint" style={{ marginBottom: 14 }}>
                  Akun: <code>{resetTarget.email}</code> ({resetTarget.nama})
                </div>
                <div className="apm-field apm-field-full">
                  <label>Kata sandi baru * (min. 8 karakter)</label>
                  <input
                    className="apm-input"
                    type="text"
                    value={resetPw}
                    onChange={(e) => setResetPw(e.target.value)}
                    placeholder="Kata sandi baru"
                    required
                    minLength={8}
                    autoFocus
                  />
                </div>
              </div>
              <div className="apm-modal-actions">
                <button type="button" className="apm-btn-ghost" onClick={() => setResetTarget(null)}>Batal</button>
                <button type="submit" className="apm-btn-solid" disabled={saving}>
                  <KeyRound size={15} />
                  <span>{saving ? 'Memproses…' : 'Reset Sandi'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {assignTarget && createPortal(
        <div className="apm-modal-overlay" onClick={() => setAssignTarget(null)}>
          <div className="apm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="apm-modal-head">
              <h4>Penugasan Mengajar — {assignTarget.nama}</h4>
              <button className="apm-modal-close" onClick={() => setAssignTarget(null)} aria-label="Tutup">
                <X size={18} />
              </button>
            </div>

            <div className="apm-modal-form">
              <div className="apm-modal-body">
                <p className="apm-hint" style={{ marginBottom: 14 }}>
                  Guru hanya dapat membuat materi, tugas, dan ujian pada kombinasi kelas dan
                  mata pelajaran yang ditetapkan di sini. Tanpa penugasan, guru tidak bisa
                  menambahkan konten.
                </p>

                {assignError && (
                  <div className="apm-error-box" role="alert" style={{ marginBottom: 14 }}>
                    <AlertCircle size={16} />
                    <span>{assignError}</span>
                  </div>
                )}

                <div className="apm-form-grid">
                  <div className="apm-field">
                    <label>Kelas</label>
                    <select className="apm-input" value={assignClass} onChange={handleAssignClass}>
                      <option value="">— Pilih kelas —</option>
                      {classes.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}
                    </select>
                  </div>
                  <div className="apm-field">
                    <label>Mata Pelajaran</label>
                    <select
                      className="apm-input"
                      value={assignSubject}
                      onChange={(e) => setAssignSubject(e.target.value)}
                      disabled={!assignClass}
                    >
                      <option value="">— Pilih mapel —</option>
                      {subjectsForClass(assignClass).map((s) => <option key={s.id} value={s.id}>{s.nama}</option>)}
                    </select>
                    {assignClass && subjectsForClass(assignClass).length === 0 && (
                      <span className="apm-hint" style={{ marginTop: 6 }}>
                        Belum ada mapel untuk kelas ini. Atur di menu Mapel.
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="apm-btn-small"
                  onClick={addAssignmentRow}
                  disabled={!assignClass || !assignSubject}
                  style={{ marginTop: 10 }}
                >
                  <Plus size={13} />
                  Tambah ke Daftar
                </button>

                {assignLoading ? (
                  <p className="apm-muted" style={{ marginTop: 14 }}>Memuat penugasan…</p>
                ) : assignRows.length === 0 ? (
                  <p className="apm-muted" style={{ marginTop: 14 }}>
                    Belum ada penugasan. Guru ini belum bisa menambahkan materi atau tugas.
                  </p>
                ) : (
                  <div className="apm-assign-list">
                    {assignRows.map((row) => (
                      <div className="apm-assign-row" key={`${row.class_id}-${row.subject_id}`}>
                        <div>
                          <strong>{row.school_class?.nama || 'Kelas'}</strong>
                          <span className="apm-muted"> · {row.subject?.nama || 'Mata pelajaran'}</span>
                        </div>
                        <button
                          type="button"
                          className="apm-btn-small apm-btn-danger-soft"
                          onClick={() => removeAssignmentRow(row)}
                          title="Hapus penugasan"
                        >
                          <Trash2 size={13} />
                          Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="apm-modal-actions">
                <button type="button" className="apm-btn-ghost" onClick={() => setAssignTarget(null)}>Batal</button>
                <button
                  type="button"
                  className="apm-btn-solid"
                  onClick={saveAssignments}
                  disabled={assignSaving || assignLoading}
                >
                  <BookOpen size={15} />
                  <span>{assignSaving ? 'Menyimpan…' : 'Simpan Penugasan'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {confirmDialog}
      <AdminBusyOverlay
        show={saving || photoUploading || assignSaving}
        label={assignSaving ? 'Menyimpan penugasan' : photoUploading ? 'Mengunggah foto guru' : resetTarget ? 'Mereset kata sandi' : 'Menyimpan data guru'}
        detail={assignSaving ? 'Menyinkronkan kelas dan mata pelajaran...' : photoUploading ? 'Mengoptimalkan dan mengunggah foto...' : resetTarget ? 'Mengatur ulang kata sandi akun guru...' : 'Memperbarui profil dan akun login guru...'}
      />
    </div>
  );
}