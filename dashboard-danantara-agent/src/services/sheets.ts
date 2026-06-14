import { COLUMN_MAPPINGS, EvaluationData, COLUMN_MAPPINGS as mappings } from '../types';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, initializeFirestore, collection, addDoc, getDocs, doc, deleteDoc, setDoc, getDoc } from 'firebase/firestore';
import firebaseConfig from '@/firebase-applet-config.json';

export const SPREADSHEET_ID = '1Rcmg-Wvmh1aDuS5lw5JLU8Qfj__lLy10mChoIdMV5-A';
export const TARGET_GID = 1404538821;
export const LOS_EMAIL_GID = 2017951528;

let _db: any = null;
let _isFirestoreQuotaExceeded = (() => {
  try {
    return localStorage.getItem('firestore_quota_exceeded') === 'true';
  } catch (e) {
    return false;
  }
})();

export function isFirestoreQuotaExceeded(): boolean {
  return _isFirestoreQuotaExceeded;
}

export function handleFirestoreError(err: any): void {
  if (!err) return;
  const errMsg = err.message || String(err);
  if (
    errMsg.includes('Quota exceeded') ||
    errMsg.includes('quota') ||
    errMsg.includes('resource-exhausted') ||
    err.code === 'resource-exhausted'
  ) {
    if (!_isFirestoreQuotaExceeded) {
      _isFirestoreQuotaExceeded = true;
      try {
        localStorage.setItem('firestore_quota_exceeded', 'true');
      } catch (e) {}
      console.warn('⚡ [Firestore Quota Exceeded]: Switched application to optimized offline-local storage fallback mode to avoid firebase service billing limits and errors.');
    }
  }
}

function getFirestoreDb() {
  if (_isFirestoreQuotaExceeded) {
    return null;
  }
  if (!_db) {
    try {
      const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
      const firestoreDbId = (firebaseConfig as any).firestoreDatabaseId;
      try {
        _db = firestoreDbId 
          ? initializeFirestore(app, { experimentalForceLongPolling: true }, firestoreDbId)
          : initializeFirestore(app, { experimentalForceLongPolling: true });
      } catch (initErr) {
        _db = firestoreDbId ? getFirestore(app, firestoreDbId) : getFirestore(app);
      }
    } catch (e) {
      console.error('Lazy init Firestore error in sheets:', e);
      handleFirestoreError(e);
    }
  }
  return _db;
}

export async function getCachedGoogleToken(): Promise<string | null> {
  try {
    const db = getFirestoreDb();
    if (!db) return null;
    const docSnap = await getDoc(doc(db, 'evaluations', 'google_token_bypass'));
    if (docSnap.exists()) {
      const data = docSnap.data();
      if (data && data.token) {
        return data.token;
      }
    }
  } catch (err) {
    console.warn('Failed to retrieve cached Google token:', err);
    handleFirestoreError(err);
  }
  return null;
}

export async function clearCachedGoogleToken(): Promise<void> {
  try {
    const db = getFirestoreDb();
    if (db) {
      await deleteDoc(doc(db, 'evaluations', 'google_token_bypass'));
      console.log('Cleared invalid/expired cached Google token from Firestore.');
    }
  } catch (err) {
    console.warn('Failed to clear cached Google token:', err);
    handleFirestoreError(err);
  }
}

export async function syncEvaluationsToFirestore(evals: EvaluationData[]): Promise<void> {
  try {
    const db = getFirestoreDb();
    if (!db) return;
    
    // Clean old evaluations first (excluding specific token storage document)
    const querySnapshot = await getDocs(collection(db, 'evaluations'));
    const deletePromises: Promise<void>[] = [];
    querySnapshot.forEach((docSnap) => {
      if (docSnap.id !== 'google_token_bypass' && docSnap.id !== 'los_dan_email_cache') {
        deletePromises.push(deleteDoc(docSnap.ref));
      }
    });
    await Promise.all(deletePromises);
    
    // Save new evaluations deterministically via "no"
    for (const ev of evals) {
      if (ev.no) {
        await setDoc(doc(db, 'evaluations', `no_${ev.no}`), ev);
      }
    }
    console.log(`Synced ${evals.length} evaluations to Firestore database.`);
  } catch (err) {
    console.error('Error syncing evaluations to Firestore:', err);
    handleFirestoreError(err);
  }
}

export interface SheetInfo {
  sheetId: number;
  title: string;
}

// Get access to all worksheets inside a spreadsheet to match the GID
export async function getSpreadsheetMetadata(accessToken: string): Promise<SheetInfo[]> {
  let resolvedToken = accessToken;
  if (accessToken === 'offline-local-mode' || accessToken === 'online-database-mode') {
    const cachedToken = await getCachedGoogleToken();
    if (cachedToken) {
      resolvedToken = cachedToken;
    } else {
      return [{ sheetId: TARGET_GID, title: 'daily tapping' }];
    }
  }

  try {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}`;
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${resolvedToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Google Sheets API Error [Metadata]: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const sheets = data.sheets || [];
    return sheets.map((s: any) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
    }));
  } catch (err) {
    console.warn('Failed to retrieve spreadsheet metadata via API, using fallback direct array.', err);
    return [{ sheetId: TARGET_GID, title: 'daily tapping' }];
  }
}

// Automatically resolve the TARGET_GID to its sheet title
export async function resolveTargetSheetName(accessToken: string): Promise<string> {
  let resolvedToken = accessToken;
  if (accessToken === 'offline-local-mode' || accessToken === 'online-database-mode') {
    const cachedToken = await getCachedGoogleToken();
    if (cachedToken) {
      resolvedToken = cachedToken;
    } else {
      return 'daily tapping';
    }
  }

  try {
    const sheets = await getSpreadsheetMetadata(resolvedToken);
    const targetSheet = sheets.find(s => s.sheetId === TARGET_GID);
    if (targetSheet) {
      return targetSheet.title;
    }
    // Fallback if not found
    if (sheets.length > 0) {
      return sheets[0].title;
    }
    return 'daily tapping';
  } catch (error) {
    console.error('Failed to resolve sheet name automatically. Using GID directly or fallback.', error);
    return 'daily tapping';
  }
}

// Fetch all rows in the sheet
export async function getSheetData(sheetName: string, accessToken: string): Promise<string[][]> {
  let resolvedToken = accessToken;
  let usingBypassToken = false;

  if (accessToken === 'online-database-mode') {
    const cachedToken = await getCachedGoogleToken();
    if (cachedToken) {
      resolvedToken = cachedToken;
      usingBypassToken = true;
    }
  }

  // Fallback direct Firestore or localStorage lookup if absolutely offline/database mode with no bypass token
  if (resolvedToken === 'online-database-mode') {
    try {
      const db = getFirestoreDb();
      if (!db) throw new Error('Firestore is not initialized');
      const querySnapshot = await getDocs(collection(db, 'evaluations'));
      const evals: EvaluationData[] = [];
      querySnapshot.forEach((doc) => {
        if (doc.id !== 'google_token_bypass' && doc.id !== 'los_dan_email_cache') {
          const data = doc.data() as EvaluationData;
          evals.push(data);
        }
      });
      
      if (evals.length === 0) {
        const seedEvals: EvaluationData[] = [
          {
            no: 1,
            tglPenilaian: '2026-06-01',
            tglInteraksi: '2026-06-01',
            namaPenilai: 'Dedi Wahyudi',
            posisiPenilai: 'QA Lead',
            namaAgent: 'Aris Munandar',
            nik: 'A1023',
            site: 'JAKARTA',
            chanelSample: 'MOBILE',
            namaPelangan: 'Budi Hartono',
            custId: 'C-7312',
            msisdn: '081122334455',
            kategoriProduk: 'MOBILE',
            pertanyaan: 'KENDALA INTERNET MOBILE - Pelanggan tidak bisa menggunakan paket datanya walau sisa kuota masih 10GB.',
            jawaban: 'Agent menyapa ramah, melakukan cek status paket dan kartu pelanggan di system, lalu memberikan instruksi refresh jaringan dan setting APN yang benar.',
            materiTapping: 'KENDALA INTERNET MOBILE',
            jenisInteraksi: 'I',
            tahapanInteraksi: 'AWAL',
            statusSystemReady: 'Yes',
            firstRespon: 'Yes',
            responSesuaiKeluhan: 'Yes',
            greetingAwalTemplate: 'Yes',
            closingAwalTemplate: 'Yes',
            responTidakTemplate: 'Yes',
            identifikasiSesuaiPermasalahan: 'Yes',
            tunjukkanEmpati: 'Yes',
            solusiTepatJelas: 'Yes',
            konfirmasiPemahaman: 'Yes',
            tidakTypo: 'Yes',
            humanisRespon: 'Yes',
            transparansiSla: 'Yes',
            updateStatusJikaDiperlukan: 'Yes',
            menyebutkanNoTiket: 'Yes',
            edukasiPengecekanTiket: 'Yes',
            tidakMengulangiPertanyaan: 'Yes',
            responMenungguTidakPerlu: 'Yes',
            responTimeKurang5Menit: 'Yes',
            score: 100,
            rekomendasi: '(+): Kepatuhan parameter sangat baik dan agent sangat ramah.\n(-): Nihil.',
            levelingAgent: 'GOOD'
          },
          {
            no: 2,
            tglPenilaian: '2026-06-02',
            tglInteraksi: '2026-06-01',
            namaPenilai: 'Dedi Wahyudi',
            posisiPenilai: 'QA Lead',
            namaAgent: 'Siti Rahma',
            nik: 'A1024',
            site: 'BANDUNG',
            chanelSample: 'MOBILE',
            namaPelangan: 'Rini Safitri',
            custId: 'C-9824',
            msisdn: '081298765432',
            kategoriProduk: 'MOBILE',
            pertanyaan: 'REAKTIVASI PREPAID - Cara mengaktifkan kartu debit/simcard prabayar yang hangus.',
            jawaban: 'Agent menjelaskan syarat reaktivasi simcard prabayar di Grapari dengan membawa KTP asli dan KK, namun melupakan edukasi terkait pulsa hangus.',
            materiTapping: 'REAKTIVASI PREPAID',
            jenisInteraksi: 'I',
            tahapanInteraksi: 'AWAL',
            statusSystemReady: 'Yes',
            firstRespon: 'Yes',
            responSesuaiKeluhan: 'Yes',
            greetingAwalTemplate: 'Yes',
            closingAwalTemplate: 'Yes',
            responTidakTemplate: 'Yes',
            identifikasiSesuaiPermasalahan: 'Yes',
            tunjukkanEmpati: 'No',
            solusiTepatJelas: 'Yes',
            konfirmasiPemahaman: 'Yes',
            tidakTypo: 'Yes',
            humanisRespon: 'No',
            transparansiSla: 'Yes',
            updateStatusJikaDiperlukan: 'N/A',
            menyebutkanNoTiket: 'N/A',
            edukasiPengecekanTiket: 'N/A',
            tidakMengulangiPertanyaan: 'Yes',
            responMenungguTidakPerlu: 'Yes',
            responTimeKurang5Menit: 'Yes',
            score: 90,
            rekomendasi: '(+): Proses identifikasi cepat dan terstruktur.\n(-): Penjelasan kurang hangat, mohon tunjukkan empati yang lebih baik saat merespon.',
            levelingAgent: 'MEDIUM'
          },
          {
            no: 3,
            tglPenilaian: '2026-06-03',
            tglInteraksi: '2026-06-02',
            namaPenilai: 'Dedi Wahyudi',
            posisiPenilai: 'QA Lead',
            namaAgent: 'Budi Santoso',
            nik: 'A1025',
            site: 'SURABAYA',
            chanelSample: 'FIXED',
            namaPelangan: 'Hendra Wijaya',
            custId: 'IND-32098',
            msisdn: '0217654321',
            kategoriProduk: 'FIXED',
            pertanyaan: 'KENDALA INTERNET FIXED - Pelanggan mengeluhkan koneksi broadband Indihome lambat dan LOS merah.',
            jawaban: 'Agent membiarkan pelanggan menunggu lama untuk pengecekan, tidak memberikan nomor tiket keluhan secara benar, dan tidak memberikan kejelasan SLA perbaikan fisik.',
            materiTapping: 'KENDALA INTERNET FIXED',
            jenisInteraksi: 'K',
            tahapanInteraksi: 'TENGAH',
            statusSystemReady: 'No',
            firstRespon: 'No',
            responSesuaiKeluhan: 'Yes',
            greetingAwalTemplate: 'Yes',
            closingAwalTemplate: 'Yes',
            responTidakTemplate: 'Yes',
            identifikasiSesuaiPermasalahan: 'No',
            tunjukkanEmpati: 'No',
            solusiTepatJelas: 'No',
            konfirmasiPemahaman: 'Yes',
            tidakTypo: 'Yes',
            humanisRespon: 'No',
            transparansiSla: 'No',
            updateStatusJikaDiperlukan: 'Yes',
            menyebutkanNoTiket: 'No',
            edukasiPengecekanTiket: 'No',
            tidakMengulangiPertanyaan: 'Yes',
            responMenungguTidakPerlu: 'No',
            responTimeKurang5Menit: 'No',
            score: 45,
            rekomendasi: '(+): Greeting awal sudah sesuai template standard.\n(-): Skor rendah. Agent tidak menayangkan empati, memberi solusi tidak tuntas, dan berulang kali membiarkan pelanggan menunggu (delay lama). Perlu coaching intensif.',
            levelingAgent: 'LOW'
          }
        ];

        evals.push(...seedEvals);

        // Seed Firestore collection asynchronously without blocking page load / UI rendering
        seedEvals.forEach((ev) => {
          setDoc(doc(db, 'evaluations', `no_${ev.no}`), ev)
            .catch((err) => console.warn(`Silent background seeding error for evaluation no ${ev.no}:`, err));
        });
        console.log('Populated local evaluations with default seed array, triggers background Firestore sync.');
      }

      // Sort them by "no" field
      evals.sort((a, b) => (a.no || 0) - (b.no || 0));

      const headers = COLUMN_MAPPINGS.map(item => item.sheetHeader);
      const rows = evals.map((evaluation, idx) => {
        evaluation.no = idx + 1;
        return COLUMN_MAPPINGS.map(mapping => {
          const val = evaluation[mapping.codeKey];
          if (val === undefined || val === null) {
            return '';
          }
          return String(val);
        });
      });
      return [headers, ...rows];
    } catch (e) {
      console.error('Failed to fetch from Firestore, falling back to local storage:', e);
      handleFirestoreError(e);
      const localStoreKey = 'qa_evaluations_local_v1';
      const stored = localStorage.getItem(localStoreKey) || '[]';
      const evals: EvaluationData[] = JSON.parse(stored);
      const headers = COLUMN_MAPPINGS.map(item => item.sheetHeader);
      const rows = evals.map((evaluation, idx) => {
        evaluation.no = idx + 1;
        return COLUMN_MAPPINGS.map(mapping => {
          const val = evaluation[mapping.codeKey];
          if (val === undefined || val === null) {
            return '';
          }
          return String(val);
        });
      });
      return [headers, ...rows];
    }
  }

  if (resolvedToken === 'offline-local-mode') {
    const localStoreKey = 'qa_evaluations_local_v1';
    let stored = localStorage.getItem(localStoreKey);
    if (!stored) {
      const mockEvals: EvaluationData[] = [
        {
          no: 1,
          tglPenilaian: '2026-06-01',
          tglInteraksi: '2026-06-01',
          namaPenilai: 'Dedi Wahyudi',
          posisiPenilai: 'QA Lead',
          namaAgent: 'Aris Munandar',
          nik: 'A1023',
          site: 'JAKARTA',
          chanelSample: 'MOBILE',
          namaPelangan: 'Budi Hartono',
          custId: 'C-7312',
          msisdn: '081122334455',
          kategoriProduk: 'MOBILE',
          pertanyaan: 'KENDALA INTERNET MOBILE - Pelanggan tidak bisa menggunakan paket datanya walau sisa kuota masih 10GB.',
          jawaban: 'Agent menyapa ramah, melakukan cek status paket dan kartu pelanggan di system, lalu memberikan instruksi refresh jaringan dan setting APN yang benar.',
          materiTapping: 'KENDALA INTERNET MOBILE',
          jenisInteraksi: 'I',
          tahapanInteraksi: 'AWAL',
          statusSystemReady: 'Yes',
          firstRespon: 'Yes',
          responSesuaiKeluhan: 'Yes',
          greetingAwalTemplate: 'Yes',
          closingAwalTemplate: 'Yes',
          responTidakTemplate: 'Yes',
          identifikasiSesuaiPermasalahan: 'Yes',
          tunjukkanEmpati: 'Yes',
          solusiTepatJelas: 'Yes',
          konfirmasiPemahaman: 'Yes',
          tidakTypo: 'Yes',
          humanisRespon: 'Yes',
          transparansiSla: 'Yes',
          updateStatusJikaDiperlukan: 'Yes',
          menyebutkanNoTiket: 'Yes',
          edukasiPengecekanTiket: 'Yes',
          tidakMengulangiPertanyaan: 'Yes',
          responMenungguTidakPerlu: 'Yes',
          responTimeKurang5Menit: 'Yes',
          score: 100,
          rekomendasi: '(+): Kepatuhan parameter sangat baik dan agent sangat ramah.\n(-): Nihil.',
          levelingAgent: 'GOOD'
        },
        {
          no: 2,
          tglPenilaian: '2026-06-02',
          tglInteraksi: '2026-06-01',
          namaPenilai: 'Dedi Wahyudi',
          posisiPenilai: 'QA Lead',
          namaAgent: 'Siti Rahma',
          nik: 'A1024',
          site: 'BANDUNG',
          chanelSample: 'MOBILE',
          namaPelangan: 'Rini Safitri',
          custId: 'C-9824',
          msisdn: '081298765432',
          kategoriProduk: 'MOBILE',
          pertanyaan: 'REAKTIVASI PREPAID - Cara mengaktifkan kartu debit/simcard prabayar yang hangus.',
          jawaban: 'Agent menjelaskan syarat reaktivasi simcard prabayar di Grapari dengan membawa KTP asli dan KK, namun melupakan edukasi terkait pulsa hangus.',
          materiTapping: 'REAKTIVASI PREPAID',
          jenisInteraksi: 'I',
          tahapanInteraksi: 'AWAL',
          statusSystemReady: 'Yes',
          firstRespon: 'Yes',
          responSesuaiKeluhan: 'Yes',
          greetingAwalTemplate: 'Yes',
          closingAwalTemplate: 'Yes',
          responTidakTemplate: 'Yes',
          identifikasiSesuaiPermasalahan: 'Yes',
          tunjukkanEmpati: 'No',
          solusiTepatJelas: 'Yes',
          konfirmasiPemahaman: 'Yes',
          tidakTypo: 'Yes',
          humanisRespon: 'No',
          transparansiSla: 'Yes',
          updateStatusJikaDiperlukan: 'N/A',
          menyebutkanNoTiket: 'N/A',
          edukasiPengecekanTiket: 'N/A',
          tidakMengulangiPertanyaan: 'Yes',
          responMenungguTidakPerlu: 'Yes',
          responTimeKurang5Menit: 'Yes',
          score: 90,
          rekomendasi: '(+): Proses identifikasi cepat dan terstruktur.\n(-): Penjelasan kurang hangat, mohon tunjukkan empati yang lebih baik saat merespon.',
          levelingAgent: 'MEDIUM'
        },
        {
          no: 3,
          tglPenilaian: '2026-06-03',
          tglInteraksi: '2026-06-02',
          namaPenilai: 'Dedi Wahyudi',
          posisiPenilai: 'QA Lead',
          namaAgent: 'Budi Santoso',
          nik: 'A1025',
          site: 'SURABAYA',
          chanelSample: 'FIXED',
          namaPelangan: 'Hendra Wijaya',
          custId: 'IND-32098',
          msisdn: '0217654321',
          kategoriProduk: 'FIXED',
          pertanyaan: 'KENDALA INTERNET FIXED - Pelanggan mengeluhkan koneksi broadband Indihome lambat dan LOS merah.',
          jawaban: 'Agent membiarkan pelanggan menunggu lama untuk pengecekan, tidak memberikan nomor tiket keluhan secara benar, dan tidak memberikan kejelasan SLA perbaikan fisik.',
          materiTapping: 'KENDALA INTERNET FIXED',
          jenisInteraksi: 'K',
          tahapanInteraksi: 'TENGAH',
          statusSystemReady: 'No',
          firstRespon: 'No',
          responSesuaiKeluhan: 'Yes',
          greetingAwalTemplate: 'Yes',
          closingAwalTemplate: 'Yes',
          responTidakTemplate: 'Yes',
          identifikasiSesuaiPermasalahan: 'No',
          tunjukkanEmpati: 'No',
          solusiTepatJelas: 'No',
          konfirmasiPemahaman: 'Yes',
          tidakTypo: 'Yes',
          humanisRespon: 'No',
          transparansiSla: 'No',
          updateStatusJikaDiperlukan: 'Yes',
          menyebutkanNoTiket: 'No',
          edukasiPengecekanTiket: 'No',
          tidakMengulangiPertanyaan: 'Yes',
          responMenungguTidakPerlu: 'No',
          responTimeKurang5Menit: 'No',
          score: 45,
          rekomendasi: '(+): Greeting awal sudah sesuai template standard.\n(-): Skor rendah. Agent tidak menayangkan empati, memberi solusi tidak tuntas, dan berulang kali membiarkan pelanggan menunggu (delay lama). Perlu coaching intensif.',
          levelingAgent: 'LOW'
        }
      ];
      localStorage.setItem(localStoreKey, JSON.stringify(mockEvals));
      stored = JSON.stringify(mockEvals);
    }

    const evals: EvaluationData[] = JSON.parse(stored);
    const headers = COLUMN_MAPPINGS.map(item => item.sheetHeader);
    const rows = evals.map((evaluation, idx) => {
      evaluation.no = idx + 1;
      return COLUMN_MAPPINGS.map(mapping => {
        const val = evaluation[mapping.codeKey];
        if (val === undefined || val === null) {
          return '';
        }
        return String(val);
      });
    });
    return [headers, ...rows];
  }

  // Live Google Sheets API fetch
  try {
    const encodedSheetName = encodeURIComponent(sheetName);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodedSheetName}!A:ZZ`;
    
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${resolvedToken}`,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      if (response.status === 401 && usingBypassToken) {
        clearCachedGoogleToken().catch(err => {
          console.warn('Failed to clear cached Google token:', err);
        });
      }
      throw new Error(`Google Sheets API Error [Read]: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const rows = data.values || [];

    // Cache the active OAuth token & sync evaluations copy in Firestore
    if (rows.length > 0 && !usingBypassToken) {
      // Perform Firestore operations asynchronously to prevent blocking the UI
      setTimeout(async () => {
        try {
          const db = getFirestoreDb();
          if (db) {
            await setDoc(doc(db, 'evaluations', 'google_token_bypass'), {
              isBypassToken: true,
              token: resolvedToken,
              updatedAt: new Date().toISOString()
            });
            console.log('Saved active Google token bypass to Firestore.');
          }
        } catch (tokenErr) {
          console.warn('Failed to cache active Google token to Firestore:', tokenErr);
          handleFirestoreError(tokenErr);
        }

        try {
          const parsedEvals = parseSheetRows(rows);
          if (parsedEvals.length > 0) {
            await syncEvaluationsToFirestore(parsedEvals);
          }
        } catch (syncErr) {
          console.warn('Failed to launch evaluations Firestore sync:', syncErr);
          handleFirestoreError(syncErr);
        }
      }, 0);
    }

    return rows;
  } catch (err) {
    console.warn('Failed to fetch from live Google Sheet:', err);
    
    // If it was a bypass token that failed (or Google login), try to fallback to Firestore
    try {
      console.log('Attempting backup evaluations retrieval from Firestore Database...');
      const db = getFirestoreDb();
      if (!db) throw new Error('Firestore is not initialized');
      const querySnapshot = await getDocs(collection(db, 'evaluations'));
      const evals: EvaluationData[] = [];
      querySnapshot.forEach((doc) => {
        if (doc.id !== 'google_token_bypass' && doc.id !== 'los_dan_email_cache') {
          const data = doc.data() as EvaluationData;
          evals.push(data);
        }
      });
      
      if (evals.length > 0) {
        evals.sort((a, b) => (a.no || 0) - (b.no || 0));
        const headers = COLUMN_MAPPINGS.map(item => item.sheetHeader);
        const rows = evals.map((evaluation, idx) => {
          evaluation.no = idx + 1;
          return COLUMN_MAPPINGS.map(mapping => {
            const val = evaluation[mapping.codeKey];
            if (val === undefined || val === null) {
              return '';
            }
            return String(val);
          });
        });
        return [headers, ...rows];
      }
    } catch (dbErr) {
      console.warn('Firestore fallback fetch failed too:', dbErr);
      handleFirestoreError(dbErr);
    }
    
    // Ultimate fallback if Google Sheets and Firestore are both unavailable / failed
    console.log('Using ultimate local storage fallback to ensure UI resolves cleanly...');
    const localStoreKey = 'qa_evaluations_local_v1';
    let stored = localStorage.getItem(localStoreKey);
    if (!stored) {
      const fallbackList = [
        {
          no: 1,
          tglPenilaian: '2026-06-01',
          tglInteraksi: '2026-06-01',
          namaPenilai: 'Dedi Wahyudi',
          posisiPenilai: 'QA Lead',
          namaAgent: 'Aris Munandar',
          nik: 'A1023',
          site: 'JAKARTA',
          chanelSample: 'MOBILE',
          namaPelangan: 'Budi Hartono',
          custId: 'C-7312',
          msisdn: '081122334455',
          kategoriProduk: 'MOBILE',
          pertanyaan: 'KENDALA INTERNET MOBILE - Pelanggan tidak bisa menggunakan paket datanya walau sisa kuota masih 10GB.',
          jawaban: 'Agent menyapa ramah, melakukan cek status paket dan kartu pelanggan di system, lalu memberikan instruksi refresh jaringan dan setting APN yang benar.',
          materiTapping: 'KENDALA INTERNET MOBILE',
          jenisInteraksi: 'I',
          tahapanInteraksi: 'AWAL',
          statusSystemReady: 'Yes',
          firstRespon: 'Yes',
          responSesuaiKeluhan: 'Yes',
          greetingAwalTemplate: 'Yes',
          closingAwalTemplate: 'Yes',
          responTidakTemplate: 'Yes',
          identifikasiSesuaiPermasalahan: 'Yes',
          tunjukkanEmpati: 'Yes',
          solusiTepatJelas: 'Yes',
          konfirmasiPemahaman: 'Yes',
          tidakTypo: 'Yes',
          humanisRespon: 'Yes',
          transparansiSla: 'Yes',
          updateStatusJikaDiperlukan: 'Yes',
          menyebutkanNoTiket: 'Yes',
          edukasiPengecekanTiket: 'Yes',
          tidakMengulangiPertanyaan: 'Yes',
          responMenungguTidakPerlu: 'Yes',
          responTimeKurang5Menit: 'Yes',
          score: 100,
          rekomendasi: '(+): Kepatuhan parameter sangat baik.\n(-): Nihil.',
          levelingAgent: 'GOOD'
        }
      ];
      localStorage.setItem(localStoreKey, JSON.stringify(fallbackList));
      stored = JSON.stringify(fallbackList);
    }
    
    const evals: EvaluationData[] = JSON.parse(stored || '[]');
    const headers = COLUMN_MAPPINGS.map(item => item.sheetHeader);
    const rows = evals.map((evaluation, idx) => {
      evaluation.no = idx + 1;
      return COLUMN_MAPPINGS.map(mapping => {
        const val = evaluation[mapping.codeKey];
        if (val === undefined || val === null) {
          return '';
        }
        return String(val);
      });
    });
    return [headers, ...rows];
  }
}

// Appends a single evaluation row to the spreadsheets
export async function appendEvaluationRow(
  sheetName: string,
  evaluation: EvaluationData,
  accessToken: string
): Promise<any> {
  let resolvedToken = accessToken;
  let usingBypassToken = false;

  if (accessToken === 'online-database-mode') {
    const cachedToken = await getCachedGoogleToken();
    if (cachedToken) {
      resolvedToken = cachedToken;
      usingBypassToken = true;
    }
  }

  if (resolvedToken === 'online-database-mode') {
    try {
      const db = getFirestoreDb();
      if (!db) {
        throw new Error('Firestore is unavailable (quota exceeded or uninitialized)');
      }
      const querySnapshot = await getDocs(collection(db, 'evaluations'));
      let maxNo = 0;
      querySnapshot.forEach((doc) => {
        const d = doc.data();
        if (d && typeof d.no === 'number' && d.no > maxNo) {
          maxNo = d.no;
        }
      });
      evaluation.no = maxNo + 1;
      await addDoc(collection(db, 'evaluations'), evaluation);
      
      // Update local storage too to keep them in-sync easily
      const localStoreKey = 'qa_evaluations_local_v1';
      const stored = localStorage.getItem(localStoreKey);
      const evals: EvaluationData[] = stored ? JSON.parse(stored) : [];
      evals.push(evaluation);
      localStorage.setItem(localStoreKey, JSON.stringify(evals));

      return { spreadsheetId: SPREADSHEET_ID, updatedRows: 1 };
    } catch (e) {
      console.error('Failed to append to Firestore: ', e);
      handleFirestoreError(e);
      // Fallback write to local storage
      const localStoreKey = 'qa_evaluations_local_v1';
      const stored = localStorage.getItem(localStoreKey);
      const evals: EvaluationData[] = stored ? JSON.parse(stored) : [];
      evaluation.no = evals.length + 1;
      evals.push(evaluation);
      localStorage.setItem(localStoreKey, JSON.stringify(evals));
      return { spreadsheetId: SPREADSHEET_ID, updatedRows: 1 };
    }
  }

  if (resolvedToken === 'offline-local-mode') {
    const localStoreKey = 'qa_evaluations_local_v1';
    let stored = localStorage.getItem(localStoreKey);
    const evals: EvaluationData[] = stored ? JSON.parse(stored) : [];
    
    evaluation.no = evals.length + 1;
    evals.push(evaluation);
    localStorage.setItem(localStoreKey, JSON.stringify(evals));
    
    return { spreadsheetId: SPREADSHEET_ID, updatedRows: 1 };
  }

  // 1. Fetch current rows to find if there is an empty pre-formatted row
  let targetRowIndex = -1;
  let headerRowIndex = -1;
  let existingRows: string[][] = [];
  try {
    existingRows = await getSheetData(sheetName, resolvedToken);
    if (existingRows && existingRows.length > 0) {
      // Find the header row
      for (let i = 0; i < existingRows.length; i++) {
        const row = existingRows[i];
        if (row && row.length > 0 && (row[0]?.trim() === 'NO' || row[1]?.toLowerCase().includes('penilaian'))) {
          headerRowIndex = i;
          break;
        }
      }

      // If header is found, search for the first empty Slot (Column B / index 1 is empty)
      if (headerRowIndex !== -1) {
        for (let i = headerRowIndex + 1; i < existingRows.length; i++) {
          const row = existingRows[i];
          // Check if row is empty or has NO but no evaluation date in column B (index 1)
          if (!row || row.length < 2 || !row[1] || row[1].trim() === '') {
            targetRowIndex = i;
            break;
          }
        }
      }
    }
  } catch (err) {
    console.warn('Silent warning: Failed to check for empty pre-formatted rows. Defaulting to append.', err);
  }

  // If a target row is found, use PUT to write to that specific row instead of POST append!
  if (targetRowIndex !== -1) {
    const spreadsheetRowNumber = targetRowIndex + 1;
    
    // Read existing standard number in Column A of the spreadsheet row
    const existingNoStr = existingRows[targetRowIndex]?.[0];
    const resolvedNo = existingNoStr ? parseInt(existingNoStr, 10) : (targetRowIndex - headerRowIndex);
    evaluation.no = resolvedNo || (targetRowIndex - headerRowIndex);

    const rowValues = COLUMN_MAPPINGS.map(mapping => {
      const val = evaluation[mapping.codeKey];
      if (val === undefined || val === null) {
        return '';
      }
      return String(val);
    });

    const encodedSheetName = encodeURIComponent(sheetName);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodedSheetName}!A${spreadsheetRowNumber}?valueInputOption=USER_ENTERED`;

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${resolvedToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: `${sheetName}!A${spreadsheetRowNumber}`,
        majorDimension: 'ROWS',
        values: [rowValues],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Google Sheets API Error [Update Row]: ${response.status} - ${errorText}`);
    }

    // Sync to Firestore for bypass token tracking
    if (usingBypassToken) {
      try {
        const db = getFirestoreDb();
        if (db) {
          await addDoc(collection(db, 'evaluations'), evaluation);
        }
      } catch (fsErr) {
        console.warn('Failed to sync bypass appends to Firestore:', fsErr);
        handleFirestoreError(fsErr);
      }
    }

    return response.json();
  }

  // Fallback: standard Append
  const encodedSheetName = encodeURIComponent(sheetName);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodedSheetName}!A:append?valueInputOption=USER_ENTERED`;

  const rowValues = COLUMN_MAPPINGS.map(mapping => {
    const val = evaluation[mapping.codeKey];
    if (val === undefined || val === null) {
      return '';
    }
    return String(val);
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resolvedToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      range: `${sheetName}!A`,
      majorDimension: 'ROWS',
      values: [rowValues],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Google Sheets API Error [Append]: ${response.status} - ${errorText}`);
  }

  // Sync to Firestore for bypass token tracking
  if (usingBypassToken) {
    try {
      const db = getFirestoreDb();
      if (db) {
        await addDoc(collection(db, 'evaluations'), evaluation);
      }
    } catch (fsErr) {
      console.warn('Failed to sync bypass appends to Firestore:', fsErr);
      handleFirestoreError(fsErr);
    }
  }

  return response.json();
}

// Creates the correct header layout
export async function initializeSheetHeaders(sheetName: string, accessToken: string): Promise<any> {
  if (accessToken === 'offline-local-mode' || accessToken === 'online-database-mode') {
    return { spreadsheetId: SPREADSHEET_ID, updatedCells: 40 };
  }

  const encodedSheetName = encodeURIComponent(sheetName);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodedSheetName}!A1:AS1?valueInputOption=USER_ENTERED`;

  const headers = COLUMN_MAPPINGS.map(item => item.sheetHeader);

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      range: `${sheetName}!A1:AS1`,
      majorDimension: 'ROWS',
      values: [headers],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Google Sheets API Error [Headers]: ${response.status} - ${errorText}`);
  }

  return response.json();
}

// Parses raw row arrays into strong typed EvaluationData
export function parseSheetRows(rows: string[][]): EvaluationData[] {
  if (rows.length <= 1) return [];

  // Find the parameter header row dynamically by finding the row containing the most active parameter keywords
  let headerRowIndex = 0;
  let maxMatches = 0;
  const normMappings = COLUMN_MAPPINGS.map(m => m.sheetHeader.trim().toLowerCase().replace(/\s+/g, ' '));

  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const row = rows[i];
    if (!row) continue;
    let matches = 0;
    row.forEach(cell => {
      if (cell) {
        const normCell = cell.trim().toLowerCase().replace(/\s+/g, ' ');
        if (normMappings.some(m => m === normCell || normCell.includes(m) || m.includes(normCell))) {
          matches++;
        }
      }
    });

    if (matches > maxMatches) {
      maxMatches = matches;
      headerRowIndex = i;
    }
  }

  // Fallback to old heuristic if no parameters were matched at all
  if (maxMatches < 3) {
    for (let i = 0; i < Math.min(rows.length, 10); i++) {
      const row = rows[i];
      if (row && row.length > 0 && (row[0]?.trim() === 'NO' || String(row[1] || '').toLowerCase().includes('penilaian'))) {
        headerRowIndex = i;
        break;
      }
    }
  }

  const headerRow = rows[headerRowIndex] || [];
  const prevRow = rows[headerRowIndex - 1] || [];
  const headerMap: { [key: string]: number } = {};

  // Map from main header row (contains active sub-parameters)
  headerRow.forEach((cell, idx) => {
    if (cell) {
      const normCell = cell.trim().toLowerCase().replace(/\s+/g, ' ');
      headerMap[normCell] = idx;
    }
  });

  // Map from category row above, handling vertical layout merges (like NO, Tgl Penilaian, NIK, etc.)
  prevRow.forEach((cell, idx) => {
    if (cell) {
      const normCell = cell.trim().toLowerCase().replace(/\s+/g, ' ');
      if (headerMap[normCell] === undefined || !headerRow[idx]) {
        headerMap[normCell] = idx;
      }
      
      // Also register combined header match (category + sub-parameter)
      if (headerRow[idx]) {
        const combined = (cell.trim() + ' ' + headerRow[idx].trim()).toLowerCase().replace(/\s+/g, ' ');
        headerMap[combined] = idx;
      }
    }
  });

  const dataRows = rows.slice(headerRowIndex + 1);

  const parsedList = dataRows.map((row, index) => {
    // Determine number (NO) in column A
    const originalNoStr = row[0];
    const originalNo = originalNoStr ? parseInt(originalNoStr, 10) : (index + 1);

    const evaluation: any = {
      no: originalNo || (index + 1),
    };

    // For safety, populate default empty strings
    COLUMN_MAPPINGS.forEach(mapping => {
      if (mapping.codeKey !== 'no') {
        evaluation[mapping.codeKey] = '';
      }
    });

    // Match either by index directly (as ordering is key) or by header name
    COLUMN_MAPPINGS.forEach((mapping, mappingIndex) => {
      if (mapping.codeKey === 'no') return;

      // Find column index dynamically by header name first, fallback to original mappingIndex
      const normHeader = mapping.sheetHeader.trim().toLowerCase().replace(/\s+/g, ' ');
      let actualIdx = headerMap[normHeader];
      if (actualIdx === undefined) {
        // Fallback to searching with partial match in case of typos in sheet headers
        actualIdx = headerRow.findIndex(h => 
          h && h.trim().toLowerCase().replace(/\s+/g, ' ') === normHeader
        );
        if (actualIdx === -1) {
          actualIdx = prevRow.findIndex(h => 
            h && h.trim().toLowerCase().replace(/\s+/g, ' ') === normHeader
          );
        }
      }
      if (actualIdx === -1 || actualIdx === undefined) {
        actualIdx = mappingIndex;
      }

      // Try index match
      if (actualIdx < row.length) {
        let val: any = row[actualIdx];
        if (mapping.category === 'SCORE_PARAM') {
          // Normalize case-insensitively and support Spanish/English/Indonesian synonyms
          const valStr = String(val || '').trim();
          const upperVal = valStr.toUpperCase();
          if (upperVal === 'YES' || upperVal === 'Y' || upperVal === 'YA' || upperVal === 'TRUE' || upperVal === 'OK' || upperVal === '1') {
            evaluation[mapping.codeKey] = 'Yes';
          } else if (upperVal === 'NO' || upperVal === 'N' || upperVal === 'TIDAK' || upperVal === 'FALSE' || upperVal === '0') {
            evaluation[mapping.codeKey] = 'No';
          } else if (upperVal === 'N/A' || upperVal === 'NA' || upperVal === '-' || upperVal === '') {
            evaluation[mapping.codeKey] = 'N/A';
          } else {
            // Keep original casing/value if it matches Yes/No/N/A, otherwise default to N/A
            if (val === 'Yes' || val === 'No' || val === 'N/A') {
              evaluation[mapping.codeKey] = val;
            } else {
              evaluation[mapping.codeKey] = 'N/A'; // default safe empty value instead of 'Yes'
            }
          }
        } else if (mapping.codeKey === 'score') {
          // Clean the score if it contains percent sign, e.g. "95%" -> 95
          if (typeof val === 'string' && val.includes('%')) {
            evaluation.score = parseFloat(val.replace('%', '')) || 0;
          } else {
            evaluation.score = parseFloat(val) || 0;
            // Handle fractional score like 0.95 -> 95%
            if (evaluation.score > 0 && evaluation.score <= 1) {
              evaluation.score = evaluation.score * 100;
            }
          }
        } else {
          let cleanVal = val || '';
          if ((mapping.codeKey === 'nik' || mapping.codeKey === 'custId') && typeof cleanVal === 'string') {
            const trimmed = cleanVal.trim();
            if (/^\d+\.\d+$/.test(trimmed)) {
              cleanVal = trimmed.split('.')[0];
            }
          }
          evaluation[mapping.codeKey] = cleanVal;
        }
      }
    });

    return evaluation as EvaluationData;
  });

  // Filter out any rows that are completely empty or represent dummy prefilled template rows
  // A row is valid if it has at least 'tglPenilaian' AND 'namaAgent' (excluding header strings themselves)
  return parsedList.filter(e => {
    const tgl = e.tglPenilaian?.trim();
    const agent = e.namaAgent?.trim();
    
    if (!tgl || !agent) return false;
    
    // Ignore header row if it leaked in
    if (tgl.toLowerCase().includes('penilaian') || agent.toLowerCase().includes('agent')) return false;
    
    return true;
  });
}

export async function deleteEvaluationRow(
  sheetName: string,
  evaluation: EvaluationData,
  accessToken: string
): Promise<any> {
  if (accessToken === 'online-database-mode') {
    try {
      const db = getFirestoreDb();
      if (!db) {
        throw new Error('Firestore is unavailable (quota exceeded or uninitialized)');
      }
      const querySnapshot = await getDocs(collection(db, 'evaluations'));
      let docIdToDelete: string | null = null;
      querySnapshot.forEach((doc) => {
        const d = doc.data();
        if (
          d.tglPenilaian?.trim() === evaluation.tglPenilaian?.trim() &&
          d.namaAgent?.trim() === evaluation.namaAgent?.trim() &&
          d.nik?.trim() === evaluation.nik?.trim() &&
          d.tglInteraksi?.trim() === evaluation.tglInteraksi?.trim()
        ) {
          docIdToDelete = doc.id;
        }
      });
      if (docIdToDelete) {
        await deleteDoc(doc(db, 'evaluations', docIdToDelete));
      }
    } catch (e) {
      console.error('Failed to delete row from Firestore: ', e);
      handleFirestoreError(e);
    }
    
    // Synced fallback write to local storage
    const localStoreKey = 'qa_evaluations_local_v1';
    const stored = localStorage.getItem(localStoreKey);
    const evals: EvaluationData[] = stored ? JSON.parse(stored) : [];
    const filtered = evals.filter(e => !(
      e.tglPenilaian?.trim() === evaluation.tglPenilaian?.trim() &&
      e.namaAgent?.trim() === evaluation.namaAgent?.trim() &&
      e.nik?.trim() === evaluation.nik?.trim() &&
      e.tglInteraksi?.trim() === evaluation.tglInteraksi?.trim()
    ));
    localStorage.setItem(localStoreKey, JSON.stringify(filtered));
    return { success: true };
  }

  if (accessToken === 'offline-local-mode') {
    const localStoreKey = 'qa_evaluations_local_v1';
    let stored = localStorage.getItem(localStoreKey);
    const evals: EvaluationData[] = stored ? JSON.parse(stored) : [];
    
    const filtered = evals.filter(e => !(
      e.tglPenilaian?.trim() === evaluation.tglPenilaian?.trim() &&
      e.namaAgent?.trim() === evaluation.namaAgent?.trim() &&
      e.nik?.trim() === evaluation.nik?.trim() &&
      e.tglInteraksi?.trim() === evaluation.tglInteraksi?.trim()
    ));
    
    localStorage.setItem(localStoreKey, JSON.stringify(filtered));
    return { success: true };
  }

  const existingRows = await getSheetData(sheetName, accessToken);
  if (!existingRows || existingRows.length === 0) {
    throw new Error('Spreadsheet tidak memiliki data.');
  }

  // Find the header row
  let headerRowIndex = -1;
  for (let i = 0; i < existingRows.length; i++) {
    const row = existingRows[i];
    if (row && row.length > 0 && (row[0]?.trim() === 'NO' || row[1]?.toLowerCase().includes('penilaian'))) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex === -1) {
    headerRowIndex = 0; // fallback
  }

  // Find the matching row
  let targetRowIndex = -1;
  for (let i = headerRowIndex + 1; i < existingRows.length; i++) {
    const row = existingRows[i];
    if (row && row.length > 6) {
      const tglMatch = row[1]?.trim() === evaluation.tglPenilaian?.trim();
      const agentMatch = row[5]?.trim() === evaluation.namaAgent?.trim();
      const nikMatch = row[6]?.trim() === evaluation.nik?.trim();
      if (tglMatch && agentMatch && nikMatch) {
        targetRowIndex = i;
        break;
      }
    }
  }

  if (targetRowIndex === -1) {
    throw new Error('Evaluasi yang ingin dihapus tidak ditemukan di Google Sheets.');
  }

  const rowNumber = targetRowIndex + 1;
  const encodedSheetName = encodeURIComponent(sheetName);
  // Clear columns B (Tgl Penilaian) through AZ of that row number
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodedSheetName}!B${rowNumber}:ZZ${rowNumber}:clear`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Google Sheets API Error [Clear Row]: ${response.status} - ${errorText}`);
  }

  return response.json();
}

export async function insertEvaluationRowAfter(
  sheetName: string,
  afterEvaluation: EvaluationData,
  evaluation: EvaluationData,
  accessToken: string
): Promise<any> {
  if (accessToken === 'online-database-mode') {
    try {
      const db = getFirestoreDb();
      if (!db) {
        throw new Error('Firestore is unavailable (quota exceeded or uninitialized)');
      }
      const querySnapshot = await getDocs(collection(db, 'evaluations'));
      const evals: EvaluationData[] = [];
      const docMapping: Record<string, string> = {};
      querySnapshot.forEach((doc) => {
        const data = doc.data() as EvaluationData;
        const uniqueKey = `${data.tglPenilaian}-${data.namaAgent}-${data.nik}-${data.tglInteraksi}`;
        docMapping[uniqueKey] = doc.id;
        evals.push(data);
      });
      
      evals.sort((a, b) => (a.no || 0) - (b.no || 0));
      
      const targetIdx = evals.findIndex(e => 
        e.tglPenilaian?.trim() === afterEvaluation.tglPenilaian?.trim() &&
        e.namaAgent?.trim() === afterEvaluation.namaAgent?.trim() &&
        e.nik?.trim() === afterEvaluation.nik?.trim() &&
        e.tglInteraksi?.trim() === afterEvaluation.tglInteraksi?.trim()
      );
      
      if (targetIdx !== -1) {
        evals.splice(targetIdx + 1, 0, evaluation);
      } else {
        evals.push(evaluation);
      }
      
      for (let i = 0; i < evals.length; i++) {
        const ev = evals[i];
        ev.no = i + 1;
        const key = `${ev.tglPenilaian}-${ev.namaAgent}-${ev.nik}-${ev.tglInteraksi}`;
        const docId = docMapping[key];
        if (docId) {
          await setDoc(doc(db, 'evaluations', docId), ev);
        } else {
          await addDoc(collection(db, 'evaluations'), ev);
        }
      }
    } catch (e) {
      console.error('Failed to insert row after in Firestore: ', e);
      handleFirestoreError(e);
    }
    
    // Synced local storage write
    const localStoreKey = 'qa_evaluations_local_v1';
    const stored = localStorage.getItem(localStoreKey);
    const evals: EvaluationData[] = stored ? JSON.parse(stored) : [];
    const targetIdx = evals.findIndex(e => 
      e.tglPenilaian?.trim() === afterEvaluation.tglPenilaian?.trim() &&
      e.namaAgent?.trim() === afterEvaluation.namaAgent?.trim() &&
      e.nik?.trim() === afterEvaluation.nik?.trim() &&
      e.tglInteraksi?.trim() === afterEvaluation.tglInteraksi?.trim()
    );
    if (targetIdx !== -1) {
      evals.splice(targetIdx + 1, 0, evaluation);
    } else {
      evals.push(evaluation);
    }
    evals.forEach((e, idx) => {
      e.no = idx + 1;
    });
    localStorage.setItem(localStoreKey, JSON.stringify(evals));
    return { spreadsheetId: SPREADSHEET_ID, updatedRows: 1 };
  }

  if (accessToken === 'offline-local-mode') {
    const localStoreKey = 'qa_evaluations_local_v1';
    let stored = localStorage.getItem(localStoreKey);
    const evals: EvaluationData[] = stored ? JSON.parse(stored) : [];
    
    const targetIdx = evals.findIndex(e => 
      e.tglPenilaian?.trim() === afterEvaluation.tglPenilaian?.trim() &&
      e.namaAgent?.trim() === afterEvaluation.namaAgent?.trim() &&
      e.nik?.trim() === afterEvaluation.nik?.trim() &&
      e.tglInteraksi?.trim() === afterEvaluation.tglInteraksi?.trim()
    );
    
    if (targetIdx !== -1) {
      evals.splice(targetIdx + 1, 0, evaluation);
    } else {
      evals.push(evaluation);
    }
    
    evals.forEach((e, idx) => {
      e.no = idx + 1;
    });
    
    localStorage.setItem(localStoreKey, JSON.stringify(evals));
    return { spreadsheetId: SPREADSHEET_ID, updatedRows: 1 };
  }

  const existingRows = await getSheetData(sheetName, accessToken);
  if (!existingRows || existingRows.length === 0) {
    return appendEvaluationRow(sheetName, evaluation, accessToken);
  }

  let headerRowIndex = -1;
  for (let i = 0; i < existingRows.length; i++) {
    const row = existingRows[i];
    if (row && row.length > 0 && (row[0]?.trim() === 'NO' || row[1]?.toLowerCase().includes('penilaian'))) {
      headerRowIndex = i;
      break;
    }
  }
  if (headerRowIndex === -1) headerRowIndex = 0;

  let targetRowIndex = -1;
  for (let i = headerRowIndex + 1; i < existingRows.length; i++) {
    const row = existingRows[i];
    if (row && row.length > 6) {
      const tglMatch = row[1]?.trim() === afterEvaluation.tglPenilaian?.trim();
      const agentMatch = row[5]?.trim() === afterEvaluation.namaAgent?.trim();
      const nikMatch = row[6]?.trim() === afterEvaluation.nik?.trim();
      if (tglMatch && agentMatch && nikMatch) {
        targetRowIndex = i;
        break;
      }
    }
  }

  if (targetRowIndex === -1) {
    return appendEvaluationRow(sheetName, evaluation, accessToken);
  }

  let finalSheetId = TARGET_GID;
  try {
    const metadata = await getSpreadsheetMetadata(accessToken);
    const match = metadata.find(s => s.title?.toLowerCase() === sheetName?.toLowerCase());
    if (match) {
      finalSheetId = match.sheetId;
    }
  } catch (err) {
    console.warn('Failed to resolve dynamic sheetId, using default GID', err);
  }

  const batchUpdateUrl = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}:batchUpdate`;
  const insertBody = {
    requests: [
      {
        insertDimension: {
          range: {
            sheetId: finalSheetId,
            dimension: 'ROWS',
            startIndex: targetRowIndex + 1,
            endIndex: targetRowIndex + 2
          },
          inheritFromBefore: true
        }
      }
    ]
  };

  const insertResponse = await fetch(batchUpdateUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(insertBody),
  });

  if (!insertResponse.ok) {
    const errorText = await insertResponse.text();
    throw new Error(`Google Sheets API Error [Insert Row]: ${insertResponse.status} - ${errorText}`);
  }

  const newRowNumber = targetRowIndex + 2;
  evaluation.no = afterEvaluation.no || (targetRowIndex - headerRowIndex);

  const rowValues = COLUMN_MAPPINGS.map(mapping => {
    const val = evaluation[mapping.codeKey];
    if (val === undefined || val === null) {
      return '';
    }
    return String(val);
  });

  const encodedSheetName = encodeURIComponent(sheetName);
  const writeUrl = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodedSheetName}!A${newRowNumber}?valueInputOption=USER_ENTERED`;

  const writeResponse = await fetch(writeUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      range: `${sheetName}!A${newRowNumber}`,
      majorDimension: 'ROWS',
      values: [rowValues],
    }),
  });

  if (!writeResponse.ok) {
    const errorText = await writeResponse.text();
    throw new Error(`Google Sheets API Error [Write Row]: ${writeResponse.status} - ${errorText}`);
  }

  return writeResponse.json();
}

export interface UserSheetDetails {
  segment: string;
  leader: string;
  spv: string;
  los: string;
  email: string;
}

export const FALLBACK_USERS: UserSheetDetails[] = [
  { segment: 'VA', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'E', email: 'aldiana.aldi07@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'B', email: 'arfisandi@gmail.com' },
  { segment: 'EMAIL', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'D', email: 'asepjamian.inf@gmail.com' },
  { segment: 'VA', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'C', email: 'mirzut.orbit@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'C', email: 'deasy.yuliandini@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'D', email: 'ecmuharram@gmail.com' },
  { segment: 'VA', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'C', email: 'endraady.pratama@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'C', email: 'fanighufran@gmail.com' },
  { segment: 'VA', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'D', email: 'ismayasyaf@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'E', email: 'heryani1384@gmail.com' },
  { segment: 'SOSMED', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'D', email: 'gogiraira@gmail.com' },
  { segment: 'TW DM MOBILE', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'C', email: 'suryawanmelta@gmail.com' },
  { segment: 'VA', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'C', email: 'nazaranakbaik@gmail.com' },
  { segment: 'VA', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'B', email: 'm.rahadianipras92@gmail.com' },
  { segment: 'VA', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'B', email: 'mujihastuti194@gmail.com' },
  { segment: 'EMAIL', leader: 'MUJI HASTUTI', spv: 'AAN YANUAR', los: 'E', email: 'mutiarawidianingtyas@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'iken.do13@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'adindanoviaryanti@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'awaliraka@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'riaardhiy@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'trias130487@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'wendayanih@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'B', email: 'adyroufu@gmail.com' },
  { segment: 'FB DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'tl-ecare-tsel@googlegroups.com' },
  { segment: 'EMAIL', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'E', email: 'hilman0377@gmail.com' },
  { segment: 'VA', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'aan.yanuar003@gmail.com' },
  { segment: 'VA', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'julpaish@gmail.com' },
  { segment: 'VA', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'jodi.ijonk@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'B', email: 'senatrya.gayo@gmail.com' },
  { segment: 'FB DM FIXED', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'C', email: 'qco.wso@gmail.com' },
  { segment: 'IG DM MOBILE', leader: 'ALDIANA', spv: 'DI RIZKY HANDO', los: 'A', email: 'teamleaderwso@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'MEGA VANYA R', spv: 'DI RIZKY HANDO', los: 'E', email: 'qcotelkomcare@gmail.com' },
  { segment: 'IG DM FIXED', leader: 'YULIANDINI KU', spv: 'DI RIZKY HANDO', los: 'C', email: 'martadewir@gmail.com' },
  { segment: 'EMAIL', leader: 'YULIANDINI KU', spv: 'DI RIZKY HANDO', los: 'C', email: 'siwicak09@gmail.com' },
  { segment: 'VA', leader: 'YULIANDINI KU', spv: 'DI RIZKY HANDO', los: 'C', email: 'sriningyantik@gmail.com' },
];

export async function getUserSheetDetails(accessToken: string, targetEmail: string): Promise<UserSheetDetails | null> {
  const cleanTarget = targetEmail.trim().toLowerCase();
  let resolvedToken = accessToken;
  let usingBypassToken = false;

  if (accessToken === 'online-database-mode') {
    const cachedToken = await getCachedGoogleToken();
    if (cachedToken) {
      resolvedToken = cachedToken;
      usingBypassToken = true;
    }
  }

  // If using email/password bypass AND we have no cached Google OAuth token, fallback to local/public list
  if (resolvedToken === 'online-database-mode' || resolvedToken === 'offline-local-mode') {
    try {
      const csvRows = await fetchPublicSheetCSV('LOS dan Email');
      // Skipped header row
      for (let i = 1; i < csvRows.length; i++) {
        const row = csvRows[i];
        if (row && row.length > 10) {
          const rowEmail = row[10]?.trim().toLowerCase();
          if (rowEmail === cleanTarget) {
            return {
              segment: row[2] || '', // Column C
              leader: row[3] || '',  // Column D
              spv: row[4] || '',     // Column E
              los: row[5] || '',     // Column F
              email: rowEmail,
            };
          }
        }
      }
    } catch (err) {
      console.error('Failed to load user sheet details from public CSV bypass:', err);
    }

    // Try to get from Firestore cache first
    try {
      const cached = await getCachedLosDanEmailRowsFromFirestore();
      if (cached && cached.length > 0) {
        const matched = cached.find(r => r.email.toLowerCase().trim() === cleanTarget);
        if (matched) {
          return {
            segment: matched.segment,
            leader: matched.leader,
            spv: matched.spv,
            los: matched.los,
            email: matched.email
          };
        }
      }
    } catch (fsErr) {
      console.warn('Failed to retrieve user details fallback from Firestore:', fsErr);
    }

    // Direct fallback to local hardcoded list
    const matched = FALLBACK_USERS.find(fu => fu.email.toLowerCase().trim() === cleanTarget);
    if (matched) {
      return matched;
    }
    return null;
  }

  try {
    const encodedSheetName = encodeURIComponent('LOS dan Email');
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodedSheetName}!C:K`;
    
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${resolvedToken}`,
      },
    });

    if (!response.ok) {
      console.warn(`Failed to fetch user list from sheet: ${response.status}`);
      // Try Firestore cache before failing
      try {
        const cached = await getCachedLosDanEmailRowsFromFirestore();
        if (cached && cached.length > 0) {
          const matched = cached.find(r => r.email.toLowerCase().trim() === cleanTarget);
          if (matched) {
            return {
              segment: matched.segment,
              leader: matched.leader,
              spv: matched.spv,
              los: matched.los,
              email: matched.email
            };
          }
        }
      } catch (e) {
         // ignore
      }

      // If we used a failing bypass token, fall back to offline user check
      if (usingBypassToken) {
        const matched = FALLBACK_USERS.find(fu => fu.email.toLowerCase().trim() === cleanTarget);
        if (matched) return matched;
      }
      return null;
    }

    const data = await response.json();
    const rows = data.values || [];
    
    // We start from 1 to skip header text
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      // Column K is at index 8 relative to column C (C=0, D=1, E=2, F=3, G=4, H=5, I=6, J=7, K=8)
      if (row && row.length > 8) {
        const rowEmail = row[8]?.trim().toLowerCase();
        if (rowEmail === cleanTarget) {
          return {
            segment: row[0] || '',
            leader: row[1] || '',
            spv: row[2] || '',
            los: row[3] || '',
            email: rowEmail,
          };
        }
      }
    }
  } catch (err) {
    console.error('Error in getUserSheetDetails fetch, falling back to local list:', err);
    // Try Firestore cached first
    try {
      const cached = await getCachedLosDanEmailRowsFromFirestore();
      if (cached && cached.length > 0) {
        const matched = cached.find(r => r.email.toLowerCase().trim() === cleanTarget);
        if (matched) {
          return {
            segment: matched.segment,
            leader: matched.leader,
            spv: matched.spv,
            los: matched.los,
            email: matched.email
          };
        }
      }
    } catch (e) {}

    // Offline final fallback if token fail/expired
    const matched = FALLBACK_USERS.find(fu => fu.email.toLowerCase().trim() === cleanTarget);
    if (matched) {
      return matched;
    }
  }
  return null;
}

export interface LosEmailRow {
  nik: string;
  namaAgent: string;
  segment: string;
  leader: string;
  spv: string;
  los: string;
  email: string;
}

export async function cacheLosDanEmailRowsToFirestore(rows: LosEmailRow[]): Promise<void> {
  try {
    const db = getFirestoreDb();
    if (!db) return;
    await setDoc(doc(db, 'evaluations', 'los_dan_email_cache'), {
      rows,
      updatedAt: new Date().toISOString()
    });
    console.log(`Saved ${rows.length} LOS dan Email rows cache to Firestore.`);
  } catch (err) {
    console.warn('Failed to cache LOS dan Email rows to Firestore:', err);
    handleFirestoreError(err);
  }
}

export async function getCachedLosDanEmailRowsFromFirestore(): Promise<LosEmailRow[] | null> {
  try {
    const db = getFirestoreDb();
    if (!db) return null;
    const docSnap = await getDoc(doc(db, 'evaluations', 'los_dan_email_cache'));
    if (docSnap.exists()) {
      const data = docSnap.data();
      if (data && Array.isArray(data.rows)) {
        return data.rows as LosEmailRow[];
      }
    }
  } catch (err) {
    console.warn('Failed to retrieve cached LOS dan Email rows from Firestore:', err);
    handleFirestoreError(err);
  }
  return null;
}

// Helper to discover agents from past evaluations in Firestore or localStorage
export async function discoverAgentsFromEvaluations(): Promise<LosEmailRow[]> {
  const discovered: LosEmailRow[] = [];
  const discoveredKeys = new Set<string>();

  // 1. Try Firestore evaluations collection
  try {
    const db = getFirestoreDb();
    if (db) {
      const querySnapshot = await getDocs(collection(db, 'evaluations'));
      querySnapshot.forEach((doc) => {
        if (doc.id !== 'google_token_bypass' && doc.id !== 'los_dan_email_cache') {
          const data = doc.data() as any;
          if (data && data.nik && data.namaAgent) {
            const key = String(data.nik).trim().toLowerCase();
            if (!discoveredKeys.has(key)) {
              discoveredKeys.add(key);
              discovered.push({
                nik: String(data.nik).trim(),
                namaAgent: String(data.namaAgent).trim(),
                segment: String(data.chanelSample || data.segment || '').trim(),
                leader: String(data.namaPenilai || '').trim(),
                spv: String(data.spv || '').trim(),
                los: String(data.los || '').trim(),
                email: String(data.email || '').trim()
              });
            }
          }
        }
      });
    }
  } catch (fsErr) {
    console.warn('Failed to harvest agents from Firestore historical evaluations:', fsErr);
  }

  // 2. Try localStorage evaluations
  try {
    const stored = localStorage.getItem('qa_evaluations_local_v1');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        parsed.forEach((item: any) => {
          if (item && item.nik && item.namaAgent) {
            const key = String(item.nik).trim().toLowerCase();
            if (!discoveredKeys.has(key)) {
              discoveredKeys.add(key);
              discovered.push({
                nik: String(item.nik).trim(),
                namaAgent: String(item.namaAgent).trim(),
                segment: String(item.chanelSample || item.segment || '').trim(),
                leader: String(item.namaPenilai || '').trim(),
                spv: String(item.spv || '').trim(),
                los: String(item.los || '').trim(),
                email: String(item.email || '').trim()
              });
            }
          }
        });
      }
    }
  } catch (lsErr) {
    console.warn('Failed to harvest agents from localStorage:', lsErr);
  }

  return discovered;
}

// Retrieves fallback agents merged with any discovered/past agents
export async function getFallbackAgentRows(): Promise<LosEmailRow[]> {
  try {
    const customList = localStorage.getItem('custom_los_dan_email');
    if (customList) {
      const parsed = JSON.parse(customList);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Failed to parse custom LOS dan Email fallback:', err);
  }

  const fallbackList = FALLBACK_USERS.map((u, i) => ({
    nik: `100${i + 1}`,
    namaAgent: `Agent ${u.leader} ${i + 1}`,
    segment: u.segment,
    leader: u.leader,
    spv: u.spv,
    los: u.los,
    email: u.email
  }));

  try {
    const harvested = await discoverAgentsFromEvaluations();
    if (harvested.length > 0) {
      const mergedMap = new Map<string, LosEmailRow>();
      harvested.forEach(h => mergedMap.set(h.nik.toLowerCase(), h));
      fallbackList.forEach(f => {
        const key = f.nik.toLowerCase();
        if (!mergedMap.has(key)) {
          mergedMap.set(key, f);
        }
      });
      return Array.from(mergedMap.values());
    }
  } catch (err) {
    console.warn('Failed to merge harvested agents into fallback:', err);
  }

  return fallbackList;
}

export async function getLosDanEmailRowsBase(accessToken: string): Promise<LosEmailRow[]> {
  let resolvedToken = accessToken;
  let usingBypassToken = false;

  if (accessToken === 'online-database-mode') {
    const cachedToken = await getCachedGoogleToken();
    if (cachedToken) {
      resolvedToken = cachedToken;
      usingBypassToken = true;
    }
  }

  if (!resolvedToken || resolvedToken === 'offline-local-mode' || resolvedToken === 'online-database-mode') {
    try {
      const csvRows = await fetchPublicSheetCSV('LOS dan Email');
      const results: LosEmailRow[] = [];
      // Skip header row
      for (let i = 1; i < csvRows.length; i++) {
        const row = csvRows[i];
        if (row && row.length >= 2) {
          results.push({
            nik: row[0]?.trim() || '',
            namaAgent: row[1]?.trim() || '',
            segment: row[2]?.trim() || '',
            leader: row[3]?.trim() || '',
            spv: row[4]?.trim() || '',
            los: row[5]?.trim() || '',
            email: row[10]?.trim() || '',
          });
        }
      }
      if (results.length > 0) {
        cacheLosDanEmailRowsToFirestore(results).catch(err => {
          console.warn('Failed to cache LOS dan Email to Firestore:', err);
        });
        return results;
      }
    } catch (err) {
      console.error('Error fetching LOS dan Email data via public CSV:', err);
    }

    // Try to get from Firestore cache first as fallback before using hardcoded fallback users
    try {
      const cached = await getCachedLosDanEmailRowsFromFirestore();
      if (cached && cached.length > 0) {
        console.log('Successfully retrieved LOS dan Email rows from Firestore cache');
        return cached;
      }
    } catch (fsErr) {
      console.warn('Failed to fetch fallback from Firestore cache:', fsErr);
    }

    // Return sample/mock fallback rows using FALLBACK_USERS as seed + any harvested agents
    return getFallbackAgentRows();
  }

  try {
    const encodedSheetName = encodeURIComponent('LOS dan Email');
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values/${encodedSheetName}!A:K`;
    
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${resolvedToken}`,
      },
    });

    if (!response.ok) {
      console.warn(`Failed to fetch LOS dan Email from sheet: ${response.status}`);
      if (response.status === 401 && usingBypassToken) {
        clearCachedGoogleToken().catch(err => {
          console.warn('Failed to clear cached Google token:', err);
        });
      }
      // Graceful fallback without throwing a breaking error
      try {
        const cached = await getCachedLosDanEmailRowsFromFirestore();
        if (cached && cached.length > 0) {
          console.info('Successfully retrieved LOS dan Email rows from Firestore cache fallback');
          return cached;
        }
      } catch (fsErr) {
        console.warn('Failed to retrieve cached LOS dan Email rows after failure:', fsErr);
      }
      return getFallbackAgentRows();
    }

    const data = await response.json();
    const rows = data.values || [];
    
    const results: LosEmailRow[] = [];
    // Skip header row
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (row && row.length >= 2) {
        // A=nik, B=namaAgent, C=segment, D=leader, E=spv, F=los, ..., K=email
        results.push({
          nik: row[0]?.trim() || '',
          namaAgent: row[1]?.trim() || '',
          segment: row[2]?.trim() || '',
          leader: row[3]?.trim() || '',
          spv: row[4]?.trim() || '',
          los: row[5]?.trim() || '',
          email: row[10]?.trim() || '',
        });
      }
    }
    
    if (results.length > 0) {
      cacheLosDanEmailRowsToFirestore(results).catch(err => {
        console.warn('Failed to cache Google API LOS dan Email to Firestore:', err);
      });
    }

    return results;
  } catch (err) {
    console.warn('Error fetching LOS dan Email data, falling back:', err);

    // Try to get from Firestore cache first as fallback
    try {
      const cached = await getCachedLosDanEmailRowsFromFirestore();
      if (cached && cached.length > 0) {
        console.log('Successfully retrieved LOS dan Email rows from Firestore cache');
        return cached;
      }
    } catch (fsErr) {
      console.warn('Failed to fetch fallback from Firestore cache:', fsErr);
    }

    return getFallbackAgentRows();
  }
}

export async function getLosDanEmailRows(accessToken: string): Promise<LosEmailRow[]> {
  let baseRows: LosEmailRow[] = [];
  try {
    baseRows = await getLosDanEmailRowsBase(accessToken);
  } catch (err) {
    console.error('getLosDanEmailRowsBase failed, getting fallback agent rows:', err);
    baseRows = await getFallbackAgentRows();
  }

  // Always merge with harvested agents from historical evaluations
  try {
    const harvested = await discoverAgentsFromEvaluations();
    if (harvested.length > 0) {
      const mergedMap = new Map<string, LosEmailRow>();
      // 1. Seed with harvested agents first (as fallback entries)
      harvested.forEach(h => {
        if (h && h.nik) {
          mergedMap.set(h.nik.trim().toLowerCase(), h);
        }
      });
      // 2. Overwrite with baseRows (sheets / cache configuration), which is authoritative
      baseRows.forEach(b => {
        if (b && b.nik) {
          mergedMap.set(b.nik.trim().toLowerCase(), b);
        }
      });
      return Array.from(mergedMap.values());
    }
  } catch (err) {
    console.warn('Failed to merge harvested agents into getLosDanEmailRows results:', err);
  }

  return baseRows;
}

// Public CSV parser helper
function parseCSV(text: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        cell += '"';
        i++; // skip next double quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' && !inQuotes) {
      row.push(cell);
      result.push(row);
      row = [];
      cell = '';
    } else if (char === '\r' && !inQuotes) {
      if (nextChar === '\n') {
        i++;
      }
      row.push(cell);
      result.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  if (cell || row.length > 0) {
    row.push(cell);
    result.push(row);
  }

  return result;
}

// Retrieves content from Google Sheets using public exports without any OAuth tokens
export async function fetchPublicSheetCSV(sheetNameOrGid: string | number): Promise<string[][]> {
  let gid: number | null = null;
  
  if (typeof sheetNameOrGid === 'number') {
    gid = sheetNameOrGid;
  } else {
    const normalized = sheetNameOrGid.trim().toLowerCase();
    if (normalized === 'los dan email' || normalized.includes('los dan')) {
      gid = LOS_EMAIL_GID;
    } else if (normalized === 'daily tapping' || normalized.includes('daily') || normalized.includes('tapping')) {
      gid = TARGET_GID;
    }
  }

  const identifierKey = gid !== null 
    ? `gid=${gid}` 
    : `sheet=${encodeURIComponent(sheetNameOrGid)}`;
  const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/export?format=csv&${identifierKey}`;
  
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`CSV download failed with status ${response.status}`);
  }
  const csvText = await response.text();
  
  // Guard against private Google Sheet redirect to HTML login screen
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/html') || csvText.trim().startsWith('<!DOCTYPE') || csvText.trim().startsWith('<html')) {
    throw new Error(`Google Sheet is restricted or private (HTML response received instead of CSV) for identifier: ${sheetNameOrGid}`);
  }
  
  return parseCSV(csvText);
}

export function parsePastedMasterData(text: string): LosEmailRow[] {
  const rows = text.split(/\r?\n/);
  const results: LosEmailRow[] = [];
  
  for (let i = 0; i < rows.length; i++) {
    const line = rows[i].trim();
    if (!line) continue;
    
    // Split by tab (Excel/Google Sheet copy & paste) or comma/semicolon
    const cols = line.split(/\t/);
    if (cols.length >= 2) {
      // Check if this is the header row
      const firstCol = cols[0].trim().toLowerCase();
      if (firstCol.includes('nik') || firstCol.includes('id') || firstCol.includes('karyawan') || firstCol.includes('nama')) {
        continue; 
      }
      
      results.push({
        nik: cols[0]?.trim() || '',
        namaAgent: cols[1]?.trim() || '',
        segment: cols[2]?.trim() || '',
        leader: cols[3]?.trim() || '',
        spv: cols[4]?.trim() || '',
        los: cols[5]?.trim() || '',
        email: cols[10]?.trim() || cols[6]?.trim() || '',
      });
    } else {
      // Try comma split as fallback
      const commaCols = line.split(/[,;]/);
      if (commaCols.length >= 2) {
        if (commaCols[0].trim().toLowerCase().includes('nik') || commaCols[0].trim().toLowerCase().includes('id') || commaCols[0].trim().toLowerCase().includes('karyawan') || commaCols[0].trim().toLowerCase().includes('nama')) continue;
        results.push({
          nik: commaCols[0]?.trim() || '',
          namaAgent: commaCols[1]?.trim() || '',
          segment: commaCols[2]?.trim() || '',
          leader: commaCols[3]?.trim() || '',
          spv: commaCols[4]?.trim() || '',
          los: commaCols[5]?.trim() || '',
          email: commaCols[10]?.trim() || commaCols[6]?.trim() || '',
        });
      }
    }
  }
  return results;
}

