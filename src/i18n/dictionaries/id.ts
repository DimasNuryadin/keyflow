import type { Dictionary } from '@/types/i18n';

export const id: Dictionary = {
  meta: {
    title: 'Keyflow — Visualizer Piano MIDI & Studio Belajar Musik',
    description:
      'Aplikasi visualizer piano MIDI berbasis GPU dengan tema efek elemental, dukungan Web MIDI, dan fitur belajar musik interaktif.',
  },
  header: {
    stageBadge: 'Tahap 1 · Fondasi',
    repoLink: 'GitHub',
    languageLabel: 'Bahasa',
  },
  studio: {
    eyebrow: 'KEYFLOW STUDIO',
    headline: 'Latihan piano dengan visual sinematik dan jernih.',
    subtitle:
      'Putar file MIDI apa pun dengan tema efek elemental yang bisa diganti, dukungan Web MIDI + keyboard komputer, serta modul belajar musik terpadu.',
    stageLabel: 'PANGGUNG VISUALIZER',
    stagePlaceholderTitle: 'Fondasi Visualizer Siap',
    stagePlaceholderHint:
      'Not MIDI jatuh, shader elemental, dan pantulan cahaya ke tuts akan aktif di sini pada Tahap 4.',
    midiStatusLabel: 'INPUT MIDI',
    midiDisconnected: 'Belum ada keyboard MIDI (Tahap 2)',
    keyboardReady: 'Mapping QWERTY & sentuh disiapkan',
    themeSectionTitle: 'Tema Efek Elemental',
    themeSectionHint:
      'Pilih preset efek atau atur warna sendiri. Tersimpan otomatis di browser kamu.',
    colorModeLabel: 'Mode Warna Not',
    customColorLabel: 'Warna Utama',
    handLeftLabel: 'Tangan Kiri',
    handRightLabel: 'Tangan Kanan',
    previewHitLineLabel: 'HIT-LINE',
    previewFxLabel: 'FX ENGINE',
    keyboardDockLabel: 'DOCK PIANO 88-TUTS',
    keyboardDockHint:
      'Tuts interaktif, Web MIDI & mapping QWERTY akan hadir pada Tahap 2.',
    roadmapTitle: 'Tahapan Pengembangan',
    roadmapProgress: '2 / 8 selesai',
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
