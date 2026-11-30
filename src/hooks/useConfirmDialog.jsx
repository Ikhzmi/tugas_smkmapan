import { useCallback, useState } from 'react';
import GlassConfirmModal from '../components/ui/GlassConfirmModal';

const INITIAL_STATE = {
  open: false,
  title: 'Konfirmasi Tindakan',
  message: 'Apakah Anda yakin ingin melanjutkan tindakan ini?',
  confirmText: 'Ya, Lanjutkan',
  cancelText: 'Batal',
  tone: 'danger',
  extraDetails: null,
  loading: false,
  onConfirm: null,
  onError: null,
};

// Hook konfirmasi bersama untuk seluruh panel admin.
// Dialog memakai GlassConfirmModal agar tidak bergantung pada window.confirm
// yang sering diblokir atau tidak tampil di dalam webview/iframe.
export default function useConfirmDialog() {
  const [state, setState] = useState(INITIAL_STATE);

  const close = useCallback(() => {
    setState((current) => ({ ...current, open: false, loading: false }));
  }, []);

  const confirm = useCallback((options = {}) => {
    setState({
      ...INITIAL_STATE,
      ...options,
      open: true,
      loading: false,
    });
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!state.onConfirm || state.loading) return;
    setState((current) => ({ ...current, loading: true }));
    try {
      await state.onConfirm();
      setState((current) => ({ ...current, open: false, loading: false }));
    } catch (err) {
      setState((current) => ({ ...current, open: false, loading: false }));
      if (state.onError) state.onError(err);
    }
  }, [state]);

  const confirmDialog = (
    <GlassConfirmModal
      open={state.open}
      title={state.title}
      message={state.message}
      confirmText={state.confirmText}
      cancelText={state.cancelText}
      tone={state.tone}
      extraDetails={state.extraDetails}
      loading={state.loading}
      onConfirm={handleConfirm}
      onCancel={close}
    />
  );

  return { confirm, confirmDialog, confirmState: state, close };
}
