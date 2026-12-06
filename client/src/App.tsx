import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LoadingState } from './components/StateFeedback';
import { AuthProvider } from './components/AuthProvider';
import { HomePage } from './pages/HomePage';

// Подгружаем страницы лениво (lazy), чтобы первый экран открывался быстро
const TutorsCatalogPage = lazy(() =>
  import('./pages/TutorsCatalogPage').then((m) => ({ default: m.TutorsCatalogPage })),
);
const TutorProfilePage = lazy(() =>
  import('./pages/TutorProfilePage').then((m) => ({ default: m.TutorProfilePage })),
);
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const TutorDashboardPage = lazy(() =>
  import('./pages/TutorDashboardPage').then((m) => ({ default: m.TutorDashboardPage })),
);
const TutorSchedulePage = lazy(() =>
  import('./pages/TutorSchedulePage').then((m) => ({ default: m.TutorSchedulePage })),
);
const TutorStudentsPage = lazy(() =>
  import('./pages/TutorStudentsPage').then((m) => ({ default: m.TutorStudentsPage })),
);
const StudentDetailPage = lazy(() =>
  import('./pages/StudentDetailPage').then((m) => ({ default: m.StudentDetailPage })),
);
const StudentCabinetPage = lazy(() =>
  import('./pages/StudentCabinetPage').then((m) => ({ default: m.StudentCabinetPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<LoadingState label="Загружаем страницу..." />}>
          {/* Карта маршрутов сайта: какой URL какую страницу показывает */}
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/tutors" element={<TutorsCatalogPage />} />
              <Route path="/tutors/:id" element={<TutorProfilePage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/tutor/dashboard" element={<TutorDashboardPage />} />
              <Route path="/tutor/schedule" element={<TutorSchedulePage />} />
              <Route path="/tutor/students" element={<TutorStudentsPage />} />
              <Route path="/tutor/students/:id" element={<StudentDetailPage />} />
              <Route path="/student/cabinet" element={<StudentCabinetPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
