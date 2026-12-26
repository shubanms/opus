import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { CalendarCheck, Dumbbell, Settings, TrendingDown } from 'lucide-react';
import TodayPage from './pages/TodayPage.jsx';
import GymPage from './pages/GymPage.jsx';
import ProgressPage from './pages/ProgressPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import Toast from './components/Toast.jsx';
import { useAutoBackup } from './hooks/useBackup.js';

const TABS = [
  { to: '/', label: 'Today', Icon: CalendarCheck },
  { to: '/gym', label: 'Gym', Icon: Dumbbell },
  { to: '/progress', label: 'Progress', Icon: TrendingDown },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

export default function App() {
  useAutoBackup();
  return (
    <>
      <main>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/gym" element={<GymPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          {/* Links and home-screen shortcuts from older versions. */}
          <Route path="/workout" element={<Navigate to="/gym" replace />} />
          <Route path="/history" element={<Navigate to="/gym" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabs">
        {TABS.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end>
            <Icon size={22} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <Toast />
    </>
  );
}
