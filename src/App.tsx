import React from 'react';
import { ShellLayout } from './components/ShellLayout';
import { ReaderProvider, useReader } from './context/ReaderContext';
import { DiscoverPage } from './pages/DiscoverPage';
import { FiltersPage } from './pages/FiltersPage';
import { GalleryDetailPage } from './pages/GalleryDetailPage';
import { LibraryPage } from './pages/LibraryPage';
import { ReaderPage } from './pages/ReaderPage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';

const ActiveView: React.FC = () => {
  const { route } = useReader();

  switch (route.view) {
    case 'discover':
      return <DiscoverPage />;
    case 'search':
      return <SearchPage initialQuery={route.query} initialTagId={route.tagId} initialTagLabel={route.tagLabel} />;
    case 'detail':
      return <GalleryDetailPage galleryId={route.galleryId} />;
    case 'reader':
      return <ReaderPage gallery={route.gallery} startPage={route.startPage} />;
    case 'library':
      return <LibraryPage initialTab={route.tab} />;
    case 'filters':
      return <FiltersPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <DiscoverPage />;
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
