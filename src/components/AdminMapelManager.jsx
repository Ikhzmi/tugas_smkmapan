import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen, Plus, Edit3, Trash2, RefreshCw, AlertCircle, X, Search,
} from 'lucide-react';
import { apiListAll, apiPost, apiPatch, apiDelete } from '../lib/api';
import useConfirmDialog from '../hooks/useConfirmDialog';
import AdminBusyOverlay from './ui/AdminBusyOverlay';
import { TableSkeleton } from './ui/Skeleton';
import './AdminPeopleManager.css';

const ROMAN_TINGKAT = { 10: 'X', 11: 'XI', 12: 'XII' };

const emptyForm = { mode: 'add', kode: '', nama: '', major_id: '', class_ids: [] };

const classMeta = (c) => {
  const major = c.majors?.kode || c.majors?.nama || 'Umum';
  const tingkat = ROMAN_TINGKAT[c.tingkat] || '-';
  return `${major} • Kelas ${tingkat}`;
};

// CRUD mata pelajaran (tabel public.subjects) sekaligus kurikulum per kelas
// (pivot public.class_subjects). Mapel yang sama bisa dipakai di beberapa
// kelas, dan kelas X/XI/XII dalam jurusan yang sama boleh berbeda mapel.
export default function AdminMapelManager({ onNotify }) {
  const [rows, setRows] = useState([]);
  const [majors, setMajors] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');
  const [classMappingReady, setClassMappingReady] = useState(true);
  const { confirm, confirmDialog } = useConfirmDialog();

  const load = useCallback(async () => {
    setError('');
    try {
      const [subjects, majorList, classList] = await Promise.all([
        apiListAll('/admin/subjects'),
        apiListAll('/admin/majors'),
        apiListAll('/admin/classes'),
      ]);
      const hasClassMapping = subjects.length === 0
        || subjects.every((s) => Array.isArray(s.classes));
      setClassMappingReady(hasClassMapping);
      if (!hasClassMapping) {
        setError('API backend yang terhubung masih versi lama: data kelas per mapel tidak dikirim. Deploy ulang backend terbaru agar pemetaan kelas bisa disimpan.');
      }
      setRows(subjects.map((s) => ({
        ...s,
        majors: s.major || null,
        classes: Array.isArray(s.classes) ? s.classes : [],
      })));
      setMajors(majorList);
      setClasses(classList.map((c) => ({ ...c, majors: c.major || null })));
    } catch (err) {
      setClassMappingReady(true);
      setError('Gagal memuat data: ' + err.message);
      setRows([]);
      setMajors([]);
      setClasses([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { queueMicrotask(load); }, [load]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((r) => (
      (r.nama || '').toLowerCase().includes(term)
      || (r.kode || '').toLowerCase().includes(term)
      || (r.majors?.nama || '').toLowerCase().includes(term)
      || (r.classes || []).some((c) => (c.nama || '').toLowerCase().includes(term))
    ));
  }, [rows, q]);

  const eligibleClasses = useMemo(() => {
    const majorId = form?.major_id || '';
    return classes
      .filter((c) => !majorId || c.major_id === majorId)
      .slice()
      .sort((a, b) => (a.tingkat - b.tingkat) || a.nama.localeCompare(b.nama));
  }, [classes, form?.major_id]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleMajorChange = (e) => {
    const majorId = e.target.value;
    setForm((f) => ({
      ...f,
      major_id: majorId,
      class_ids: (f.class_ids || []).filter((id) => {
        const cls = classes.find((c) => c.id === id);
        return cls && (!majorId || cls.major_id === majorId);
      }),
    }));
  };

  const toggleClass = (id) => {
    setForm((f) => ({
      ...f,
      class_ids: f.class_ids.includes(id)
        ? f.class_ids.filter((classId) => classId !== id)
        : [...f.class_ids, id],
    }));
  };

  const selectAllClasses = () => {
    setForm((f) => ({ ...f, class_ids: eligibleClasses.map((c) => c.id) }));
  };

  const clearClasses = () => setForm((f) => ({ ...f, class_ids: [] }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const nama = form.nama.trim();
    if (!nama) {
      setModalError('Nama mata pelajaran wajib diisi.');
      return;
    }
    if (!classMappingReady) {
      setModalError('Backend API belum mendukung pemetaan kelas. Deploy backend terbaru lalu muat ulang halaman ini.');
      return;
    }
    if (classes.length > 0 && form.class_ids.length === 0) {
      setModalError('Pilih minimal satu kelas yang memakai mata pelajaran ini.');
      return;
    }
    setSaving(true);
    setModalError('');
    const payload = {
      nama,
      kode: form.kode.trim() || null,
      major_id: form.major_id || null,
      class_ids: form.class_ids,
    };
    try {
      const saved = form.mode === 'edit'
        ? await apiPatch(`/admin/subjects/${form.id}`, payload)
        : await apiPost('/admin/subjects', payload);

      const savedClassIds = new Set((saved?.classes || []).map((c) => c.id));
      const missing = payload.class_ids.filter((id) => !savedClassIds.has(id));
      if (payload.class_ids.length > 0 && missing.length > 0) {
        setForm(null);
        await load();
        setError('Mata pelajaran tersimpan, tetapi kelas yang dipilih tidak tersimpan. Backend API masih versi lama atau belum memproses class_ids; cek daftar sebelum mengulang.');
        return;
      }

      onNotify?.(form.mode === 'edit'
        ? 'Mata pelajaran berhasil diperbarui.'
        : 'Mata pelajaran baru berhasil ditambahkan.');
      setForm(null);
      await load();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (row) => {
    confirm({
      title: 'Hapus mata pelajaran?',
      message: `Mata pelajaran "${row.nama}" akan dihapus permanen. Pemetaan kelas, jadwal, tugas, dan ujian yang memakai mapel ini akan kehilangan referensinya.`,
      confirmText: 'Hapus Mapel',
      tone: 'danger',
      onConfirm: async () => {
        setError('');
        await apiDelete(`/admin/subjects/${row.id}`);
        onNotify?.('Mata pelajaran berhasil dihapus.');
        await load();
      },
      onError: (err) => setError(err.message),
    });
  };

  return (
    <div className="cms-panel animate-fade-in">
      <div className="panel-title-strip">
        <div>
          <h3>Mata Pelajaran</h3>
          <p>Kelola mapel dan kelas yang memakainya. Mapel yang sama bisa berbeda antar kelas, bahkan dalam jurusan yang sama ({rows.length} mapel).</p>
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
              setForm({ ...emptyForm });
            }}
          >
            <Plus size={16} />
            <span>Tambah Mapel</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="apm-error-box" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="cms-search-box mt-3">
        <Search size={16} />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari nama mapel, kode, jurusan, atau kelas..."
        />
      </div>

      {loading ? (
        <div className="mt-4">
          <TableSkeleton rows={6} template="80px 1.5fr 1.1fr 1.3fr 140px" withToolbar={false} />
        </div>
      ) : (
      <div className="cms-table-wrapper mt-3">
        <table className="cms-data-table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama Mata Pelajaran</th>
              <th>Jurusan</th>
              <th>Kelas</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan="5" className="text-center py-4">
                  {rows.length === 0
                    ? 'Belum ada mata pelajaran. Klik Tambah Mapel untuk menambahkan.'
                    : 'Tidak ada mapel yang cocok dengan pencarian.'}
                </td>
              </tr>
            ) : (
              filtered.map((r) => (
                <tr key={r.id}>
                  <td>{r.kode || '-'}</td>
                  <td><strong>{r.nama}</strong></td>
                  <td>
                    {r.majors ? (
                      <span className="apm-badge apm-badge-ok">
                        {r.majors.kode ? `${r.majors.kode} — ${r.majors.nama}` : r.majors.nama}
                      </span>
                    ) : (
                      <span className="apm-badge apm-badge-none">Umum</span>
                    )}
                  </td>
                  <td>
                    <div className="apm-row-actions">
                      {(r.classes || []).length === 0 ? (
                        <span className="apm-badge apm-badge-none">Belum dipetakan</span>
                      ) : (
                        r.classes.map((c) => (
                          <span className="apm-badge apm-badge-role-guru" key={c.id}>{c.nama}</span>
                        ))
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="apm-row-actions">
                      <button
                        className="apm-btn-small"
                        title="Edit mata pelajaran"
                        onClick={() => {
                          setError('');
                          setModalError('');
                          setForm({
                            mode: 'edit',
                            id: r.id,
                            kode: r.kode || '',
                            nama: r.nama || '',
                            major_id: r.major_id || '',
                            class_ids: (r.classes || []).map((c) => c.id),
                          });
                        }}
                      >
                        <Edit3 size={13} />
                        Edit
                      </button>
                      <button
                        className="btn-icon-delete"
                        title="Hapus mata pelajaran"
                        onClick={() => handleDelete(r)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}

      {form && createPortal(
        <div className="apm-modal-overlay" onClick={() => setForm(null)}>
          <div className="apm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="apm-modal-head">
              <h4>{form.mode === 'add' ? 'Tambah Mata Pelajaran' : 'Edit Mata Pelajaran'}</h4>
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
                    <label>Nama mata pelajaran *</label>
                    <input
                      className="apm-input"
                      value={form.nama}
                      onChange={set('nama')}
                      placeholder="Mis. Administrasi Server"
                      required
                    />
                  </div>
                  <div className="apm-field">
                    <label>Kode mapel</label>
                    <input
                      className="apm-input"
                      value={form.kode}
                      onChange={set('kode')}
                      placeholder="Mis. TKJ-03"
                    />
                  </div>
                  <div className="apm-field">
                    <label>Jurusan</label>
                    <select className="apm-select" value={form.major_id} onChange={handleMajorChange}>
                      <option value="">— Umum (semua jurusan) —</option>
                      {majors.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.kode ? `${m.kode} — ${m.nama}` : m.nama}
                        </option>
                      ))}
                    </select>
                    <span className="apm-hint" style={{ marginTop: 6 }}>
                      Jurusan hanya menyaring pilihan kelas. Penentuan akhir tetap per kelas.
                    </span>
                  </div>
                  <div className="apm-field apm-field-full">
                    <div className="apm-class-picker-head">
                      <label>Kelas yang memakai mapel ini *</label>
                      {eligibleClasses.length > 0 && (
                        <div className="apm-row-actions">
                          <button type="button" className="apm-btn-small" onClick={selectAllClasses}>Pilih semua</button>
                          <button type="button" className="apm-btn-small" onClick={clearClasses}>Kosongkan</button>
                        </div>
                      )}
                    </div>
                    {classes.length === 0 ? (
                      <div className="apm-hint">
                        Belum ada kelas. Tambahkan kelas di menu Data Kelas, lalu petakan mapel ini.
                      </div>
                    ) : eligibleClasses.length === 0 ? (
                      <div className="apm-hint">
                        Belum ada kelas untuk jurusan ini. Tambahkan kelas terlebih dahulu di menu Data Kelas.
                      </div>
                    ) : (
                      <div className="apm-class-picker">
                        {eligibleClasses.map((c) => {
                          const checked = form.class_ids.includes(c.id);
                          return (
                            <label className={`apm-class-option ${checked ? 'is-selected' : ''}`} key={c.id}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleClass(c.id)}
                              />
                              <span>
                                <strong>{c.nama}</strong>
                                <small>{classMeta(c)}</small>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                    <span className="apm-hint" style={{ marginTop: 6 }}>
                      Mapel hanya bisa dipilih di Jadwal Roster dan Penugasan Guru untuk kelas yang dicentang.
                    </span>
                  </div>
                </div>
              </div>

              <div className="apm-modal-actions">
                <button type="button" className="apm-btn-ghost" onClick={() => setForm(null)}>Batal</button>
                <button type="submit" className="apm-btn-solid" disabled={saving}>
                  <BookOpen size={15} />
                  <span>{saving ? 'Menyimpan…' : form.mode === 'add' ? 'Simpan Mapel' : 'Simpan Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {confirmDialog}
      <AdminBusyOverlay
        show={saving}
        label={form?.mode === 'add' ? 'Menambahkan mata pelajaran' : 'Menyimpan mata pelajaran'}
        detail={form?.mode === 'add' ? 'Mendaftarkan mapel dan pemetaan kelas...' : 'Memperbarui data mapel dan pemetaan kelas...'}
      />
    </div>
  );
}
