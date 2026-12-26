import type { BackgroundPresetId, CharacterAsset } from '../types/puppet';
import { BACKGROUND_PRESETS } from './backgrounds';
import { BUILTIN_PROPS } from './propsCatalog';
import { MOOD_MUSIC_LIST } from './moodMusic';
import { getShortCharacterName } from './storyScript';

export type PromptToneId = 'lucu' | 'edukasi' | 'drama' | 'petualangan' | 'bebas';

export const PROMPT_TONES: ReadonlyArray<{ id: PromptToneId; label: string; guide: string }> = [
  { id: 'lucu', label: 'Lucu / Komedi', guide: 'Lucu, santai, penuh kejutan kocak, dialog singkat & natural.' },
  { id: 'edukasi', label: 'Edukasi', guide: 'Informatif, ramah, mudah dipahami, ada pesan positif di akhir.' },
  { id: 'drama', label: 'Drama Ringan', guide: 'Emosional ringan, ekspresif, konflik sederhana yang selesai hangat.' },
  { id: 'petualangan', label: 'Petualangan', guide: 'Seru, ada misi/tujuan jelas, rintangan bertahap, dan penutup memuaskan.' },
  { id: 'bebas', label: 'Bebas', guide: 'Sesuaikan gaya dengan ide cerita yang diminta.' },
];

export interface MasterPromptOptions {
  characters: CharacterAsset[];
  selectedCharacterIds?: string[];
  topic?: string;
  tone?: PromptToneId;
  targetLines?: number;
  openingBackground?: Exclude<BackgroundPresetId, 'custom'> | 'auto';
  maxScenes?: 1 | 2 | 3;
}

const MOVEMENT_PROMPT_LIST = [
  'berjalan',
  'berlari',
  'melompat',
  'melambai',
  'menari',
  'diam',
  'berhenti',
  'mengangguk',
  'menggeleng',
  'menunjuk',
  'duduk',
  'tepuk tangan',
  'angkat bahu',
  'tangan di dagu',
  'terjatuh',
  'membungkuk',
  'tidur',
  'gemetar',
  'hentak kaki',
  'bersorak',
  'mengendap-endap',
  'memukul',
  'menendang',
  'jongkok',
  'bersila',
  'merangkak',
  'rebahan',
  'mati',
  'pingsan',
  'terpeleset',
  'terbang',
  'melayang',
  'berenang',
  'salto',
  'berguling',
  'sujud',
  'bertapa',
  'hormat',
  'kuda-kuda',
  'mendayung',
  'mundur',
  'ngacir',
  'kabur',
  'dorong',
  'tarik',
  'garuk kepala',
  'tutup muka',
  'pegang perut',
  'pamer otot',
  'angkat tangan',
  'tangan pinggang',
  'goyang pinggul',
  'duduk sedih',
  'lari panik',
  'teriak ke atas',
  'menguap',
  'mengintip',
];

const EXPRESSION_PROMPT_LIST = [
  'normal',
  'senang',
  'tersenyum',
  'marah',
  'sedih',
  'terkejut',
  'berkedip',
  'tertawa',
  'menangis',
  'takut',
  'bingung',
  'berpikir',
  'malu',
  'jatuh cinta',
  'mengantuk',
  'jijik',
  'bangga',
  'kesakitan',
  'kedip sebelah',
];

const BG_PROMPT_KEYWORD: Record<string, string> = {
  depan_rumah: 'depan rumah',
  dalam_rumah: 'dalam rumah',
  ruang_tamu: 'ruang tamu',
  room: 'kamar tidur',
  dapur: 'dapur',
  kantor: 'ruang kerja',
  pinggir_jalan: 'pinggir jalan',
  pasar: 'pasar',
  warung: 'warung',
  halaman_sekolah: 'halaman sekolah',
  kelas: 'kelas sekolah',
  taman_kota: 'taman kota',
  sawah: 'sawah',
  pantai: 'pantai',
  hutan: 'hutan tropis',
  gunung: 'puncak gunung',
  sungai: 'sungai',
  kuburan: 'kuburan',
  masjid: 'masjid',
  kafe: 'kafe',
  angkringan: 'angkringan malam',
  rumah_sakit: 'rumah sakit',
  kantor_polisi: 'kantor polisi',
  stasiun: 'stasiun',
  mall: 'mall',
  perpustakaan: 'perpustakaan',
  lapangan: 'lapangan bola',
  bioskop: 'bioskop',
  bengkel: 'bengkel',
  kelir: 'kelir wayang',
  night: 'malam',
  sky: 'langit siang',
  studio: 'studio gelap',
};

function getCharacterRoleHint(shortName: string): string {
  const n = shortName.toLowerCase();
  if (n.includes('polisi')) return 'alias: Polisi';
  if (n.includes('tentara')) return 'alias: TNI';
  if (n.includes('pemadam')) return 'alias: Damkar';
  if (n.includes('proyek')) return 'alias: Proyek / Tukang';
  if (n.includes('ojol')) return 'alias: Ojol';
  if (n.includes('anak sd')) return 'alias: Anak SD / Murid';
  if (n.includes('kucing')) return 'alias: Kucing / Meong';
  if (n === 'koki') return 'tulis tepat: Koki';
  return '';
}

export function buildMasterScriptPrompt(options: MasterPromptOptions): string {
  const {
    characters,
    selectedCharacterIds,
    topic = '',
    tone = 'lucu',
    targetLines = 25,
    openingBackground = 'auto',
    maxScenes = 1,
  } = options;

  const hasExplicitSelection = Boolean(
    selectedCharacterIds && selectedCharacterIds.length > 0
  );
  const allowedChars = hasExplicitSelection
    ? characters.filter((c) => selectedCharacterIds!.includes(c.id))
    : characters;

  const safeChars = allowedChars.length > 0 ? allowedChars : characters;
  const toneMeta = PROMPT_TONES.find((t) => t.id === tone) ?? PROMPT_TONES[0];

  const charLines = safeChars.map((c) => {
    const shortName = getShortCharacterName(c.name);
    const hint = getCharacterRoleHint(shortName);
    return `- ${shortName}${hint ? ` (${hint})` : ''}`;
  });

  const bgLines = BACKGROUND_PRESETS.map(
    (bg) => `- latar: ${BG_PROMPT_KEYWORD[bg.id] ?? bg.label.toLowerCase()}  (${bg.label})`
  );

  const musicLines = MOOD_MUSIC_LIST.map(
    (m) => `- musik: ${m.id}  (${m.label} — ${m.desc})`
  );

  const vehicles = BUILTIN_PROPS.filter((p) => p.category === 'kendaraan')
    .map((p) => p.label.toLowerCase())
    .join(', ');
  const heldItems = BUILTIN_PROPS.filter((p) => p.category === 'pegangan')
    .map((p) => `${p.label.toLowerCase()}${p.supportsText ? ' (bisa teks "...")' : ''}`)
    .join(', ');
  const furniture = BUILTIN_PROPS.filter((p) => p.category === 'perabot')
    .map((p) => p.label.toLowerCase())
    .join(', ');
  const scenery = BUILTIN_PROPS.filter((p) => p.category === 'benda')
    .map((p) => p.label.toLowerCase())
    .join(', ');

  const sampleA = getShortCharacterName(safeChars[0]?.name ?? 'Budi');
  const sampleB = getShortCharacterName(safeChars[1]?.name ?? safeChars[0]?.name ?? 'Sari');

  const topicBlock = topic.trim()
    ? topic.trim()
    : '[ISI IDE / TOPIK CERITA DI SINI]';

  const openingBgKeyword =
    openingBackground !== 'auto'
      ? BG_PROMPT_KEYWORD[openingBackground] ?? openingBackground.replace(/_/g, ' ')
      : null;

  const openingBgRule = openingBgKeyword
    ? `- **BARIS KE-1 WAJIB**: \`latar: ${openingBgKeyword}\` (harus muncul paling awal sebelum karakter masuk!).`
    : '- **BARIS KE-1 WAJIB**: `latar: <lokasi awal>` yang paling pas dengan cerita (contoh: `latar: warung` atau `latar: depan rumah`).';

  const exampleOpeningBg = openingBgKeyword ?? 'warung';

  const sceneLimitRule =
    maxScenes === 1
      ? '- **BATAS LOKASI (WAJIB): GUNAKAN 1 LATAR SAJA DARI AWAL SAMPAI AKHIR.** Dilarang mengganti `latar:` di tengah cerita. Bangun konflik, dialog, dan puncak cerita sampai tuntas di lokasi tersebut!'
      : `- **BATAS LOKASI (WAJIB): MAKSIMAL ${maxScenes} LATAR SAJA.** Jangan berpindah-pindah lokasi! Pindah latar HANYA jika cerita benar-benar mengharuskan tokoh berangkat ke tempat lain, dan sebelum \`latar:\` baru WAJIB ada dialog alasan pindah tempat (misal: "Ayo kita cek ke warung!").`;

  const castLimitRule = hasExplicitSelection
    ? `- **FOKUS KARAKTER**: Gunakan hanya karakter yang tercantum (${safeChars.length} tokoh) secara konsisten dari awal sampai akhir.`
    : '- **FOKUS KARAKTER**: Pilih **2–3 karakter utama saja** dari daftar di bawah yang paling cocok dengan ide cerita. Jangan memasukkan tokoh cameo acak hanya untuk meramaikan adegan!';

  const exampleLines =
    maxScenes >= 2
      ? `latar: ${exampleOpeningBg}
musik: santai
${sampleA} berjalan
${sampleA} bingung: "Aduh, kok uang jajan tinggal dua ribu doang ya?"
${sampleB} mendekati ${sampleA}
${sampleB} senang: "Tenang, aku punya rencana jitu biar kita tetap kenyang."
${sampleA} berpikir: "Rencana apa tuh? Jangan aneh-aneh lagi ya."
${sampleB} menunjuk
${sampleB} bangga: "Kita ke pasar, bantuin pedagang beres-beres dulu!"
${sampleA} mengangguk: "Nah, itu baru ide masuk akal. Ayo berangkat!"
latar: pasar
musik: lucu
${sampleA} berjalan
${sampleB} mendekati ${sampleA}
${sampleB} melambai: "Siap-siap ya, nanti bayarannya es teh manis!"
musik: kaget
${sampleA} terkejut: "Loh, kukira dapet makan siang lengkap?"
${sampleB} tertawa: "Yang penting tenggorokan aman dulu, perut nyusul!"
${sampleA} tepuk tangan: "Haha yaudah deh, gas!"`
      : `latar: ${exampleOpeningBg}
musik: santai
${sampleA} duduk di kursi
${sampleA} bingung: "Kok dari tadi nggak ada yang dateng ya?"
${sampleB} mendekati ${sampleA}
${sampleB} senang: "Eh, kamu lagi nungguin aku kan?"
${sampleA} terkejut: "Bukan, aku lagi nunggu pesanan mie ayam yang nggak nyampe-nyampe."
musik: degdegan
${sampleB} angkat bahu: "Loh, tadi di depan ada yang nitip mie ayam buat aku."
musik: kaget
${sampleA} marah: "Hah?! Jangan bilang itu udah kamu habisin!"
${sampleB} malu: "Cuma tinggal kuahnya sih... tapi sumpah rasanya enak banget."
musik: lucu
${sampleA} tangan di dagu: "Berarti kamu yang makan punyaku dong?!"
${sampleB} tertawa: "Anggap aja aku bantu cicipin biar nggak basi!"
${sampleA} menggeleng: "Alasan klasik! Besok kamu yang traktir dobel ya."
${sampleB} bersorak: "Siap! Tapi besok aku tetap boleh nyicip?"
${sampleA} tertawa: "Bayar sendiri baru boleh nyicip!"`;

  const beatStart = Math.max(3, Math.round(targetLines * 0.2));
  const beatMid = Math.max(beatStart + 4, Math.round(targetLines * 0.68));

  return `Kamu adalah penulis naskah komedi & cerita pendek untuk aplikasi **Personal 2D/2.5D Puppet Studio**.
Tugasmu: tulis **1 cerita yang UTUH, NYAMBUNG, SERU, dan ENAK DITONTON** dalam format yang 100% sesuai parser aplikasi.

# 1. ATURAN KUALITAS CERITA (PALING PENTING!)
${sceneLimitRule}
${castLimitRule}
- **WAJIB IKUTI STRUKTUR 4 BABAK** (jangan menulis adegan acak tanpa tujuan):
  1. **Pembukaan (sekitar baris 1–${beatStart})**: Perkenalkan situasi awal & tujuan karakter secara jelas di 1 tempat.
  2. **Masalah / Konflik**: Munculkan kejadian pemicu, salah paham, tantangan, atau kebohongan kecil yang harus diselesaikan.
  3. **Eskalasi & Interaksi (sampai baris ~${beatMid})**: Bangun obrolan saling menyahut antar tokoh utama — setiap baris dialog HARUS menjawab/menanggapi baris sebelumnya!
  4. **Puncak (*Punchline*) & Penutup**: Selesaikan masalah dengan kejutan lucu, pesan hangat, atau *ending* yang memuaskan.
- **BAHASA NATURAL**: Gunakan bahasa Indonesia percakapan sehari-hari yang luwes, santai, dan hidup (bukan bahasa buku kaku).
- **DISIPLIN PROPERTI**: Pakai **maksimal 1–2 properti** yang benar-benar penting bagi alur cerita. Jangan memunculkan properti/kendaraan hanya untuk hiasan atau pamer!
- **MUSIK LATAR / SUASANA**: Sisipkan **2–4 baris \`musik: ...\`** di momen penting saja (suasana pembuka, saat konflik/tegang naik, kejutan \`musik: kaget\`, dan suasana penutup). Jangan mengganti musik di setiap baris!
- **JANGAN BERGANTI TOPIK**: Setiap adegan dari awal sampai akhir wajib berhubungan dengan konflik utama cerita.

# 2. ATURAN TEKNIS PARSER (JANGAN DILANGGAR)
- **Panggung selalu dimulai KOSONG TOTAL** (0 karakter, 0 properti). Hanya karakter yang kamu sebut yang akan masuk ke panggung.
${openingBgRule}
- **Tulis HANYA isi naskah** di dalam satu blok teks polos. Tanpa judul, tanpa pembuka/penutup, tanpa nomor urut, tanpa bullet, tanpa **bold**, tanpa narasi dalam tanda kurung \`(...)\`.
- **1 baris = 1 adegan.**
- **DILARANG memanggil karakter, latar, atau properti di luar daftar resmi di bawah.**
- **Jangan gunakan kata sambung** \`lalu\`, \`kemudian\`, \`setelah itu\`, atau tanda titik koma \`;\` dalam satu baris aksi/dialog karena parser akan memotong baris tersebut.
- Saat latar berganti (\`latar: ...\`), properti yang ditinggal/diparkir otomatis dibersihkan, sedangkan properti yang sedang dipegang/dinaiki karakter tetap terbawa.
- Untuk memunculkan benda di panggung, **tulis kata \`munculkan\`** (JANGAN \`memunculkan\`).
- Dialog WAJIB memakai format: \`NamaKarakter: "Kalimat dialog"\` atau \`NamaKarakter ekspresi: "Kalimat dialog"\` (boleh 1–2 kalimat alami yang pas untuk membangun konflik & reaksi).
- Jangan mencampur 2 properti atau 2 latar dalam 1 baris yang sama.
- Jika memang berpindah lokasi (sesuai batas lokasi), taruh perintah \`latar: ...\` di baris sendiri.
- Perintah musik latar (\`musik: ...\`) wajib ditulis **di baris sendiri**, terpisah dari dialog atau aksi.

# 3. KARAKTER YANG BOLEH DIPAKAI (HANYA DAFTAR INI)
${charLines.join('\n')}

# 4. LATAR BELAKANG YANG TERSEDIA (TARUH 1 BARIS SENDIRI)
${bgLines.join('\n')}

# 4B. MUSIK LATAR / SUASANA YANG TERSEDIA (TARUH 1 BARIS SENDIRI)
${musicLines.join('\n')}
- Catatan: \`musik: kaget\` adalah efek kejutan pendek (*jeng!*) dan tidak mematikan musik sebelumnya secara permanen. Gunakan \`musik: mati\` bila butuh momen benar-benar hening.

# 5. PROPERTI 2D/2.5D YANG TERSEDIA (OPSIONAL — PAKAI SEPERLUNYA)
- **Kendaraan** (naik/datang & turun): ${vehicles}
- **Pegangan** (pegang/bawa & taruh/lepas): ${heldItems}
- **Perabot** (duduk/berdiri atau munculkan): ${furniture}
- **Benda Panggung** (munculkan): ${scenery}

# 6. POLA PERINTAH RESMI PARSER
- **Ganti latar**: \`latar: nama_latar\`
- **Musik latar / suasana**: \`musik: nama_suasana\` (contoh: \`musik: santai\`, \`musik: degdegan\`, \`musik: kaget\`, \`musik: marah\`, \`musik: lucu\`, \`musik: mati\`)
- **Dialog**: \`Nama: "Kalimat"\` (contoh berekspresi: \`${sampleA} senang: "Halo!"\`)
- **Mendekat / Menjauh / Menghadap**:
  - \`${sampleA} mendekati ${sampleB}\`
  - \`${sampleA} menjauhi ${sampleB}\`
  - \`${sampleA} menghadap ${sampleB}\`
- **Posisi panggung**: \`${sampleA} ke kiri\`, \`${sampleA} ke kanan\`, \`${sampleA} ke tengah\`
- **Kendaraan** (arah masuk opsional: \`dari kiri\` atau \`dari kanan\`):
  - \`${sampleA} datang mengendarai sepeda motor dari kanan\`
  - \`${sampleA} turun dari sepeda motor\`
- **Duduk / Berdiri di perabot**:
  - \`${sampleA} duduk di kursi\`
  - \`${sampleA} berdiri dari kursi\`
- **Pegang / Bawa / Taruh properti**:
  - \`${sampleA} membawa banner demo "TEKS PENDEK"\`
  - \`${sampleA} memegang pedang\`
  - \`${sampleA} taruh pedang\`
- **Munculkan benda di panggung**:
  - \`munculkan api unggun\`
  - \`munculkan meja\`

# 7. KATA KUNCI GERAKAN & EKSPRESI RESMI
- **Gerakan**: ${MOVEMENT_PROMPT_LIST.join(', ')}
- **Ekspresi**: ${EXPRESSION_PROMPT_LIST.join(', ')}

# 8. CONTOH CERITA YANG BENAR (UTUH, NYAMBUNG, TIDAK LOMPAT-LOMPAT)
${exampleLines}

# 9. TUGASMU SEKARANG
- **Ide / Topik Cerita**: ${topicBlock}
- **Gaya Cerita**: ${toneMeta.label} — ${toneMeta.guide}
- **Latar Awal Wajib (Baris 1)**: ${openingBgKeyword ? `latar: ${openingBgKeyword}` : 'pilih 1 latar paling cocok dengan cerita'}
- **Batas Lokasi**: ${maxScenes === 1 ? '1 latar saja (fokus penuh, tidak pindah lokasi)' : `maksimal ${maxScenes} latar (pindah hanya bila ada alasan jelas di dialog)`}
- **Panjang Naskah**: sekitar ${targetLines} baris — utamakan alur cerita yang utuh, dialog yang saling nyambung, ekspresi yang sesuai emosi, dan *ending* yang memuaskan!
- Langsung keluarkan naskah sesuai aturan di atas tanpa penjelasan tambahan.`;
}
