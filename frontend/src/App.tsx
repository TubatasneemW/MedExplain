import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useAuth } from "./store/auth";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import DocumentView from "./pages/DocumentView";
import DictionaryPage from "./pages/DictionaryPage";
import ComparePage from "./pages/ComparePage";
import SettingsPage from "./pages/SettingsPage";
import NotFound from "./pages/NotFound";

function Page({ children }: { children: ReactNode }) {
  const location = useLocation();
  return (
    <motion.main
      key={location.pathname}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.main>
  );
}

function Protected({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (!user) return <Navigate to="/auth/login" replace />;
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (user) return <Navigate to="/app" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Page><Landing /></Page>} />
      <Route path="/auth/login" element={<Page><PublicOnly><Login /></PublicOnly></Page>} />
      <Route path="/auth/register" element={<Page><PublicOnly><Register /></PublicOnly></Page>} />
      <Route path="/app" element={<Page><Protected><Dashboard /></Protected></Page>} />
      <Route path="/app/documents/:id" element={<Page><Protected><DocumentView /></Protected></Page>} />
      <Route path="/app/dictionary" element={<Page><Protected><DictionaryPage /></Protected></Page>} />
      <Route path="/app/compare" element={<Page><Protected><ComparePage /></Protected></Page>} />
      <Route path="/app/settings" element={<Page><Protected><SettingsPage /></Protected></Page>} />
      <Route path="*" element={<Page><NotFound /></Page>} />
    </Routes>
  );
}
