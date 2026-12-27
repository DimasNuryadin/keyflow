/**
 * Core MIDI domain types shared across input, audio, and visualizer stages.
 * Populated actively starting in Stage 2 (Web MIDI) and Stage 3 (MIDI Parser).
 */
export type HandAssignment = 'left' | 'right' | 'unknown';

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

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'waiting';
