import { useState, useEffect, useMemo } from 'react';
import { EvaluationData, EVALUATION_PARAMETERS, COLUMN_MAPPINGS, PARAMETER_TOOLTIPS } from '../types';
import { 
  resolveTargetSheetName, 
  getSheetData, 
  parseSheetRows, 
  initializeSheetHeaders,
  SPREADSHEET_ID,
  deleteEvaluationRow,
  isFirestoreQuotaExceeded,
  FALLBACK_USERS,
  getLosDanEmailRows
} from '../services/sheets';
import { 
  Plus, 
  RefreshCw, 
  Search, 
  Filter, 
  TrendingUp, 
  Users, 
  Percent, 
  Clock, 
  CheckCircle, 
  XCircle, 
  AlertTriangle, 
  ChevronRight, 
  Info,
  LogOut,
  ExternalLink,
  ChevronDown,
  Trophy,
  Activity,
  UserCheck,
  ShieldCheck,
  Database,
  Trash2
} from 'lucide-react';
import { User } from 'firebase/auth';
import { DanantaraLogo } from './DanantaraLogo';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend,
  ComposedChart,
  LabelList
} from 'recharts';

const PARAMETER_GROUPS = [
  {
    category: 'Waiting time',
    colorHex: '#00828a',
    items: [
      { id: 'statusSystemReady', label: 'Status system ready (tidak idle/delay)' }
    ]
  },
  {
    category: 'Greeting',
    colorHex: '#0e8585',
    items: [
      { id: 'firstRespon', label: 'First respon (respon time < 2 menit)' },
      { id: 'responSesuaiKeluhan', label: 'Respon sesuai dengan keluhan pelanggan' },
      { id: 'greetingAwalTemplate', label: 'Greeting awal sesuai template' },
      { id: 'closingAwalTemplate', label: 'Closing awal sesuai templatee' },
      { id: 'responTidakTemplate', label: 'Respon tidak template (first respon)' }
    ]
  },
  {
    category: 'Interaction',
    colorHex: '#0c7a7a',
    items: [
      { id: 'identifikasiSesuaiPermasalahan', label: 'Identifikasi sesuai permasalahan pelanggan' },
      { id: 'tunjukkanEmpati', label: 'Tunjukkan empati' },
      { id: 'solusiTepatJelas', label: 'Solusi Tepat dan jelas' },
      { id: 'konfirmasiPemahaman', label: 'Konfirmasi pemahaman' },
      { id: 'tidakTypo', label: 'Tidak Typo' },
      { id: 'humanisRespon', label: 'Humanis respon (tidak template/robot)' }
    ]
  },
  {
    category: 'Complaint Handling',
    colorHex: '#096d6d',
    items: [
      { id: 'transparansiSla', label: 'Transparansi SLA' },
      { id: 'updateStatusJikaDiperlukan', label: 'Update status jika diperlukan' },
      { id: 'menyebutkanNoTiket', label: 'Menyebutkan No Tiket pelaporan' },
      { id: 'edukasiPengecekanTiket', label: 'Edukasi pengecekan tiket via Aplikasi MyTsel' }
    ]
  },
  {
    category: 'Proses Efficiency',
    colorHex: '#065c5c',
    items: [
      { id: 'tidakMengulangiPertanyaan', label: 'Tidak mengulang pertanyaan/Identifikasi' },
      { id: 'responMenungguTidakPerlu', label: 'Respon menunggu yang tidak perlu (> 2nd interaction seterusnya)' },
      { id: 'responTimeKurang5Menit', label: 'Respon Time < 5 menit' }
    ]
  }
];

const renderBarLabel = (props: any) => {
  const { x, y, width, height, value } = props;
  if (value === undefined || value === null || value === 0) return null;
  // If the bar is too short (height < 22), place label above bar, else inside the top
  const isTooShort = !height || height < 22;
  const labelY = isTooShort ? y - 6 : y + 16;
  const labelColor = isTooShort ? '#1e3a8a' : '#ffffff';
  
  return (
    <text
      x={x + width / 2}
      y={labelY}
      fill={labelColor}
      textAnchor="middle"
      fontSize={10}
      fontWeight={900}
      fontFamily="system-ui, sans-serif"
    >
      {value}
    </text>
  );
};

const renderLineLabel = (props: any) => {
  const { x, y, value } = props;
  if (value === undefined || value === null) return null;
  
  return (
    <g>
      {/* Background shadow/capsule for absolute readability */}
      <rect
        x={x - 18}
        y={y - 21}
        width={36}
        height={13}
        rx={3}
        fill="#1e293b"
        stroke="#10b981"
        strokeWidth={1}
      />
      <text
        x={x}
        y={y - 11}
        fill="#ffffff"
        textAnchor="middle"
        fontSize={9}
        fontWeight={900}
        fontFamily="system-ui, sans-serif"
      >
        {value}%
      </text>
    </g>
  );
};

const renderAgentTrendLabel = (props: any) => {
  const { x, y, value } = props;
  if (value === undefined || value === null) return null;
  
  return (
    <g>
      <rect
        x={x - 18}
        y={y - 21}
        width={36}
        height={13}
        rx={3}
        fill="#0f172a"
        stroke="#6366f1"
        strokeWidth={1}
      />
      <text
        x={x}
        y={y - 11}
        fill="#ffffff"
        textAnchor="middle"
        fontSize={9}
        fontWeight={900}
        fontFamily="system-ui, sans-serif"
      >
        {value}%
      </text>
    </g>
  );
};

interface DashboardOverviewProps {
  accessToken: string;
  user: User;
  onLogout: () => void;
  onStartNewAssessment: (sheetName: string) => void;
  onStartRolePlay?: (item: EvaluationData, sheetName: string) => void;
  initialSuccessMessage?: string | null;
  onClearInitialSuccessMessage?: () => void;
}

export default function DashboardOverview({
  accessToken,
  user,
  onLogout,
  onStartNewAssessment,
  onStartRolePlay,
  initialSuccessMessage,
  onClearInitialSuccessMessage
}: DashboardOverviewProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sheetName, setSheetName] = useState('daily tapping');
  const [evaluations, setEvaluations] = useState<EvaluationData[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  // Sheet formatting state
  const [needsInitalization, setNeedsInitialization] = useState(false);
  const [initLoading, setInitLoading] = useState(false);
  const [showInitConfirm, setShowInitConfirm] = useState(false);
  const [dashboardAlert, setDashboardAlert] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (dashboardAlert) {
      const timer = setTimeout(() => {
        setDashboardAlert(null);
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [dashboardAlert]);

  // Filters state
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTrendAgent, setSelectedTrendAgent] = useState('');
  const [selectedChannel, setSelectedChannel] = useState('');
  const [selectedSite, setSelectedSite] = useState('');
  const [selectedLeveling, setSelectedLeveling] = useState('');
  const [selectedJenisTapping, setSelectedJenisTapping] = useState<string[]>([]);
  const [showTappingDropdown, setShowTappingDropdown] = useState(false);

  const handleToggleJenisTapping = (item: string) => {
    setSelectedJenisTapping(prev => {
      const isAlreadySelected = prev.some(x => x.toLowerCase() === item.toLowerCase());
      if (isAlreadySelected) {
        return prev.filter(x => x.toLowerCase() !== item.toLowerCase());
      } else {
        return [...prev, item];
      }
    });
  };
  
  // Selected detail evaluation for modal drilldown
  const [selectedEval, setSelectedEval] = useState<EvaluationData | null>(null);
  const [activeTab, setActiveTab] = useState<'evaluations' | 'analytics' | 'repeating-agents'>('evaluations');
  const [analyticsCategory, setAnalyticsCategory] = useState<string>('all');
  const [analyticsSearch, setAnalyticsSearch] = useState<string>('');
  const [analyticsViewMode, setAnalyticsViewMode] = useState<'visual' | 'classic'>('visual');

  // State controls for repeating agent detail elements
  const [expandedAgentId, setExpandedAgentId] = useState<string | null>(null);
  const [repeatingAgentSearch, setRepeatingAgentSearch] = useState('');
  const [repeatingAgentSiteFilter, setRepeatingAgentSiteFilter] = useState('');
  const [repeatingAgentSort, setRepeatingAgentSort] = useState<'count' | 'score-low' | 'score-high'>('count');

  // Confirmation state for deleting
  const [deleteConfirmNo, setDeleteConfirmNo] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const renderAgentTrendChart = (data: any[], title: string) => {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4 animate-in fade-in duration-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex flex-wrap items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-indigo-600 animate-pulse" />
                Tren Efektivitas Skor QA: 
                <span className="bg-indigo-50 text-indigo-700 text-[10px] px-1.5 py-0.5 rounded border border-indigo-200 font-bold normal-case">
                  {title || 'Pilih Agen'}
                </span>
              </h4>
            </div>
            <p className="text-[10px] text-gray-400 font-semibold">
              Grafik perkembangan naik turun skor rata-rata QA per tanggal interaksi demi perkembangan mutu.
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            {/* Choose Agent Dropdown */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Pilih Agen:</span>
              <select
                value={selectedTrendAgent || (uniqueAgents.length > 0 ? uniqueAgents[0] : '')}
                onChange={(e) => setSelectedTrendAgent(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-[10px] font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-100 w-full sm:w-48 cursor-pointer"
              >
                {uniqueAgents.map(agent => (
                  <option key={agent} value={agent}>
                    {agent}
                  </option>
                ))}
              </select>
            </div>
            {data.length > 0 && (
              <div className="text-[9px] font-black uppercase tracking-wider bg-indigo-50 border border-indigo-150 text-indigo-700 px-2.5 py-1 rounded-md self-start sm:self-auto leading-none text-center h-fit">
                {data.length} Hari Aktivitas
              </div>
            )}
          </div>
        </div>
        
        {data.length === 0 ? (
          <div className="py-8 text-center text-gray-400 text-[10px] font-bold uppercase tracking-wider bg-slate-50/50 rounded-lg border border-dashed border-slate-200">
            Tidak ada riwayat aktivitas atau penilaian untuk agen {title || 'ini'}.
          </div>
        ) : (
          <div className="h-56 w-full pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 25, right: 20, left: -25, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis 
                  dataKey="date" 
                  tick={{ fill: '#64748b', fontSize: 9, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                  tickLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis 
                  domain={[0, 100]} 
                  ticks={[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]}
                  tick={{ fill: '#64748b', fontSize: 9, fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1', strokeWidth: 1 }}
                  tickLine={{ stroke: '#cbd5e1' }}
                />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '11px', fontWeight: 'bold' }}
                  formatter={(value: any) => [`${value}%`, 'Skor Rata-Rata']}
                  labelFormatter={(label) => `Tanggal: ${label}`}
                />
                <Line 
                  type="monotone" 
                  dataKey="avgScore" 
                  stroke="#6366f1" 
                  strokeWidth={3} 
                  dot={{ r: 5, fill: '#6366f1', stroke: '#ffffff', strokeWidth: 1.5 }}
                  activeDot={{ r: 7, fill: '#6366f1', stroke: '#ffffff', strokeWidth: 2 }}
                  name="Skor Rata-Rata"
                  isAnimationActive={true}
                >
                  <LabelList 
                    dataKey="avgScore" 
                    content={renderAgentTrendLabel} 
                  />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    );
  };

  const handleDelete = async (evalItem: EvaluationData) => {
    const uniqueKey = `${evalItem.tglPenilaian}-${evalItem.namaAgent}-${evalItem.nik}-${evalItem.tglInteraksi}`;
    setDeletingId(uniqueKey);
    try {
      await deleteEvaluationRow(sheetName, evalItem, accessToken);
      setDashboardAlert({
        message: `Evaluasi untuk agent "${evalItem.namaAgent}" berhasil dihapus.`,
        type: 'success'
      });
      await loadData();
    } catch (err: any) {
      console.error(err);
      setDashboardAlert({
        message: `Gagal menghapus evaluasi: ${err.message || 'Error tidak diketahui'}`,
        type: 'error'
      });
    } finally {
      setDeletingId(null);
      setDeleteConfirmNo(null);
    }
  };

  const loadData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      // 1. Resolve sheet name from GID
      const resolvedName = await resolveTargetSheetName(accessToken);
      setSheetName(resolvedName);

      // 2. Fetch sheet rows
      const rawRows = await getSheetData(resolvedName, accessToken);

      if (rawRows.length === 0) {
        // Fully empty sheet
        setNeedsInitialization(true);
        setEvaluations([]);
      } else {
        // Validate headers roughly
        const firstRow = rawRows[0];
        const isHeaderCorrect = firstRow && firstRow.some(cell => 
          cell?.toLowerCase().includes('agent') || cell?.toLowerCase().includes('penilaian') || cell?.toLowerCase().includes('score')
        );

        if (!isHeaderCorrect && rawRows.length > 0) {
          // If there is data but the header is unrecognizable
          setNeedsInitialization(true);
        } else {
          setNeedsInitialization(false);
        }

        const parsed = parseSheetRows(rawRows);
        
        // Enrich parsed evaluations with LOS and Leader metadata if missing
        try {
          const agents = await getLosDanEmailRows(accessToken);
          parsed.forEach(e => {
            const nikLower = String(e.nik || '').trim().toLowerCase();
            const agentNameLower = String(e.namaAgent || '').trim().toLowerCase();
            
            // 1. Look up in live/cached agents list
            let matchedAgent = agents?.find(a => 
              (a.nik && String(a.nik).trim().toLowerCase() === nikLower) ||
              (a.email && String(a.email).trim().toLowerCase() === nikLower) ||
              (a.namaAgent && String(a.namaAgent).trim().toLowerCase() === agentNameLower)
            );
            
            // 2. Fall back to local FALLBACK_USERS if not found in live list
            if (!matchedAgent) {
              const fallbackMatched = FALLBACK_USERS.find(fu => 
                (fu.email && fu.email.toLowerCase().trim() === nikLower) ||
                (fu.email && fu.email.toLowerCase().trim() === agentNameLower)
              );
              if (fallbackMatched) {
                matchedAgent = {
                  nik: '',
                  namaAgent: '',
                  segment: fallbackMatched.segment,
                  leader: fallbackMatched.leader,
                  spv: fallbackMatched.spv,
                  los: fallbackMatched.los,
                  email: fallbackMatched.email
                };
              }
            }
            
            if (matchedAgent) {
              if (!e.los && matchedAgent.los) {
                e.los = matchedAgent.los;
              }
              if (!e.leader && matchedAgent.leader) {
                e.leader = matchedAgent.leader;
              }
              if (!e.spv && matchedAgent.spv) {
                e.spv = matchedAgent.spv;
              }
              if (!e.site && matchedAgent.segment) {
                e.site = matchedAgent.segment.toUpperCase().includes('SITE 2') ? 'ECARE SITE 2' : 'ECARE SITE 1';
              }
            }
          });
        } catch (enrichErr) {
          console.warn('Failed to enrich evaluations with agent metadata:', enrichErr);
        }

        setEvaluations(parsed);
      }
    } catch (err: any) {
      console.error(err);
      const is401 = err.message?.includes('401') || err.message?.toLowerCase().includes('unauthorized');
      if (is401) {
        setError(
          'Sesi login Google Anda telah kedaluwarsa (401). Silakan klik tombol "Masuk Kembali" untuk memulihkan akses sinkronisasi ke Google Sheets secara penuh.'
        );
      } else {
        setError(
          'Gagal memuat data dari Spreadsheet. Pastikan Spreadsheet ID benar dan akun Gmail Anda memiliki hak akses edit atau baca.'
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accessToken]);

  useEffect(() => {
    if (initialSuccessMessage) {
      setDashboardAlert({ message: initialSuccessMessage, type: 'success' });
      if (onClearInitialSuccessMessage) {
        onClearInitialSuccessMessage();
      }
    }
  }, [initialSuccessMessage]);

  const handleInitHeaders = () => {
    setShowInitConfirm(true);
  };

  const executeInitHeaders = async () => {
    setShowInitConfirm(false);
    setInitLoading(true);
    setDashboardAlert(null);
    try {
      await initializeSheetHeaders(sheetName, accessToken);
      setNeedsInitialization(false);
      setDashboardAlert({ message: `Format spreadsheet "${sheetName}" selesai! Header baru berhasil dipasang.`, type: 'success' });
      await loadData();
    } catch (err: any) {
      console.error(err);
      setDashboardAlert({ message: 'Gagal memformat Google Sheets: ' + err.message, type: 'error' });
    } finally {
      setInitLoading(false);
    }
  };

  const siteOptions = useMemo(() => {
    const defaultSites = ['ECARE SITE 1', 'ECARE SITE 2'];
    const dbSites = evaluations
      .map(e => e.site?.trim())
      .filter((s): s is string => !!s);
    const allSites = new Set([...defaultSites, ...dbSites]);
    return Array.from(allSites).sort();
  }, [evaluations]);

  const channelOptions = useMemo(() => {
    const defaultChannels = [
      'VA CC', 'VA Facebook', 'VA Instagram Telkomsel', 'VA Mytelkomsel', 'VA Telegram', 'VA Whatsapp',
      'Digipos', 'Email', 'Email Indihome', 'Email Telkomsel', 'Facebook Wall', 'FB Comment', 'FB Message',
      'IG Comment', 'IG Message', 'Instagram Comment Indihome', 'Instagram Comment MyTelkomsel', 'Instagram Comment Telkomsel',
      'Instagram DM Indihome', 'Instagram DM MyTelkomsel', 'Instagram DM Orbit', 'Playstore', 'Tiktok Comment',
      'Tiktok Message', 'TW Message', 'TW Message IndiHome', 'Twitter DM', 'Twitter DM Indihome', 
      'Twitter Mention Indihome', 'Twitter Mention Telkomsel', 'Video Call'
    ];
    const dbChannels = evaluations
      .map(e => e.chanelSample?.trim())
      .filter((c): c is string => !!c);
    const allChannels = new Set([...defaultChannels, ...dbChannels]);
    return Array.from(allChannels).sort();
  }, [evaluations]);

  // Filtered evaluations calculated first to drive dynamic metrics
  const filteredEvaluations = evaluations.filter(e => {
    const matchesSearch = 
      e.namaAgent?.toLowerCase().includes(searchTerm.toLowerCase()) || 
      e.namaPenilai?.toLowerCase().includes(searchTerm.toLowerCase()) || 
      e.nik?.includes(searchTerm) || 
      e.custID?.toString()?.includes(searchTerm);
      
    const matchesChannel = 
      !selectedChannel || 
      e.chanelSample?.toLowerCase() === selectedChannel.toLowerCase();
      
    const matchesSite = 
      !selectedSite || 
      e.site?.toLowerCase() === selectedSite.toLowerCase();
      
    const currentLev = !isNaN(Number(e.score)) 
      ? (Number(e.score) < 80 ? 'LOW' : Number(e.score) < 95 ? 'MEDIUM' : 'GOOD') 
      : (e.levelingAgent || '').toUpperCase();
    const matchesLeveling = 
      !selectedLeveling || 
      currentLev.toLowerCase() === selectedLeveling.toLowerCase();

    const matchesJenisTapping = 
      selectedJenisTapping.length === 0 || 
      (e.jenisTapping ? selectedJenisTapping.some(type => e.jenisTapping?.toLowerCase() === type.toLowerCase()) : false);

    return matchesSearch && matchesChannel && matchesSite && matchesLeveling && matchesJenisTapping;
  });

  // Computed details of repeating agents and standard compliance failures
  const repeatingAgentData = useMemo(() => {
    const groups: { [key: string]: EvaluationData[] } = {};
    filteredEvaluations.forEach(e => {
      const name = e.namaAgent?.trim();
      if (!name) return;
      const lowerName = name.toLowerCase();
      if (!groups[lowerName]) {
        groups[lowerName] = [];
      }
      groups[lowerName].push(e);
    });

    return Object.entries(groups)
      .filter(([_, evals]) => evals.length >= 2)
      .map(([_, evals]) => {
        const failedParamsSummary: { [paramId: string]: number } = {};
        evals.forEach(ev => {
          PARAMETER_GROUPS.forEach(g => {
            g.items.forEach(item => {
              const val = String((ev as any)[item.id] || '').trim().toUpperCase();
              if (val === 'NO') {
                failedParamsSummary[item.id] = (failedParamsSummary[item.id] || 0) + 1;
              }
            });
          });
        });

        const failedParamsArray = PARAMETER_GROUPS.flatMap(g => g.items.map(item => ({
          id: item.id,
          label: item.label,
          category: g.category,
          count: failedParamsSummary[item.id] || 0
        })))
        .filter(p => p.count > 0)
        .sort((a, b) => b.count - a.count);

        const totalScore = evals.reduce((sum, e) => sum + (Number(e.score) || 0), 0);
        const averageScore = Math.round(totalScore / evals.length);

        return {
          namaAgent: evals[0].namaAgent,
          nik: evals.find(e => e.nik)?.nik || '-',
          site: evals.find(e => e.site)?.site || '-',
          evalCount: evals.length,
          averageScore,
          evaluations: [...evals].sort((a, b) => {
            const dateA = new Date(a.tglInteraksi || a.tglPenilaian || '').getTime();
            const dateB = new Date(b.tglInteraksi || b.tglPenilaian || '').getTime();
            return dateB - dateA;
          }),
          failedParams: failedParamsArray
        };
      });
  }, [filteredEvaluations]);

  // Get unique agent names sorted alphabetically
  const uniqueAgents = useMemo(() => {
    const names = new Set<string>();
    evaluations.forEach(e => {
      if (e.namaAgent?.trim()) {
        names.add(e.namaAgent.trim());
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [evaluations]);

  // Compute actual resolved agent name currently being viewed/plotted
  const resolvedTrendAgentName = useMemo(() => {
    let term = selectedTrendAgent.trim();
    if (!term) {
      const activeSearch = (activeTab === 'repeating-agents' ? repeatingAgentSearch : searchTerm).trim().toLowerCase();
      if (activeSearch && activeSearch.length >= 2) {
        const matched = uniqueAgents.find(name => name.toLowerCase().includes(activeSearch));
        if (matched) {
          term = matched;
        } else {
          term = (activeTab === 'repeating-agents' ? repeatingAgentSearch : searchTerm).trim();
        }
      }
    }
    if (!term && uniqueAgents.length > 0) {
      term = uniqueAgents[0];
    }
    return term || '';
  }, [selectedTrendAgent, searchTerm, repeatingAgentSearch, activeTab, uniqueAgents]);

  // Compute Daily QA Score trend for searched or selected agent
  const agentTrendData = useMemo(() => {
    const term = resolvedTrendAgentName.trim().toLowerCase();
    if (!term) return [];

    // Filter evaluations matching searched term
    const matches = evaluations.filter(e => 
      e.namaAgent?.toLowerCase() === term ||
      e.namaAgent?.toLowerCase().includes(term) ||
      e.nik?.toLowerCase() === term
    );

    if (matches.length === 0) return [];

    // Group by date of interaction
    const dateGroups: { [date: string]: { sum: number; count: number } } = {};
    matches.forEach(e => {
      const dateStr = e.tglInteraksi || e.tglPenilaian || '';
      if (!dateStr) return;
      if (!dateGroups[dateStr]) {
        dateGroups[dateStr] = { sum: 0, count: 0 };
      }
      dateGroups[dateStr].sum += Number(e.score) || 0;
      dateGroups[dateStr].count += 1;
    });

    // Convert to sorted array
    return Object.entries(dateGroups)
      .map(([date, data]) => ({
        date,
        avgScore: Math.round(data.sum / data.count)
      }))
      .sort((a, b) => {
        // Custom parser for dates formatted as D/M/YYYY or DD/MM/YYYY
        const parseDate = (dStr: string) => {
          const parts = dStr.split('/');
          if (parts.length === 3) {
            const day = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1;
            const year = parseInt(parts[2], 10);
            return new Date(year, month, day).getTime();
          }
          return new Date(dStr).getTime();
        };

        const dateA = parseDate(a.date);
        const dateB = parseDate(b.date);
        if (isNaN(dateA) || isNaN(dateB)) {
          return a.date.localeCompare(b.date);
        }
        return dateA - dateB;
      });
  }, [evaluations, resolvedTrendAgentName]);

  // Math/Analytics calculations based on current dynamic selection
  const totalCount = filteredEvaluations.length;
  
  const avgScore = totalCount > 0
    ? Math.round(filteredEvaluations.reduce((sum, e) => sum + e.score, 0) / totalCount)
    : 0;

  const goodLevelCount = filteredEvaluations.filter(e => {
    const s = Number(e.score);
    const level = !isNaN(s) ? (s < 80 ? 'LOW' : s < 95 ? 'MEDIUM' : 'GOOD') : (e.levelingAgent || '').toUpperCase();
    return level === 'GOOD';
  }).length;
  const goodLevelPercent = totalCount > 0
    ? Math.round((goodLevelCount / totalCount) * 100)
    : 0;

  const mediumLevelCount = filteredEvaluations.filter(e => {
    const s = Number(e.score);
    const level = !isNaN(s) ? (s < 80 ? 'LOW' : s < 95 ? 'MEDIUM' : 'GOOD') : (e.levelingAgent || '').toUpperCase();
    return level === 'MEDIUM';
  }).length;
  const mediumLevelPercent = totalCount > 0
    ? Math.round((mediumLevelCount / totalCount) * 100)
    : 0;

  const lowLevelCount = filteredEvaluations.filter(e => {
    const s = Number(e.score);
    const level = !isNaN(s) ? (s < 80 ? 'LOW' : s < 95 ? 'MEDIUM' : 'GOOD') : (e.levelingAgent || '').toUpperCase();
    return level === 'LOW';
  }).length;
  const lowLevelPercent = totalCount > 0
    ? Math.round((lowLevelCount / totalCount) * 100)
    : 0;

  // Calculate parameter compliance rates based on comparison between YES and NO counts
  const parameterStats = EVALUATION_PARAMETERS.map(param => {
    let yesCount = 0;
    let noCount = 0;
    filteredEvaluations.forEach(e => {
      const val = (e as any)[param.id];
      const valStr = String(val || '').trim().toUpperCase();
      if (valStr === 'YES' || valStr === 'Y' || valStr === 'YA' || valStr === 'TRUE' || valStr === 'OK' || valStr === '1') {
        yesCount++;
      } else if (valStr === 'NO' || valStr === 'N' || valStr === 'TIDAK' || valStr === 'FALSE' || valStr === '0') {
        noCount++;
      }
    });
    const totalYesNo = yesCount + noCount;
    const percent = totalYesNo > 0 ? Math.round((yesCount / totalYesNo) * 100) : 0;

    return {
      id: param.id,
      label: param.label,
      category: param.category,
      yesCount,
      noCount,
      totalYesNo,
      percent
    };
  });

  // Empathy and SLA Compliance percentages
  const empathyCount = filteredEvaluations.filter(e => e.tunjukkanEmpati === 'Yes').length;
  const empathyPercent = totalCount > 0
    ? Math.round((empathyCount / totalCount) * 100)
    : 0;

  const firstResponCount = filteredEvaluations.filter(e => e.firstRespon === 'Yes').length;
  const firstResponPercent = totalCount > 0
    ? Math.round((firstResponCount / totalCount) * 100)
    : 0;

  // Top Agents Ranking (Leaderboard) (Top 5)
  interface AgentScore {
    name: string;
    avg: number;
    count: number;
  }
  const agentPerformance: AgentScore[] = [];
  filteredEvaluations.forEach(e => {
    if (!e.namaAgent) return;
    const existing = agentPerformance.find(a => a.name.toLowerCase() === e.namaAgent.toLowerCase());
    if (existing) {
      existing.avg = (existing.avg * existing.count + e.score) / (existing.count + 1);
      existing.count += 1;
    } else {
      agentPerformance.push({ name: e.namaAgent, avg: e.score, count: 1 });
    }
  });
  
  const sortedAgents = [...agentPerformance]
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 5)
    .map(a => ({ ...a, avg: Math.round(a.avg) }));

  const lowestAgents = [...agentPerformance]
    .sort((a, b) => a.avg - b.avg) // ascending: lowest first
    .slice(0, 10)
    .map(a => ({ ...a, avg: Math.round(a.avg) }));

  // Group and count evaluations by Nama Penilai (Kolom D) to get proportional stats
  interface PenilaiStat {
    name: string;
    count: number;
    percentOfTotal: number;
    avgScore: number;
  }
  const penilaiStatsMap: { [name: string]: { totalScore: number; count: number } } = {};
  filteredEvaluations.forEach(e => {
    const penilai = e.namaPenilai?.trim() || 'Tanpa Nama';
    if (!penilaiStatsMap[penilai]) {
      penilaiStatsMap[penilai] = { totalScore: 0, count: 0 };
    }
    penilaiStatsMap[penilai].totalScore += e.score;
    penilaiStatsMap[penilai].count += 1;
  });

  const penilaiStats: PenilaiStat[] = Object.entries(penilaiStatsMap).map(([name, info]) => ({
    name,
    count: info.count,
    percentOfTotal: totalCount > 0 ? Math.round((info.count / totalCount) * 100) : 0,
    avgScore: info.count > 0 ? Math.round(info.totalScore / info.count) : 0
  })).sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));

  // Group and count evaluations by Team Leader (Column AR / e.leader / e.parameterTL) to get stats
  interface TeamLeaderStat {
    name: string;
    count: number;
    percentOfTotal: number;
    avgScore: number;
  }
  const teamLeaderStatsMap: { [name: string]: { totalScore: number; count: number } } = {};
  filteredEvaluations.forEach(e => {
    let tlVal = '';
    if (e.leader) {
      tlVal = e.leader.trim();
    } else if (e.parameterTL) {
      const cleanVal = String(e.parameterTL).trim();
      const upperVal = cleanVal.toUpperCase();
      if (cleanVal && upperVal !== 'YES' && upperVal !== 'NO' && upperVal !== 'N/A') {
        tlVal = cleanVal;
      }
    }
    if (!tlVal) {
      tlVal = 'Tanpa Team Leader';
    }

    if (!teamLeaderStatsMap[tlVal]) {
      teamLeaderStatsMap[tlVal] = { totalScore: 0, count: 0 };
    }
    teamLeaderStatsMap[tlVal].totalScore += e.score;
    teamLeaderStatsMap[tlVal].count += 1;
  });

  const teamLeaderStats: TeamLeaderStat[] = Object.entries(teamLeaderStatsMap).map(([name, info]) => ({
    name,
    count: info.count,
    percentOfTotal: totalCount > 0 ? Math.round((info.count / totalCount) * 100) : 0,
    avgScore: info.count > 0 ? Math.round(info.totalScore / info.count) : 0
  })).sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));

  // Group and count evaluations by SPV (Column AS / e.spv) to get stats
  interface SpvStat {
    name: string;
    count: number;
    percentOfTotal: number;
    avgScore: number;
  }
  const spvStatsMap: { [name: string]: { totalScore: number; count: number } } = {};
  filteredEvaluations.forEach(e => {
    let spvVal = '';
    if (e.spv) {
      spvVal = e.spv.trim();
    }
    if (!spvVal) {
      spvVal = 'Tanpa SPV';
    }

    if (!spvStatsMap[spvVal]) {
      spvStatsMap[spvVal] = { totalScore: 0, count: 0 };
    }
    spvStatsMap[spvVal].totalScore += e.score;
    spvStatsMap[spvVal].count += 1;
  });

  const spvStats: SpvStat[] = Object.entries(spvStatsMap).map(([name, info]) => ({
    name,
    count: info.count,
    percentOfTotal: totalCount > 0 ? Math.round((info.count / totalCount) * 100) : 0,
    avgScore: info.count > 0 ? Math.round(info.totalScore / info.count) : 0
  })).sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));

  // Group and count evaluations dynamically by their actual chanelSample (Column I)
  const channelCounts: { [channel: string]: number } = {};
  filteredEvaluations.forEach(e => {
    const channel = e.chanelSample?.trim() || 'N/A';
    channelCounts[channel] = (channelCounts[channel] || 0) + 1;
  });

  const sortedChannels = Object.entries(channelCounts)
    .sort((a, b) => b[1] - a[1]);

  const colorPalettes = [
    { text: 'text-blue-600', bar: 'bg-blue-500' },
    { text: 'text-emerald-600', bar: 'bg-emerald-500' },
    { text: 'text-orange-600', bar: 'bg-orange-500' },
    { text: 'text-purple-600', bar: 'bg-purple-500' },
    { text: 'text-pink-600', bar: 'bg-pink-500' },
    { text: 'text-indigo-650', bar: 'bg-indigo-500' },
    { text: 'text-teal-605', bar: 'bg-teal-500' },
  ];

  const displayChannels: { name: string; count: number; percent: number; colorClass: string; barColor: string }[] = [];

  sortedChannels.forEach(([name, count], index) => {
    const palette = colorPalettes[index % colorPalettes.length] || { text: 'text-gray-600', bar: 'bg-gray-500' };
    displayChannels.push({
      name,
      count,
      percent: totalCount > 0 ? Math.round((count / totalCount) * 100) : 0,
      colorClass: palette.text,
      barColor: palette.bar
    });
  });

  // Pre-calculate daily ticking & average QA score per day for recharts
  const getDailyTrendData = () => {
    const dailyMap: { [dateStr: string]: { dateStr: string; tglObj: Date; count: number; totalScore: number } } = {};
    
    filteredEvaluations.forEach(e => {
      let rawDate = e.tglPenilaian || e.tglInteraksi || 'N/A';
      rawDate = rawDate.trim();
      if (!rawDate || rawDate === 'N/A') return;

      if (!dailyMap[rawDate]) {
        let parsedDate = new Date(rawDate);
        if (isNaN(parsedDate.getTime())) {
          const parts = rawDate.split(/[-/]/);
          if (parts.length === 3) {
            if (parts[0].length === 4) { // YYYY-MM-DD
              parsedDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
            } else if (parts[2].length === 4) { // DD-MM-YYYY
              parsedDate = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
            }
          }
        }
        
        dailyMap[rawDate] = {
          dateStr: rawDate,
          tglObj: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
          count: 0,
          totalScore: 0
        };
      }
      
      dailyMap[rawDate].count += 1;
      dailyMap[rawDate].totalScore += Number(e.score) || 0;
    });

    const list = Object.values(dailyMap).map(item => ({
      dateStr: item.dateStr,
      tglObj: item.tglObj,
      count: item.count,
      avgScore: item.count > 0 ? Math.round(item.totalScore / item.count) : 0
    }));

    // Sort chronologically
    list.sort((a, b) => a.tglObj.getTime() - b.tglObj.getTime());
    return list;
  };

  const dailyTrendData = getDailyTrendData();

  // Pre-calculate average QA score & ticket volume per Level of Service (LOS - Column AQ) for Recharts
  const getLosTrendData = () => {
    const losMap: { [losVal: string]: { losVal: string; count: number; totalScore: number } } = {};
    
    filteredEvaluations.forEach(e => {
      const rawLos = (e.los || '').trim();
      const upperLos = rawLos.toUpperCase();
      // Exclude empty, A1, A2, and "Tidak Diketahui" as per user requirements
      if (!rawLos || upperLos === 'A1' || upperLos === 'A2' || upperLos === 'TIDAK DIKETAHUI') {
        return;
      }
      
      const losKey = rawLos;
      
      if (!losMap[losKey]) {
        losMap[losKey] = {
          losVal: losKey,
          count: 0,
          totalScore: 0
        };
      }
      
      losMap[losKey].count += 1;
      losMap[losKey].totalScore += Number(e.score) || 0;
    });

    const list = Object.values(losMap).map(item => ({
      losVal: item.losVal,
      count: item.count,
      avgScore: item.count > 0 ? Math.round(item.totalScore / item.count) : 0
    }));

    // Sort alphabetically/numeric-wise (e.g. C, L, etc.)
    list.sort((a, b) => a.losVal.localeCompare(b.losVal, undefined, { numeric: true, sensitivity: 'base' }));
    return list;
  };

  const losTrendData = getLosTrendData();

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-sans pb-16">
      {/* Top Navbar */}
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-10 px-4 sm:px-8">
        <div className="flex justify-between h-16 max-w-7xl mx-auto items-center">
          <div className="flex items-center gap-3">
            <DanantaraLogo size={30} showBackground={true} />
            <div>
              <span className="text-sm sm:text-base font-black text-gray-900 tracking-tight block">DANANTARA ECARE</span>
              <span className="text-[9px] text-gray-400 font-bold -mt-0.5 uppercase tracking-wider block">Spreadsheet Live</span>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-3 pr-4 border-r border-gray-200">
              {user.photoURL ? (
                <img referrerPolicy="no-referrer" src={user.photoURL} alt={user.displayName || ''} className="h-8 w-8 rounded-full border border-gray-200" />
              ) : (
                <div className="h-8 w-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-700 font-bold text-sm border border-blue-100">
                  {user.displayName?.[0] || 'U'}
                </div>
              )}
              <div className="text-left">
                <p className="text-[10px] text-gray-400 font-medium leading-none">{user.email}</p>
              </div>
            </div>

            <button 
              onClick={onLogout}
              className="flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-red-650 bg-gray-50 hover:bg-red-50/50 border border-gray-200 hover:border-red-100 px-3 py-1.5 rounded-lg transition-all cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-8 space-y-6">
        {accessToken === 'offline-local-mode' && (
          <div className="bg-amber-55 border border-amber-200 bg-amber-50 rounded-xl p-4 flex items-start gap-3 shadow-xs animate-in fade-in slide-in-from-top-2 duration-300">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-xs font-extrabold text-amber-900 uppercase tracking-wider">Mode Offline / Local Aktif (Tidak Menyimpan ke Spreadsheet)</h3>
              <p className="text-xs text-amber-800 leading-normal mt-1 font-semibold">
                Saat ini Anda menggunakan aplikasi dalam <b>Mode Simulasi (Guest/Offline)</b>. Setiap data baru yang diinput (seperti TESTING) disimpan di memori browser lokal perangkat Anda (Local Storage), bukan di Google Spreadsheet asli Anda.
              </p>
              <p className="text-xs text-amber-700 leading-normal mt-1.5 font-medium">
                Untuk dapat mengirim data langsung ke Google Spreadsheet asli secara realtime, silakan tekan tombol merah <b>Keluar</b> di pojok kanan atas, lalu masuk menggunakan tombol <b>Masuk dengan Google</b> menggunakan akun Gmail Anda yang memiliki hak akses Edit ke Spreadsheet tersebut.
              </p>
            </div>
          </div>
        )}

        {dashboardAlert && (
          <div className={`p-4 rounded-lg flex items-start gap-3 border shadow-xs animate-in slide-in-from-top-4 duration-200 ${
            dashboardAlert.type === 'success' 
            ? 'bg-green-50/90 border-green-200 text-green-800' 
            : 'bg-rose-50/90 border-rose-200 text-rose-800'
          }`}>
            {dashboardAlert.type === 'success' ? (
              <CheckCircle className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-rose-650 shrink-0 mt-0.5" />
            )}
            <div className="text-xs font-bold leading-relaxed">{dashboardAlert.message}</div>
          </div>
        )}
        
        {/* Spreadsheet Header / Actions Panel */}
        <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-gray-850 tracking-tight">Performa Mutu Pelayanan</h1>
              {accessToken === 'offline-local-mode' ? (
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200/50 text-[10px] font-extrabold px-2 py-0.5 rounded flex items-center gap-1">
                  <span className="h-1.5 w-1.5 bg-emerald-500 rounded-full animate-pulse"></span> LOCAL STORAGE ACTIVE
                </span>
              ) : accessToken === 'online-database-mode' ? (
                <span className="bg-green-50 text-green-750 border border-green-200/50 text-[10px] font-extrabold px-2 py-0.5 rounded flex items-center gap-1">
                  <span className="h-1.5 w-1.5 bg-green-500 rounded-full animate-pulse"></span> ONLINE DATABASE ACTIVE
                </span>
              ) : (
                <span className="bg-green-100 text-green-700 text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                  <span className="h-1.5 w-1.5 bg-green-500 rounded-full"></span> Connected
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-1.5 text-xs text-gray-500 font-medium">
              {accessToken === 'offline-local-mode' ? (
                <span className="text-[11px] text-gray-450">
                  Data disimpan aman secara lokal di perangkat Anda. Berbasis real-time tanpa penundaan.
                </span>
              ) : accessToken === 'online-database-mode' ? (
                <span className="text-[11px] text-emerald-700 font-bold">
                  Data tersinkronisasi di Cloud Database secara real-time.
                </span>
              ) : (
                <>
                  <span>Google Sheet:</span>
                  <a 
                    href={`https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`} 
                    target="_blank" 
                    rel="noreferrer"
                    className="text-blue-600 hover:underline flex items-center gap-1 font-bold"
                  >
                    <span>{sheetName}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => loadData(true)}
              disabled={refreshing || loading}
              className="flex items-center justify-center gap-1.5 bg-gray-50 hover:bg-gray-100 text-gray-600 hover:text-gray-900 text-xs font-bold py-2 px-3.5 rounded-md transition-all cursor-pointer border border-gray-200 disabled:opacity-50 shadow-2xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              onClick={() => onStartNewAssessment(sheetName)}
              disabled={needsInitalization || loading}
              className="flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2 px-4 rounded-md transition-all shadow-md active:shadow-inner cursor-pointer disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Penilaian Baru</span>
            </button>
          </div>
        </div>

        {/* Missing Headers / Formatting Alert */}
         {needsInitalization && !loading && (
          <div className="bg-amber-50/50 border border-amber-200 rounded-lg p-6 shadow-sm gap-4 flex flex-col md:flex-row md:items-center justify-between">
            <div className="flex gap-3">
              <div className="bg-amber-100 text-amber-800 p-2.5 rounded shrink-0 h-11 w-11 flex items-center justify-center border border-amber-200">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900 leading-snug">Inisialisasi Spreadsheet Diperlukan</h3>
                <p className="text-xs text-gray-500 leading-relaxed mt-1 font-medium">
                  Google Sheet Anda belum memiliki kolom format penilaian QA yang sesuai (Gid: 1404538821). Tekan tombol untuk memformat secara otomatis sebelum memulai.
                </p>
              </div>
            </div>
            <button
              onClick={handleInitHeaders}
              disabled={initLoading}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold py-2 px-4 rounded transition-all shrink-0 cursor-pointer shadow-sm"
            >
              {initLoading ? 'Inisialisasi...' : 'Format Spreadsheet'}
            </button>
          </div>
        )}

        {isFirestoreQuotaExceeded() && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-4 flex gap-3 text-amber-900 shadow-sm mb-6 animate-in fade-in slide-in-from-top-2 duration-200">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div className="text-xs">
              <h4 className="font-bold">Database Write Quota Exceeded (Batas Firebase Spark Terpenuhi)</h4>
              <p className="mt-1 text-gray-650 leading-relaxed font-semibold">
                Batas penulisan harian gratis database Firebase Anda telah habis hari ini. Aplikasi Anda sedang beroperasi dalam **Mode Penyimpanan Offline Lokal** dengan lancar. Seluruh data baru tersimpan di browser ini dan sinkronisasi ke spreadsheet Google Sheet tetap berjalan stabil.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-red-800">
            <div className="flex gap-3">
              <XCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
              <div className="text-xs font-semibold leading-relaxed">
                {error}
              </div>
            </div>
            {error.includes('(401)') && (
              <button
                onClick={onLogout}
                className="bg-red-650 hover:bg-red-700 text-white text-[11px] font-black uppercase tracking-wider py-2 px-4 rounded transition-all cursor-pointer whitespace-nowrap align-middle self-start sm:self-auto shadow-sm"
              >
                Masuk Kembali
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-gray-200 rounded-lg py-24 shadow-sm flex flex-col items-center justify-center">
            <div className="h-10 w-10 border-4 border-slate-100 border-t-blue-600 rounded-full animate-spin"></div>
            <p className="text-xs text-gray-500 font-bold mt-4">Koneksi sinkronisasi spreadsheet aktif...</p>
          </div>
        ) : (
          <>
            {/* KPI Dashboard Panels */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              
              {/* Total Assessments KPI */}
              <div className="bg-white border border-gray-200 border-l-4 border-l-indigo-500 rounded-lg p-5 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold tracking-wider text-gray-450 block uppercase">Sampel Dinilai</span>
                  <span className="text-2xl font-bold mt-1 block">
                    {totalCount}
                  </span>
                  <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-gray-400">
                    <Users className="h-3 w-3 text-indigo-500" />
                    <span>Database Sinkron</span>
                  </div>
                </div>
                <div className="bg-indigo-50 text-indigo-600 p-2 rounded">
                  <Users className="h-5 w-5" />
                </div>
              </div>

              {/* Grade GOOD Count % */}
              <div className="bg-white border border-gray-200 border-l-4 border-l-emerald-500 rounded-lg p-5 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold tracking-wider text-gray-450 block uppercase">Level GOOD</span>
                  <span className="text-2xl font-bold mt-1 block">
                    {totalCount > 0 ? `${goodLevelPercent}%` : '--'}
                  </span>
                  <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-gray-400">
                    <span className="text-emerald-600 font-extrabold">{goodLevelCount}</span>
                    <span>dari {totalCount} agen prima</span>
                  </div>
                </div>
                <div className="bg-emerald-50 text-emerald-600 p-2 rounded">
                  <UserCheck className="h-5 w-5" />
                </div>
              </div>

              {/* Grade MEDIUM Count % */}
              <div className="bg-white border border-gray-200 border-l-4 border-l-amber-500 rounded-lg p-5 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold tracking-wider text-gray-450 block uppercase">Level MEDIUM</span>
                  <span className="text-2xl font-bold mt-1 block">
                    {totalCount > 0 ? `${mediumLevelPercent}%` : '--'}
                  </span>
                  <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-gray-400">
                    <span className="text-amber-600 font-extrabold">{mediumLevelCount}</span>
                    <span>dari {totalCount} agen berkembang</span>
                  </div>
                </div>
                <div className="bg-amber-50 text-amber-600 p-2 rounded">
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </div>

              {/* Grade LOW Count % */}
              <div className="bg-white border border-gray-200 border-l-4 border-l-rose-500 rounded-lg p-5 shadow-sm flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold tracking-wider text-gray-450 block uppercase">Level LOW</span>
                  <span className="text-2xl font-bold mt-1 block">
                    {totalCount > 0 ? `${lowLevelPercent}%` : '--'}
                  </span>
                  <div className="flex items-center gap-1 mt-1 text-[10px] font-bold text-gray-400">
                    <span className="text-rose-600 font-extrabold">{lowLevelCount}</span>
                    <span>dari {totalCount} agen bimbingan</span>
                  </div>
                </div>
                <div className="bg-rose-50 text-rose-600 p-2 rounded">
                  <XCircle className="h-5 w-5" />
                </div>
              </div>

            </div>

            {evaluations.length > 0 && (
              <div className="flex flex-wrap border border-gray-200 bg-white p-1 rounded-xl shadow-xs w-full sm:w-fit gap-1 mt-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('evaluations')}
                  className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                    activeTab === 'evaluations'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50/50'
                  }`}
                >
                  <Database className="h-3.5 w-3.5" />
                  Daftar Hasil Tapping
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('analytics')}
                  className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                    activeTab === 'analytics'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50/50'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  Analitik & Kesesuaian Parameter
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('repeating-agents')}
                  className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-black tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                    activeTab === 'repeating-agents'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50/50'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Riwayat Agen Berulang
                </button>
              </div>
            )}

            {evaluations.length === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl py-16 text-center shadow-xs flex flex-col items-center">
                <Database className="h-10 w-10 text-slate-300" />
                <p className="text-sm font-bold text-slate-700 mt-3">Tidak ada data penilaian terdahulu</p>
                <p className="text-xs text-slate-400 max-w-sm mt-1 mb-5">
                  Spreadsheet ini belum memiliki riwayat penilaian. Tekan tombol di bawah untuk membuat penilaian evaluasi agen pertama Anda.
                </p>
                <button
                  onClick={() => onStartNewAssessment(sheetName)}
                  disabled={needsInitalization}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4.5 py-2.5 rounded-xl transition-all cursor-pointer disabled:opacity-50"
                >
                  Mulai Penilaian Baru
                </button>
              </div>
            ) : totalCount === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl py-16 text-center shadow-xs flex flex-col items-center w-full">
                <Filter className="h-10 w-10 text-slate-300" />
                <p className="text-sm font-bold text-slate-700 mt-3">Tidak ada data cocok dengan filter</p>
                <p className="text-xs text-slate-400 max-w-sm mt-1 mb-5">
                  Kami tidak menemukan hasil tapping yang memenuhi kriteria pencarian atau filter Anda saat ini.
                </p>
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedChannel('');
                    setSelectedSite('');
                    setSelectedLeveling('');
                    setSelectedJenisTapping([]);
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4.5 py-2 rounded-xl transition-all cursor-pointer"
                >
                  Reset Filter
                </button>
              </div>
            ) : (
              <div className="flex flex-col space-y-6 w-full">
                {activeTab === 'analytics' && (
                  <>
                    {/* Filter Card for Analytics Tab */}
                    <div className="bg-white/95 border border-gray-200 rounded-xl p-4 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 animate-in fade-in duration-200 sticky top-16 z-20 backdrop-blur-md">
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                          <Filter className="h-3.5 w-3.5 text-blue-600" />
                          Filter Data Analitik &amp; Grafik
                        </h4>
                        <p className="text-[10px] text-gray-400 font-semibold mt-0.5">
                          Saring seluruh data tren aktivitas harian, parameter kesesuaian, dan temuan agen berdasarkan pilihan Anda.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* Channel Filter for Analytics */}
                        <div className="relative">
                          <select
                            value={selectedChannel}
                            onChange={(e) => setSelectedChannel(e.target.value)}
                            className="bg-slate-50 border border-gray-300 rounded-lg px-2.5 py-1.5 text-[10px] font-bold text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-550 appearance-none inline-block w-36 pr-7 bg-[right_10px_center]"
                            style={{ backgroundImage: `url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none'%3E%3Cpath d='M7 9l3 3 3-3' stroke='%234B5563' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`, backgroundSize: '14px', backgroundRepeat: 'no-repeat' }}
                          >
                            <option value="">Semua Channel</option>
                            {channelOptions.map(ch => (
                              <option key={ch} value={ch}>{ch}</option>
                            ))}
                          </select>
                        </div>

                        {/* SITE Filter for Analytics (Column H) */}
                        <div className="relative">
                          <select
                            value={selectedSite}
                            onChange={(e) => setSelectedSite(e.target.value)}
                            className="bg-slate-50 border border-gray-300 rounded-lg px-2.5 py-1.5 text-[10px] font-bold text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-550 appearance-none inline-block w-40 pr-7 bg-[right_10px_center]"
                            style={{ backgroundImage: `url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' fill='none'%3E%3Cpath d='M7 9l3 3 3-3' stroke='%234B5563' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`, backgroundSize: '16px', backgroundRepeat: 'no-repeat' }}
                          >
                            <option value="">Semua Site</option>
                            {siteOptions.map(st => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>

                        {/* Reset Filter Button */}
                        {(selectedChannel || selectedSite) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedChannel('');
                              setSelectedSite('');
                            }}
                            className="text-[10px] font-black text-blue-600 hover:text-blue-800 hover:underline px-2"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Visual Analytics Sections: Daily Trend & Level of Service (LOS) Diagnostics */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
                      {/* Combined Trend Analitik Harian Card */}
                      {dailyTrendData.length > 0 ? (
                        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4 animate-in fade-in duration-200">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                            <div>
                              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                <TrendingUp className="h-4 w-4 text-blue-600" />
                                Tren Aktivitas &amp; Pencapaian Mutu Harian
                              </h3>
                              <p className="text-[10px] text-gray-400 font-semibold mt-0.5">
                                Gabungan analisis harian jumlah interaksi yang ditapping (batang biru) dan rata-rata skor kesesuaian QA (garis hijau)
                              </p>
                            </div>
                            <div className="text-[9px] bg-slate-50 text-slate-500 font-bold px-2.5 py-1.5 rounded-lg border border-slate-155 uppercase font-mono whitespace-nowrap">
                              {dailyTrendData.length} Hari Aktif
                            </div>
                          </div>

                          <div className="h-72 w-full pt-2">
                            <ResponsiveContainer width="100%" height="100%">
                              <ComposedChart data={dailyTrendData} margin={{ top: 15, right: -5, left: -20, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis 
                                  dataKey="dateStr" 
                                  tickLine={false} 
                                  axisLine={false} 
                                  tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }}
                                />
                                {/* Left Y-Axis for Volume Tapping (Bar) */}
                                <YAxis 
                                  yAxisId="left"
                                  orientation="left"
                                  tickLine={false} 
                                  axisLine={false} 
                                  tick={{ fill: '#2563eb', fontSize: 10, fontWeight: 750 }}
                                  allowDecimals={false}
                                />
                                {/* Right Y-Axis for Average QA Score (Line) */}
                                <YAxis 
                                  yAxisId="right"
                                  orientation="right"
                                  tickLine={false} 
                                  axisLine={false} 
                                  tick={{ fill: '#10b981', fontSize: 10, fontWeight: 750 }}
                                  domain={[0, 100]}
                                />
                                <Tooltip 
                                  contentStyle={{ 
                                    backgroundColor: '#1e293b', 
                                    borderRadius: '12px', 
                                    border: 'none',
                                    color: '#fff',
                                    fontSize: '11px',
                                    padding: '10px 14px',
                                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'
                                  }}
                                  labelClassName="font-black text-[10px] text-slate-400 mb-1.5 border-b border-slate-700 pb-1"
                                />
                                <Legend 
                                  verticalAlign="top" 
                                  height={36} 
                                  iconType="circle"
                                  formatter={(value) => {
                                    if (value === 'count') {
                                      return <span className="text-[10px] font-extrabold uppercase text-slate-600 tracking-wider">Volume Tapping (Interaksi)</span>;
                                    }
                                    if (value === 'avgScore') {
                                      return <span className="text-[10px] font-extrabold uppercase text-slate-600 tracking-wider">Rata-Rata QA Score (%)</span>;
                                    }
                                    return value;
                                  }}
                                />
                                <Bar 
                                  yAxisId="left"
                                  dataKey="count" 
                                  fill="#3b82f6" 
                                  radius={[4, 4, 0, 0]} 
                                  maxBarSize={32}
                                  name="count"
                                >
                                  <LabelList 
                                    dataKey="count" 
                                    content={renderBarLabel} 
                                  />
                                </Bar>
                                <Line 
                                  yAxisId="right"
                                  type="monotone" 
                                  dataKey="avgScore" 
                                  stroke="#10b981" 
                                  strokeWidth={3.5} 
                                  dot={{ fill: '#10b981', r: 5, strokeWidth: 2 }}
                                  activeDot={{ r: 7, fill: '#059669' }}
                                  name="avgScore"
                                >
                                  <LabelList 
                                    dataKey="avgScore" 
                                    content={renderLineLabel} 
                                  />
                                </Line>
                              </ComposedChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center shadow-sm flex flex-col justify-center items-center h-[410px]">
                          <TrendingUp className="h-8 w-8 text-slate-350 mb-2" />
                          <p className="text-xs font-black text-slate-505 uppercase">Tidak Ada Data Tren</p>
                          <p className="text-[10px] text-slate-455 mt-0.5">Lakukan pengisian data tap terlebih dahulu untuk melihat perkembangan harian secara langsung.</p>
                        </div>
                      )}

                      {/* Level of Service (LOS) Diagnostics Card */}
                      {losTrendData.length > 0 ? (
                        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4 animate-in fade-in duration-200">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                            <div>
                              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                <Activity className="h-4 w-4 text-emerald-600" />
                                Analisis Berdasarkan LOS (Length of Service)
                              </h3>
                              <p className="text-[10px] text-gray-400 font-semibold mt-0.5">
                                Analisis kelompok pengalaman kerja terhadap total tapping (batang biru) dan rata-rata skor kesesuaian QA (garis hijau)
                              </p>
                            </div>
                            <div className="text-[9px] bg-slate-50 text-slate-500 font-bold px-2.5 py-1.5 rounded-lg border border-slate-155 uppercase font-mono whitespace-nowrap">
                              {losTrendData.length} Kelompok
                            </div>
                          </div>

                          <div className="h-72 w-full pt-2">
                            <ResponsiveContainer width="100%" height="100%">
                              <ComposedChart data={losTrendData} margin={{ top: 15, right: -5, left: -20, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis 
                                  dataKey="losVal" 
                                  tickLine={false} 
                                  axisLine={false} 
                                  tick={{ fill: '#64748b', fontSize: 10, fontWeight: 700 }}
                                />
                                {/* Left Y-Axis for Volume Tapping (Bar) */}
                                <YAxis 
                                  yAxisId="left"
                                  orientation="left"
                                  tickLine={false} 
                                  axisLine={false} 
                                  tick={{ fill: '#2563eb', fontSize: 10, fontWeight: 750 }}
                                  allowDecimals={false}
                                />
                                {/* Right Y-Axis for Average QA Score (Line) */}
                                <YAxis 
                                  yAxisId="right"
                                  orientation="right"
                                  tickLine={false} 
                                  axisLine={false} 
                                  tick={{ fill: '#10b981', fontSize: 10, fontWeight: 750 }}
                                  domain={[0, 100]}
                                />
                                <Tooltip 
                                  contentStyle={{ 
                                    backgroundColor: '#1e293b', 
                                    borderRadius: '12px', 
                                    border: 'none',
                                    color: '#fff',
                                    fontSize: '11px',
                                    padding: '10px 14px',
                                    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'
                                  }}
                                  labelClassName="font-black text-[10px] text-slate-400 mb-1.5 border-b border-slate-700 pb-1"
                                />
                                <Legend 
                                  verticalAlign="top" 
                                  height={36} 
                                  iconType="circle"
                                  formatter={(value) => {
                                    if (value === 'count') {
                                      return <span className="text-[10px] font-extrabold uppercase text-slate-600 tracking-wider">Volume Tapping (Interaksi)</span>;
                                    }
                                    if (value === 'avgScore') {
                                      return <span className="text-[10px] font-extrabold uppercase text-slate-600 tracking-wider">Rata-Rata QA Score (%)</span>;
                                    }
                                    return value;
                                  }}
                                />
                                <Bar 
                                  yAxisId="left"
                                  dataKey="count" 
                                  fill="#3b82f6" 
                                  radius={[4, 4, 0, 0]} 
                                  maxBarSize={32}
                                  name="count"
                                >
                                  <LabelList 
                                    dataKey="count" 
                                    content={renderBarLabel} 
                                  />
                                </Bar>
                                <Line 
                                  yAxisId="right"
                                  type="monotone" 
                                  dataKey="avgScore" 
                                  stroke="#10b981" 
                                  strokeWidth={3.5} 
                                  dot={{ fill: '#10b981', r: 5, strokeWidth: 2 }}
                                  activeDot={{ r: 7, fill: '#059669' }}
                                  name="avgScore"
                                >
                                  <LabelList 
                                    dataKey="avgScore" 
                                    content={renderLineLabel} 
                                  />
                                </Line>
                              </ComposedChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center shadow-sm flex flex-col justify-center items-center h-[410px]">
                          <Activity className="h-8 w-8 text-slate-350 mb-2" />
                          <p className="text-xs font-black text-slate-505 uppercase">Tidak Ada Data LOS</p>
                          <p className="text-[10px] text-slate-455 mt-0.5">Data LOS agensi tidak terdeteksi pada tiket evaluasi yang disaring.</p>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Analisis Temuan & Riwayat Agen Berulang Section */}
                {activeTab === 'repeating-agents' && (
                  <>
                    {uniqueAgents.length > 0 && (
                      <div className="mb-4">
                        {renderAgentTrendChart(agentTrendData, resolvedTrendAgentName)}
                      </div>
                    )}
                    {(() => {
                      let sortedData = repeatingAgentData.filter(agent => {
                        const sInput = repeatingAgentSearch.trim().toLowerCase();
                        const matchesSearch = !sInput || (
                          agent.namaAgent?.toLowerCase().includes(sInput) ||
                          agent.nik?.includes(sInput)
                        );
                        
                        // Site filter based on Column H
                        const matchesSite = !repeatingAgentSiteFilter || (
                          agent.site?.toLowerCase() === repeatingAgentSiteFilter.toLowerCase()
                        );

                        // Only show agents whose every individual interaction score is under 80
                        const everyInteractionIsLow = agent.evaluations.length > 0 && agent.evaluations.every(ev => (Number(ev.score) || 0) < 80);

                        return matchesSearch && matchesSite && everyInteractionIsLow;
                      });

                      sortedData = [...sortedData].sort((a, b) => {
                        if (repeatingAgentSort === 'count') {
                          return b.evalCount - a.evalCount;
                        } else if (repeatingAgentSort === 'score-low') {
                          return a.averageScore - b.averageScore;
                        }
                        return 0;
                      });

                      return (
                        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4 animate-in fade-in duration-200">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                  <Users className="h-4 w-4 text-indigo-600" />
                                  Analisis Temuan &amp; Riwayat Agen Berulang
                                </h3>
                                <span className="bg-rose-50 text-rose-700 text-[8px] font-black uppercase border border-rose-200 px-1.5 py-0.5 rounded-full tracking-wider leading-none">
                                  Setiap Penilaian Low (&lt; 80%)
                                </span>
                              </div>
                              <p className="text-[10px] text-gray-400 font-semibold mt-0.5">
                                Daftar agen berulang (≥ 2 assessment) yang mana setiap riwayat interaksinya memiliki skor &lt; 80% (LOW).
                              </p>
                            </div>
                            
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Search */}
                              <input
                                type="text"
                                placeholder="Cari nama/NIK..."
                                value={repeatingAgentSearch}
                                onChange={(e) => setRepeatingAgentSearch(e.target.value)}
                                className="px-2.5 py-1.5 text-[10px] font-bold text-gray-750 bg-slate-50 border border-slate-200 rounded-lg placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-32"
                              />

                              {/* Site Filter (Column H - SITE) */}
                              <select
                                value={repeatingAgentSiteFilter}
                                onChange={(e) => setRepeatingAgentSiteFilter(e.target.value)}
                                className="px-2 py-1.5 text-[10px] font-bold text-gray-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="">Semua Site</option>
                                <option value="ECARE SITE 1">ECARE SITE 1</option>
                                <option value="ECARE SITE 2">ECARE SITE 2</option>
                              </select>

                              {/* Sort */}
                              <select
                                value={repeatingAgentSort === 'score-high' ? 'count' : repeatingAgentSort}
                                onChange={(e) => setRepeatingAgentSort(e.target.value as any)}
                                className="px-2 py-1.5 text-[10px] font-bold text-gray-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              >
                                <option value="count">Tapping Terbanyak</option>
                                <option value="score-low">Skor Rata-Rata Terendah</option>
                              </select>
                            </div>
                          </div>

                          {sortedData.length === 0 ? (
                            <div className="py-8 text-center text-gray-400 text-[10px] font-bold uppercase tracking-wider">
                              {repeatingAgentData.length === 0 ? (
                                "Tidak ada agen dengan penilaian berulang (≥ 2 assessment) dalam filter data saat ini."
                              ) : repeatingAgentData.filter(a => a.evaluations.every(ev => (Number(ev.score) || 0) < 80)).length === 0 ? (
                                "Luar Biasa! Tidak ada agen berulang yang setiap interaksinya berada di bawah batas bimbingan (< 80%)."
                              ) : (
                                "Tidak ada agen dengan skor setiap interaksi bimbingan (< 80%) yang cocok dengan filter pencarian / site saat ini."
                              )}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 gap-3 max-h-[580px] overflow-y-auto pr-1.5 scrollbar-thin">
                              {sortedData.map(agent => {
                                const isExpanded = expandedAgentId === agent.namaAgent;
                                const avgStr = agent.averageScore;
                                const level = avgStr < 80 ? 'LOW' : avgStr < 95 ? 'MEDIUM' : 'GOOD';
                                const levelBadge = level === 'GOOD' 
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                  : level === 'MEDIUM' 
                                  ? 'bg-amber-50 text-amber-700 border-amber-200' 
                                  : 'bg-rose-50 text-rose-700 border-rose-200';

                                return (
                                  <div key={agent.namaAgent} className={`border rounded-xl transition-all ${isExpanded ? 'border-slate-300 bg-slate-50/10 shadow-xs' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'}`}>
                                    <div 
                                      onClick={() => setExpandedAgentId(isExpanded ? null : (agent.namaAgent || null))}
                                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
                                    >
                                      <div className="flex items-center gap-3">
                                        <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                                          <UserCheck className="h-4 w-4" />
                                        </div>
                                        <div>
                                          <h4 className="text-[11px] font-extrabold text-slate-800 uppercase leading-none">{agent.namaAgent}</h4>
                                          <p className="text-[9px] text-gray-400 font-semibold mt-1">
                                            NIK: <span className="font-mono">{agent.nik}</span> | SITE: <span className="font-mono">{agent.site}</span>
                                          </p>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2 self-end sm:self-auto">
                                        <div className="text-right">
                                          <span className="text-[8px] font-black text-slate-400 block tracking-wider uppercase">DITAPPING</span>
                                          <span className="text-[10px] font-black font-mono text-slate-700">{agent.evalCount} Kali</span>
                                        </div>
                                        
                                        <div className="h-6 w-[1px] bg-slate-200 mx-1"></div>

                                        <div className="text-right pr-2">
                                          <span className="text-[8px] font-black text-slate-400 block tracking-wider uppercase">RATA-RATA SKOR</span>
                                          <span className={`inline-flex items-center px-2 py-0.5 mt-0.5 text-[9px] font-black font-mono border rounded-md leading-none ${levelBadge}`}>
                                            {avgStr}% {level}
                                          </span>
                                        </div>

                                        <div className="text-slate-400 flex items-center justify-center w-5 h-5">
                                          <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-indigo-600' : ''}`} />
                                        </div>
                                      </div>
                                    </div>

                                    {isExpanded && (
                                      <div className="p-4 border-t border-slate-100 bg-white space-y-4 animate-in slide-in-from-top-1 duration-200 rounded-b-xl">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                          
                                          {/* Left side: Accumulated failed standards */}
                                          <div className="bg-slate-50/50 rounded-xl p-3.5 border border-slate-100 flex flex-col h-72">
                                            <span className="text-[9px] font-black text-rose-600 uppercase tracking-wider block border-b border-rose-100 pb-2 flex items-center gap-1 mb-2 shrink-0">
                                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                                              Aspek Temuan Belum Patuh ({agent.failedParams.length})
                                            </span>
                                            
                                            {agent.failedParams.length === 0 ? (
                                              <div className="flex-1 flex items-center justify-center text-center text-emerald-600 text-[10px] font-bold p-4 bg-emerald-50/10 rounded-lg">
                                                Luar Biasa! Tidak memiliki riwayat temuan 'NO' (Kesesuaian penuh 100%)
                                              </div>
                                            ) : (
                                              <div className="flex-1 overflow-y-auto pr-1 space-y-1.5">
                                                {agent.failedParams.map(item => (
                                                  <div key={item.id} className="flex items-start justify-between bg-white px-2.5 py-1.5 rounded-lg border border-slate-150 shadow-2xs gap-3">
                                                    <div className="min-w-0 flex-1">
                                                      <span className="text-[10px] font-bold text-gray-700 leading-tight block">{item.label}</span>
                                                      <span className="text-[8px] text-slate-400 font-extrabold uppercase tracking-wider block mt-0.5">{item.category}</span>
                                                    </div>
                                                    <span className="shrink-0 text-[9px] font-black font-mono bg-rose-50 text-rose-600 border border-rose-100 px-2 py-0.5 rounded-md self-center">
                                                      Gagal {item.count}x
                                                    </span>
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>

                                          {/* Right side: Riwayat list timeline */}
                                          <div className="bg-slate-50/50 rounded-xl p-3.5 border border-slate-100 flex flex-col h-72">
                                            <span className="text-[9px] font-black text-slate-700 uppercase tracking-wider block border-b border-slate-200 pb-2 flex items-center gap-1 mb-2 shrink-0">
                                              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                                              Riwayat Skor &amp; Temuan Tapping ({agent.evaluations.length})
                                            </span>
                                            
                                            <div className="flex-1 overflow-y-auto pr-1 space-y-2">
                                              {agent.evaluations.map((ev, index) => {
                                                const evScore = Number(ev.score) || 0;
                                                const evLevel = evScore < 80 ? 'LOW' : evScore < 95 ? 'MEDIUM' : 'GOOD';
                                                const evBadge = evLevel === 'GOOD' 
                                                  ? 'text-emerald-700 bg-emerald-50' 
                                                  : evLevel === 'MEDIUM' 
                                                  ? 'text-amber-700 bg-amber-50' 
                                                  : 'text-rose-700 bg-rose-50';

                                                const localFailures: string[] = [];
                                                PARAMETER_GROUPS.forEach(g => {
                                                  g.items.forEach(item => {
                                                    if (String((ev as any)[item.id] || '').trim().toUpperCase() === 'NO') {
                                                      localFailures.push(item.label);
                                                    }
                                                  });
                                                });

                                                return (
                                                  <div key={index} className="bg-white p-2.5 rounded-lg border border-slate-150 shadow-2xs space-y-2">
                                                    <div className="flex items-center justify-between gap-2 border-b border-dashed border-slate-100 pb-1">
                                                      <span className="text-[9px] font-black text-indigo-600 font-mono">
                                                        {ev.tglInteraksi || ev.tglPenilaian || 'No Date'}
                                                      </span>
                                                      <span className={`text-[9px] font-black font-mono px-2 py-0.5 rounded leading-none ${evBadge}`}>
                                                        {evScore}%
                                                      </span>
                                                    </div>

                                                    <div className="text-[9px] text-gray-500 font-bold space-y-0.5">
                                                      <div>
                                                        <span className="text-slate-400 font-extrabold uppercase tracking-wide text-[8px]">Penilai:</span> {ev.namaPenilai || '-'}
                                                      </div>
                                                      <div>
                                                        <span className="text-slate-400 font-extrabold uppercase tracking-wide text-[8px]">Channel / Site:</span> {ev.chanelSample || '-'} | {ev.site || '-'}
                                                      </div>
                                                    </div>

                                                    {localFailures.length > 0 ? (
                                                      <div className="pt-1.5 border-t border-slate-50">
                                                        <span className="text-[8px] font-black text-rose-500 uppercase tracking-wider block">Temuan Aspek Belum Patuh:</span>
                                                        <ul className="list-disc list-inside text-[8.5px] text-slate-550 font-bold leading-tight mt-0.5 space-y-0.5 pl-1">
                                                          {localFailures.map((msg, fIdx) => (
                                                            <li key={fIdx}>{msg}</li>
                                                          ))}
                                                        </ul>
                                                      </div>
                                                    ) : (
                                                      <div className="text-[8px] font-black text-emerald-500 uppercase tracking-wider pt-1 flex items-center gap-0.5">
                                                        <CheckCircle className="h-2.5 w-2.5 shrink-0" />
                                                        Bagus! Kesesuaian penuh
                                                      </div>
                                                    )}
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>

                                        </div>
                                      </div>
                                    )}

                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </>
                )}

                {/* Parameter Compliance & Analytics Section */}
                {activeTab === 'analytics' && (
                  <>
                    {(() => {
                      const statsMapping = new Map<string, { yes: number; no: number; percent: string; percentNum: number }>();
                      
                      PARAMETER_GROUPS.forEach(group => {
                        group.items.forEach(item => {
                          let yesCount = 0;
                          let noCount = 0;
                          filteredEvaluations.forEach(e => {
                            const val = (e as any)[item.id];
                            const valStr = String(val || '').trim().toUpperCase();
                            if (valStr === 'YES') yesCount++;
                            else if (valStr === 'NO') noCount++;
                          });
                          const total = yesCount + noCount;
                          const pct = total > 0 ? (yesCount / total) * 100 : 0;
                          const formattedPct = total > 0 ? `${pct.toFixed(2)}%` : '0.00%';
                          statsMapping.set(item.id, {
                            yes: yesCount,
                            no: noCount,
                            percent: formattedPct,
                            percentNum: pct
                          });
                        });
                      });

                      // Compute high-level KPI cards counts
                      let totalParamsCount = 0;
                      let highComplianceCount = 0;
                      let medComplianceCount = 0;
                      let lowComplianceCount = 0;

                      PARAMETER_GROUPS.forEach(group => {
                        group.items.forEach(item => {
                          totalParamsCount++;
                          const stats = statsMapping.get(item.id);
                          if (stats) {
                            if (stats.percentNum >= 95) {
                              highComplianceCount++;
                            } else if (stats.percentNum >= 80) {
                              medComplianceCount++;
                            } else {
                              lowComplianceCount++;
                            }
                          }
                        });
                      });

                      // Filtered groups based on user controls
                      const filteredGroups = PARAMETER_GROUPS.map(group => {
                        const isCategoryMatch = analyticsCategory === 'all' || group.category.toLowerCase() === analyticsCategory.toLowerCase();
                        if (!isCategoryMatch) return null;

                        const matchedItems = group.items.filter(item => 
                          item.label.toLowerCase().includes(analyticsSearch.toLowerCase())
                        );

                        if (matchedItems.length === 0) return null;

                        return {
                          ...group,
                          items: matchedItems
                        };
                      }).filter((g): g is NonNullable<typeof g> => g !== null);

                      return (
                        <div className="space-y-6">
                          
                          {/* Section Header Controls */}
                          <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                              <div>
                                <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                                  <Activity className="h-4 w-4 text-emerald-600 animate-pulse animate-duration-1000" />
                                  Kesesuaian & Analisis Mutu Parameter
                                </h3>
                                <p className="text-[11px] text-gray-400 font-semibold mt-0.5">
                                  Persentase kesesuaian standar pelayanan berdasarkan sampel tiket aktif.
                                </p>
                              </div>

                              {/* Dual-View Mode Toggles */}
                              <div className="flex bg-slate-100 rounded-lg p-1 self-start md:self-auto shrink-0 border border-slate-200/50">
                                <button
                                  onClick={() => setAnalyticsViewMode('visual')}
                                  className={`px-3 py-1 text-[10px] font-extrabold uppercase rounded-md tracking-wider transition-all flex items-center gap-1.5 ${
                                    analyticsViewMode === 'visual' 
                                      ? 'bg-white text-slate-800 shadow-xs border border-slate-100' 
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  <Percent className="h-3 w-3" />
                                  Visual Dashboard
                                </button>
                                <button
                                  onClick={() => setAnalyticsViewMode('classic')}
                                  className={`px-3 py-1 text-[10px] font-extrabold uppercase rounded-md tracking-wider transition-all flex items-center gap-1.5 ${
                                    analyticsViewMode === 'classic' 
                                      ? 'bg-white text-slate-800 shadow-xs border border-slate-100' 
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  <Database className="h-3 w-3" />
                                  Tabel Klasik
                                </button>
                              </div>
                            </div>

                            {/* Summary KPI Cards inside parameter header */}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-4">
                              <div className="bg-slate-50/50 border border-slate-200 rounded-lg p-3">
                                <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Total Parameter</span>
                                <div className="flex items-baseline gap-1.5 mt-1">
                                  <span className="text-xl font-black text-slate-800 font-sans">{totalParamsCount}</span>
                                  <span className="text-[9px] font-bold text-slate-450">Aspek</span>
                                </div>
                              </div>

                              <div className="bg-emerald-50/30 border border-emerald-100 rounded-lg p-3">
                                <span className="text-[9px] font-black uppercase tracking-wider text-emerald-600/80 block flex items-center gap-1">
                                  <CheckCircle className="h-3 w-3 text-emerald-500 shrink-0" />
                                  Unggul (≥95%)
                                </span>
                                <div className="flex items-baseline gap-1.5 mt-1">
                                  <span className="text-xl font-black text-emerald-800 font-sans">{highComplianceCount}</span>
                                  <span className="text-[9px] font-bold text-emerald-650 uppercase">Aspek</span>
                                </div>
                              </div>

                              <div className="bg-amber-50/40 border border-amber-100 rounded-lg p-3">
                                <span className="text-[9px] font-black uppercase tracking-wider text-amber-600 block flex items-center gap-1">
                                  <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
                                  Cukup (80% - 95%)
                                </span>
                                <div className="flex items-baseline gap-1.5 mt-1">
                                  <span className="text-xl font-black text-amber-800 font-sans">{medComplianceCount}</span>
                                  <span className="text-[9px] font-bold text-amber-650 uppercase">Aspek</span>
                                </div>
                              </div>

                              <div className="bg-rose-50/40 border border-rose-100 rounded-lg p-3">
                                <span className="text-[9px] font-black uppercase tracking-wider text-rose-600 block flex items-center gap-1">
                                  <XCircle className="h-3 w-3 text-rose-500 shrink-0" />
                                  Tindakan (&lt;80%)
                                </span>
                                <div className="flex items-baseline gap-1.5 mt-1">
                                  <span className="text-xl font-black text-rose-800 font-sans">{lowComplianceCount}</span>
                                  <span className="text-[9px] font-bold text-rose-650 uppercase">Aspek</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Filters Block: Search & Category Capsules */}
                          <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm flex flex-col gap-3.5">
                            <div className="flex flex-col md:flex-row gap-3 justify-between items-stretch">
                              
                              {/* Search Parameter */}
                              <div className="relative flex-1">
                                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                                <input
                                  type="text"
                                  placeholder="Cari parameter penilaian (misal. empati, SLA, typo)..."
                                  value={analyticsSearch}
                                  onChange={(e) => setAnalyticsSearch(e.target.value)}
                                  className="w-full pl-9 pr-14 py-1.5 text-xs font-semibold text-gray-700 bg-slate-50 border border-gray-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-500 focus:bg-white placeholder:text-gray-405 transition-all font-sans"
                                />
                                {analyticsSearch && (
                                  <button 
                                    onClick={() => setAnalyticsSearch('')}
                                    className="absolute right-3 top-2 text-[9px] font-black uppercase text-slate-400 hover:text-slate-600"
                                  >
                                    RESET
                                  </button>
                                )}
                              </div>

                              {/* Quick Summary Pill for filter results */}
                              <div className="text-[10px] text-gray-400 font-bold self-center bg-gray-50 px-2.5 py-1.5 rounded-md border border-gray-150">
                                Total Data: <span className="text-gray-700 font-black">{filteredEvaluations.length}</span> tiket
                              </div>
                            </div>

                            {/* Flexible Category Capsules Tabs */}
                            <div className="flex flex-wrap gap-1.5 border-t border-gray-100 pt-3">
                              <button
                                onClick={() => setAnalyticsCategory('all')}
                                className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 ${
                                  analyticsCategory === 'all'
                                    ? 'bg-slate-800 text-white'
                                    : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                                }`}
                              >
                                SEMUA KATEGORI
                                <span className={`px-1 rounded-full text-[8px] leading-none ${analyticsCategory === 'all' ? 'bg-slate-700 text-white' : 'bg-slate-200 text-slate-600'}`}>
                                  {totalParamsCount}
                                </span>
                              </button>
                              {PARAMETER_GROUPS.map(group => {
                                const count = group.items.length;
                                const isCurrent = analyticsCategory.toLowerCase() === group.category.toLowerCase();
                                return (
                                  <button
                                    key={group.category}
                                    onClick={() => setAnalyticsCategory(group.category.toLowerCase())}
                                    className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5"
                                    style={{
                                      backgroundColor: isCurrent ? group.colorHex : '#f8fafc',
                                      color: isCurrent ? '#ffffff' : '#64748b'
                                    }}
                                  >
                                    {group.category}
                                    <span 
                                      className="px-1 rounded-full text-[8px] leading-none" 
                                      style={{
                                        backgroundColor: isCurrent ? 'rgba(0,0,0,0.15)' : '#e2e8f0',
                                        color: isCurrent ? '#ffffff' : '#475569'
                                      }}
                                    >
                                      {count}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Display Modes */}
                          {analyticsViewMode === 'visual' ? (
                            
                            /* Visual Dashboard Representation */
                            <div className="space-y-4">
                              {filteredGroups.length === 0 ? (
                                <div className="bg-white border border-gray-200 rounded-lg p-10 text-center shadow-sm">
                                  <Search className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                                  <p className="text-xs font-black text-gray-500 uppercase tracking-wider">Tidak Ada Parameter Yang Cocok</p>
                                  <p className="text-[10px] text-gray-400 mt-0.5">Silakan reset kata kunci pencarian atau ubah filter kategori Anda.</p>
                                  <button
                                    onClick={() => { setAnalyticsSearch(''); setAnalyticsCategory('all'); }}
                                    className="mt-3.5 px-3 py-1.5 text-[9px] font-black uppercase tracking-wider bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-all"
                                  >
                                    Reset Semua Filter
                                  </button>
                                </div>
                              ) : (
                                filteredGroups.map(group => (
                                  <div key={group.category} className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm animate-in fade-in duration-300">
                                    
                                    {/* Group Banner */}
                                    <div 
                                      className="py-2.5 px-4 text-white flex items-center justify-between select-none"
                                      style={{ backgroundColor: group.colorHex }}
                                    >
                                      <div className="flex items-center gap-2">
                                        <div className="p-1 rounded bg-black/10">
                                          {group.category.toLowerCase().includes('time') ? <Clock className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}
                                        </div>
                                        <span className="text-[10px] font-black uppercase tracking-widest">{group.category}</span>
                                      </div>
                                      <span className="text-[8px] font-black tracking-widest bg-white/20 px-2 py-0.5 rounded uppercase">
                                        {group.items.length} Aspek Penilaian
                                      </span>
                                    </div>

                                    {/* List representing group parameters */}
                                    <div className="divide-y divide-gray-100 py-1">
                                      {group.items.map(item => {
                                        const stats = statsMapping.get(item.id) || { yes: 0, no: 0, percent: '0.00%', percentNum: 0 };
                                        
                                        // Colors based on compliance level
                                        const isHigh = stats.percentNum >= 95;
                                        const isMed = stats.percentNum >= 80 && stats.percentNum < 95;
                                        const statusLabel = isHigh ? 'EXCELLENT' : isMed ? 'STANDARD' : 'CRITICAL';
                                        
                                        const levelBgColor = isHigh ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20' :
                                                              isMed ? 'bg-amber-500/10 text-amber-700 border-amber-500/20' :
                                                              'bg-rose-500/10 text-rose-700 border-rose-500/20';

                                        const progressColor = isHigh ? 'bg-emerald-500' :
                                                              isMed ? 'bg-amber-500' :
                                                              'bg-rose-500';

                                        return (
                                          <div key={item.id} className="p-4 hover:bg-slate-50/40 transition-colors group relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                                            
                                            {/* Column 1: Info & Labels */}
                                            <div className="flex-1 min-w-0 pr-2">
                                              <div className="flex items-start gap-1.5 flex-wrap">
                                                <h4 className="text-[11px] font-bold text-gray-700 font-sans leading-tight mt-0.5">
                                                  {item.label}
                                                </h4>
                                                
                                                {/* Tooltip trigger indicator built beautifully */}
                                                {PARAMETER_TOOLTIPS[item.id] && (
                                                  <div className="relative group/tooltip inline-block mt-0.5 shrink-0 z-10">
                                                    <Info className="h-3 w-3 text-slate-400 hover:text-slate-600 cursor-pointer" />
                                                    <div className="absolute left-1/2 -translate-x-1/2 bottom-5 hidden group-hover/tooltip:block bg-slate-800 text-white text-[9px] font-semibold p-2.5 rounded-lg shadow-lg w-56 leading-relaxed z-30 animate-in fade-in zoom-in duration-150">
                                                      <span className="block font-black uppercase text-[8px] tracking-wider text-emerald-400 mb-1">Panduan Penilaian:</span>
                                                      {PARAMETER_TOOLTIPS[item.id]}
                                                    </div>
                                                  </div>
                                                )}
                                              </div>

                                              {/* Guideline snapshot directly below title */}
                                              {PARAMETER_TOOLTIPS[item.id] && (
                                                <p className="text-[9px] text-gray-400/90 leading-tight mt-1 line-clamp-1 italic font-medium">
                                                  Guideline: {PARAMETER_TOOLTIPS[item.id]}
                                                </p>
                                              )}

                                              {/* YES & NO counts pills row */}
                                              <div className="flex items-center gap-1.5 mt-2.5">
                                                <span className="text-[8px] font-extrabold text-slate-400 uppercase">Kontribusi Sampel:</span>
                                                <span className="inline-flex items-center gap-1 text-[9px] font-bold bg-green-50 text-green-700 px-2 py-0.5 rounded border border-green-100">
                                                  YES: <span className="font-extrabold font-mono">{stats.yes}</span>
                                                </span>
                                                <span className="inline-flex items-center gap-1 text-[9px] font-bold bg-red-50 text-red-700 px-2 py-0.5 rounded border border-red-100">
                                                  NO: <span className="font-extrabold font-mono">{stats.no}</span>
                                                </span>
                                              </div>
                                            </div>

                                            {/* Column 2: Progress representation & percentage */}
                                            <div className="w-full md:w-60 flex items-center gap-4 shrink-0">
                                              
                                              {/* Progress bar container */}
                                              <div className="flex-1">
                                                <div className="flex items-center justify-between text-[9px] font-extrabold pb-1.5">
                                                  <span className="text-slate-400">Kesesuaian</span>
                                                  <span className={isHigh ? 'text-emerald-700' : isMed ? 'text-amber-700' : 'text-rose-700'}>
                                                    {stats.percent}
                                                  </span>
                                                </div>
                                                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200/40 relative">
                                                  <div 
                                                    className={`h-full rounded-full transition-all duration-500 ease-out ${progressColor}`}
                                                    style={{ width: `${stats.percentNum}%` }}
                                                  />
                                                </div>
                                              </div>

                                              {/* Compliance Status badge */}
                                              <div className="text-right shrink-0">
                                                <span className={`inline-block text-[8px] font-black uppercase px-2 py-1.5 rounded-md border tracking-widest leading-none select-none text-center min-w-18 ${levelBgColor}`}>
                                                  {statusLabel}
                                                </span>
                                              </div>

                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                            
                          ) : (
                            
                            /* Classic spreadsheet-like table representation exactly aligning with screenshot */
                            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm animate-in fade-in duration-200">
                              <div className="p-4 border-b border-gray-200 bg-gray-50/50 flex justify-between items-center sm:flex-row flex-col gap-2">
                                <div>
                                  <h4 className="text-xs font-black uppercase tracking-wider text-gray-700">Tampilan Lembar Kerja Klasik</h4>
                                  <p className="text-[10px] text-gray-400 font-semibold mt-0.5">Format aslinya sesuai berkas spreadsheet eksternal.</p>
                                </div>
                                <span className="text-[9px] bg-slate-100 text-slate-600 font-bold px-2 py-1 rounded">
                                  Tampilan Lembar Kerja
                                </span>
                              </div>

                              <div className="overflow-x-auto">
                                <table className="w-full border-collapse text-left min-w-[700px] border-b border-gray-200">
                                  <thead>
                                    <tr className="bg-slate-100 border-b border-gray-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                                      <th className="py-2.5 px-4 w-32 text-center border-r border-gray-200">Kategori</th>
                                      <th className="py-2.5 px-4 border-r border-gray-200">Parameter Penilaian</th>
                                      <th className="py-2.5 px-3 w-16 text-center border-r border-gray-200">YES</th>
                                      <th className="py-2.5 px-3 w-16 text-center border-r border-gray-200">NO</th>
                                      <th className="py-2.5 px-4 w-24 text-center bg-gray-50">%YES</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-200">
                                    {(() => {
                                      return PARAMETER_GROUPS.map((group) => {
                                        // Count items in category group
                                        const groupItems = group.items;
                                        
                                        // Filter based on search keywords
                                        const matchedItems = groupItems.filter(item => 
                                          item.label.toLowerCase().includes(analyticsSearch.toLowerCase())
                                        );

                                        if (matchedItems.length === 0) return null;

                                        return matchedItems.map((item, itemIdx) => {
                                          const stats = statsMapping.get(item.id) || { yes: 0, no: 0, percent: '0.00%', percentNum: 0 };
                                          
                                          return (
                                            <tr key={item.id} className="hover:bg-slate-50/40 transition-colors">
                                              
                                              {/* Group / Category Column with merged rowSpan precisely mimicking cell block */}
                                              {itemIdx === 0 ? (
                                                <td 
                                                  rowSpan={matchedItems.length}
                                                  className="py-4 px-3 text-center align-middle font-extrabold text-[10px] text-white uppercase tracking-widest border-r border-slate-200 select-none w-32"
                                                  style={{ backgroundColor: group.colorHex }}
                                                >
                                                  <div className="leading-tight px-1 font-sans">
                                                    {group.category}
                                                  </div>
                                                </td>
                                              ) : null}

                                              {/* Parameter info cell */}
                                              <td className="py-2.5 px-4 font-bold text-gray-750 text-[11px] border-r border-gray-200 leading-normal">
                                                {item.label}
                                              </td>

                                              {/* YES cell */}
                                              <td className="py-2.5 px-3 text-center text-xs font-mono font-bold text-gray-700 border-r border-gray-200 bg-green-50/5">
                                                {stats.yes}
                                              </td>

                                              {/* NO cell */}
                                              <td className="py-2.5 px-3 text-center text-xs font-mono font-bold text-gray-700 border-r border-gray-200 bg-rose-50/5">
                                                {stats.no}
                                              </td>

                                              {/* % YES cell */}
                                              <td className={`py-2.5 px-4 text-center font-mono font-extrabold text-xs select-none bg-slate-50/30 ${
                                                stats.percentNum >= 95 ? 'text-green-700 bg-emerald-50/30' :
                                                stats.percentNum >= 80 ? 'text-amber-700 bg-amber-50/20' :
                                                'text-red-700 bg-rose-50/20'
                                              }`}>
                                                {stats.percent}
                                              </td>

                                            </tr>
                                          );
                                        });
                                      });
                                    })()}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}

                        </div>
                      );
                    })()}
                    {/* 3-Column Bento visual charts grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in duration-200">
                      
                      {/* Column 1: Top 5 Kinerja & Kinerja Penilai */}
                      <div className="flex flex-col space-y-6">

                        {/* Leaderboard Top 5 Agents (Kinerja Tertinggi) */}
                        <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                          <div className="flex items-center gap-2 mb-1 pr-1">
                            <Trophy className="h-4 w-4.5 text-amber-500" />
                            <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-500">Top 5 Kinerja Agen</h3>
                          </div>
                          <p className="text-[10px] text-gray-400 leading-normal mb-4 font-semibold">Daftar agen dengan rata-rata nilai penilaian tertinggi</p>
                          
                          {sortedAgents.length === 0 ? (
                            <p className="text-xs text-gray-400">Belum ada peringkat agen.</p>
                          ) : (
                            <div className="space-y-3.5">
                              {sortedAgents.map((agent, idx) => (
                                <div key={agent.name} className="flex items-center gap-3">
                                  <span className={`h-6 w-6 rounded-md shrink-0 flex items-center justify-center text-xs font-bold ${
                                    idx === 0 ? 'bg-amber-100 text-amber-850' :
                                    idx === 1 ? 'bg-slate-100 text-slate-800' :
                                    idx === 2 ? 'bg-orange-100 text-orange-850' :
                                    'bg-gray-100 text-gray-500 border border-gray-100'
                                  }`}>
                                    {idx + 1}
                                  </span>
                                  
                                  <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-baseline mb-1">
                                      <span className="text-xs font-bold text-gray-800 truncate pr-2">{agent.name}</span>
                                      <span className="text-xs font-extrabold text-emerald-600 shrink-0">{agent.avg}%</span>
                                    </div>
                                    <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                                      <div 
                                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-green-500"
                                        style={{ width: `${agent.avg}%` }}
                                      ></div>
                                    </div>
                                    <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider block mt-1">{agent.count} Penilaian</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Penilai performance and scoring metrics */}
                        <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                          <div className="flex items-center gap-1.5 mb-1 pr-1">
                            <UserCheck className="h-4 w-4.5 text-indigo-500 shrink-0" />
                            <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-500">Kinerja & Kontribusi Penilai</h3>
                          </div>
                          <p className="text-[10px] text-gray-400 leading-normal mb-4 font-semibold">Persentase jumlah kontribusi penilai dan rata-rata skor QA</p>
                          
                          {penilaiStats.length === 0 ? (
                            <p className="text-xs text-gray-450 font-medium">Belum ada data penilai.</p>
                          ) : (
                            <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1.5 scrollbar-thin">
                              {penilaiStats.map((p) => (
                                <div key={p.name} className="space-y-1 bg-slate-50/40 p-2.5 border border-slate-100/80 rounded-md">
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs font-bold text-gray-800 truncate pr-2" title={p.name}>
                                      {p.name}
                                    </span>
                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                      p.avgScore >= 85 ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                                      p.avgScore >= 70 ? 'bg-amber-50 text-amber-750 border-amber-150' :
                                      'bg-rose-50 text-rose-700 border-rose-150'
                                    }`}>
                                      Rata-Rata QA: {p.avgScore}%
                                    </span>
                                  </div>
                                  
                                  <div className="flex items-center justify-between text-[9px] font-bold text-gray-400 leading-none">
                                    <span>Kontribusi: {p.count} Penilaian ({p.percentOfTotal}%)</span>
                                  </div>
                                  
                                  <div className="w-full bg-gray-150 h-1.5 rounded-full overflow-hidden mt-1">
                                    <div 
                                      className="h-full rounded-full bg-indigo-500" 
                                      style={{ width: `${p.percentOfTotal}%` }}
                                    ></div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                      </div> {/* Close Column 1 */}

                      {/* Column 2: 10 Kinerja Agen Terendah & Channel Samples */}
                      <div className="flex flex-col space-y-6">

                        {/* Leaderboard Lowest 10 Agents Performance (Bottom 10 Kinerja Terendah) */}
                        <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm border-l-4 border-l-rose-500">
                          <div className="flex items-center gap-2 mb-1 pr-1">
                            <Trophy className="h-4 w-4.5 text-rose-500" />
                            <h3 className="text-[10px] font-black uppercase tracking-wider text-rose-700">10 Kinerja Agen Terendah</h3>
                          </div>
                          <p className="text-[10px] text-gray-400 leading-normal mb-4 font-semibold">Memerlukan bimbingan atau coaching intensif segera</p>
                          
                          {lowestAgents.length === 0 ? (
                            <p className="text-xs text-gray-400">Belum ada peringkat agen.</p>
                          ) : (
                            <div className="space-y-3.5">
                              {lowestAgents.map((agent, idx) => (
                                <div key={agent.name} className="flex items-center gap-3">
                                  <span className="h-6 w-6 rounded-md shrink-0 flex items-center justify-center text-xs font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                    {idx + 1}
                                  </span>
                                  
                                  <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-baseline mb-1">
                                      <span className="text-xs font-bold text-gray-800 truncate pr-2">{agent.name}</span>
                                      <span className="text-xs font-extrabold text-rose-600 shrink-0">{agent.avg}%</span>
                                    </div>
                                    <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                                      <div 
                                        className="h-full rounded-full bg-gradient-to-r from-rose-500 to-red-650"
                                        style={{ width: `${agent.avg}%` }}
                                      ></div>
                                    </div>
                                    <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider block mt-1">{agent.count} Penilaian</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Channel Samples Chart */}
                        <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm">
                          <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-500 mb-4">Metode Sampel (Channel)</h3>
                          <div className="flex gap-4 items-center">
                            <div className="flex flex-col gap-2.5 flex-1 max-h-[140px] overflow-y-auto pr-1.5 scrollbar-thin">
                              {displayChannels.length > 0 ? (
                                displayChannels.map((chan, index) => (
                                  <div key={index} className="flex items-center justify-between text-xs font-semibold">
                                    <span className={`${chan.colorClass} font-bold`}>{chan.name}</span>
                                    <span className="text-gray-800 font-bold">{chan.count} ({chan.percent}%)</span>
                                  </div>
                                ))
                              ) : (
                                <div className="text-xs text-gray-400 font-medium py-4">Belum ada data channel</div>
                              )}
                            </div>

                            {/* Cumulative Bar Segment */}
                            <div className="w-12 h-28 bg-gray-50 rounded-lg overflow-hidden flex flex-col-reverse relative justify-stretch shrink-0 border border-gray-150 p-1 gap-1">
                              {displayChannels.length > 0 ? (
                                displayChannels.map((chan, index) => (
                                  chan.count > 0 && (
                                    <div 
                                      key={index} 
                                      className={`${chan.barColor} rounded-sm`} 
                                      style={{ flexGrow: chan.count }}
                                      title={`${chan.name}: ${chan.count}`}
                                    ></div>
                                  )
                                ))
                              ) : (
                                <div className="bg-gray-200 h-full w-full rounded-sm"></div>
                              )}
                            </div>
                          </div>
                        </div>

                      </div> {/* Close Column 2 */}

                      {/* Column 3: Team Leader Stats */}
                      <div className="flex flex-col space-y-6">

                        {/* Team Leader performance and scoring metrics */}
                        <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm space-y-3">
                          <div className="flex items-center gap-1.5 mb-1 pr-1">
                            <Users className="h-4 w-4.5 text-teal-600 shrink-0" />
                            <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-500">Kinerja & Kontribusi Team Leader</h3>
                          </div>
                          <p className="text-[10px] text-gray-400 leading-normal mb-1 sm:mb-2 font-semibold">Persentase jumlah kontribusi berdasarkan Team Leader (kolom AR) dan rata-rata skor QA</p>
                          
                          {teamLeaderStats.length === 0 ? (
                            <p className="text-xs text-gray-450 font-medium">Belum ada data Team Leader.</p>
                          ) : (
                            <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1.5 scrollbar-thin">
                              {teamLeaderStats.map((tl) => (
                                <div key={tl.name} className="space-y-1 bg-slate-50/40 p-2.5 border border-slate-100/80 rounded-md">
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs font-bold text-gray-800 truncate pr-2" title={tl.name}>
                                      {tl.name}
                                    </span>
                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                      tl.avgScore >= 85 ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                                      tl.avgScore >= 70 ? 'bg-amber-50 text-amber-750 border-amber-150' :
                                      'bg-rose-50 text-rose-700 border-rose-150'
                                    }`}>
                                      Rata-Rata QA: {tl.avgScore}%
                                    </span>
                                  </div>
                                  
                                  <div className="flex items-center justify-between text-[9px] font-bold text-gray-400 leading-none">
                                    <span>Kontribusi: {tl.count} Penilaian ({tl.percentOfTotal}%)</span>
                                  </div>
                                  
                                  <div className="w-full bg-gray-150 h-1.5 rounded-full overflow-hidden mt-1">
                                    <div 
                                      className="h-full rounded-full bg-teal-500" 
                                      style={{ width: `${tl.percentOfTotal}%` }}
                                    ></div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* SPV Performance & Contribution metrics */}
                        <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm space-y-3">
                          <div className="flex items-center gap-1.5 mb-1 pr-1">
                            <ShieldCheck className="h-4 w-4.5 text-indigo-600 shrink-0" />
                            <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-500">Kinerja & Kontribusi SPV</h3>
                          </div>
                          <p className="text-[10px] text-gray-400 leading-normal mb-1 sm:mb-2 font-semibold">Persentase jumlah kontribusi berdasarkan Supervisor (kolom AS) dan rata-rata skor QA</p>
                          
                          {spvStats.length === 0 ? (
                            <p className="text-xs text-gray-450 font-medium">Belum ada data Supervisor (SPV).</p>
                          ) : (
                            <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1.5 scrollbar-thin">
                              {spvStats.map((spv) => (
                                <div key={spv.name} className="space-y-1 bg-slate-50/40 p-2.5 border border-slate-100/80 rounded-md">
                                  <div className="flex justify-between items-center">
                                    <span className="text-xs font-bold text-gray-800 truncate pr-2" title={spv.name}>
                                      {spv.name}
                                    </span>
                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                      spv.avgScore >= 85 ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                                      spv.avgScore >= 70 ? 'bg-amber-50 text-amber-750 border-amber-150' :
                                      'bg-rose-50 text-rose-700 border-rose-150'
                                    }`}>
                                      Rata-Rata QA: {spv.avgScore}%
                                    </span>
                                  </div>
                                  
                                  <div className="flex items-center justify-between text-[9px] font-bold text-gray-400 leading-none">
                                    <span>Kontribusi: {spv.count} Penilaian ({spv.percentOfTotal}%)</span>
                                  </div>
                                  
                                  <div className="w-full bg-gray-150 h-1.5 rounded-full overflow-hidden mt-1">
                                    <div 
                                      className="h-full rounded-full bg-indigo-500" 
                                      style={{ width: `${spv.percentOfTotal}%` }}
                                    ></div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                      </div> {/* Close Column 3 */}

                    </div> {/* Close 3-Column Bento visual charts grid */}

              </>
            )}

            {/* Main Table View */}
            <div className={`flex flex-col space-y-4 ${activeTab === 'evaluations' ? 'w-full animate-in duration-200' : 'hidden'}`}>
                  <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden flex-1 flex flex-col">
                    
                    {/* Filter & Search Bar */}
                    <div className="p-4 border-b border-gray-200 bg-gray-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                      
                      {/* Search box */}
                      <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="text"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder="Cari Agen, Evaluator, atau NIK..."
                          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md bg-white text-xs text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 font-semibold"
                        />
                      </div>

                      {/* Dropdown filters */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Channel Filter */}
                        <div className="relative">
                          <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                          <select
                            value={selectedChannel}
                            onChange={(e) => setSelectedChannel(e.target.value)}
                            className="bg-white border border-gray-300 rounded-md pl-7.5 pr-6 py-1.5 text-[11px] font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 appearance-none inline-block w-32 bg-[right_10px_center]"
                            style={{ backgroundImage: `url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2055/svg' viewBox='0 0 20 20' fill='none'%3E%3Cpath d='M7 9l3 3 3-3' stroke='%236B7280' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`, backgroundSize: '16px', backgroundRepeat: 'no-repeat' }}
                          >
                            <option value="">Semua Channel</option>
                            {channelOptions.map(ch => (
                              <option key={ch} value={ch}>{ch}</option>
                            ))}
                          </select>
                        </div>

                        {/* SITE Filter */}
                        <div className="relative">
                          <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-400" />
                          <select
                            value={selectedSite}
                            onChange={(e) => setSelectedSite(e.target.value)}
                            className="bg-white border border-gray-300 rounded-md pl-7.5 pr-6 py-1.5 text-[11px] font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 appearance-none inline-block w-32 bg-[right_10px_center]"
                            style={{ backgroundImage: `url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2055/svg' viewBox='0 0 20 20' fill='none'%3E%3Cpath d='M7 9l3 3 3-3' stroke='%236B7280' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`, backgroundSize: '16px', backgroundRepeat: 'no-repeat' }}
                          >
                            <option value="">Semua Site</option>
                            {siteOptions.map(st => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setShowTappingDropdown(!showTappingDropdown)}
                            className="bg-white border border-gray-300 rounded-md pl-3 pr-8 py-1.5 text-[11px] font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 flex items-center justify-between w-32 cursor-pointer text-left h-[30px]"
                          >
                            <span className="truncate">
                              {selectedJenisTapping.length === 0 
                                ? "Semua Tapping" 
                                : `${selectedJenisTapping.length} Tapping`}
                            </span>
                            <ChevronDown className="h-3.5 w-3.5 text-gray-450 shrink-0" />
                          </button>
                          
                          {showTappingDropdown && (
                            <>
                              {/* Overlay for closing */}
                              <div 
                                className="fixed inset-0 z-20" 
                                onClick={() => setShowTappingDropdown(false)} 
                              />
                              
                              <div className="absolute left-0 mt-1 w-44 bg-white border border-gray-200 rounded-md shadow-lg z-30 py-1.5 text-xs animate-in fade-in slide-in-from-top-1 duration-100">
                                <div className="px-3 py-1 border-b border-gray-100 flex items-center justify-between">
                                  <span className="font-extrabold text-[10px] text-gray-400 uppercase tracking-wider">Pilih Tapping</span>
                                  {selectedJenisTapping.length > 0 && (
                                    <button 
                                      type="button"
                                      onClick={() => setSelectedJenisTapping([])}
                                      className="text-[9px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                                    >
                                      Reset
                                    </button>
                                  )}
                                </div>
                                <div className="p-1 space-y-0.5">
                                  {["Daily Tapping", "RolePlay", "MCI"].map((type) => {
                                    const isChecked = selectedJenisTapping.some(x => x.toLowerCase() === type.toLowerCase());
                                    return (
                                      <label 
                                        key={type} 
                                        className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer select-none text-[11px] font-semibold text-gray-700"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() => handleToggleJenisTapping(type)}
                                          className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                        />
                                        <span>{type}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            </>
                          )}
                        </div>

                        <div className="relative">
                          <select
                            value={selectedLeveling}
                            onChange={(e) => setSelectedLeveling(e.target.value)}
                            className="bg-white border border-gray-300 rounded-md pl-3.5 pr-6 py-1.5 text-[11px] font-bold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-100 appearance-none inline-block w-28 bg-[right_10px_center]"
                            style={{ backgroundImage: `url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2020/svg' viewBox='0 0 20 20' fill='none'%3E%3Cpath d='M7 9l3 3 3-3' stroke='%236B7280' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`, backgroundSize: '16px', backgroundRepeat: 'no-repeat' }}
                          >
                            <option value="">Semua Grade</option>
                            <option value="GOOD">GOOD</option>
                            <option value="MEDIUM">MEDIUM</option>
                            <option value="LOW">LOW</option>
                          </select>
                        </div>
                      </div>

                    </div>

                    {/* Table listing */}
                    <div className="overflow-x-auto overflow-y-auto flex-1 max-h-[840px] scrollbar-thin relative">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-white z-10 shadow-[0_1px_0_0_rgba(229,231,235,1)]">
                          <tr className="border-b border-gray-200 bg-slate-50">
                            <th className="py-2.5 px-2.5 text-[9px] font-black uppercase tracking-wider text-slate-450 w-8">ID</th>
                            <th className="py-2.5 px-2 text-[9px] font-black uppercase tracking-wider text-slate-450 w-22">Tgl Interaksi</th>
                            <th className="py-2.5 px-2.5 text-[9px] font-black uppercase tracking-wider text-slate-450">Nama Agent</th>
                            <th className="py-2.5 px-2 text-[9px] font-black uppercase tracking-wider text-slate-450 text-center w-14">Channel</th>
                            <th className="py-2.5 px-2.5 text-[9px] font-black uppercase tracking-wider text-slate-450 text-center w-24">Jenis Tapping</th>
                            <th className="py-2.5 px-2 text-[9px] font-black uppercase tracking-wider text-slate-450 text-center w-14">Score</th>
                            <th className="py-2.5 px-2 text-[9px] font-black uppercase tracking-wider text-slate-450 w-24">Status Grade</th>
                            <th className="py-2.5 pr-3.5 pl-2 text-[9px] font-black uppercase tracking-wider text-slate-450 text-right w-52">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {filteredEvaluations.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="py-12 text-center text-xs text-gray-400 font-semibold">
                                Tidak ada hasil penilaian yang cocok dengan filter pencarian.
                              </td>
                            </tr>
                          ) : (
                            [...filteredEvaluations]
                              .sort((a, b) => (b.no || 0) - (a.no || 0))
                              .map((item, idx) => (
                                <tr 
                                  key={idx} 
                                  className="hover:bg-blue-50/30 group transition-all"
                                >
                                  <td className="py-2.5 px-2.5 text-xs font-bold text-slate-400">
                                    {item.no || idx + 1}
                                </td>
                                <td className="py-2.5 px-2 text-xs font-semibold text-gray-650">
                                  {item.tglInteraksi || '-'}
                                </td>
                                <td className="py-2.5 px-2.5">
                                  <div className="text-xs font-bold text-gray-800 leading-tight">{item.namaAgent}</div>
                                  <div className="text-[9px] text-gray-400 font-bold mt-0.5 uppercase tracking-wider leading-none">NIK: {item.nik || '-'} | SITE: {item.site || '-'}</div>
                                </td>
                                <td className="py-2.5 px-2 text-center">
                                  <span className={`inline-block text-[9px] font-black uppercase rounded-sm px-1.5 py-0.5 leading-none ${
                                    item.chanelSample?.toLowerCase()?.includes('wa') || item.chanelSample?.toLowerCase() === 'whatsapp' ? 'bg-green-100 text-green-700' :
                                    item.chanelSample?.toLowerCase()?.includes('chat') ? 'bg-blue-100 text-blue-700' :
                                    item.chanelSample?.toLowerCase()?.includes('call') ? 'bg-orange-100 text-orange-750' :
                                    'bg-gray-100 text-gray-600'
                                  }`}>
                                    {item.chanelSample || '-'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2.5 text-center">
                                  <span className={`inline-block text-[9px] font-black text-center rounded px-1.5 py-0.5 border leading-none ${
                                    item.jenisTapping?.toLowerCase() === 'daily tapping' ? 'bg-indigo-50 border-indigo-200 text-indigo-700' :
                                    item.jenisTapping?.toLowerCase() === 'roleplay' ? 'bg-amber-50 border-amber-200 text-amber-700' :
                                    item.jenisTapping?.toLowerCase() === 'mci' ? 'bg-teal-50 border-teal-200 text-teal-700' :
                                    'bg-slate-50 border-slate-200 text-slate-700'
                                  }`}>
                                    {item.jenisTapping || '-'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 text-center">
                                  <span className={`text-[11px] font-extrabold inline-block px-1.5 py-0.5 rounded leading-none ${
                                    item.score >= 95 ? 'text-green-700 bg-green-100' :
                                    item.score >= 80 ? 'text-amber-700 bg-amber-100' :
                                    'text-red-750 bg-red-100'
                                  }`}>
                                    {item.score}%
                                  </span>
                                </td>
                                <td className="py-2.5 px-2">
                                  {(() => {
                                    const s = Number(item.score);
                                    const computedLevel = !isNaN(s) 
                                      ? (s < 80 ? 'LOW' : s < 95 ? 'MEDIUM' : 'GOOD') 
                                      : (item.levelingAgent || 'LOW').toUpperCase();
                                    return (
                                      <span className={`flex items-center gap-1 text-[9px] font-extrabold tracking-wider uppercase leading-none ${
                                        computedLevel === 'GOOD' ? 'text-green-700' :
                                        computedLevel === 'MEDIUM' ? 'text-amber-700' :
                                        'text-red-700'
                                      }`}>
                                        {computedLevel === 'GOOD' && <CheckCircle className="h-3 w-3 shrink-0" />}
                                        {computedLevel === 'MEDIUM' && <AlertTriangle className="h-3 w-3 shrink-0" />}
                                        {computedLevel === 'LOW' && <XCircle className="h-3 w-3 shrink-0" />}
                                        <span>{computedLevel}</span>
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="py-2 px-1.5 pr-3 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {(!isNaN(Number(item.score)) ? Number(item.score) < 95 : item.levelingAgent?.toUpperCase() !== 'GOOD') && item.jenisTapping?.toLowerCase() !== 'roleplay' && (
                                      (() => {
                                        const isRolePlayDone = evaluations.some(ev =>
                                          ev.jenisTapping?.toLowerCase() === 'roleplay' &&
                                          ev.namaAgent?.trim() === item.namaAgent?.trim() &&
                                          ev.nik?.trim() === item.nik?.trim() &&
                                          ev.tglInteraksi?.trim() === item.tglInteraksi?.trim() &&
                                          ev.custId?.trim() === item.custId?.trim()
                                        );

                                        if (isRolePlayDone) {
                                          return (
                                            <button
                                              disabled
                                              className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-400 bg-gray-100 border border-gray-200 px-2 py-1 rounded-md shadow-none cursor-not-allowed leading-tight shrink-0"
                                              title="RolePlay untuk sesi ini sudah selesai diinput"
                                            >
                                              <UserCheck className="h-3 w-3 shrink-0 text-gray-400" />
                                              <span>RolePlay</span>
                                            </button>
                                          );
                                        }

                                        return (
                                          <button
                                            onClick={() => onStartRolePlay?.(item, sheetName)}
                                            className="inline-flex items-center gap-1 text-[10px] font-bold text-white hover:bg-amber-700 bg-amber-600 px-2 py-1 rounded-md shadow-xs hover:shadow-sm transition-all cursor-pointer leading-tight shrink-0"
                                          >
                                            <UserCheck className="h-3 w-3 shrink-0" />
                                            <span>RolePlay</span>
                                          </button>
                                        );
                                      })()
                                    )}

                                    <button
                                      onClick={() => setSelectedEval(item)}
                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-white hover:bg-blue-700 bg-blue-600 px-2 py-1 rounded-md shadow-xs hover:shadow-sm transition-all cursor-pointer leading-tight shrink-0"
                                    >
                                      <span>Detail</span>
                                      <ChevronRight className="h-3  w-3 shrink-0" />
                                    </button>

                                    {(() => {
                                      const itemKey = `${item.tglPenilaian}-${item.namaAgent}-${item.nik}-${item.tglInteraksi}`;
                                      const isConfirming = deleteConfirmNo === itemKey;
                                      const isCurrentlyDeleting = deletingId === itemKey;

                                      if (isCurrentlyDeleting) {
                                        return (
                                          <div className="flex items-center gap-1 text-[9px] text-gray-500 font-semibold px-1.5 py-1 bg-gray-50 rounded border border-gray-100 shrink-0">
                                            <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                                            <span>Hapus...</span>
                                          </div>
                                        );
                                      }

                                      if (isConfirming) {
                                        return (
                                          <div className="flex items-center gap-1 bg-red-50 border border-red-205 p-0.5 rounded animate-in fade-in zoom-in-95 duration-150 shrink-0">
                                            <button
                                              onClick={() => handleDelete(item)}
                                              className="text-[9px] font-extrabold text-white bg-red-650 hover:bg-red-750 px-1 py-0.5 rounded cursor-pointer leading-none"
                                            >
                                              Ya
                                            </button>
                                            <button
                                              onClick={() => setDeleteConfirmNo(null)}
                                              className="text-[9px] font-extrabold text-gray-700 bg-gray-100 hover:bg-gray-200 px-1 py-0.5 rounded cursor-pointer leading-none"
                                            >
                                              Batal
                                            </button>
                                          </div>
                                        );
                                      }

                                      return (
                                        <button
                                          onClick={() => setDeleteConfirmNo(itemKey)}
                                          className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 hover:text-white bg-red-50 hover:bg-red-650 border border-red-100 hover:border-red-600 px-2 py-1 rounded-md shadow-xs hover:shadow-sm transition-all cursor-pointer shrink-0"
                                          title="Hapus evaluasi ini"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      );
                                    })()}
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

              </div>
            )}
          </>
        )}
      </div>

      {/* Modal drill-down: Detailed evaluation assessment summary */}
      {selectedEval && (
        <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            {/* Background backdrop */}
            <div 
              onClick={() => setSelectedEval(null)}
              className="fixed inset-0 bg-slate-900/40 transition-opacity backdrop-blur-xs pointer-events-auto cursor-pointer" 
              aria-hidden="true"
            ></div>

            {/* Trick code to center modal */}
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>

            <div className="relative z-10 inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-4xl sm:w-full border border-gray-200">
              {/* Header */}
              <div className="bg-[#1E293B] text-white p-6 relative">
                <div className="flex justify-between items-start gap-4">
                  <div>
                    <span className="text-[10px] font-bold tracking-wider text-slate-300 block uppercase">Detail Hasil Penilaian QA</span>
                    <h3 className="text-xl font-bold mt-1 tracking-tight text-white">{selectedEval.namaAgent}</h3>
                    <p className="text-xs text-slate-300 mt-1">NIK: {selectedEval.nik} | SITE: {selectedEval.site || '-'} | Channel: {selectedEval.chanelSample}</p>
                  </div>
                  
                  <div className="text-right">
                    <span className={`inline-block text-2xl font-black px-4.5 py-2 rounded-md ${
                      selectedEval.score >= 90 ? 'bg-green-500/20 text-green-400' :
                      selectedEval.score >= 75 ? 'bg-amber-500/20 text-amber-400' :
                      'bg-rose-500/20 text-rose-400'
                    }`}>
                      {selectedEval.score}%
                    </span>
                    <span className="block text-[10px] text-slate-300 font-extrabold tracking-wider mt-1.5 uppercase">{selectedEval.levelingAgent}</span>
                  </div>
                </div>
              </div>

              {/* Body */}
              <div className="p-6 max-h-[60vh] overflow-y-auto space-y-6">
                
                {/* Information / ID grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 block uppercase">Tgl Penilaian</span>
                    <span className="text-xs font-semibold text-gray-705 leading-normal mt-0.5 block">{selectedEval.tglPenilaian}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 block uppercase">Tgl Interaksi</span>
                    <span className="text-xs font-semibold text-gray-750 leading-normal mt-0.5 block">{selectedEval.tglInteraksi}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 block uppercase">Evaluator</span>
                    <span className="text-xs font-semibold text-gray-750 leading-normal mt-0.5 block">{selectedEval.namaPenilai} ({selectedEval.posisiPenilai || 'QA'})</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-gray-400 block uppercase">Pelanggan</span>
                    <span className="text-xs font-semibold text-gray-755 leading-normal mt-0.5 block truncate" title={`${selectedEval.namaPelangan} (ID: ${selectedEval.custId})`}>
                      {selectedEval.namaPelangan || '-'} ({selectedEval.custId || '-'})
                    </span>
                  </div>
                </div>

                {/* Topic and transcript notes */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider border-l-2 border-blue-600 pl-2">Informasi & Ringkasan Percakapan</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-3">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">KATEGORI PRODUK</span>
                        <p className="text-xs text-slate-700 leading-snug mt-1 font-semibold">{selectedEval.kategoriProduk || '-'}</p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">JENIS & TAHAPAN INTERAKSI</span>
                        <p className="text-xs text-slate-700 leading-snug mt-1 font-semibold">{selectedEval.jenisInteraksi || '-'} ({selectedEval.tahapanInteraksi || '-'})</p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 block uppercase">MATERI TAPPING</span>
                        <p className="text-xs text-blue-600 leading-snug mt-1 font-bold break-all">{selectedEval.materiTapping || '-'}</p>
                      </div>
                    </div>

                    <div className="space-y-3 bg-blue-50/20 border border-blue-100 p-4 rounded-lg">
                      <div>
                        <span className="text-[10px] font-bold text-blue-900 block uppercase">Pertanyaan Pelanggan</span>
                        <p className="text-xs text-gray-750 italic leading-relaxed mt-1">"{selectedEval.pertanyaan || '-'}"</p>
                      </div>
                      <div className="border-t border-blue-100 pt-2">
                        <span className="text-[10px] font-bold text-blue-900 block uppercase">Jawaban Agent</span>
                        <p className="text-xs text-gray-755 italic leading-relaxed mt-1">"{selectedEval.jawaban || '-'}"</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Scored parameter breakdown */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider border-l-2 border-blue-600 pl-2">Daftar Kesesuaian Parameter Kualitas (QA Parameter Checklist)</h4>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3.5">
                    {EVALUATION_PARAMETERS.map(param => {
                      const value = (selectedEval as any)[param.id] as 'Yes' | 'No' | 'N/A';
                      return (
                        <div key={param.id} className="flex items-center justify-between py-2 border-b border-gray-150 gap-4">
                          <div className="min-w-0 flex-1">
                            <span className="text-xs text-gray-750 font-semibold leading-snug block">{param.label}</span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[9px] text-gray-400 font-bold tracking-wider uppercase">{param.category} | Weight: {param.weight} pts</span>
                              {PARAMETER_TOOLTIPS[param.id] && (
                                <div className="relative group inline-block leading-none">
                                  <span className="inline-flex items-center justify-center p-0.5 rounded-full hover:bg-slate-100 text-blue-500 cursor-help transition-all duration-200">
                                    <Info className="h-3 w-3 shrink-0" />
                                  </span>
                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 bg-slate-950 text-white text-[10px] p-2.5 rounded-lg shadow-xl hidden group-hover:block z-50 text-center leading-normal font-medium pointer-events-none transition-all duration-200 whitespace-pre-line">
                                    {PARAMETER_TOOLTIPS[param.id]}
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-950"></div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          <span className={`text-[10px] font-bold tracking-wider uppercase py-1 px-2.5 rounded shrink-0 ${
                            value === 'Yes' ? 'bg-green-150 text-green-700' :
                            value === 'No' ? 'bg-red-150 text-red-750' :
                            'bg-gray-100 text-gray-500'
                          }`}>
                            {value}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recommendations */}
                <div className="bg-gray-50 border border-gray-200 p-4.5 rounded-lg space-y-2">
                  <span className="text-[10px] font-extrabold text-gray-400 block uppercase">REKOMENDASI DAN NOTES PEMBINAAN</span>
                  <p className="text-xs text-gray-750 leading-relaxed font-semibold whitespace-pre-wrap">
                    {selectedEval.rekomendasi || 'Tidak ada rekomendasi tercatat.'}
                  </p>
                </div>

              </div>

              {/* Footer */}
              <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setSelectedEval(null)}
                  className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 font-bold py-2 px-4 rounded-md text-xs transition-all pointer-events-auto cursor-pointer"
                >
                  Tutup Rincian
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Spreadsheet Initialization Confirmation Modal */}
      {showInitConfirm && (
        <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white rounded-lg shadow-2xl max-w-md w-full border border-gray-200 overflow-hidden animate-in fade-in duration-200 text-left">
            <div className="bg-amber-50 border-b border-amber-100 px-5 py-4 flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              <h3 className="text-sm font-bold text-gray-905">Format Lembar Google Sheets?</h3>
            </div>
            
            <div className="p-5 space-y-3">
              <p className="text-xs text-gray-600 leading-relaxed">
                Spreadsheet <b className="text-gray-905">"{sheetName}"</b> belum terformat atau kosong.
              </p>
              <p className="text-xs text-gray-600 leading-relaxed">
                Tindakan ini akan menambahkan baris header kolom evaluasi kualitas pelayanan (DANANTARA ECARE) agar sesuai dengan struktur form pengisian.
              </p>
            </div>
            
            <div className="bg-gray-50 px-5 py-3.5 flex items-center justify-end gap-2.5 border-t border-gray-200">
              <button
                type="button"
                onClick={() => setShowInitConfirm(false)}
                className="px-3.5 py-2 text-xs font-semibold text-gray-600 hover:text-gray-800 bg-white hover:bg-gray-50 border border-gray-300 rounded transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeInitHeaders}
                disabled={initLoading}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-sm transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {initLoading ? (
                  <>
                    <Plus className="h-4 w-4 animate-spin" />
                    <span>Sedang Menyinkronkan...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4" />
                    <span>Ya, Format Sekarang</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
