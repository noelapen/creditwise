import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import { LoadingPanel } from './components/EditorialUI.jsx';

import Landing from './pages/Landing.jsx';
import Overview from './pages/Overview.jsx';
import MyBanks from './pages/MyBanks.jsx';
import Transactions from './pages/Transactions.jsx';
import PaymentRadar from './pages/PaymentRadar.jsx';
import CreditHealth from './pages/CreditHealth.jsx';
import CreditCoach from './pages/CreditCoach.jsx';
import WhatIfSimulator from './pages/WhatIfSimulator.jsx';
import Settings from './pages/Settings.jsx';

function ProtectedPage({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ maxWidth: 460, margin: '120px auto', padding: 20 }}>
        <LoadingPanel label="Restoring secure session…" />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/overview" element={<ProtectedPage><Overview /></ProtectedPage>} />
      <Route path="/banks" element={<ProtectedPage><MyBanks /></ProtectedPage>} />
      <Route path="/transactions" element={<ProtectedPage><Transactions /></ProtectedPage>} />
      <Route path="/payment-radar" element={<ProtectedPage><PaymentRadar /></ProtectedPage>} />
      <Route path="/credit-health" element={<ProtectedPage><CreditHealth /></ProtectedPage>} />
      <Route path="/coach" element={<ProtectedPage><CreditCoach /></ProtectedPage>} />
      <Route path="/simulator" element={<ProtectedPage><WhatIfSimulator /></ProtectedPage>} />
      <Route path="/settings" element={<ProtectedPage><Settings /></ProtectedPage>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
