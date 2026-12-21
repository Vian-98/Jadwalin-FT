import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { api, parseApiError } from '@/lib/api';
import { compressAvatarFile } from '@/lib/imageCompress';
import type { User } from '@/lib/types';
import { useAuthStore } from '@/stores/auth';
import { useToastStore } from '@/stores/toast';
import { Alert, Button, Spinner, cn } from '@/components/ui';
import UserAvatar from '@/components/UserAvatar';

export interface UserSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  initialTab?: 'photo' | 'password';
  onLogout?: () => void;
}

export default function UserSettingsModal({
  isOpen,
  onClose,
  user,
  initialTab = 'photo',
  onLogout,
}: UserSettingsModalProps) {
  const updateUser = useAuthStore((state) => state.updateUser);
  const setSession = useAuthStore((state) => state.setSession);
  const toast = useToastStore();

  const [activeTab, setActiveTab] = useState<'photo' | 'password'>(initialTab);

  // State Foto Profil
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [previewLocalUrl, setPreviewLocalUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoSuccess, setPhotoSuccess] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showLightbox, setShowLightbox] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // State Ganti Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);
  const currentPwdRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setPhotoError(null);
    setPhotoSuccess(null);
    setConfirmDelete(false);
    setPreviewLocalUrl(null);
    setShowLightbox(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setPwdMsg(null);
    if (initialTab === 'password') {
      setTimeout(() => currentPwdRef.current?.focus(), 120);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showLightbox) setShowLightbox(false);
        else onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showLightbox, onClose]);

  useEffect(() => {
    return () => {
      if (previewLocalUrl) URL.revokeObjectURL(previewLocalUrl);
    };
  }, [previewLocalUrl]);

  if (!isOpen) return null;

  const currentPhotoUrl = previewLocalUrl || user.profile_photo_url || null;
  const hasPhoto = Boolean(currentPhotoUrl);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setPhotoError('Format foto harus JPG, PNG, atau WEBP.');
      setPhotoSuccess(null);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setPhotoError('Ukuran berkas melebihi batas 10 MB. Pilih foto yang lebih ringkas.');
      setPhotoSuccess(null);
      return;
    }

    setUploadingPhoto(true);
    setPhotoError(null);
    setPhotoSuccess(null);
    setConfirmDelete(false);

    let fileToUpload = file;
    try {
      fileToUpload = await compressAvatarFile(file);
    } catch (compressErr) {
      setUploadingPhoto(false);
      setPhotoError(compressErr instanceof Error ? compressErr.message : 'Gagal memproses foto.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const localUrl = URL.createObjectURL(fileToUpload);
    setPreviewLocalUrl(localUrl);

    try {
      const formData = new FormData();
      formData.append('photo', fileToUpload);
      const res = await api.post('/profile/photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const updatedUser = res.data?.data?.user as User | undefined;
      const sizeKb = res.data?.data?.size_kb as number | undefined;
      if (updatedUser) {
        updateUser(updatedUser);
      }
      setPreviewLocalUrl(null);
      const msg = sizeKb
        ? `Foto profil dioptimasi & tersimpan (${sizeKb} KB, ≤ 150 KB).`
        : 'Foto profil berhasil dioptimasi dan diperbarui.';
      setPhotoSuccess(msg);
      toast.success(msg);
    } catch (error) {
      setPreviewLocalUrl(null);
      const parsed = parseApiError(error);
      setPhotoError(parsed.message || 'Gagal mengunggah foto profil.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeletePhoto = async () => {
    setConfirmDelete(false);
    setUploadingPhoto(true);
    setPhotoError(null);
    setPhotoSuccess(null);
    try {
      const res = await api.delete('/profile/photo');
      const updatedUser = res.data?.data?.user as User | undefined;
      if (updatedUser) {
        updateUser(updatedUser);
      }
      setPhotoSuccess('Foto profil berhasil dihapus.');
      toast.success('Foto profil dihapus.');
    } catch (error) {
      setPhotoError(parseApiError(error).message || 'Gagal menghapus foto profil.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const isLengthOk = newPassword.length >= 8;
  const isMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmitPwd =
    !pwdLoading && currentPassword.length > 0 && isLengthOk && isMatch;

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmitPwd) return;

    setPwdLoading(true);
    setPwdMsg(null);
    try {
      const res = await api.post('/auth/change-password', {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      const data = res.data?.data;
      if (data?.access_token && data?.user) {
        setSession(data.access_token, data.user as User);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg({ text: 'Password berhasil diperbarui dan sesi diamankan.', tone: 'success' });
      toast.success('Password berhasil diperbarui.');
    } catch (error) {
      setPwdMsg({ text: parseApiError(error).message, tone: 'danger' });
    } finally {
      setPwdLoading(false);
    }
  };

  return createPortal(
    <div className="profile-modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="profile-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="profile-modal-head">
          <div className="profile-modal-user">
            <UserAvatar name={user.name} photoUrl={currentPhotoUrl} size="md" />
            <div style={{ minWidth: 0 }}>
              <h2 id="profile-modal-title" className="profile-modal-title">
                Pengaturan Akun
              </h2>
              <div className="profile-modal-sub">
                {user.name} • {user.email}
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup pengaturan akun">
            <X size={18} />
          </button>
        </div>

        {/* Tab Navigasi (Foto Profil | Ganti Password) */}
        <div className="profile-modal-tabs" role="tablist" aria-label="Tab pengaturan akun">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'photo'}
            className={cn('profile-modal-tab', activeTab === 'photo' && 'is-active')}
            onClick={() => setActiveTab('photo')}
          >
            <Camera size={15} />
            Foto Profil
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'password'}
            className={cn('profile-modal-tab', activeTab === 'password' && 'is-active')}
            onClick={() => {
              setActiveTab('password');
              setTimeout(() => currentPwdRef.current?.focus(), 60);
            }}
          >
            <KeyRound size={15} />
            Ganti Password
          </button>
        </div>

        {/* Body Modal */}
        <div className="profile-modal-body">
          {activeTab === 'photo' ? (
            <div className="stack" style={{ gap: 18 }}>
              {/* Info Identitas Singkat */}
              <div className="profile-photo-stage">
                <div className="profile-photo-avatar-wrap">
                  <button
                    type="button"
                    className={cn('profile-photo-trigger', hasPhoto && 'can-zoom')}
                    onClick={() => {
                      if (hasPhoto) setShowLightbox(true);
                      else fileInputRef.current?.click();
                    }}
                    title={hasPhoto ? 'Klik untuk memperbesar foto profil' : 'Klik untuk unggah foto profil'}
                  >
                    <UserAvatar name={user.name} photoUrl={currentPhotoUrl} size="xl" />
                    {uploadingPhoto ? (
                      <span className="profile-photo-overlay is-busy">
                        <Spinner size={22} />
                      </span>
                    ) : hasPhoto ? (
                      <span className="profile-photo-overlay">
                        <ZoomIn size={20} />
                      </span>
                    ) : (
                      <span className="profile-photo-overlay">
                        <Camera size={20} />
                      </span>
                    )}
                  </button>
                </div>

                <div className="profile-photo-meta">
                  <div className="profile-photo-name">{user.name}</div>
                  <div className="profile-photo-role">
                    {user.role_label}
                    {user.prodi ? ` • ${user.prodi.jenjang} ${user.prodi.nama}` : ''}
                  </div>
                  <div className="profile-photo-hint">
                    JPG, PNG, atau WEBP hingga 10 MB (min. 100×100 px). Otomatis di-crop 1:1 &amp; dikompresi ≤ 150 KB.
                  </div>
                </div>
              </div>

              {photoError ? (
                <Alert tone="danger" icon={AlertCircle}>
                  {photoError}
                </Alert>
              ) : null}

              {photoSuccess ? (
                <Alert tone="success" icon={CheckCircle2}>
                  {photoSuccess}
                </Alert>
              ) : null}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => handleFileSelected(event.target.files?.[0])}
              />

              {confirmDelete ? (
                <div className="profile-delete-confirm">
                  <span>Hapus foto profil saat ini dan kembali ke inisial nama?</span>
                  <div className="row" style={{ gap: 8 }}>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirmDelete(false)}
                      disabled={uploadingPhoto}
                    >
                      Batal
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      icon={Trash2}
                      loading={uploadingPhoto}
                      onClick={handleDeletePhoto}
                    >
                      Ya, Hapus
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="profile-photo-actions">
                  <Button
                    type="button"
                    icon={Upload}
                    loading={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {hasPhoto ? 'Ganti Foto Profil' : 'Unggah Foto Profil'}
                  </Button>
                  {hasPhoto ? (
                    <Button
                      type="button"
                      variant="outline-danger"
                      icon={Trash2}
                      disabled={uploadingPhoto}
                      onClick={() => setConfirmDelete(true)}
                    >
                      Hapus Foto
                    </Button>
                  ) : null}
                </div>
              )}
            </div>
          ) : (
            <form className="stack" style={{ gap: 15 }} onSubmit={handlePasswordSubmit} noValidate>
              {pwdMsg ? (
                <Alert tone={pwdMsg.tone} icon={pwdMsg.tone === 'success' ? ShieldCheck : AlertCircle}>
                  {pwdMsg.text}
                </Alert>
              ) : null}

              <div className="field">
                <label className="field-label" htmlFor="modal-current-password">
                  Password Saat Ini <span className="req">*</span>
                </label>
                <div className="input-wrap">
                  <span className="input-icon">
                    <Lock size={16} />
                  </span>
                  <input
                    ref={currentPwdRef}
                    id="modal-current-password"
                    type={showCurrent ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: 44 }}
                    placeholder="Masukkan password saat ini"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowCurrent((v) => !v)}
                    aria-label={showCurrent ? 'Sembunyikan password saat ini' : 'Lihat password saat ini'}
                  >
                    {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="modal-new-password">
                  Password Baru <span className="req">*</span>
                </label>
                <div className="input-wrap">
                  <span className="input-icon">
                    <KeyRound size={16} />
                  </span>
                  <input
                    id="modal-new-password"
                    type={showNew ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: 44 }}
                    placeholder="Minimal 8 karakter"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label={showNew ? 'Sembunyikan password baru' : 'Lihat password baru'}
                  >
                    {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {newPassword.length > 0 ? (
                  <span className={cn('profile-pwd-hint', isLengthOk ? 'is-ok' : 'is-warn')}>
                    {isLengthOk ? 'Minimal 8 karakter terpenuhi' : `Kurang ${8 - newPassword.length} karakter lagi`}
                  </span>
                ) : null}
              </div>

              <div className="field">
                <label className="field-label" htmlFor="modal-confirm-password">
                  Konfirmasi Password Baru <span className="req">*</span>
                </label>
                <div className="input-wrap">
                  <span className="input-icon">
                    <KeyRound size={16} />
                  </span>
                  <input
                    id="modal-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: 44 }}
                    placeholder="Ulangi password baru"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? 'Sembunyikan konfirmasi password' : 'Lihat konfirmasi password'}
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {confirmPassword.length > 0 ? (
                  <span className={cn('profile-pwd-hint', isMatch ? 'is-ok' : 'is-err')}>
                    {isMatch ? 'Konfirmasi password cocok' : 'Konfirmasi password belum cocok'}
                  </span>
                ) : null}
              </div>

              <div className="profile-modal-actions">
                <Button type="button" variant="secondary" onClick={onClose} disabled={pwdLoading}>
                  Tutup
                </Button>
                <Button type="submit" icon={Check} loading={pwdLoading} disabled={!canSubmitPwd}>
                  Simpan Password
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Footer Modal: Pintasan Keluar (sangat membantu di Mobile) */}
        {onLogout ? (
          <div className="profile-modal-foot">
            <span className="muted" style={{ fontSize: 12 }}>
              Masuk sebagai <strong>{user.role_label}</strong>
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: 'var(--danger)' }}
              onClick={() => {
                onClose();
                onLogout();
              }}
            >
              <LogOut size={14} /> Keluar Akun
            </button>
          </div>
        ) : null}
      </div>

      {/* Lightbox Pratinjau Foto Profil */}
      {showLightbox && currentPhotoUrl ? (
        <div
          className="profile-lightbox-backdrop"
          onClick={(event) => {
            event.stopPropagation();
            setShowLightbox(false);
          }}
          role="presentation"
        >
          <div className="profile-lightbox" onClick={(event) => event.stopPropagation()}>
            <div className="profile-lightbox-head">
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>Pratinjau Foto Profil</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {user.name}
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowLightbox(false)}
                aria-label="Tutup pratinjau"
              >
                <X size={17} />
              </button>
            </div>
            <div className="profile-lightbox-frame">
              <img src={currentPhotoUrl} alt={`Foto profil ${user.name}`} />
            </div>
            <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
              <Button
                type="button"
                size="sm"
                icon={Camera}
                onClick={() => {
                  setShowLightbox(false);
                  fileInputRef.current?.click();
                }}
              >
                Ganti Foto
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowLightbox(false)}>
                Tutup
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
