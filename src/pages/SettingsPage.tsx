import React, { useState } from 'react';
import { ExternalLink, FolderOpen, KeyRound, LogOut, Shield, ShieldCheck } from 'lucide-react';
import type { ReaderFit, ReaderMode, SupportedLocale } from '@shared/types';
import { useReader } from '@/context/ReaderContext';
import { LOCALE_CATALOG } from '@/i18n';
import styles from './Pages.module.scss';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    auth,
    loginWithApiKey,
    openApiKeysPage,
    logout,
    verifyCloudflare,
    adshield,
    toggleAdShield,
    t,
  } = useReader();

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [pinInput, setPinInput] = useState('');

  return (
    <div className={styles.page}>
      <h2 className={styles.heading}>{t('settings.title')}</h2>

      {/* Account & Cloudflare */}
      <section className={styles.panel}>
        <h3 className={styles.panelTitle}>{t('settings.accountSection')}</h3>
        <div className={styles.rowBetween}>
          <span style={{ color: '#a5b1c8' }}>
            {auth.isAuthenticated && auth.user
              ? t('settings.signedInAs', { username: auth.user.username, method: 'API Key' })
              : t('settings.notSignedIn')}
          </span>
          <div className={styles.actionRow}>
            <button type="button" className={styles.btn} onClick={() => void openApiKeysPage()}>
              <ExternalLink size={14} />
              {t('settings.openApiKeysPage')}
            </button>
            {auth.isAuthenticated && (
              <button type="button" className={styles.btn} onClick={() => void logout()}>
                <LogOut size={14} />
                {t('settings.logout')}
              </button>
            )}
            <button
              type="button"
              className={styles.btn}
              onClick={async () => {
                const ok = await verifyCloudflare();
                setAuthMessage(ok ? 'Cloudflare session verified cleanly.' : 'Verification cancelled or still pending.');
              }}
            >
              <ShieldCheck size={14} />
              {t('settings.cloudflareBtn')}
            </button>
          </div>
        </div>

        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
          onSubmit={async (e) => {
            e.preventDefault();
            setAuthMessage('');
            try {
              await loginWithApiKey(apiKeyInput);
              setApiKeyInput('');
              setAuthMessage('Connected nhentai Personal API Key cleanly.');
            } catch (err) {
              setAuthMessage(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          <label style={{ fontSize: '0.8rem', color: '#a5b1c8' }}>{t('settings.loginApiKeyLabel')}</label>
          <div className={styles.toolbar}>
            <input
              type="password"
              className={`${styles.input} ${styles.inputGrow}`}
              placeholder={t('settings.loginApiKeyPlaceholder')}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
            />
            <button type="submit" className={styles.btnPrimary}>
              <KeyRound size={14} />
              {t('settings.loginApiKeyBtn')}
            </button>
          </div>
        </form>
        {authMessage && <div style={{ fontSize: '0.82rem', color: '#38bdf8' }}>{authMessage}</div>}
      </section>

      {/* Hand-rolled i18n Locale Switcher */}
      <section className={styles.panel}>
        <div className={styles.rowBetween}>
          <div>
            <h3 className={styles.panelTitle}>{t('settings.languageSection')}</h3>
            <p className={styles.subtext}>{t('settings.languageDesc')}</p>
          </div>
          <select
            className={styles.select}
            value={settings.locale}
            onChange={(e) => void updateSettings({ locale: e.target.value as SupportedLocale })}
          >
            {LOCALE_CATALOG.map((loc) => (
              <option key={loc.code} value={loc.code}>
                {loc.nativeName} — {loc.englishName} ({loc.code})
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Reader Defaults */}
      <section className={styles.panel}>
        <h3 className={styles.panelTitle}>{t('settings.readerSection')}</h3>
        <div className={styles.toolbar}>
          <select
            className={styles.select}
            value={settings.reader.mode}
            onChange={(e) =>
              void updateSettings({ reader: { ...settings.reader, mode: e.target.value as ReaderMode } })
            }
          >
            <option value="single">{t('reader.mode.single')}</option>
            <option value="double">{t('reader.mode.double')}</option>
            <option value="webtoon">{t('reader.mode.webtoon')}</option>
          </select>
          <select
            className={styles.select}
            value={settings.reader.direction}
            onChange={(e) =>
              void updateSettings({
                reader: { ...settings.reader, direction: e.target.value as 'rtl' | 'ltr' },
              })
            }
          >
            <option value="rtl">{t('reader.dir.rtl')}</option>
            <option value="ltr">{t('reader.dir.ltr')}</option>
          </select>
          <select
            className={styles.select}
            value={settings.reader.fit}
            onChange={(e) =>
              void updateSettings({ reader: { ...settings.reader, fit: e.target.value as ReaderFit } })
            }
          >
            <option value="height">{t('reader.fit.height')}</option>
            <option value="width">{t('reader.fit.width')}</option>
            <option value="original">{t('reader.fit.original')}</option>
          </select>
        </div>
      </section>

      {/* Downloads */}
      <section className={styles.panel}>
        <h3 className={styles.panelTitle}>{t('settings.downloadsSection')}</h3>
        <div className={styles.rowBetween}>
          <span>{t('settings.downloadFormat')}</span>
          <select
            className={styles.select}
            value={settings.downloadFormat}
            onChange={(e) => void updateSettings({ downloadFormat: e.target.value as 'cbz' | 'folder' })}
          >
            <option value="cbz">CBZ Comic Archive (.cbz)</option>
            <option value="folder">Extracted Folder (images + metadata.json)</option>
          </select>
        </div>
        <div className={styles.rowBetween}>
          <span style={{ fontSize: '0.82rem', color: '#a5b1c8' }}>{settings.downloadDir}</span>
          <button
            type="button"
            className={styles.btn}
            onClick={async () => {
              const picked = await window.nh.settings.pickDownloadDir();
              if (picked) await updateSettings({ downloadDir: picked });
            }}
          >
            <FolderOpen size={14} />
            {t('settings.chooseFolder')}
          </button>
        </div>
      </section>

      {/* AdShield & Privacy */}
      <section className={styles.panel}>
        <h3 className={styles.panelTitle}>{t('settings.privacySection')}</h3>
        <label className={styles.rowBetween} style={{ cursor: 'pointer' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Shield size={15} color="#22c55e" />
            {t('settings.adshieldToggle')} — blocked: {adshield.blockedCount}
          </span>
          <input
            type="checkbox"
            checked={adshield.enabled}
            onChange={(e) => void toggleAdShield(e.target.checked)}
          />
        </label>

        <label className={styles.rowBetween} style={{ cursor: 'pointer' }}>
          <span>{t('settings.sfwBlurToggle')}</span>
          <input
            type="checkbox"
            checked={settings.sfwBlur}
            onChange={(e) => void updateSettings({ sfwBlur: e.target.checked })}
          />
        </label>

        <div className={styles.rowBetween}>
          <span>{t('settings.pinLabel')}</span>
          {settings.pinEnabled ? (
            <button
              type="button"
              className={styles.btn}
              onClick={async () => {
                await window.nh.settings.clearPin();
                await updateSettings({ pinEnabled: false });
              }}
            >
              {t('settings.pinClear')}
            </button>
          ) : (
            <div className={styles.toolbar}>
              <input
                type="password"
                className={styles.input}
                placeholder={t('settings.pinPlaceholder')}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
              />
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={async () => {
                  const ok = await window.nh.settings.setPin(pinInput);
                  if (ok) {
                    setPinInput('');
                    await updateSettings({ pinEnabled: true });
                  }
                }}
              >
                {t('settings.pinSet')}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
