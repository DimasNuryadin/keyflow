import type { Dictionary } from '@/types/i18n';

export const id: Dictionary = {
  meta: {
    title: 'Keyflow — Visualizer Piano MIDI & Studio Belajar Musik',
    description:
      'Aplikasi visualizer piano MIDI berbasis GPU dengan tema efek elemental, dukungan Web MIDI, dan fitur belajar musik interaktif.',
  },
  header: {
    stageBadge: 'Tahap 2 · Engine Input',
    repoLink: 'GitHub',
    languageLabel: 'Bahasa',
  },
  studio: {
    eyebrow: 'KEYFLOW STUDIO',
    headline: 'Latihan piano dengan visual sinematik dan jernih.',
    subtitle:
      'Main langsung pakai mouse, keyboard QWERTY, atau keyboard MIDI fisik. Pemutar file MIDI dan shader efek elemental hadir di Tahap 3–4.',
    stageLabel: 'PANGGUNG VISUALIZER',
    stageIdleHint: 'Tekan tuts piano di bawah atau coba tombol Z–M / Q–P di keyboard.',
    stageActiveNotes: 'Aktif',
    themeSectionTitle: 'Tema Efek Elemental',
    themeSectionHint:
      'Pilih preset efek atau atur warna sendiri. Tersimpan otomatis di browser kamu.',
    colorModeLabel: 'Mode Warna Not',
    customColorLabel: 'Warna Utama',
    handLeftLabel: 'Tangan Kiri',
    handRightLabel: 'Tangan Kanan',
    previewHitLineLabel: 'HIT-LINE',
    previewFxLabel: 'FX ENGINE',
    keyboardDockLabel: 'PIANO INTERAKTIF',
    keyboardDockHint: 'Klik/geser tuts untuk glissando · Tahan Spasi untuk sustain',
    roadmapTitle: 'Tahapan Pengembangan',
    roadmapProgress: '3 / 8 selesai',
  },
  input: {
    midiLabel: 'MIDI',
    midiEnable: 'Aktifkan Web MIDI',
    midiAllDevices: 'Semua Perangkat',
    midiStatus: {
      unsupported: 'Web MIDI tidak didukung',
      idle: 'MIDI siap',
      requesting: 'Menghubungkan…',
      denied: 'Izin ditolak',
      connected: 'MIDI terhubung',
      noDevices: 'Belum ada MIDI',
    },
    rangeLabel: 'Tuts',
    octaveLabel: 'Oktaf',
    labelsLabel: 'Label',
    labelModes: {
      cOnly: 'C',
      all: 'Semua',
      qwerty: 'QWERTY',
      off: 'Mati',
    },
    soundOn: 'Suara Aktif',
    soundOff: 'Senyap',
    sustainOn: 'Sustain ON',
    sustainOff: 'Sustain',
    velocityShort: 'VEL',
    sourceLabels: {
      mouse: 'Pointer',
      keyboard: 'QWERTY',
      midi: 'MIDI',
    },
    shortcutTip: 'Tips: ← / → ubah oktaf QWERTY · Spasi tahan pedal sustain',
  },
  themes: {
    electric: {
      name: 'Listrik',
      description: 'Garis plasma berdenyut dengan percikan tegangan tinggi',
      fxTag: 'PLASMA',
    },
    fire: {
      name: 'Api',
      description: 'Tepi nyala merah-amber dengan bara naik & asap',
      fxTag: 'INFERNO',
    },
    frost: {
      name: 'Es',
      description: 'Sinar kristal dingin dengan serpihan kilau es',
      fxTag: 'CRYSTAL',
    },
    nebula: {
      name: 'Nebula',
      description: 'Kabut kosmik lembut dengan jejak bintang',
      fxTag: 'AURORA',
    },
    clean: {
      name: 'Bersih',
      description: 'Mode latihan kontras tinggi tanpa distraksi',
      fxTag: 'MINIMAL',
    },
  },
  colorModes: {
    mono: 'Mono Sinematik',
    handSplit: 'Pisah Tangan (L/R)',
    velocity: 'Intensitas Velocity',
  },
  stages: {
    s0: 'Setup repository & roadmap',
    s1: 'Fondasi Next.js, standar kode & i18n',
    s2: 'Piano 88-tuts, QWERTY & Web MIDI',
    s3: 'Parser MIDI, audio engine & lagu demo',
    s4: 'Visualizer GPU & shader efek elemental',
    s5: 'Wait Mode, loop A-B & tempo ramp',
    s6: 'Detektor akor, Circle of Fifths & heatmap',
    s7: 'Sinkron partitur & fitur export',
  },
};
