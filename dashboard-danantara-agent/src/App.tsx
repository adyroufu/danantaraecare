/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { initAuth, logout, setAccessToken } from './services/auth';
import { ShieldCheck, Activity } from 'lucide-react';
import SignIn from './components/SignIn';
import DashboardOverview from './components/DashboardOverview';
import ActiveAssessment from './components/ActiveAssessment';
import { DanantaraLogo } from './components/DanantaraLogo';
import { EvaluationData } from './types';

type AppScreen = 'LOADING' | 'SIGN_IN' | 'DASHBOARD' | 'ASSESSMENT';

const GUEST_USER = {
  uid: 'guest-qa-user',
  displayName: 'Guest QA Auditor',
  email: 'auditor@qacontrol.local',
  photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&fit=crop',
} as any;

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('LOADING');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [targetSheetName, setTargetSheetName] = useState('daily tapping');
  const [successMessageToShow, setSuccessMessageToShow] = useState<string | null>(null);
  const [isRolePlayMode, setIsRolePlayMode] = useState(false);
  const [rolePlayFor, setRolePlayFor] = useState<EvaluationData | undefined>(undefined);

  useEffect(() => {
    // Listen to firebase auth state changes silently on initialization
    const unsubscribe = initAuth(
      (resolvedUser, resolvedToken) => {
        setUser(resolvedUser);
        setToken(resolvedToken);
        setAccessToken(resolvedToken);
        setTargetSheetName('daily tapping');
        setScreen('DASHBOARD');
      },
      () => {
        // If not logged in on Firebase, check if there is a local persisted session (e.g. from Ecare/Danantara credentials)
        const savedSession = localStorage.getItem('danantara_ecare_session');
        if (savedSession) {
          try {
            const { user: parsedUser, token: parsedToken } = JSON.parse(savedSession);
            setUser(parsedUser);
            setToken(parsedToken);
            setAccessToken(parsedToken);
            setTargetSheetName('daily tapping');
            setScreen('DASHBOARD');
            return;
          } catch (e) {
            console.warn('Persisted session invalid:', e);
          }
        }
        
        // If no local session either, show sign-in screen
        setUser(null);
        setToken(null);
        setScreen('SIGN_IN');
      }
    );

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const handleLoginSuccess = (loggedInUser: User, accessToken: string) => {
    setUser(loggedInUser);
    setToken(accessToken);
    setAccessToken(accessToken);
    
    // Save locally to sustain page refreshes
    localStorage.setItem('danantara_ecare_session', JSON.stringify({
      user: loggedInUser,
      token: accessToken
    }));
    
    setTargetSheetName('daily tapping');
    setScreen('DASHBOARD');
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (e) {
      console.warn('Silent signout:', e);
    }
    
    // Clear persisted session
    localStorage.removeItem('danantara_ecare_session');
    
    setUser(null);
    setToken(null);
    setScreen('SIGN_IN');
  };

  const handleStartAssessment = (sheetName: string) => {
    setIsRolePlayMode(false);
    setRolePlayFor(undefined);
    setTargetSheetName(sheetName);
    setScreen('ASSESSMENT');
  };

  const handleStartRolePlay = (item: EvaluationData, sheetName: string) => {
    setRolePlayFor(item);
    setIsRolePlayMode(true);
    setTargetSheetName(sheetName);
    setScreen('ASSESSMENT');
  };

  const handleCancelAssessment = () => {
    setIsRolePlayMode(false);
    setRolePlayFor(undefined);
    setScreen('DASHBOARD');
  };

  const handleAssessmentSuccess = () => {
    setSuccessMessageToShow(isRolePlayMode 
      ? 'Penilaian RolePlay sukses direkam tepat di bawah baris Daily Tapping terkait!'
      : 'Penilaian kualitas agen berhasil tersimpan langsung ke Google Spreadsheet!'
    );
    setIsRolePlayMode(false);
    setRolePlayFor(undefined);
    setScreen('DASHBOARD');
  };

  if (screen === 'LOADING') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center font-sans">
        <DanantaraLogo size={36} className="animate-pulse" />
        <h3 className="text-sm font-bold text-gray-800 mt-5">DANANTARA ECARE Dashboard</h3>
        <p className="text-xs text-gray-400 mt-1">Inisialisasi koneksi aman...</p>
      </div>
    );
  }

  if (screen === 'SIGN_IN') {
    return <SignIn onLoginSuccess={handleLoginSuccess} />;
  }

  if (screen === 'DASHBOARD' && user && token) {
    return (
      <DashboardOverview
        user={user}
        accessToken={token}
        onLogout={handleLogout}
        onStartNewAssessment={handleStartAssessment}
        onStartRolePlay={handleStartRolePlay}
        initialSuccessMessage={successMessageToShow}
        onClearInitialSuccessMessage={() => setSuccessMessageToShow(null)}
      />
    );
  }

  if (screen === 'ASSESSMENT' && user && token) {
    return (
      <ActiveAssessment
        sheetName={targetSheetName}
        accessToken={token}
        user={user}
        onCancel={handleCancelAssessment}
        onSuccess={handleAssessmentSuccess}
        isRolePlayMode={isRolePlayMode}
        rolePlayFor={rolePlayFor}
      />
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 font-medium text-xs">
      State mismatch. Please reload the applet.
    </div>
  );
}

