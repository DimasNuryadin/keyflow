/**
 * Core MIDI domain types shared across input, audio, and visualizer stages.
 */
export type HandAssignment = 'left' | 'right' | 'unknown';

export type InputSource = 'mouse' | 'keyboard' | 'midi';

export type KeyboardRangeId = '25' | '49' | '61' | '88';

export type KeyLabelMode = 'cOnly' | 'all' | 'qwerty' | 'off';

export type MidiConnectionStatus =
  'unsupported' | 'idle' | 'requesting' | 'denied' | 'connected' | 'noDevices';

export interface MidiNoteEvent {
  /** Standard MIDI note number (21 = A0, 60 = C4, 108 = C8). */
  note: number;
  /** Note start time in seconds from track beginning. */
  startTime: number;
  /** Note duration in seconds. */
  duration: number;
  /** Normalized key strike velocity from 0 to 1. */
  velocity: number;
  /** Assigned hand for split coloring and practice isolation. */
  hand: HandAssignment;
  /** Source MIDI track index. */
  trackIndex: number;
}

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  connected: boolean;
}

export interface ActiveNoteState {
  note: number;
  velocity: number;
  source: InputSource;
  /** True when the physical key is released but held by sustain pedal (CC64). */
  sustained: boolean;
  timestamp: number;
}

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'waiting';
