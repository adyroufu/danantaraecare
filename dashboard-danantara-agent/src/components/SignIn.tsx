import React, { useState } from 'react';
import { googleSignIn } from '../services/auth';
import { User } from 'firebase/auth';
import { ShieldCheck, Database, BarChart3, AlertCircle, Lock, User as UserIcon, Mail, ChevronDown, ChevronUp, KeyRound } from 'lucide-react';
import { DanantaraLogo } from './DanantaraLogo';
import { getUserSheetDetails, FALLBACK_USERS } from '../services/sheets';

interface SignInProps {
  onLoginSuccess: (user: User, token: string) => void;
}

export default function SignIn({ onLoginSuccess }: SignInProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAlternative, setShowAlternative] = useState(false);
  const [alternativeEmail, setAlternativeEmail] = useState('');

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        // Attempt to load live sheet authorization details
        let matchedUser = await getUserSheetDetails(result.accessToken, result.user.email || '');
        
        // Fallback to local hardcoded list if fetch fails or is rejected
        if (!matchedUser && result.user.email) {
          const cleanEmail = result.user.email.toLowerCase().trim();
          matchedUser = FALLBACK_USERS.find(fu => fu.email.toLowerCase().trim() === cleanEmail) || null;
        }

        if (!matchedUser) {
          // Sign out from firebase immediately to guarantee security
          const { logout } = await import('../services/auth');
          await logout();
          setError(`Akses ditolak. Email (${result.user.email}) tidak terdaftar dalam daftar otorisasi sheet "LOS dan Email" Kolom K. Hubungi Administrator.`);
          return;
        }

        // Augment user with loaded credentials
        const augmentedUser = {
          ...result.user,
          displayName: matchedUser.leader || result.user.displayName || 'Auditor',
          sheetDetails: matchedUser
        } as any;

        onLoginSuccess(augmentedUser, result.accessToken);
      }
    } catch (err: any) {
      console.error(err);
      let errMsg = err.message || 'Gagal login menggunakan Google. Silakan coba lagi.';
      if (err.code === 'auth/popup-closed-by-user' || String(err).includes('popup-closed-by-user') || String(err).includes('cancelled-by-user')) {
        errMsg = 'Login dibatalkan atau diblokir Google (Masalah Verifikasi Aplikasi/Limit API). Anda bisa menggunakan opsi LOGIN ALTERNATIF di bawah secara aman.';
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleAlternativeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = alternativeEmail.trim().toLowerCase();
    
    if (!cleanEmail) {
      setError('Masukkan alamat email Google terdaftar Anda.');
      return;
    }

    setLoading(true);
    try {
      // Query authorizations from live Google Sheet using public CSV fetch
      let matchedUser = await getUserSheetDetails('online-database-mode', cleanEmail);
      
      // Local fallback checked if offline / network error / not in live sheet yet
      if (!matchedUser) {
        matchedUser = FALLBACK_USERS.find(fu => fu.email.toLowerCase().trim() === cleanEmail) || null;
      }

      if (!matchedUser) {
        setError(`Akses ditolak. Email (${cleanEmail}) tidak terdaftar dalam daftar otorisasi sistem/sheet "LOS dan Email". Silakan periksa kembali.`);
        setLoading(false);
        return;
      }

      // Simulate an authenticated session with correct sheet authorizations
      const simulatedUser = {
        uid: `bypass-${matchedUser.email.replace(/[@.]/g, '-')}`,
        displayName: matchedUser.leader || 'Auditor',
        email: matchedUser.email,
        photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&fit=crop',
        sheetDetails: matchedUser
      } as any;

      onLoginSuccess(simulatedUser, 'online-database-mode');
    } catch (err) {
      console.error('Failed alternative login:', err);
      setError('Gagal memvalidasi otorisasi email Anda. Pastikan koneksi internet tersedia.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 sm:px-6 lg:px-8 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <DanantaraLogo size={48} showBackground={true} />
        </div>
        <h2 className="mt-5 text-center text-2xl font-extrabold text-gray-900 tracking-tight">
          DANANTARA ECARE Dashboard
        </h2>
        <p className="mt-1.5 text-center text-xs text-gray-500 font-medium">
          Daftar Evaluasi Mutu & Pemetaan SLA Kinerja Agen
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-5 border border-gray-200 rounded-xl shadow-xs sm:px-10 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-emerald-50 text-emerald-600 mb-2">
              <Mail className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-bold text-gray-800">Sistem Akses Terpusat (SSO)</h3>
            <p className="text-xs text-gray-500 px-4 leading-relaxed">
              Silakan masuk menggunakan Akun Google Anda. Akses dibatasi secara real-time kepada pengguna yang terdaftar
            </p>
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg p-3.5 flex items-start gap-2.5 animate-in fade-in zoom-in-95 duration-100">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 animate-pulse text-rose-600" />
              <span className="font-semibold leading-relaxed text-rose-800">{error}</span>
            </div>
          )}

          <div className="space-y-4 pt-2">
            <button
              id="gsi-login-button"
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-50 text-slate-800 font-bold py-3.5 px-4 border border-slate-300 rounded-xl shadow-xs hover:shadow-sm transition-all pointer-events-auto cursor-pointer focus:outline-none disabled:opacity-50"
            >
              {loading ? (
                <div className="h-4 w-4 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin"></div>
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.114-5.137 4.114-3.418 0-6.21-2.73-6.21-6.114 0-3.385 2.792-6.114 6.21-6.114 1.555 0 2.964.573 4.05 1.528l3.195-3.195C18.91 1.745 15.82 1 12.24 1 5.48 1 0 6.48 0 13.24s5.48 12.24 12.24 12.24c6.76 0 12.24-5.48 12.24-12.24 0-.804-.08-1.58-.231-2.33H12.24z"
                  />
                </svg>
              )}
              <span className="text-[10px] font-black uppercase tracking-wider">Masuk dengan Akun Google</span>
            </button>

            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-gray-200"></div>
              <span className="flex-shrink mx-4 text-gray-450 text-[9px] font-black uppercase tracking-wider">Atau</span>
              <div className="flex-grow border-t border-gray-200"></div>
            </div>

            {/* Alternative Login for Bypass */}
            <div className="border border-gray-200 rounded-xl p-3.5 bg-gray-50/50 space-y-3">
              <button
                type="button"
                onClick={() => setShowAlternative(!showAlternative)}
                className="w-full flex items-center justify-center gap-2 text-center text-[10px] font-black text-gray-600 uppercase tracking-wider focus:outline-none cursor-pointer"
              >
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <KeyRound className="h-3.5 w-3.5" />
                  Masuk via Email Bypass
                </span>
                {showAlternative ? <ChevronUp className="h-3.5 w-3.5 text-emerald-700" /> : <ChevronDown className="h-3.5 w-3.5 text-emerald-700" />}
              </button>

              {showAlternative && (
                <form onSubmit={handleAlternativeLogin} className="space-y-3 animate-in fade-in slide-in-from-top-2 duration-150">
                  <p className="text-[11px] text-gray-500 leading-normal font-medium">
                    Jika Google memblokir akses login Anda karena pengaturan pengujian Google Developer, silakan masukkan alamat email Gmail Anda yang terdaftar di bawah untuk langsung masuk.
                  </p>
                  <div>
                    <input
                      type="email"
                      placeholder=""
                      value={alternativeEmail}
                      onChange={(e) => setAlternativeEmail(e.target.value)}
                      className="block w-full px-3.5 py-2.5 text-xs font-semibold border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-600 outline-none placeholder-gray-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full flex items-center justify-center gap-2 bg-[#047857] hover:bg-[#065F46] text-white font-extrabold text-[10px] uppercase tracking-wider py-2.5 px-4 rounded-lg shadow-2xs hover:shadow-xs transition-all cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Bypass dan Masuk
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
        
        <p className="mt-8 text-center text-[10px] text-gray-400 font-semibold max-w-xs mx-auto leading-normal">
          Aplikasi mematuhi standar otorisasi & keamanan data Danantara.
        </p>
      </div>
    </div>
  );
}
