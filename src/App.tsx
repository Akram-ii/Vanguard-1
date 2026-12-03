import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { TimetablePage } from './pages/TimetablePage';
import { AttendancePage } from './pages/AttendancePage';
import { StudentAbsencesPage } from './pages/StudentAbsencesPage';
import { JustificationsPage } from './pages/JustificationsPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { AuditPage } from './pages/AuditPage';
import { LoginPage } from './pages/LoginPage';
import { ScanPage } from './pages/ScanPage';

export default function App() {
  const { user, claims, loading, error } = useAuth();

  if (loading) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress aria-label="Chargement de la session" />
      </Box>
    );
  }

  if (!user || !claims) {
    return <LoginPage />;
  }

  if (error) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route path="scan" element={<ScanPage />} />
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="emploi-du-temps" element={<TimetablePage />} />
        <Route path="seances/:id/appel" element={<AttendancePage />} />
        <Route path="mes-absences" element={<StudentAbsencesPage />} />
        <Route path="justificatifs" element={<JustificationsPage />} />
        <Route path="ressources" element={<ResourcesPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
