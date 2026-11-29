import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  GraduationCap,
  Home,
  LogIn,
  PencilRuler,
  Sparkles,
} from 'lucide-react';
import './NotFound.css';

export default function NotFound() {
  const { pathname } = useLocation();

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Halaman tidak ditemukan | SMK MAPAN';
    window.scrollTo({ top: 0, behavior: 'instant' });

    const robots = document.querySelector('meta[name="robots"]');
    const createdRobots = !robots;
    const meta = robots || document.createElement('meta');
    if (createdRobots) {
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    const previousRobots = meta.getAttribute('content');
    meta.setAttribute('content', 'noindex, follow');

    return () => {
      document.title = previousTitle;
      if (createdRobots) meta.remove();
      else meta.setAttribute('content', previousRobots || '');
    };
  }, []);

  return (
    <div className="nf-page">
      <div className="nf-grid" aria-hidden="true" />
      <div className="nf-glow nf-glow--warm" aria-hidden="true" />
      <div className="nf-glow nf-glow--cool" aria-hidden="true" />

      <div className="nf-float nf-float--book" aria-hidden="true"><BookOpen /></div>
      <div className="nf-float nf-float--pencil" aria-hidden="true"><PencilRuler /></div>
      <div className="nf-float nf-float--cap" aria-hidden="true"><GraduationCap /></div>

      <main className="nf-shell">
        <header className="nf-topbar">
          <Link to="/" className="nf-brand" aria-label="SMK MAPAN, kembali ke beranda">
            <span className="nf-brand__mark" aria-hidden="true"><GraduationCap /></span>
            <span className="nf-brand__text">
              <strong>SMK MAPAN</strong>
              <small>Mapan Learning Ecosystem</small>
            </span>
          </Link>
          <span className="nf-status">
            <span className="nf-status__dot" aria-hidden="true" />
            Halaman tidak ditemukan
          </span>
        </header>

        <div className="nf-layout">
          <section className="nf-copy" aria-labelledby="nf-title">
            <p className="nf-kicker"><Sparkles aria-hidden="true" /> Ruang yang kamu cari kosong</p>
            <h1 id="nf-title">Halaman ini <em>tidak ada</em> di jadwal.</h1>
            <p className="nf-lede">
              Mungkin tautannya salah ketik atau sudah dipindahkan. Tenang, kamu tidak
              tersesat. Kembali ke beranda atau masuk ke portal belajar.
            </p>

            <div className="nf-actions">
              <Link to="/" className="nf-btn nf-btn--primary">
                <Home aria-hidden="true" />
                Kembali ke Beranda
              </Link>
              <Link to="/login" className="nf-btn nf-btn--ghost">
                <LogIn aria-hidden="true" />
                Masuk Portal
              </Link>
            </div>

            <p className="nf-help">
              Butuh bantuan? Lihat <Link to="/#kontak">kontak sekolah</Link> atau
              <Link to="/#program"> program keahlian</Link>.
            </p>
          </section>

          <section className="nf-scene" aria-label="Ilustrasi halaman tidak ditemukan">
            <div className="nf-card">
              <span className="nf-card__tape" aria-hidden="true" />
              <div className="nf-card__topline">
                <span>Papan navigasi</span>
                <span className="nf-card__code">KODE 404</span>
              </div>

              <div className="nf-404" aria-hidden="true">
                <span>4</span>
                <span className="nf-zero"><Compass /></span>
                <span>4</span>
              </div>

              <div className="nf-note">
                <span className="nf-note__pin" aria-hidden="true" />
                <p><strong>Arah yang salah.</strong> Halaman yang kamu tuju tidak ada di peta sekolah. Ikuti kompas untuk kembali ke kelas.</p>
              </div>

              <p className="nf-path">
                <span>Alamat yang dibuka</span>
                <code title={pathname}>{pathname}</code>
              </p>
            </div>

            <div className="nf-sticker nf-sticker--left" aria-hidden="true">
              <ArrowLeft />
              <span>Balik arah</span>
            </div>
            <div className="nf-sticker nf-sticker--right" aria-hidden="true">
              <BookOpen />
              <span>Belajar lagi</span>
            </div>
          </section>
        </div>

        <footer className="nf-footer">
          <span>SMK Muhammadiyah 8 Medan</span>
          <span>Belajar, berkarya, bertumbuh.</span>
        </footer>
      </main>
    </div>
  );
}