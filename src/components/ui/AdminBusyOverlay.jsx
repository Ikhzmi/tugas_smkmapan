import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import './AdminBusyOverlay.css';

// Overlay loading untuk operasi CRUD. Visualnya mengikuti bahasa loader
// dashboard: cincin berputar, titik memantul, dan progres tipis.
export default function AdminBusyOverlay({
  show = false,
  label = 'Menyimpan data',
  detail = 'Mohon tunggu, jangan tutup halaman ini.',
}) {
  useEffect(() => {
    if (!show) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [show]);

  return createPortal(
    <AnimatePresence>
      {show && (
        <motion.div
          className="admin-busy-overlay"
          role="status"
          aria-live="polite"
          aria-busy="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            className="admin-busy-card"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          >
            <div className="admin-busy-visual" aria-hidden="true">
              <span className="admin-busy-ring" />
              <span className="admin-busy-core" />
            </div>
            <strong className="admin-busy-label">{label}</strong>
            <span className="admin-busy-detail">{detail}</span>
            <div className="admin-busy-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <div className="admin-busy-track" aria-hidden="true">
              <span />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
