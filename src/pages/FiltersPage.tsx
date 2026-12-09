import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import type { LanguageFilter, NhTag } from '@shared/types';
import { useReader } from '@/context/ReaderContext';
import styles from './Pages.module.scss';

export const FiltersPage: React.FC = () => {
  const { settings, updateSettings, auth, refreshAuth, excludeTagHard, removeExcludedTag, t } = useReader();
  const f = settings.filters;

  const [tagQuery, setTagQuery] = useState('');
  const [tagResults, setTagResults] = useState<NhTag[]>([]);
  const [keywordsText, setKeywordsText] = useState((f.mutedKeywords || []).join(', '));
  const [syncMsg, setSyncMsg] = useState('');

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
