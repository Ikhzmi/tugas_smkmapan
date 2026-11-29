import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useModalA11y } from '../../hooks/useModalA11y'
import './VideoProfileModal.css'

export function VideoProfileModal({ open, onClose, src, title = 'Video Profil Sekolah' }) {
  const closeRef = useRef(null)
  const dialogRef = useRef(null)

  useModalA11y({ open, onClose, dialogRef, initialFocusRef: closeRef })

  if (!open) return null

  return createPortal(
    <div
      className="video-modal"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="video-modal__panel">
        <div className="video-modal__bar">
          <div className="video-modal__meta">
            <span className="video-modal__dot" aria-hidden="true" />
            <div>
              <p className="video-modal__eyebrow">SMK Muhammadiyah 8 Medan</p>
              <p className="video-modal__title">{title}</p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="video-modal__close"
            onClick={onClose}
            aria-label="Tutup video"
          >
            <X />
          </button>
        </div>

        <div className="video-modal__stage">
          <video
            src={src}
            poster="/images/profil-poster.jpg"
            controls
            autoPlay
            playsInline
            preload="metadata"
          >
            Browser Anda tidak mendukung pemutaran video.
          </video>
        </div>
      </div>
    </div>,
    document.body,
  )
}
