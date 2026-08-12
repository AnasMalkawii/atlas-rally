import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { LoadingState } from '@/components/ui';
import { isSupabaseConfigured } from '@/lib/supabase';
import { HomeScreen } from '@/features/home/HomeScreen';
import { SetupRequired } from '@/features/home/SetupRequired';

// The room route pulls in MapLibre, MapillaryJS and the whole match UI. Keeping
// it lazy means the landing page - the only thing most visitors ever see -
// stays a small, fast bundle.
const RoomScreen = lazy(() =>
  import('@/features/room/RoomScreen').then((m) => ({ default: m.RoomScreen })),
);

export function App() {
  // Fail loudly and helpfully rather than rendering a blank page when someone
  // clones the repo and runs `npm run dev` before writing a .env file.
  if (!isSupabaseConfigured) {
    return <SetupRequired />;
  }

  return (
    <ErrorBoundary label="app">
      <BrowserRouter>
        <Suspense fallback={<LoadingState label="Loading the map room" />}>
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/r/:code" element={<RoomScreen />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
