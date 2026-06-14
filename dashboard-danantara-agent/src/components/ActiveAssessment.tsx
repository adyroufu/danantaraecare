import { useState, useEffect, useMemo, ChangeEvent, FormEvent } from 'react';
import { EvaluationData, EVALUATION_PARAMETERS, ScoreValue, ScoreItem, PARAMETER_TOOLTIPS } from '../types';
import { appendEvaluationRow, insertEvaluationRowAfter, getLosDanEmailRows, LosEmailRow, FALLBACK_USERS, isFirestoreQuotaExceeded, parsePastedMasterData } from '../services/sheets';
import { User } from 'firebase/auth';
import { 
  ArrowLeft, 
  Save, 
  HelpCircle, 
  CheckCircle,
  AlertTriangle,
  Flame,
  Info,
  ChevronRight,
  ClipboardCheck,
  Award,
  Loader2,
  Database,
  Upload,
  FileSpreadsheet
} from 'lucide-react';

const MASTER_PENILAI_LIST = [
  "MUJI HASTUTI",
  "ALDIANA",
  "MEGA VANYA R",
  "DEASY YULIANDINI KUSNADI",
  "ENDRA ADY PRATAMA",
  "MEILTHA SURYAWAN",
  "ILYAS AFANDI",
  "ERANGGA JULIO",
  "MICKY MARTILOVA",
  "MOHAMMAD FARIDZ",
  "RAKA AWALI",
  "HERYANI RESNAWATI",
  "ASEP JAMIAN NUGRAHA",
  "WENDAYANI",
  "TRIAS APRIANTO",
  "RIA CENDANA ARDHIYANINGTYAS",
  "MAS IRA APRILIA",
  "FANI GHUFRAN",
  "MUHAMMAD RAHADIAN IPRAS",
  "ARFI MAULANA SANDI",
  "ASEP SARIPUDIN",
  "FANZILA ISMAYASYA",
  "GHIFARY PRINARDI",
  "MUTIARA WIDIANINGTYAS",
  "NOVIYANTI",
  "WAHYUDIN EKO RIANTO",
  "ANGELY PUTRY",
  "EKA CAHYANA MUHARRAM",
  "NIKEN SUPRIHATUN",
  "ADHY SULISTRIYANTO",
  "ADI PRAYOGA",
  "AULIA HASSYATI",
  "AKBAR HENDRATMO",
  "ALI MUSTOFA",
  "BUDI BOWOLEKSONO",
  "CENDI SEPTIAN",
  "DESY SARAS WATI",
  "ERIKA KUSUMA WATI",
  "ERWIN RAHMANTO",
  "FIRDAN RAZAK",
  "FURI MEI LESTARI",
  "ICO IRAWAN EKO BUDIYANTO",
  "M HARIS FRAMADHIAN",
  "MELINIA FITRI DIANTI",
  "MIRA NGESTI VINARASARI",
  "MUHAMMAD BACHARUDDIN HABIBULLAH",
  "NIA SETYANINGSIH",
  "PRADANA HUMAMA AMMAR",
  "PUTRA PERDANA",
  "RIFANI",
  "RONA PANDURI",
  "YOHANA KRISDAYANTI",
  "ZENNY OKTA PRAKASIWI",
  "ANGGITIYA HEDIYANI RIZKI",
  "ANGGY YUDHA HAPSARI",
  "ANISA SUHRIAWATI",
  "ANNA MERLIANA SOMANA",
  "ARINA FAIZATI",
  "ARISTIKA RAMDHINI SUJONO",
  "AURA SYIFA KATARSIS",
  "BAMBANG PURWO SANTOSO",
  "DANA ISWANTO",
  "DEA DEWI FEBRIMA WAHTY",
  "DENNIS LIBYESTA",
  "DEWI SUCI",
  "DIAH ADISTY",
  "DIAH NANDA UTARI",
  "DIDIK SETIYANTO",
  "DIKI SOFYAN SETIAWAN",
  "EKO ARISTA",
  "FARIDA EKA HANDAYANI",
  "FAUZAN MUSTAFA",
  "FITRI TUNGGAL DEWI",
  "IRMA RISMAYASARI",
  "LAILI ANA MAFTUKHAH",
  "MUHAMMAD ILHAM ZEINI",
  "NELA SELVIA ANGGUN PURNAMAWATI",
  "RAINA",
  "RIFA ASSYIFA",
  "RIFKI ABDUL MAJID",
  "RITA TANGKELANGI",
  "RIZKA INDISWARI RAMADHANI",
  "RIZKY PUTRA PRASTAWA KUSNADI",
  "ROSSY RESTUTINI KUSUMAWATY",
  "S. SAVITA YULYANTI",
  "SANDY ARI WIBOWO",
  "SOFIANISA FITRIYATI PRISUNIA",
  "SYAIFUL ISLAM MUBAROK",
  "TEDY RONALDI",
  "YOSSIE RISANG ADI PUTRAWAN",
  "YUSUF ANGGAR SASMITO"
];

interface ActiveAssessmentProps {
  sheetName: string;
  accessToken: string;
  user: User;
  onCancel: () => void;
  onSuccess: () => void;
  isRolePlayMode?: boolean;
  rolePlayFor?: EvaluationData;
}

export default function ActiveAssessment({
  sheetName,
  accessToken,
  user,
  onCancel,
  onSuccess,
  isRolePlayMode = false,
  rolePlayFor
}: ActiveAssessmentProps) {
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmSave, setShowConfirmSave] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  
  // Section A & B: Data Input State
  const [formData, setFormData] = useState(() => {
    if (isRolePlayMode && rolePlayFor) {
      return {
        tglPenilaian: new Date().toISOString().split('T')[0],
        tglInteraksi: rolePlayFor.tglInteraksi || new Date().toISOString().split('T')[0],
        namaPenilai: '',
        posisiPenilai: '',
        namaAgent: rolePlayFor.namaAgent || '',
        nik: rolePlayFor.nik || '',
        site: rolePlayFor.site || '',
        chanelSample: rolePlayFor.chanelSample || '',
        namaPelangan: rolePlayFor.namaPelangan || '',
        custId: rolePlayFor.custId || '',
        msisdn: rolePlayFor.msisdn || '',
        jenisTapping: 'RolePlay',
        kategoriProduk: rolePlayFor.kategoriProduk || '',
        pertanyaan: rolePlayFor.pertanyaan || '',
        jawaban: rolePlayFor.jawaban || '',
        materiTapping: rolePlayFor.materiTapping || '',
        jenisInteraksi: rolePlayFor.jenisInteraksi || '',
        tahapanInteraksi: rolePlayFor.tahapanInteraksi || '',
        captureDokumentasi: ''
      };
    }
    return {
      tglPenilaian: new Date().toISOString().split('T')[0],
      tglInteraksi: new Date().toISOString().split('T')[0],
      namaPenilai: '',
      posisiPenilai: '',
      namaAgent: '',
      nik: '',
      site: '',
      chanelSample: '',
      namaPelangan: '',
      custId: '',
      msisdn: '',
      jenisTapping: '',
      kategoriProduk: '',
      pertanyaan: '',
      jawaban: '',
      materiTapping: '',
      jenisInteraksi: '',
      tahapanInteraksi: '',
      captureDokumentasi: ''
    };
  });

  // Section C: Score Parameter state
  // Defaulting all scores to 'Yes' initially is a real-workflow standard
  // since QAs usually evaluate by exception (marking things Yes by default and picking No for failures)
  const [scores, setScores] = useState<Record<string, ScoreValue>>(() => {
    const initialScores: Record<string, ScoreValue> = {};
    EVALUATION_PARAMETERS.forEach(p => {
      initialScores[p.id] = 'Yes';
    });
    return initialScores;
  });

  // Section D: Text Feedback State
  const [recomPositive, setRecomPositive] = useState('');
  const [recomNegative, setRecomNegative] = useState('');

  // Custom master data pasting modal states
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleImportMasterData = () => {
    setImportError(null);
    setImportSuccess(null);
    if (!importText.trim()) {
      setImportError('Silakan masukkan teks copy-paste data spreadsheet.');
      return;
    }

    try {
      const parsed = parsePastedMasterData(importText);
      if (parsed.length === 0) {
        setImportError('Gagal memproses data. Pastikan format tabel sesuai (minimal memiliki kolom NIK dan Nama Agent).');
        return;
      }

      // Save custom list to local storage
      localStorage.setItem('custom_los_dan_email', JSON.stringify(parsed));
      
      // Update local state immediately so lookup operates with new values
      setLosEmailRows(parsed);
      
      setImportSuccess(`Berhasil mengimpor ${parsed.length} data agent!`);
      setImportText('');
      setTimeout(() => {
        setShowImportModal(false);
        setImportSuccess(null);
      }, 1500);
    } catch (err: any) {
      setImportError('Kesalahan parsing data: ' + err.message);
    }
  };

  // Master data for "LOS dan Email"
  const [losEmailRows, setLosEmailRows] = useState<LosEmailRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);

  // Fetch the sheet records once the component mounts
  useEffect(() => {
    let active = true;
    const fetchRows = async () => {
      setLoadingRows(true);
      try {
        const rows = await getLosDanEmailRows(accessToken);
        if (active) {
          setLosEmailRows(rows);
        }
      } catch (e) {
        console.error("Gagal mengambil data LOS dan Email:", e);
      } finally {
        if (active) {
          setLoadingRows(false);
        }
      }
    };
    fetchRows();
    return () => {
      active = false;
    };
  }, [accessToken]);

  // Extract unique leaders for Nama Penilai dropdown strictly based on the master list and active rows
  const uniqueLeaders = useMemo(() => {
    const listFromRowsLeader = losEmailRows.map(r => r.leader?.trim()).filter(Boolean);
    const listFallbackLeader = FALLBACK_USERS.map(u => u.leader?.trim()).filter(Boolean);
    
    // Always include what is currently inputted to avoid rendering empty dropdown selections
    const currentInputted = formData.namaPenilai?.trim();
    
    const combined = [
      ...MASTER_PENILAI_LIST,
      ...listFromRowsLeader,
      ...listFallbackLeader
    ];
    if (currentInputted) {
      combined.push(currentInputted);
    }
    
    const excludedKeywords = ["10", "100", "5", "poin", "nama penilai", "leader", "spv"];
    const filtered = combined.filter(name => {
      if (!name) return false;
      const trimmed = name.trim();
      if (!trimmed) return false;
      const lower = trimmed.toLowerCase();
      if (excludedKeywords.includes(lower)) return false;
      if (/^\d+$/.test(trimmed)) return false; // Exclude purely numeric entries
      return true;
    });
    
    return Array.from(new Set(filtered)).sort();
  }, [losEmailRows, formData.namaPenilai]);

  // Combine all active rows from Sheet/cache and existing historical evaluations from LocalStorage
  const allAvailableAgents = useMemo(() => {
    const agentsMap = new Map<string, { nik: string; namaAgent: string; segment: string }>();

    // 1. Add standard mock/loaded rows first
    losEmailRows.forEach(r => {
      if (r && r.nik) {
        const key = r.nik.trim().toLowerCase();
        agentsMap.set(key, {
          nik: r.nik.trim(),
          namaAgent: r.namaAgent?.trim() || '',
          segment: r.segment?.trim() || ''
        });
      }
    });

    // 2. Supplement with any entries found in local storage evaluations
    try {
      const stored = localStorage.getItem('qa_evaluations_local_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          parsed.forEach((item: any) => {
            if (item && item.nik) {
              const key = String(item.nik).trim().toLowerCase();
              if (!agentsMap.has(key)) {
                agentsMap.set(key, {
                  nik: String(item.nik).trim(),
                  namaAgent: String(item.namaAgent || '').trim(),
                  segment: String(item.chanelSample || '').trim()
                });
              }
            }
          });
        }
      }
    } catch (e) {
      console.warn('Failed to parse local stored evaluations for agent auto-discover:', e);
    }

    return Array.from(agentsMap.values());
  }, [losEmailRows]);

  // Track if we found a matched agent for the NIK input
  const foundAgent = useMemo(() => {
    const cleanNik = formData.nik.trim().toLowerCase();
    if (!cleanNik) return null;
    return allAvailableAgents.find(r => r.nik.trim().toLowerCase() === cleanNik) || null;
  }, [formData.nik, allAvailableAgents]);

  const [showNikSuggestions, setShowNikSuggestions] = useState(false);

  const nikSuggestions = useMemo(() => {
    const query = formData.nik.trim().toLowerCase();
    if (!query) return [];
    
    // Filter agents by either NIK prefix/contains or Agent Name prefix/contains
    return allAvailableAgents.filter(agent => {
      const nikMatch = agent.nik.toLowerCase().includes(query);
      const nameMatch = agent.namaAgent.toLowerCase().includes(query);
      return nikMatch || nameMatch;
    }).slice(0, 5); // Limit to top 5 matches
  }, [formData.nik, allAvailableAgents]);

  const selectAgentSuggestion = (agent: { nik: string; namaAgent: string; segment: string }) => {
    const matchedSegment = agent.segment || '';
    const potentialSite = matchedSegment.toUpperCase().includes('SITE 2') ? 'ECARE SITE 2' : 'ECARE SITE 1';
    
    setFormData(prev => ({
      ...prev,
      nik: agent.nik,
      namaAgent: agent.namaAgent,
      site: potentialSite,
      chanelSample: matchedSegment || prev.chanelSample
    }));
    setShowNikSuggestions(false);
  };

  // Auto-populate Agent Name, segment, site if NIK is inputted and matched
  useEffect(() => {
    if (foundAgent) {
      setFormData(prev => {
        // Only update if changes are needed, preventing infinite update loop
        if (prev.namaAgent !== foundAgent.namaAgent) {
          const matchedSegment = foundAgent.segment || '';
          const potentialSite = matchedSegment.toUpperCase().includes('SITE 2') ? 'ECARE SITE 2' : 'ECARE SITE 1';
          return {
            ...prev,
            namaAgent: foundAgent.namaAgent,
            site: potentialSite,
            chanelSample: matchedSegment || prev.chanelSample
          };
        }
        return prev;
      });
    }
  }, [foundAgent]);

  // Auto-clear Agent Name when NIK is cleared
  useEffect(() => {
    if (!formData.nik.trim()) {
      setFormData(prev => {
        if (prev.namaAgent) {
          return { ...prev, namaAgent: '' };
        }
        return prev;
      });
    }
  }, [formData.nik]);

  // 1. Live Scoring Calculations
  const earnedPoints = EVALUATION_PARAMETERS.reduce((sum, param) => {
    const val = scores[param.id];
    if (val === 'Yes') return sum + param.weight;
    return sum;
  }, 0);

  const maxApplicablePoints = EVALUATION_PARAMETERS.reduce((sum, param) => {
    const val = scores[param.id];
    if (val !== 'N/A') return sum + param.weight;
    return sum;
;
  }, 0);

  const finalScore = maxApplicablePoints > 0
    ? Math.round((earnedPoints / maxApplicablePoints) * 100)
    : 100;

  // 2. Determine agent leveling status (GOOD, MEDIUM, LOW)
  let calculatedLeveling = 'GOOD';
  if (finalScore < 80) {
    calculatedLeveling = 'LOW';
  } else if (finalScore < 95) {
    calculatedLeveling = 'MEDIUM';
  }

  const currentLeveling = calculatedLeveling;

  // Category point breakdown for real-time visualization
  const categories = ['Waiting time', 'Greeting', 'Interaction', 'Complaint Handling', 'Proses Efficiency'];
  const getCategoryScore = (category: string) => {
    const categoryParams = EVALUATION_PARAMETERS.filter(p => p.category === category);
    const earned = categoryParams.reduce((sum, p) => scores[p.id] === 'Yes' ? sum + p.weight : sum, 0);
    const total = categoryParams.reduce((sum, p) => scores[p.id] !== 'N/A' ? sum + p.weight : sum, 0);
    return { earned, total };
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'custId') {
      const numericVal = value.replace(/\D/g, '');
      setFormData(prev => ({ ...prev, [name]: numericVal }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleScoreChange = (paramId: string, value: ScoreValue) => {
    setScores(prev => ({ ...prev, [paramId]: value }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    
    if (!formData.tglPenilaian) {
      setValidationError('Tanggal Penilaian wajib diisi.');
      return;
    }
    if (!formData.tglInteraksi) {
      setValidationError('Tanggal Interaksi wajib diisi.');
      return;
    }
    if (!formData.namaPenilai.trim()) {
      setValidationError('Nama Penilai wajib diisi.');
      return;
    }
    if (!formData.posisiPenilai) {
      setValidationError('Posisi Penilai wajib dipilih.');
      return;
    }
    if (!formData.site) {
      setValidationError('SITE / Lokasi wajib dipilih.');
      return;
    }
    if (!formData.chanelSample) {
      setValidationError('Chanel Sample wajib dipilih.');
      return;
    }
    if (!formData.kategoriProduk) {
      setValidationError('Kategori Produk wajib dipilih.');
      return;
    }
    if (!formData.jenisInteraksi) {
      setValidationError('Jenis Interaksi wajib dipilih.');
      return;
    }
    if (!formData.materiTapping) {
      setValidationError('Materi Tapping wajib dipilih.');
      return;
    }
    if (!formData.tahapanInteraksi) {
      setValidationError('Tahapan Interaksi wajib dipilih.');
      return;
    }
    if (!formData.namaAgent.trim()) {
      setValidationError('Nama Agent wajib diisi.');
      return;
    }
    if (!formData.nik.trim()) {
      setValidationError('NIK Agent wajib diisi.');
      return;
    }
    if (!formData.namaPelangan.trim()) {
      setValidationError('Nama/Akun Pelanggan wajib diisi.');
      return;
    }
    if (!formData.custId.trim()) {
      setValidationError('Customer ID (Cust ID) wajib diisi.');
      return;
    }
    if (!formData.msisdn.trim()) {
      setValidationError('MSISDN (No Telp) wajib diisi.');
      return;
    }
    if (!formData.jenisTapping) {
      setValidationError('Jenis Tapping wajib dipilih (Daily Tapping / RolePlay / MCI).');
      return;
    }
    if ((formData.jenisTapping === 'RolePlay' || isRolePlayMode) && !formData.captureDokumentasi?.trim()) {
      setValidationError('Capture Dokumentasi (Link Capture) wajib diisi untuk jenis tapping RolePlay.');
      return;
    }
    if (!formData.pertanyaan.trim()) {
      setValidationError('Pertanyaan / Kasus Pelanggan wajib diisi.');
      return;
    }
    if (!formData.jawaban.trim()) {
      setValidationError('Jawaban / Tanggapan Agent wajib diisi.');
      return;
    }
    if (!recomPositive.trim()) {
      setValidationError('Catatan Rekomendasi Positif (+) wajib diisi.');
      return;
    }
    if (!recomNegative.trim()) {
      setValidationError('Catatan Rekomendasi Perbaikan (-) wajib diisi.');
      return;
    }

    setValidationError(null);
    setSaveErrorMessage(null);
    setShowConfirmSave(true);
  };

  const handleActualSave = async () => {
    setShowConfirmSave(false);
    setSubmitting(true);
    setSaveErrorMessage(null);

    const compiledRecommendation = `(+): ${recomPositive.trim()}\n(-): ${recomNegative.trim()}`;

    const assessmentBody: EvaluationData = {
      no: 0, // Auto-computed or mapped to append
      tglPenilaian: formData.tglPenilaian,
      tglInteraksi: formData.tglInteraksi,
      namaPenilai: formData.namaPenilai,
      posisiPenilai: formData.posisiPenilai,
      namaAgent: formData.namaAgent,
      nik: formData.nik,
      site: formData.site,
      chanelSample: formData.chanelSample,
      namaPelangan: formData.namaPelangan.trim(),
      custId: formData.custId.trim(),
      msisdn: formData.msisdn.trim(),
      jenisTapping: formData.jenisTapping,
      captureDokumentasi: formData.captureDokumentasi,
      
      kategoriProduk: formData.kategoriProduk,
      pertanyaan: formData.pertanyaan.trim(),
      jawaban: formData.jawaban.trim(),
      materiTapping: formData.materiTapping,
      jenisInteraksi: formData.jenisInteraksi,
      tahapanInteraksi: formData.tahapanInteraksi,

      // Embed values
      statusSystemReady: scores.statusSystemReady,
      firstRespon: scores.firstRespon,
      responSesuaiKeluhan: scores.responSesuaiKeluhan,
      greetingAwalTemplate: scores.greetingAwalTemplate,
      closingAwalTemplate: scores.closingAwalTemplate,
      
      responTidakTemplate: scores.responTidakTemplate,
      identifikasiSesuaiPermasalahan: scores.identifikasiSesuaiPermasalahan,
      tunjukkanEmpati: scores.tunjukkanEmpati,
      solusiTepatJelas: scores.solusiTepatJelas,
      konfirmasiPemahaman: scores.konfirmasiPemahaman,
      tidakTypo: scores.tidakTypo,

      humanisRespon: scores.humanisRespon,
      transparansiSla: scores.transparansiSla,
      updateStatusJikaDiperlukan: scores.updateStatusJikaDiperlukan,
      menyebutkanNoTiket: scores.menyebutkanNoTiket,
      edukasiPengecekanTiket: scores.edukasiPengecekanTiket,

      tidakMengulangiPertanyaan: scores.tidakMengulangiPertanyaan,
      responMenungguTidakPerlu: scores.responMenungguTidakPerlu,
      responTimeKurang5Menit: scores.responTimeKurang5Menit,

      // Additional parameters
      los: foundAgent ? (foundAgent.los || '') : '',
      parameterTL: scores.parameterTL || 'Yes',
      spv: foundAgent ? (foundAgent.spv || '') : '',

      // Summary indicators
      score: finalScore,
      rekomendasi: compiledRecommendation,
      levelingAgent: currentLeveling
    };

    try {
      if (isRolePlayMode && rolePlayFor) {
        await insertEvaluationRowAfter(sheetName, rolePlayFor, assessmentBody, accessToken);
      } else {
        await appendEvaluationRow(sheetName, assessmentBody, accessToken);
      }
      
       // Reset all fields back to empty/default states after successful save
      setFormData({
        tglPenilaian: new Date().toISOString().split('T')[0],
        tglInteraksi: new Date().toISOString().split('T')[0],
        namaPenilai: '',
        posisiPenilai: '',
        namaAgent: '',
        nik: '',
        site: '',
        chanelSample: '',
        namaPelangan: '',
        custId: '',
        msisdn: '',
        jenisTapping: '',
        kategoriProduk: '',
        pertanyaan: '',
        jawaban: '',
        materiTapping: '',
        jenisInteraksi: '',
        tahapanInteraksi: '',
        captureDokumentasi: ''
      });
      setScores(() => {
        const initialScores: Record<string, ScoreValue> = {};
        EVALUATION_PARAMETERS.forEach(p => {
          initialScores[p.id] = 'Yes';
        });
        return initialScores;
      });
      setRecomPositive('');
      setRecomNegative('');

      onSuccess();
    } catch (err: any) {
      console.error(err);
      setSaveErrorMessage('Gagal merekam penilaian ke Google Sheets: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 font-sans">
      
      {/* Top Banner & Return Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <button
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-750 hover:text-gray-900 bg-white hover:bg-gray-50 border border-gray-300 px-3.5 py-2 rounded-md transition-all cursor-pointer shadow-2xs w-fit"
        >
          <ArrowLeft className="h-4 w-4 text-gray-500" />
          <span>Kembali ke Dashboard</span>
        </button>

        <div className="text-left sm:text-right">
          <span className="text-[10px] font-bold text-blue-600 block uppercase tracking-wider">Mode Input Aktif</span>
          <h1 className="text-xl font-bold text-gray-900 tracking-tight">Lembar Evaluasi DANANTARA ECARE</h1>
        </div>
      </div>

      {isFirestoreQuotaExceeded() && (
        <div className="mb-6 bg-amber-50/70 border border-amber-200 rounded-lg p-4 flex gap-3 text-amber-900 shadow-sm animate-in fade-in slide-in-from-top-2 duration-200 font-sans">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-bold">Database Write Quota Exceeded (Batas Firebase Spark Terpenuhi)</h4>
            <p className="mt-1 text-gray-650 leading-relaxed font-semibold">
              Batas penulisan harian gratis database Firebase Anda telah habis hari ini. Sistem telah beralih otomatis ke **Mode Penyimpanan Offline Lokal**. Penilaian baru Anda akan tersimpan dengan aman di browser ini dan dapat dikirim ke spreadsheet.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Side: Dynamic Data and Score parameters form widgets */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Section A: Identitas Evaluasi Data */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-gray-50 border-b border-gray-200 px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold text-gray-800">A. Data Penilai & Informasi Agen</h3>
              </div>
              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Step 1 of 4</span>
            </div>
            
            <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4.5">
              
              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Tgl Penilaian</label>
                <input
                  type="date"
                  name="tglPenilaian"
                  value={formData.tglPenilaian}
                  onChange={handleInputChange}
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Tgl Interaksi</label>
                <input
                  type="date"
                  name="tglInteraksi"
                  value={formData.tglInteraksi}
                  onChange={handleInputChange}
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Nama Penilai</label>
                <select
                  name="namaPenilai"
                  value={formData.namaPenilai}
                  onChange={handleInputChange}
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                >
                  <option value="">-- Pilih Nama Penilai --</option>
                  {uniqueLeaders.map(leader => (
                    <option key={leader} value={leader}>
                      {leader}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Posisi Penilai</label>
                <select
                  name="posisiPenilai"
                  value={formData.posisiPenilai}
                  onChange={handleInputChange}
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                >
                  <option value="">-- Pilih Posisi Penilai --</option>
                  <option value="TL OPS ECARE SITE 1">TL OPS ECARE SITE 1</option>
                  <option value="TL OPS ECARE SITE 2">TL OPS ECARE SITE 2</option>
                  <option value="QCO ECARE SITE 1">QCO ECARE SITE 1</option>
                  <option value="QCO ECARE SITE 2">QCO ECARE SITE 2</option>
                  <option value="SPV ECARE SITE 1">SPV ECARE SITE 1</option>
                  <option value="SPV ECARE SITE 2">SPV ECARE SITE 2</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Nama Agent</label>
                <input
                  type="text"
                  name="namaAgent"
                  value={formData.namaAgent}
                  onChange={handleInputChange}
                  placeholder={foundAgent ? "Otomatis terisi..." : "Masukkan Nama Agent..."}
                  readOnly={!!foundAgent}
                  required
                  className={`mt-1.5 w-full rounded-md border px-3 py-2 text-xs font-bold ${
                    foundAgent
                      ? "bg-slate-50 border-slate-200 text-slate-500 cursor-not-allowed"
                      : "bg-white border-gray-300 text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                  }`}
                />
              </div>

              <div className="relative">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">NIK Agent</label>
                  <button
                    type="button"
                    onClick={() => setShowImportModal(true)}
                    className="text-[10px] font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer hover:underline bg-transparent border-none p-0"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-blue-500" />
                    <span>Impor Data Agent</span>
                  </button>
                </div>
                <input
                  type="text"
                  name="nik"
                  value={formData.nik}
                  onChange={(e) => {
                    handleInputChange(e);
                    setShowNikSuggestions(true);
                  }}
                  onFocus={() => setShowNikSuggestions(true)}
                  onBlur={() => {
                    setTimeout(() => setShowNikSuggestions(false), 200);
                  }}
                  placeholder="NIK atau ID Karyawan"
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                  autoComplete="off"
                />
                
                {showNikSuggestions && nikSuggestions.length > 0 && (
                  <div className="absolute z-50 left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg animate-in fade-in duration-100 divide-y divide-slate-100">
                    {nikSuggestions.map((agent, idx) => (
                      <button
                        key={`${agent.nik}-${idx}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault(); // Prevents input blur before selection
                        }}
                        onClick={() => selectAgentSuggestion(agent)}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 flex flex-col transition-colors cursor-pointer"
                      >
                        <span className="font-bold text-gray-800">{agent.namaAgent}</span>
                        <span className="text-[10px] text-gray-400 font-mono">NIK: {agent.nik} {agent.segment && `| ${agent.segment}`}</span>
                      </button>
                    ))}
                  </div>
                )}

                {foundAgent && (
                  <p className="mt-1.5 text-[10px] text-emerald-600 font-extrabold flex items-center gap-1 animate-in fade-in duration-150">
                    <CheckCircle className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    Agent terdeteksi: {foundAgent.namaAgent}
                  </p>
                )}

                {!foundAgent && formData.nik.trim().length > 0 && (
                  <p className="mt-1.5 text-[10px] text-rose-600 font-bold flex items-start gap-1 leading-snug animate-in fade-in duration-150">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500 mt-0.5" />
                    <span>
                      NIK tidak terdaftar. Isi Nama Agent secara manual di atas, atau klik{' '}
                      <button
                        type="button"
                        onClick={() => setShowImportModal(true)}
                        className="text-blue-600 hover:underline inline font-extrabold cursor-pointer bg-transparent border-none p-0"
                      >
                        Impor Data Agent
                      </button>{' '}
                      untuk menyinkronkan daftar agent Excel Anda.
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">SITE / Lokasi</label>
                <select
                  name="site"
                  value={formData.site}
                  onChange={handleInputChange}
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                >
                  <option value="">-- Pilih SITE --</option>
                  <option value="ECARE SITE 1">ECARE SITE 1</option>
                  <option value="ECARE SITE 2">ECARE SITE 2</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Chanel Sample</label>
                <select
                  name="chanelSample"
                  value={formData.chanelSample}
                  onChange={handleInputChange}
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                >
                  <option value="">-- Pilih Chanel Sample --</option>
                  <option value="VA CC">VA CC</option>
                  <option value="VA Facebook">VA Facebook</option>
                  <option value="VA Instagram Telkomsel">VA Instagram Telkomsel</option>
                  <option value="VA Mytelkomsel">VA Mytelkomsel</option>
                  <option value="VA Telegram">VA Telegram</option>
                  <option value="VA Whatsapp">VA Whatsapp</option>
                  <option value="Digipos">Digipos</option>
                  <option value="Email">Email</option>
                  <option value="Email Indihome">Email Indihome</option>
                  <option value="Email Telkomsel">Email Telkomsel</option>
                  <option value="Facebook Wall">Facebook Wall</option>
                  <option value="FB Comment">FB Comment</option>
                  <option value="FB Message">FB Message</option>
                  <option value="IG Comment">IG Comment</option>
                  <option value="IG Message">IG Message</option>
                  <option value="Instagram Comment Indihome">Instagram Comment Indihome</option>
                  <option value="Instagram Comment MyTelkomsel">Instagram Comment MyTelkomsel</option>
                  <option value="Instagram Comment Telkomsel">Instagram Comment Telkomsel</option>
                  <option value="Instagram DM Indihome">Instagram DM Indihome</option>
                  <option value="Instagram DM MyTelkomsel">Instagram DM MyTelkomsel</option>
                  <option value="Instagram DM Orbit">Instagram DM Orbit</option>
                  <option value="Playstore">Playstore</option>
                  <option value="Tiktok Comment">Tiktok Comment</option>
                  <option value="Tiktok Message">Tiktok Message</option>
                  <option value="TW Message">TW Message</option>
                  <option value="TW Message IndiHome">TW Message IndiHome</option>
                  <option value="Twitter DM">Twitter DM</option>
                  <option value="Twitter DM Indihome">Twitter DM Indihome</option>
                  <option value="Twitter Mention Indihome">Twitter Mention Indihome</option>
                  <option value="Twitter Mention Telkomsel">Twitter Mention Telkomsel</option>
                  <option value="Video Call">Video Call</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Nama/Akun Pelanggan</label>
                <input
                  type="text"
                  name="namaPelangan"
                  value={formData.namaPelangan}
                  onChange={handleInputChange}
                  placeholder="Nama Akun / Layanan"
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Customer ID</label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  name="custId"
                  value={formData.custId}
                  onChange={handleInputChange}
                  placeholder="ID Pelanggan (Hanya Angka)"
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">MSISDN (No Telp)</label>
                <input
                  type="text"
                  name="msisdn"
                  value={formData.msisdn}
                  onChange={handleInputChange}
                  placeholder="628xxxxxxxxxx"
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-blue-700 uppercase">Jenis Tapping</label>
                <select
                  name="jenisTapping"
                  value={formData.jenisTapping}
                  onChange={handleInputChange}
                  required
                  className="mt-1.5 w-full rounded-md border border-blue-300 bg-blue-50/10 px-3 py-2 text-xs font-bold text-blue-950 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500"
                >
                  <option value="">-- Pilih Jenis Tapping --</option>
                  <option value="Daily Tapping">Daily Tapping</option>
                  <option value="RolePlay">RolePlay</option>
                  <option value="MCI">MCI</option>
                </select>
              </div>

              {/* Optional Capture Dokumentasi link for RolePlay */}
              {(formData.jenisTapping === 'RolePlay' || isRolePlayMode) && (
                <div>
                  <label className="block text-[11px] font-bold text-rose-600 uppercase">Capture Dokumentasi (Link Capture)</label>
                  <input
                    type="url"
                    name="captureDokumentasi"
                    value={formData.captureDokumentasi}
                    onChange={handleInputChange}
                    placeholder="https://example.com/capture-link"
                    required
                    className="mt-1.5 w-full rounded-md border border-rose-300 bg-rose-50/10 px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-rose-100 focus:border-rose-500"
                  />
                </div>
              )}

            </div>
          </div>

          {/* Section B: Detail Topik Percakapan */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-gray-50 border-b border-gray-200 px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold text-gray-800">B. Detail Topik & Transkrip Percakapan</h3>
              </div>
              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Step 2 of 4</span>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4.5">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Kategori Produk</label>
                  <select
                    name="kategoriProduk"
                    value={formData.kategoriProduk}
                    onChange={handleInputChange}
                    required
                    className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                  >
                    <option value="">-- Pilih Kategori Produk --</option>
                    <option value="MOBILE">MOBILE</option>
                    <option value="FIXED">FIXED</option>
                  </select>
                </div>

                 <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Jenis Interaksi</label>
                  <select
                    name="jenisInteraksi"
                    value={formData.jenisInteraksi}
                    onChange={handleInputChange}
                    required
                    className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                  >
                    <option value="">-- Pilih Jenis Interaksi --</option>
                    <option value="I">I</option>
                    <option value="K">K</option>
                    <option value="P">P</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">MATERI TAPPING</label>
                  <select
                    name="materiTapping"
                    value={formData.materiTapping}
                    onChange={handleInputChange}
                    required
                    className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                  >
                    <option value="">-- Pilih Materi Tapping --</option>
                    <option value="REAKTIVASI PREPAID">REAKTIVASI PREPAID</option>
                    <option value="KENDALA INTERNET MOBILE">KENDALA INTERNET MOBILE</option>
                    <option value="KENDALA INTERNET FIXED">KENDALA INTERNET FIXED</option>
                    <option value="KENDALA SINYAL MOBILE">KENDALA SINYAL MOBILE</option>
                    <option value="KENDALA PEMBELIAN PAKET DATA">KENDALA PEMBELIAN PAKET DATA</option>
                    <option value="KENDALA PEMBELIAN PULSA">KENDALA PEMBELIAN PULSA</option>
                    <option value="INFORMASI PAKET">INFORMASI PAKET</option>
                    <option value="INFORMASI TAGIHAN">INFORMASI TAGIHAN</option>
                    <option value="INFORMASI STATUS TIKET">INFORMASI STATUS TIKET</option>
                    <option value="PERMINTAAN NAIK CLS">PERMINTAAN NAIK CLS</option>
                    <option value="PERMINTAAN TURUN CLS">PERMINTAAN TURUN CLS</option>
                    <option value="INFORMASI SNK PRODUK">INFORMASI SNK PRODUK</option>
                    <option value="KENDALA SUBCRIPTION LAYANAN VIDEO">KENDALA SUBCRIPTION LAYANAN VIDEO</option>
                    <option value="INFORMASI PSB HALO">INFORMASI PSB HALO</option>
                    <option value="INFORMASI BERLANGGANAN INDIHOME">INFORMASI BERLANGGANAN INDIHOME</option>
                    <option value="BERHENTI BERLANGGANAN HALO">BERHENTI BERLANGGANAN HALO</option>
                    <option value="BERHENTI BERLANGGANAN INDIHOME">BERHENTI BERLANGGANAN INDIHOME</option>
                    <option value="INFORMASI ROAMING">INFORMASI ROAMING</option>
                    <option value="KENDALA ROAMING">KENDALA ROAMING</option>
                    <option value="DROP PULSLA">DROP PULSLA</option>
                    <option value="DROP KUOTA">DROP KUOTA</option>
                    <option value="PERMINTAAN BUKA BLOKIR MOBILE">PERMINTAAN BUKA BLOKIR MOBILE</option>
                    <option value="PERMINTAAN BBLOKIR MOBILE">PERMINTAAN BBLOKIR MOBILE</option>
                    <option value="PERMINTAAN BUKIS">PERMINTAAN BUKIS</option>
                    <option value="PERMINTAAN ISOLIR.">PERMINTAAN ISOLIR.</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-500 uppercase">Tahapan Interaksi</label>
                <select
                  name="tahapanInteraksi"
                  value={formData.tahapanInteraksi}
                  onChange={handleInputChange}
                  required
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                >
                  <option value="">-- Pilih Tahapan Interaksi --</option>
                  <option value="AWAL">AWAL</option>
                  <option value="TENGAH">TENGAH</option>
                  <option value="AKHIR">AKHIR</option>
                  <option value="CLOSING">CLOSING</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Pertanyaan / Kasus Pelanggan</label>
                  <textarea
                    rows={3}
                    name="pertanyaan"
                    value={formData.pertanyaan}
                    onChange={handleInputChange}
                    placeholder="Tuliskan keluhan atau pertanyaan lengkap yang disampaikan oleh pelanggan..."
                    required
                    className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase">Jawaban / Tanggapan Agent</label>
                  <textarea
                    rows={3}
                    name="jawaban"
                    value={formData.jawaban}
                    onChange={handleInputChange}
                    placeholder="Tuliskan transkrip jawaban lengkap yang diberikan oleh agen terkait penyelesaian..."
                    required
                    className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-blue-105 focus:border-blue-500"
                  ></textarea>
                </div>
              </div>
            </div>
          </div>

          {/* Section C: Parameter Kepatuhan (Scoring Checklist) */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-gray-50 border-b border-gray-200 px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold text-gray-800">C. Parameter Penilaian Kualitas Pelayanan (QA Checkpoints)</h3>
              </div>
              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Step 3 of 4</span>
            </div>

            <div className="p-4 bg-blue-50/50 border-b border-gray-200">
              <p className="text-[11px] font-semibold text-blue-900 leading-normal flex items-start gap-1.5">
                <Info className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" />
                <span>Format penilaian menggunakan Yes/No. Pilih <b>Yes</b> jika agen mematuhi standar parameter, pilih <b>No</b> jika ada deviasi/kesalahan. Max score dihitung berdasarkan total seluruh parameter aktif.</span>
              </p>
            </div>

            <div className="divide-y divide-gray-150">
              {categories.map(category => {
                const categoryParams = EVALUATION_PARAMETERS.filter(p => p.category === category);
                return (
                  <div key={category} className="p-5 space-y-4">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-bold text-blue-950 uppercase tracking-wider bg-blue-50/60 w-fit px-2.5 py-1 rounded">{category}</h4>
                      {category.toLowerCase() === 'waiting time' && (
                        <div className="relative group inline-block leading-none">
                          <span className="inline-flex items-center justify-center p-1 rounded-full hover:bg-blue-100 text-blue-600 cursor-help transition-all duration-200">
                            <Info className="h-4 w-4 shrink-0" />
                          </span>
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 bg-slate-900/95 backdrop-blur-xs text-white text-[11px] p-2.5 rounded-lg shadow-xl hidden group-hover:block z-50 text-center leading-normal font-medium pointer-events-none transition-all duration-200">
                            Delay dari omnix ke agent tidak lebih dari 2 Menit
                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900"></div>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    <div className="space-y-4">
                      {categoryParams.map(param => {
                        const currentVal = scores[param.id];
                        return (
                          <div key={param.id} className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-gray-100 last:border-b-0">
                            <div className="flex-1 min-w-0 pr-4">
                              <div className="flex items-start gap-1.5 flex-wrap">
                                <span className="text-xs text-gray-800 font-semibold leading-relaxed">
                                  {param.label}
                                </span>
                                {PARAMETER_TOOLTIPS[param.id] && (
                                  <div className="relative group inline-block leading-none mt-0.5">
                                    <span className="inline-flex items-center justify-center p-0.5 rounded-full hover:bg-slate-100 text-blue-500 cursor-help transition-all duration-200">
                                      <Info className="h-3.5 w-3.5 shrink-0" />
                                    </span>
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 bg-slate-900/95 backdrop-blur-xs text-white text-[11px] p-2.5 rounded-lg shadow-xl hidden group-hover:block z-50 text-left leading-normal font-medium pointer-events-none transition-all duration-200 whitespace-pre-line">
                                      {PARAMETER_TOOLTIPS[param.id]}
                                      <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-905"></div>
                                    </div>
                                  </div>
                                )}
                              </div>
                              <span className="text-[9px] text-gray-400 font-bold tracking-wider mt-0.5 inline-block">
                                Bobot Nilai: {param.weight} pts
                              </span>
                            </div>

                            {/* Option selection buttons */}
                            <div className="flex items-center gap-1.5 shrink-0 self-start md:self-center">
                              <button
                                type="button"
                                onClick={() => handleScoreChange(param.id, 'Yes')}
                                className={`text-[10px] font-bold tracking-wider uppercase px-3.5 py-1.5 rounded border transition-all cursor-pointer ${
                                  currentVal === 'Yes' 
                                    ? 'bg-green-150 text-green-800 border-green-300 shadow-2xs font-bold' 
                                    : 'bg-white text-gray-500 hover:text-gray-800 border-gray-300'
                                }`}
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => handleScoreChange(param.id, 'No')}
                                className={`text-[10px] font-bold tracking-wider uppercase px-4.5 py-1.5 rounded border transition-all cursor-pointer ${
                                  currentVal === 'No' 
                                    ? 'bg-red-150 text-red-800 border-red-300 shadow-2xs font-bold' 
                                    : 'bg-white text-gray-500 hover:text-gray-800 border-gray-300'
                                }`}
                              >
                                No
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section D: Notes, Pembinaan & Rekomendasi */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
            <div className="bg-gray-50 border-b border-gray-200 px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-bold text-gray-800">D. Rekomendasi & Notes Pembinaan</h3>
              </div>
              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Step 4 of 4</span>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-700 uppercase">Catatan Positif (+)</label>
                  <textarea
                    rows={3}
                    value={recomPositive}
                    onChange={(e) => setRecomPositive(e.target.value)}
                    required
                    placeholder="Contoh: Agent sangat bersikap empati, menggunakan greeting yang runtut..."
                    className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-500"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-rose-700 uppercase">Catatan Perbaikan / Kelalaian (-)</label>
                  <textarea
                    rows={3}
                    value={recomNegative}
                    onChange={(e) => setRecomNegative(e.target.value)}
                    required
                    placeholder="Contoh: Masih ada beberapa kata typo, transisi SLA penanganan tidak disebutkan..."
                    className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-750 focus:outline-none focus:ring-2 focus:ring-rose-100 focus:border-rose-500"
                  ></textarea>
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Right Side: Floating calculated scorecard widget */}
        <div className="lg:col-span-4 sticky top-24 space-y-6">
          
          {/* Active Scoring results card */}
          <div className="bg-slate-900 text-white rounded-lg shadow-lg overflow-hidden border border-slate-850">
            <div className="p-6 text-center space-y-4">
              <span className="text-[10px] font-bold text-slate-400 tracking-wider block uppercase">Live Assessment Score</span>
              
              <div className="relative inline-flex items-center justify-center h-28 w-28">
                <svg className="absolute inset-0 transform -rotate-90 h-full w-full" viewBox="0 0 36 36">
                  <path
                    className="text-slate-800"
                    strokeWidth="3"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className={finalScore >= 90 ? 'text-green-400' : finalScore >= 75 ? 'text-amber-400' : 'text-rose-400'}
                    strokeDasharray={`${finalScore}, 100`}
                    strokeWidth="3"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <div className="flex flex-col items-center">
                  <span className="text-3xl font-black">{finalScore}</span>
                  <span className="text-[9px] text-slate-400 font-bold tracking-widest uppercase">Points</span>
                </div>
              </div>

              <div>
                <span className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold tracking-wider uppercase ${
                  currentLeveling === 'GOOD' ? 'bg-green-500/10 text-green-400' :
                  currentLeveling === 'MEDIUM' ? 'bg-amber-500/10 text-amber-400' :
                  'bg-rose-500/10 text-rose-400'
                }`}>
                  {currentLeveling === 'GOOD' && <Award className="h-3.5 w-3.5 shrink-0" />}
                  <span>{currentLeveling}</span>
                </span>
                <span className="block text-[10px] text-slate-400 font-semibold mt-1.5">
                  Point Terbuka: <b className="text-white">{earnedPoints}</b> dari {maxApplicablePoints} pts
                </span>
              </div>
            </div>

            {/* Point breakdown per category */}
            <div className="border-t border-slate-800 bg-slate-950/40 p-5 space-y-3">
              <span className="text-[9px] font-bold tracking-widest text-slate-500 block uppercase">Rincian Kepatuhan Kategori</span>
              
              {categories.map(cat => {
                const { earned, total } = getCategoryScore(cat);
                const pct = total > 0 ? Math.round((earned / total) * 100) : 100;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex justify-between items-baseline text-[10px] font-bold text-slate-300">
                      <span>{cat}</span>
                      <span>{earned}/{total} ({pct}%)</span>
                    </div>
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div 
                        className={`h-full rounded-full ${pct === 100 ? 'bg-green-500' : pct >= 60 ? 'bg-amber-400' : 'bg-rose-500'}`}
                        style={{ width: `${pct}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Submission action CTA */}
            <div className="p-5 border-t border-slate-800 space-y-3">
              {validationError && (
                <div className="bg-rose-500/15 border border-rose-500/30 rounded-md p-3 text-left">
                  <p className="text-xs font-bold text-rose-400 flex items-start gap-1.5 leading-relaxed">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{validationError}</span>
                  </p>
                </div>
              )}

              {saveErrorMessage && (
                <div className="bg-rose-500/15 border border-rose-500/30 rounded-md p-3 text-left">
                  <p className="text-xs font-bold text-rose-400 flex items-start gap-1.5 leading-relaxed">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{saveErrorMessage}</span>
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 text-sm"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                    <span>Merekam Ke Sheet...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 shrink-0" />
                    <span>Simpan Evaluasi</span>
                  </>
                )}
              </button>
              
              <button
                type="button"
                onClick={onCancel}
                disabled={submitting}
                className="w-full mt-2 bg-transparent hover:bg-slate-800 text-slate-400 hover:text-slate-200 font-semibold py-2 px-4 rounded text-xs transition-all cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4.5 text-center shadow-sm">
            <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">Target Sinkronisasi</span>
            <span className="text-xs font-bold text-gray-800 block truncate">{sheetName}</span>
            <span className="text-[9px] text-gray-400 leading-normal block mt-1.5">Penilaian akan langsung ter-append di baris terbawah Google Sheet dengan nomor urut dinamis.</span>
          </div>

        </div>

      </form>

      {/* Custom Confirmation Modal Overlay (Bypass iframe popup blocker) */}
      {showConfirmSave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white rounded-lg shadow-2xl max-w-md w-full border border-gray-200 overflow-hidden animate-in fade-in duration-205">
            <div className="bg-blue-50 border-b border-blue-100 px-5 py-4 flex items-center gap-2.5">
              <ClipboardCheck className="h-5 w-5 text-blue-600 shrink-0" />
              <h3 className="text-sm font-bold text-gray-900">Konfirmasi Simpan Penilaian</h3>
            </div>
            
            <div className="p-5 space-y-4 text-left">
              <p className="text-xs text-gray-600 leading-relaxed">
                Apakah Anda yakin ingin menyimpan penilaian ini ke basis data Google Sheet? Berikut adalah rincian penilaian:
              </p>
              
              <div className="bg-gray-50 rounded-lg p-4 space-y-2 border border-gray-150 text-xs text-gray-700">
                <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                  <span className="font-semibold text-gray-500">Nama Agent:</span>
                  <span className="font-bold text-gray-900">{formData.namaAgent}</span>
                </div>
                <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                  <span className="font-semibold text-gray-500">NIK Agent:</span>
                  <span className="font-bold text-gray-900">{formData.nik}</span>
                </div>
                <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                  <span className="font-semibold text-gray-500">Skor Akhir:</span>
                  <span className={`font-black ${finalScore >= 90 ? 'text-green-600' : finalScore >= 75 ? 'text-amber-600' : 'text-rose-600'}`}>
                    {finalScore} / 100
                  </span>
                </div>
                <div className="flex justify-between border-b border-gray-200/60 pb-1.5">
                  <span className="font-semibold text-gray-500">Leveling Agent:</span>
                  <span className="font-bold text-blue-600">{currentLeveling}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-gray-500">Target Sheet:</span>
                  <span className="font-bold text-gray-800 truncate max-w-[200px]">{sheetName}</span>
                </div>
              </div>
              
              <p className="text-[10px] text-gray-400 italic leading-normal">
                Catatan: Penilaian akan langsung direkam pada baris terbawah Google Sheet secara real-time.
              </p>
            </div>
            
            <div className="bg-gray-50 px-5 py-3.5 flex items-center justify-end gap-2.5 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setShowConfirmSave(false)}
                className="px-3.5 py-2 text-xs font-semibold text-gray-600 hover:text-gray-800 bg-white hover:bg-gray-50 border border-gray-300 rounded transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleActualSave}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle className="h-4 w-4" />
                <span>Ya, Simpan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Custom Master Data Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full overflow-hidden border border-gray-200 animate-in zoom-in-95 duration-200">
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-blue-600 shrink-0" />
                <h3 className="text-sm font-bold text-gray-900">Impor Data Master 'LOS dan Email'</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError(null);
                  setImportSuccess(null);
                }}
                className="text-gray-400 hover:text-gray-600 font-bold text-lg cursor-pointer animate-none bg-transparent border-none"
              >
                &times;
              </button>
            </div>
            
            <div className="p-5 space-y-4 text-left font-sans">
              <p className="text-xs text-gray-600 leading-relaxed font-semibold">
                Salin (copy) baris-baris dari file Excel atau Google Sheets Anda (kolom minimal: **NIK / ID Karyawan**, **Nama Agent**, **Segment**, **Leader**, **SPV**, **LOS**, dst.) lalu tempelkan (paste) di bawah ini:
              </p>
              
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={6}
                placeholder="23261030	Nama Agent Anda	IG DM FIXED	TL LEADER	SPV NAME	B"
                className="w-full text-xs font-mono p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-gray-50/50"
              />

              <p className="text-[10px] text-gray-400 italic">
                Tips: Cukup blok baris/tabel di Excel atau Google Sheets, copy (Ctrl+C), lalu paste langsung ke kotak di atas. Kolom pertama akan dideteksi sebagai NIK dan kolom kedua sebagai Nama Agent.
              </p>

              {importError && (
                <div className="bg-rose-50 border border-rose-200 rounded p-3 text-rose-800 text-xs font-semibold">
                  {importError}
                </div>
              )}

              {importSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 rounded p-3 text-emerald-800 text-xs font-bold">
                  {importSuccess}
                </div>
              )}
            </div>
            
            <div className="bg-slate-50 px-5 py-3.5 flex items-center justify-end gap-2.5 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setShowImportModal(false);
                  setImportError(null);
                  setImportSuccess(null);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-gray-600 hover:text-gray-800 bg-white hover:bg-gray-50 border border-gray-300 rounded transition-all cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleImportMasterData}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Upload className="h-4 w-4" />
                <span>Simpan & Terapkan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
