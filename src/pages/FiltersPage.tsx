import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Check, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import type { LanguageFilter, NhTag } from '@shared/types';
import { useReader } from '@/context/ReaderContext';
import styles from './Pages.module.scss';

export const FiltersPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    saveFilterProfile,
    applyFilterProfile,
    renameFilterProfile,
    deleteFilterProfile,
    auth,
    refreshAuth,
    excludeTagHard,
    removeExcludedTag,
    t,
  } = useReader();
  const f = settings.filters;
  const profiles = settings.filterProfiles || [];
  const activeProfile = profiles.find((p) => p.id === settings.activeFilterProfileId) || null;

  const [tagQuery, setTagQuery] = useState('');
  const [tagResults, setTagResults] = useState<NhTag[]>([]);
  const [keywordsText, setKeywordsText] = useState((f.mutedKeywords || []).join(', '));
  const [syncMsg, setSyncMsg] = useState('');
  const [profileName, setProfileName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  useEffect(() => {
    setKeywordsText((f.mutedKeywords || []).join(', '));
  }, [f.mutedKeywords]);

  useEffect(() => {
    const clean = tagQuery.trim();
    if (clean.length < 2) {
      setTagResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void window.nh.api
        .autocompleteTags(clean, null, 12)
        .then(setTagResults)
        .catch(() => setTagResults([]));
    }, 220);
    return () => clearTimeout(timer);
  }, [tagQuery]);

  const handleSyncAccountBlacklist = async () => {
    setSyncMsg('');
    try {
      const synced = await window.nh.auth.syncBlacklist();
      await refreshAuth();
      const existing = new Map(f.excludedTags.map((x) => [x.id, x]));
      for (const tag of synced) {
        existing.set(tag.id, { id: tag.id, type: tag.type, name: tag.name, slug: tag.slug });
      }
      await updateSettings({ filters: { ...f, excludedTags: Array.from(existing.values()) } });
      setSyncMsg(`Synced ${synced.length} tag(s) from your nhentai account blacklist.`);
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className={styles.page}>
      <div>
        <h2 className={styles.heading}>{t('filters.title')}</h2>
        <p className={styles.subtext}>{t('filters.subtitle')}</p>
      </div>

      {/* Named Filter Profiles */}
      <div className={styles.panel}>
        <div className={styles.rowBetween}>
          <div>
            <h3 className={styles.panelTitle}>Named Filter Profiles</h3>
            <p className={styles.subtext}>
              Save and switch between custom Hard-Filter presets (excluded tags, language, page bounds, and muted keywords).
            </p>
          </div>
          {activeProfile && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm}`}
              onClick={() => void saveFilterProfile(activeProfile.name, activeProfile.id)}
            >
              <Check size={13} />
              Update &ldquo;{activeProfile.name}&rdquo;
            </button>
          )}
        </div>

        <form
          className={styles.toolbar}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!profileName.trim()) return;
            await saveFilterProfile(profileName.trim());
            setProfileName('');
          }}
        >
          <input
            type="text"
            className={`${styles.input} ${styles.inputGrow}`}
            placeholder="Save current rules as new profile (e.g. English Clean, Short Stories)..."
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
          />
          <button type="submit" className={styles.btnPrimary}>
            <BookmarkPlus size={14} />
            Save Profile
          </button>
        </form>

        {profiles.length > 0 && (
          <div className={styles.tagList}>
            {profiles.map((prof) => {
              const isActive = prof.id === settings.activeFilterProfileId;
              if (renamingId === prof.id) {
                return (
                  <form
                    key={prof.id}
                    className={styles.toolbar}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (renameText.trim()) await renameFilterProfile(prof.id, renameText.trim());
                      setRenamingId(null);
                    }}
                  >
                    <input
                      type="text"
                      className={styles.input}
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      autoFocus
                    />
                    <button type="submit" className={`${styles.btn} ${styles.btnSm}`}>
                      <Check size={12} />
                    </button>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSm}`}
                      onClick={() => setRenamingId(null)}
                    >
                      <X size={12} />
                    </button>
                  </form>
                );
              }
              return (
                <span
                  key={prof.id}
                  className={styles.tagChip}
                  style={
                    isActive
                      ? { borderColor: '#ed2553', background: 'rgba(237, 37, 83, 0.16)' }
                      : undefined
                  }
                >
                  <button
                    type="button"
                    className={styles.tagChipBtn}
                    onClick={() => void applyFilterProfile(prof.id)}
                  >
                    {prof.name} ({prof.filters.excludedTags.length} tags)
                  </button>
                  <button
                    type="button"
                    className={styles.tagExcludeBtn}
                    title="Rename profile"
                    onClick={() => {
                      setRenamingId(prof.id);
                      setRenameText(prof.name);
                    }}
                  >
                    <Pencil size={11} />
                  </button>
                  <button
                    type="button"
                    className={styles.tagExcludeBtn}
                    title="Delete profile"
                    onClick={() => void deleteFilterProfile(prof.id)}
                  >
                    <Trash2 size={11} />
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className={styles.panel}>
        <label className={styles.rowBetween} style={{ cursor: 'pointer' }}>
          <span>{t('filters.hardHideToggle')}</span>
          <input
            type="checkbox"
            checked={f.hardHideBlacklisted}
            onChange={(e) => void updateSettings({ filters: { ...f, hardHideBlacklisted: e.target.checked } })}
          />
        </label>

        <label className={styles.rowBetween} style={{ cursor: 'pointer' }}>
          <span>{t('filters.syncAccountToggle')}</span>
          <input
            type="checkbox"
            checked={f.syncWithAccountBlacklist}
            onChange={(e) => void updateSettings({ filters: { ...f, syncWithAccountBlacklist: e.target.checked } })}
          />
        </label>

        {auth.isAuthenticated && (
          <div className={styles.rowBetween}>
            <span style={{ fontSize: '0.82rem', color: '#a5b1c8' }}>
              {syncMsg || `Account blacklist IDs active: ${auth.accountBlacklistIds.length}`}
            </span>
            <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={() => void handleSyncAccountBlacklist()}>
              <RefreshCw size={13} />
              {t('filters.syncNow')}
            </button>
          </div>
        )}
      </div>

      <div className={styles.panel}>
        <h3 className={styles.panelTitle}>{t('filters.excludedTags', { count: f.excludedTags.length })}</h3>
        <div className={styles.autocompleteWrap}>
          <input
            type="text"
            className={styles.input}
            style={{ width: '100%' }}
            placeholder={t('filters.addTagPlaceholder')}
            value={tagQuery}
            onChange={(e) => setTagQuery(e.target.value)}
          />
          {tagResults.length > 0 && (
            <div className={styles.autocompleteMenu}>
              {tagResults.map((tag) => (
                <button
                  key={`${tag.type}-${tag.id}`}
                  type="button"
                  className={styles.autocompleteItem}
                  onClick={async () => {
                    await excludeTagHard({ id: tag.id, type: tag.type, name: tag.name, slug: tag.slug });
                    setTagQuery('');
                    setTagResults([]);
                  }}
                >
                  <span>
                    <strong style={{ color: '#ed2553', marginInlineEnd: 6 }}>{tag.type}:</strong>
                    {tag.name}
                  </span>
                  <span style={{ color: '#6c7a96' }}>{tag.count?.toLocaleString()}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {f.excludedTags.length === 0 ? (
          <div style={{ color: '#6c7a96', fontSize: '0.84rem' }}>{t('filters.noExcludedTags')}</div>
        ) : (
          <div className={styles.tagList}>
            {f.excludedTags.map((tag) => (
              <span key={tag.id} className={styles.tagChip}>
                <span className={styles.tagChipBtn}>
                  {tag.type}:{tag.name}
                </span>
                <button type="button" className={styles.tagExcludeBtn} onClick={() => void removeExcludedTag(tag.id)}>
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className={styles.panel}>
        <div className={styles.rowBetween}>
          <label>{t('filters.languageLabel')}</label>
          <select
            className={styles.select}
            value={f.requiredLanguage}
            onChange={(e) =>
              void updateSettings({ filters: { ...f, requiredLanguage: e.target.value as LanguageFilter } })
            }
          >
            <option value="all">{t('filters.language.all')}</option>
            <option value="english">{t('filters.language.english')}</option>
            <option value="japanese">{t('filters.language.japanese')}</option>
            <option value="chinese">{t('filters.language.chinese')}</option>
          </select>
        </div>

        <div className={styles.toolbar}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{t('filters.minPages')}</span>
            <input
              type="number"
              min={0}
              className={styles.input}
              style={{ width: 96 }}
              value={f.minPages}
              onChange={(e) => void updateSettings({ filters: { ...f, minPages: Math.max(0, Number(e.target.value) || 0) } })}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{t('filters.maxPages')}</span>
            <input
              type="number"
              min={0}
              className={styles.input}
              style={{ width: 96 }}
              value={f.maxPages}
              onChange={(e) => void updateSettings({ filters: { ...f, maxPages: Math.max(0, Number(e.target.value) || 0) } })}
            />
          </label>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label>{t('filters.mutedKeywords')}</label>
          <div className={styles.toolbar}>
            <input
              type="text"
              className={`${styles.input} ${styles.inputGrow}`}
              placeholder={t('filters.mutedPlaceholder')}
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
            />
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => {
                const list = keywordsText
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                void updateSettings({ filters: { ...f, mutedKeywords: list } });
              }}
            >
              {t('common.save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
