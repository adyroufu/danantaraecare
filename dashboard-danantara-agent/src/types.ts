export interface UserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export type ScoreValue = 'Yes' | 'No' | 'N/A';

export interface ScoreItem {
  id: string;
  label: string;
  weight: number;
  category: string;
}

export interface EvaluationData {
  // Section A: DATA
  no: number;
  tglPenilaian: string;
  tglInteraksi: string;
  namaPenilai: string;
  posisiPenilai: string;
  namaAgent: string;
  nik: string;
  site: string;
  chanelSample: string;
  namaPelangan: string;
  custId: string;
  msisdn: string;
  jenisTapping?: string;

  // Section B: INTERACTION TOPICS
  kategoriProduk: string;
  pertanyaan: string;
  jawaban: string;
  materiTapping: string;
  jenisInteraksi: string;
  tahapanInteraksi: string;

  // Section C: SCORE PARAMETERS (Stored as ScoreValue, can be evaluated to numeric subscore)
  statusSystemReady: ScoreValue; // Waiting time

  // Greeting
  firstRespon: ScoreValue;
  responSesuaiKeluhan: ScoreValue;
  greetingAwalTemplate: ScoreValue;
  closingAwalTemplate: ScoreValue;

  // Interaction
  responTidakTemplate: ScoreValue;
  identifikasiSesuaiPermasalahan: ScoreValue;
  tunjukkanEmpati: ScoreValue;
  solusiTepatJelas: ScoreValue;
  konfirmasiPemahaman: ScoreValue;
  tidakTypo: ScoreValue;

  // Complaint Handling
  humanisRespon: ScoreValue;
  transparansiSla: ScoreValue;
  updateStatusJikaDiperlukan: ScoreValue;
  menyebutkanNoTiket: ScoreValue;
  edukasiPengecekanTiket: ScoreValue;

  // Process Efficiency
  tidakMengulangiPertanyaan: ScoreValue;
  responMenungguTidakPerlu: ScoreValue; // 10 pts
  responTimeKurang5Menit: ScoreValue;

  // Additional columns
  los?: string; // Column AQ
  parameterTL?: ScoreValue; // Column AR
  leader?: string; // Derived/Enriched Team Leader name
  spv?: string; // Column AS

  // Computed / Outcome Summary
  score: number;
  rekomendasi: string; // "+: ... -: ..." or similar
  levelingAgent: string; // GOOD, MEDIUM, LOW
  captureDokumentasi?: string;
}

// Map each code field to the exact column name in the spreadsheet image
export interface SpreadsheetColumnMapping {
  codeKey: keyof EvaluationData;
  sheetHeader: string;
  category: 'DATA' | 'TOPIC' | 'SCORE_PARAM' | 'SUMMARY';
}

export const EVALUATION_PARAMETERS: ScoreItem[] = [
  // Waiting Time
  { id: 'statusSystemReady', label: 'Status system ready (tidak lemot / down)', weight: 5, category: 'Waiting time' },
  
  // Greeting
  { id: 'firstRespon', label: 'First respon (respon time < 2 menit)', weight: 5, category: 'Greeting' },
  { id: 'responSesuaiKeluhan', label: 'Respon sesuai dengan keluhan', weight: 5, category: 'Greeting' },
  { id: 'greetingAwalTemplate', label: 'Greeting awal sesuai template', weight: 5, category: 'Greeting' },
  { id: 'closingAwalTemplate', label: 'Closing awal sesuai template', weight: 5, category: 'Greeting' },

  // Interaction
  { id: 'responTidakTemplate', label: 'Respon tidak template (first person view)', weight: 5, category: 'Interaction' },
  { id: 'identifikasiSesuaiPermasalahan', label: 'Identifikasi sesuai permasalahan', weight: 5, category: 'Interaction' },
  { id: 'tunjukkanEmpati', label: 'Tunjukkan empati', weight: 5, category: 'Interaction' },
  { id: 'solusiTepatJelas', label: 'Solusi Tepat dan Jelas', weight: 5, category: 'Interaction' },
  { id: 'konfirmasiPemahaman', label: 'Konfirmasi pemahaman', weight: 5, category: 'Interaction' },
  { id: 'tidakTypo', label: 'Tidak Typo', weight: 5, category: 'Interaction' },

  // Complaint Handling
  { id: 'humanisRespon', label: 'Humanis respon (tidak template/kaku)', weight: 5, category: 'Complaint Handling' },
  { id: 'transparansiSla', label: 'Transparansi SLA', weight: 5, category: 'Complaint Handling' },
  { id: 'updateStatusJikaDiperlukan', label: 'Update status jika diperlukan', weight: 5, category: 'Complaint Handling' },
  { id: 'menyebutkanNoTiket', label: 'Menyebutkan No Tiket Pelaporan', weight: 5, category: 'Complaint Handling' },
  { id: 'edukasiPengecekanTiket', label: 'Edukasi pengecekan tiket via Aplikasi', weight: 5, category: 'Complaint Handling' },

  // Process Efficiency
  { id: 'tidakMengulangiPertanyaan', label: 'Tidak mengulangi Pertanyaan/Identifikasi', weight: 10, category: 'Proses Efficiency' },
  { id: 'responMenungguTidakPerlu', label: 'Respon menunggu yang tidak perlu (> 2nd hold)', weight: 5, category: 'Proses Efficiency' },
  { id: 'responTimeKurang5Menit', label: 'Respon Time < 5 menit', weight: 5, category: 'Proses Efficiency' }
];

export const PARAMETER_TOOLTIPS: Record<string, string> = {
  statusSystemReady: 'Delay dari omnix ke agent tidak lebih dari 2 Menit',
  firstRespon: 'Respon awal/greeting first interaction tidak lebih dari 2 menit (respon menunggu)',
  responSesuaiKeluhan: 'ketepatan Memberikan respon sesuai keluhan pelanggan',
  greetingAwalTemplate: 'Greeting sesuai template (jika pelanggan hanya menyapa halo. Hai dll. Blm teridentifikasi permasalahan)',
  closingAwalTemplate: 'Closing sesuai template (jika pelanggan hanya menyapa halo. Hai dll. Blm teridentifikasi permasalahan)',
  responTidakTemplate: 'Respon awal tidak template (cth template: "hai kak sudah bersama kami, mohon dituggu" seharusnya disesuaikan dengan chat pelanggan Jika sdh ada data atau permasalahan pelanggan maka disesuaikan, cth: "baik kak. Mhn maap atas kendala terkait xxx, kami bantu cek dulu kendala di nomor xxx terkait kendalanya ya")',
  identifikasiSesuaiPermasalahan: 'Proses identifikasi permasalahan sesuai dengan informasi atau history kendala pelanggan',
  tunjukkanEmpati: 'Memberikan respon empati saat ada keluhan pelanggan',
  solusiTepatJelas: 'Solusi yang diberikan sesuai dengan ketentuan dengan penggunaan kata yg jelas',
  konfirmasiPemahaman: 'memastikan pelanggan sudah memahami informasi yg diberikan dan memastikan tidak ada permasalahan lainnya dengan memastikan/menawarkan bantuan lainnya, sebelum proses closing',
  tidakTypo: 'Typo penulisan',
  humanisRespon: '1. Informasi yang diberikan tidak template, setiap solusi yg diberikan ada wording seperti apresiasi, empati, magic word, guarantie word, konfirmasi kendala dan solusi cth:\n"terkait kendala xxx, kakak bisa mencoba beberapa solusi berikut: xxxx"\n"Untuk proses reaktivasi nomornya tidak perlu khawatir, kami cek masih bisa diaktifkan dengan cara sebagai berikut: xxxx"\n\n2. Untuk informasi yang panjang bisa dibuat dalam 2 atau 3 bubble (cth, bubble 1: solusi, bubble 2: edukasi SLA/Edukasi tnps, shifting digital dll., bubble 3: Closing)',
  transparansiSla: 'Memberikan informasi SLA terkait eskalasi keluhan pelanggan',
  updateStatusJikaDiperlukan: 'Informasi status proses penyelesaian permasalahan pelanggan sesuai hasil terupdate',
  menyebutkanNoTiket: 'Untuk eskalasi menyampaikan ID tiket pelaporan',
  edukasiPengecekanTiket: 'Edukasi pengecekan proses penyelesaian eskalasi bisa dicek melalui MyTsel app',
  tidakMengulangiPertanyaan: '1. Tidak mengulang informasi / menanyakan identifikasi data yang sebelumnya sudah dilakukan\n2. Melakukan identifikasi berulang yg berdampak pemberian solusi tidak efektif (Berbelit)',
  responMenungguTidakPerlu: 'Memberikan respon menunggu pada interaksi yang sudah jelas dan seharusnya bisa langsung direspon dengan cepat tanpa proses pengecekan data',
  responTimeKurang5Menit: 'Respon time tidak melebihi 5 menit'
};

export const COLUMN_MAPPINGS: SpreadsheetColumnMapping[] = [
  { codeKey: 'no', sheetHeader: 'NO', category: 'DATA' },
  { codeKey: 'tglPenilaian', sheetHeader: 'Tgl Penilaian', category: 'DATA' },
  { codeKey: 'tglInteraksi', sheetHeader: 'Tgl Interaksi', category: 'DATA' },
  { codeKey: 'namaPenilai', sheetHeader: 'Nama penilai', category: 'DATA' },
  { codeKey: 'posisiPenilai', sheetHeader: 'Posisi penilai', category: 'DATA' },
  { codeKey: 'namaAgent', sheetHeader: 'Nama Agent', category: 'DATA' },
  { codeKey: 'nik', sheetHeader: 'NIK', category: 'DATA' },
  { codeKey: 'site', sheetHeader: 'SITE', category: 'DATA' },
  { codeKey: 'chanelSample', sheetHeader: 'Chanel Sample', category: 'DATA' },
  { codeKey: 'namaPelangan', sheetHeader: 'Nama/Akun Pelanggan', category: 'DATA' },
  { codeKey: 'custId', sheetHeader: 'Cust ID', category: 'DATA' },
  { codeKey: 'msisdn', sheetHeader: 'MSISDN', category: 'DATA' },
  { codeKey: 'jenisTapping', sheetHeader: 'Jenis Tapping', category: 'DATA' },

  { codeKey: 'kategoriProduk', sheetHeader: 'KATEGORI PRODUK', category: 'TOPIC' },
  { codeKey: 'pertanyaan', sheetHeader: 'PERTANYAAN', category: 'TOPIC' },
  { codeKey: 'jawaban', sheetHeader: 'JAWABAN', category: 'TOPIC' },
  { codeKey: 'materiTapping', sheetHeader: 'MATERI TAPPING', category: 'TOPIC' },
  { codeKey: 'jenisInteraksi', sheetHeader: 'JENIS INTERAKSI', category: 'TOPIC' },
  { codeKey: 'tahapanInteraksi', sheetHeader: 'TAHAPAN INTERAKSI', category: 'TOPIC' },

  // Assessments
  { codeKey: 'statusSystemReady', sheetHeader: 'Status system ready (tidak lemot / down)', category: 'SCORE_PARAM' },
  { codeKey: 'firstRespon', sheetHeader: 'First respon (respon time < 2 menit)', category: 'SCORE_PARAM' },
  { codeKey: 'responSesuaiKeluhan', sheetHeader: 'Respon sesuai dengan keluhan', category: 'SCORE_PARAM' },
  { codeKey: 'greetingAwalTemplate', sheetHeader: 'Greeting awal sesuai template', category: 'SCORE_PARAM' },
  { codeKey: 'closingAwalTemplate', sheetHeader: 'Closing awal sesuai template', category: 'SCORE_PARAM' },
  
  { codeKey: 'responTidakTemplate', sheetHeader: 'Respon tidak template (first person view)', category: 'SCORE_PARAM' },
  { codeKey: 'identifikasiSesuaiPermasalahan', sheetHeader: 'Identifikasi sesuai permasalahan', category: 'SCORE_PARAM' },
  { codeKey: 'tunjukkanEmpati', sheetHeader: 'Tunjukkan empati', category: 'SCORE_PARAM' },
  { codeKey: 'solusiTepatJelas', sheetHeader: 'Solusi Tepat dan Jelas', category: 'SCORE_PARAM' },
  { codeKey: 'konfirmasiPemahaman', sheetHeader: 'Konfirmasi pemahaman', category: 'SCORE_PARAM' },
  { codeKey: 'tidakTypo', sheetHeader: 'Tidak Typo', category: 'SCORE_PARAM' },

  { codeKey: 'humanisRespon', sheetHeader: 'Humanis respon (tidak template/kaku)', category: 'SCORE_PARAM' },
  { codeKey: 'transparansiSla', sheetHeader: 'Transparansi SLA', category: 'SCORE_PARAM' },
  { codeKey: 'updateStatusJikaDiperlukan', sheetHeader: 'Update status jika diperlukan', category: 'SCORE_PARAM' },
  { codeKey: 'menyebutkanNoTiket', sheetHeader: 'Menyebutkan No Tiket Pelaporan', category: 'SCORE_PARAM' },
  { codeKey: 'edukasiPengecekanTiket', sheetHeader: 'Edukasi pengecekan tiket via Aplikasi', category: 'SCORE_PARAM' },

  { codeKey: 'tidakMengulangiPertanyaan', sheetHeader: 'Tidak mengulangi Pertanyaan/Identifikasi', category: 'SCORE_PARAM' },
  { codeKey: 'responMenungguTidakPerlu', sheetHeader: 'Respon menunggu yang tidak perlu (> 2nd hold)', category: 'SCORE_PARAM' },
  { codeKey: 'responTimeKurang5Menit', sheetHeader: 'Respon Time < 5 menit', category: 'SCORE_PARAM' },

  // Computeds
  { codeKey: 'score', sheetHeader: 'Score', category: 'SUMMARY' },
  { codeKey: 'rekomendasi', sheetHeader: 'REKOMENDASI', category: 'SUMMARY' },
  { codeKey: 'levelingAgent', sheetHeader: 'LEVELING AGENT', category: 'SUMMARY' },
  { codeKey: 'captureDokumentasi', sheetHeader: 'CAPTURE DOKUMENTASI', category: 'SUMMARY' },
  
  // Added columns AQ, AR and AS for LOS, Team Leader and SPV
  { codeKey: 'los', sheetHeader: 'LOS', category: 'SUMMARY' },
  { codeKey: 'parameterTL', sheetHeader: 'Parameter dari Team Leader', category: 'SCORE_PARAM' },
  { codeKey: 'spv', sheetHeader: 'SPV', category: 'SUMMARY' },
];
