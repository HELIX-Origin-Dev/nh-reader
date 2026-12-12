import React, { useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Download,
  Eye,
  EyeOff,
  Filter,
  Heart,
  History,
  LayoutDashboard,
  Lock,
  Minus,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Shuffle,
  Square,
  User,
  X,
} from 'lucide-react';
import { DownloadQueueDrawer } from '@/components/DownloadQueueDrawer';
import { useReader } from '@/context/ReaderContext';
import styles from './ShellLayout.module.scss';

export const ShellLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    navigate,
    goBack,
    canGoBack,
    settings,
    updateSettings,
    auth,
    verifyCloudflare,
    library,
    adshield,
    downloads,
    setQueueDrawerOpen,
    locked,
    unlockPin,
    t,
  } = useReader();

  const [searchInput, setSearchInput] = useState('');
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinErr, setPinErr] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim();
    const codeMatch = raw.match(/^#?(\d{3,7})$/);
    if (codeMatch) {
      navigate({ view: 'detail', galleryId: Number(codeMatch[1]) });
      return;
    }
    navigate({ view: 'search', query: raw });
  };

  const handleRandom = async () => {
    try {
      const g = await window.nh.api.getRandom();
      navigate({ view: 'detail', galleryId: g.id });
    } catch {
      navigate({ view: 'discover' });
    }
  };

  if (locked) {
    return (
      <div className={styles.pinOverlay}>
        <form
          className={styles.pinCard}
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await unlockPin(pinAttempt);
            if (!ok) setPinErr(true);
          }}
        >
          <div className={styles.pinHeader}>
            <img
              src="./icons/icon-128x128.png"
              alt="NH Reader"
              className={styles.pinLogo}
              draggable={false}
            />
            <span className={styles.pinLockBadge}>
              <Lock size={14} />
            </span>
          </div>
          <h2 style={{ margin: 0 }}>{t('pin.unlockTitle')}</h2>
          <p style={{ margin: 0, color: '#a5b1c8' }}>{t('pin.unlockSubtitle')}</p>
          <input
            type="password"
            className={styles.pinInput}
            value={pinAttempt}
            onChange={(e) => {
              setPinAttempt(e.target.value);
              setPinErr(false);
            }}
            autoFocus
          />
          {pinErr && <div className={styles.pinError}>{t('pin.invalid')}</div>}
          <button type="submit" className={styles.pinSubmit}>
            {t('pin.unlockBtn')}
          </button>
        </form>
      </div>
    );
  }

  // Distraction-free full-bleed Reader mode hides sidebar & topbar
  if (route.view === 'reader') {
    return <div className={styles.shell}>{children}</div>;
  }

  const totalExcluded =
    settings.filters.excludedTags.length +
    (settings.filters.syncWithAccountBlacklist ? auth.accountBlacklistIds.length : 0);
  const queueJobs = Object.values(downloads);
  const activeQueueCount = queueJobs.filter(
    (j) => j.status === 'queued' || j.status === 'downloading' || j.status === 'packing' || j.status === 'retrying'
  ).length;

  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <div className={styles.topLeft}>
          <button
            type="button"
            className={styles.brand}
            onClick={() => navigate({ view: 'dashboard' })}
            title={t('nav.dashboard')}
          >
            <img
              src="./icons/icon-64x64.png"
              alt={t('app.name')}
              className={styles.brandIcon}
              draggable={false}
            />
            <span>{t('app.name')}</span>
          </button>
          <button type="button" className={styles.iconBtn} onClick={goBack} disabled={!canGoBack} title={t('common.back')}>
            <ArrowLeft size={15} />
          </button>
        </div>

        <div className={styles.topCenter}>
          <form className={styles.searchForm} onSubmit={handleSearch}>
            <Search size={14} className={styles.searchIcon} />
            <input
              type="search"
              className={styles.searchInput}
              placeholder={t('topbar.searchPlaceholder')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </form>
        </div>

        <div className={styles.topRight}>
          {auth.cloudflareRequired && (
            <button type="button" className={`${styles.pillBtn} ${styles.pillWarn}`} onClick={() => void verifyCloudflare()}>
              <ShieldAlert size={13} />
              {t('topbar.cloudflareNeeded')}
            </button>
          )}
          <button
            type="button"
            className={`${styles.pillBtn} ${settings.sfwBlur ? styles.pillBlurOn : ''}`}
            onClick={() => void updateSettings({ sfwBlur: !settings.sfwBlur })}
          >
            {settings.sfwBlur ? <EyeOff size={13} /> : <Eye size={13} />}
            {settings.sfwBlur ? t('topbar.blurOn') : t('topbar.blurOff')}
          </button>
          <button
            type="button"
            className={`${styles.pillBtn} ${activeQueueCount > 0 ? styles.pillBlurOn : ''}`}
            onClick={() => setQueueDrawerOpen(true)}
            title="Open Download Queue Drawer"
          >
            <Download size={13} />
            Queue ({activeQueueCount > 0 ? activeQueueCount : queueJobs.length})
          </button>
          <button
            type="button"
            className={`${styles.pillBtn} ${adshield.enabled ? styles.pillAdShield : ''}`}
            onClick={() => navigate({ view: 'settings' })}
          >
            <Shield size={13} />
            {t('topbar.adshield', { count: adshield.blockedCount })}
          </button>
          <button type="button" className={styles.pillBtn} onClick={() => navigate({ view: 'settings' })}>
            <User size={13} />
            {auth.isAuthenticated && auth.user ? auth.user.username : t('topbar.signIn')}
          </button>
          <div className={styles.winControls}>
            <button type="button" className={styles.winBtn} onClick={() => void window.nh.window.minimize()}>
              <Minus size={14} />
            </button>
            <button type="button" className={styles.winBtn} onClick={() => void window.nh.window.maximize()}>
              <Square size={12} />
            </button>
            <button type="button" className={`${styles.winBtn} ${styles.winClose}`} onClick={() => void window.nh.window.close()}>
              <X size={14} />
            </button>
          </div>
        </div>
      </header>

      <div className={styles.workspace}>
        <aside className={styles.sidebar}>
          <div className={styles.navGroup}>
            <div className={styles.navSection}>{t('nav.section.browse')}</div>
            <button
              type="button"
              className={`${styles.navItem} ${route.view === 'dashboard' ? styles.navActive : ''}`}
              onClick={() => navigate({ view: 'dashboard' })}
            >
              <LayoutDashboard size={16} />
              {t('nav.dashboard')}
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${route.view === 'discover' ? styles.navActive : ''}`}
              onClick={() => navigate({ view: 'discover' })}
            >
              <Compass size={16} />
              {t('nav.discover')}
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${route.view === 'search' ? styles.navActive : ''}`}
              onClick={() => navigate({ view: 'search' })}
            >
              <Search size={16} />
              {t('nav.search')}
            </button>
            <button type="button" className={styles.navItem} onClick={() => void handleRandom()}>
              <Shuffle size={16} />
              {t('nav.random')}
            </button>
          </div>

          <div className={styles.navGroup}>
            <div className={styles.navSection}>{t('nav.section.library')}</div>
            <button
              type="button"
              className={`${styles.navItem} ${
                route.view === 'library' && (route.tab === 'accountFavs' || route.tab === 'localFavs' || !route.tab)
                  ? styles.navActive
                  : ''
              }`}
              onClick={() => navigate({ view: 'library', tab: auth.isAuthenticated ? 'accountFavs' : 'localFavs' })}
            >
              <Heart size={16} />
              {t('nav.favorites')}
              <span className={styles.navCount}>{library.localFavorites.length}</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${route.view === 'library' && route.tab === 'history' ? styles.navActive : ''}`}
              onClick={() => navigate({ view: 'library', tab: 'history' })}
            >
              <History size={16} />
              {t('nav.history')}
              <span className={styles.navCount}>{library.history.length}</span>
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${route.view === 'library' && route.tab === 'downloads' ? styles.navActive : ''}`}
              onClick={() => navigate({ view: 'library', tab: 'downloads' })}
            >
              <Download size={16} />
              {t('nav.downloads')}
              <span className={styles.navCount}>{library.downloads.length}</span>
            </button>
          </div>

          <div className={styles.navGroup}>
            <div className={styles.navSection}>{t('nav.section.system')}</div>
            <button
              type="button"
              className={`${styles.navItem} ${route.view === 'filters' ? styles.navActive : ''}`}
              onClick={() => navigate({ view: 'filters' })}
            >
              <Filter size={16} />
              {t('nav.filters')}
              {totalExcluded > 0 && <span className={styles.navCount}>{totalExcluded}</span>}
            </button>
            <button
              type="button"
              className={`${styles.navItem} ${route.view === 'settings' ? styles.navActive : ''}`}
              onClick={() => navigate({ view: 'settings' })}
            >
              <Settings size={16} />
              {t('nav.settings')}
            </button>
          </div>
        </aside>

        <main id="nh-scroll" className={styles.content}>{children}</main>
      </div>
      <DownloadQueueDrawer />
    </div>
  );
};
