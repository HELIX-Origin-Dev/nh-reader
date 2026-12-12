import React from 'react';
import { ShellLayout } from './components/ShellLayout';
import { ReaderProvider, useReader } from './context/ReaderContext';
import { DashboardPage } from './pages/DashboardPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { FiltersPage } from './pages/FiltersPage';
import { GalleryDetailPage } from './pages/GalleryDetailPage';
import { LibraryPage } from './pages/LibraryPage';
import { ReaderPage } from './pages/ReaderPage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';

const ActiveView: React.FC = () => {
  const { route, routeUid } = useReader();
  // Keying by history-entry uid forces a fresh mount per entry, so each
  // page initializes from its own saved view state on Back.
  const key = routeUid;

  switch (route.view) {
    case 'dashboard':
      return <DashboardPage key={key} />;
    case 'discover':
      return <DiscoverPage key={key} />;
    case 'search':
      return (
        <SearchPage
          key={key}
          initialQuery={route.query}
          initialTagId={route.tagId}
          initialTagLabel={route.tagLabel}
        />
      );
    case 'detail':
      return <GalleryDetailPage key={key} galleryId={route.galleryId} />;
    case 'reader':
      return <ReaderPage key={key} gallery={route.gallery} startPage={route.startPage} />;
    case 'library':
      return <LibraryPage key={key} initialTab={route.tab} />;
    case 'filters':
      return <FiltersPage key={key} />;
    case 'settings':
      return <SettingsPage key={key} />;
    default:
      return <DiscoverPage key={key} />;
  }
};

export const App: React.FC = () => (
  <ReaderProvider>
    <ShellLayout>
      <ActiveView />
    </ShellLayout>
  </ReaderProvider>
);

export default App;
