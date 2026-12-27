'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MidiConnectionStatus, MidiDeviceInfo } from '@/types/midi';

interface UseWebMidiOptions {
  onNoteOn: (note: number, velocity: number) => void;
  onNoteOff: (note: number) => void;
  onSustainChange: (active: boolean) => void;
}

interface UseWebMidiResult {
  status: MidiConnectionStatus;
  devices: MidiDeviceInfo[];
  selectedDeviceId: string;
  setSelectedDeviceId: (id: string) => void;
  enableMidi: () => Promise<void>;
}

const ALL_DEVICES_ID = 'all';
const NOOP_SUBSCRIBE = () => () => {};

function extractInputDevices(access: MIDIAccess): MidiDeviceInfo[] {
  const list: MidiDeviceInfo[] = [];
  for (const input of access.inputs.values()) {
    list.push({
      id: input.id,
      name: input.name || 'MIDI Device',
      manufacturer: input.manufacturer || '',
      connected: input.state === 'connected',
    });
  }
  return list;
}

/**
 * Integrates the browser Web MIDI API for plug-and-play MIDI keyboards.
 * Handles Note On/Off, velocity sensitivity, and Sustain Pedal (CC64).
 */
export function useWebMidi({
  onNoteOn,
  onNoteOff,
  onSustainChange,
}: UseWebMidiOptions): UseWebMidiResult {
  const isSupported = useSyncExternalStore(
    NOOP_SUBSCRIBE,
    () =>
      typeof navigator !== 'undefined' &&
      typeof navigator.requestMIDIAccess === 'function',
    () => false,
  );
  const [status, setStatus] = useState<MidiConnectionStatus>('idle');
  const [devices, setDevices] = useState<MidiDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(ALL_DEVICES_ID);

  const accessRef = useRef<MIDIAccess | null>(null);
  const selectedIdRef = useRef<string>(ALL_DEVICES_ID);
  const callbacksRef = useRef({ onNoteOn, onNoteOff, onSustainChange });

  useEffect(() => {
    callbacksRef.current = { onNoteOn, onNoteOff, onSustainChange };
  }, [onNoteOn, onNoteOff, onSustainChange]);

  useEffect(() => {
    selectedIdRef.current = selectedDeviceId;
  }, [selectedDeviceId]);

  const handleMidiMessage = useCallback((event: MIDIMessageEvent, deviceId: string) => {
    if (selectedIdRef.current !== ALL_DEVICES_ID && selectedIdRef.current !== deviceId) {
      return;
    }

    const data = event.data;
    if (!data || data.length < 2) return;

    const statusByte = data[0] ?? 0;
    const command = statusByte & 0xf0;
    const data1 = data[1] ?? 0;
    const data2 = data[2] ?? 0;

    // Note On (0x90). Velocity 0 is treated as Note Off per MIDI 1.0 spec.
    if (command === 0x90) {
      if (data2 > 0) {
        callbacksRef.current.onNoteOn(data1, data2 / 127);
      } else {
        callbacksRef.current.onNoteOff(data1);
      }
      return;
    }

    // Note Off (0x80).
    if (command === 0x80) {
      callbacksRef.current.onNoteOff(data1);
      return;
    }

    // Control Change (0xB0): Sustain Pedal (CC64).
    if (command === 0xb0 && data1 === 64) {
      callbacksRef.current.onSustainChange(data2 >= 64);
    }
  }, []);

  const bindInputs = useCallback(
    (access: MIDIAccess) => {
      const list = extractInputDevices(access);
      setDevices(list);
      setStatus(list.some((d) => d.connected) ? 'connected' : 'noDevices');

      for (const input of access.inputs.values()) {
        input.onmidimessage = (event) => handleMidiMessage(event, input.id);
      }
    },
    [handleMidiMessage],
  );

  const enableMidi = useCallback(async () => {
    if (!isSupported) {
      setStatus('unsupported');
      return;
    }

    setStatus('requesting');
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      accessRef.current = access;
      bindInputs(access);
      access.onstatechange = () => {
        bindInputs(access);
      };
    } catch {
      setStatus('denied');
    }
  }, [bindInputs, isSupported]);

  useEffect(() => {
    return () => {
      const access = accessRef.current;
      if (!access) return;
      access.onstatechange = null;
      for (const input of access.inputs.values()) {
        input.onmidimessage = null;
      }
    };
  }, []);

  return {
    status: isSupported ? status : 'unsupported',
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    enableMidi,
  };
}
