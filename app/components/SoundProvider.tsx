"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type SoundCue =
  | "chess-move"
  | "chess-capture"
  | "chess-check"
  | "chess-checkmate"
  | "chess-promotion"
  | "chess-draw"
  | "wallet-connected"
  | "wallet-failure"
  | "tx-pending"
  | "tx-deposit-confirmed"
  | "tx-withdraw-confirmed"
  | "tx-funds-received"
  | "tx-rejected"
  | "tx-failed";

export type FinancialSoundEvent = "deposit-confirmed" | "withdraw-confirmed" | "funds-received";
export type TransactionStatusSound = "pending" | "rejected" | "failed";

/** Evidence produced by a Polygon receipt watcher after applying the product's finality policy. */
export type PolygonFinalityEvidence = {
  source: "polygon-receipt";
  chainId: 137;
  transactionHash: `0x${string}`;
  receiptStatus: "success";
  receiptBlockNumber: bigint;
  observedBlockNumber: bigint;
  requiredConfirmations: number;
};

type SoundContextValue = {
  enabled: boolean;
  volume: number;
  setEnabled: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
  playGameplay: (cue: Extract<SoundCue, `chess-${string}`>) => void;
  playWallet: (cue: "connected" | "failure") => void;
  playTransactionStatus: (status: TransactionStatusSound, transactionHash?: string) => void;
  playFinancialConfirmation: (event: FinancialSoundEvent, evidence: PolygonFinalityEvidence) => void;
};

const SOUND_PATHS: Record<SoundCue, string> = {
  "chess-move": "/sounds/chess-move.mp3",
  "chess-capture": "/sounds/chess-capture.mp3",
  "chess-check": "/sounds/chess-check.mp3",
  "chess-checkmate": "/sounds/chess-checkmate.mp3",
  "chess-promotion": "/sounds/chess-promotion.mp3",
  "chess-draw": "/sounds/chess-draw.mp3",
  "wallet-connected": "/sounds/wallet-connected.mp3",
  "wallet-failure": "/sounds/wallet-failure.mp3",
  "tx-pending": "/sounds/tx-pending.mp3",
  "tx-deposit-confirmed": "/sounds/tx-deposit-confirmed.mp3",
  "tx-withdraw-confirmed": "/sounds/tx-withdraw-confirmed.mp3",
  "tx-funds-received": "/sounds/tx-funds-received.mp3",
  "tx-rejected": "/sounds/tx-rejected.mp3",
  "tx-failed": "/sounds/tx-failed.mp3",
};

const FAILURE_PRIORITY: Record<Extract<SoundCue, "wallet-failure" | "tx-rejected" | "tx-failed">, number> = {
  "wallet-failure": 1,
  "tx-rejected": 2,
  "tx-failed": 3,
};

const PREFERENCE_KEY = "cryptum:sound-preferences:v1";
const SoundContext = createContext<SoundContextValue | null>(null);

function isValidTransactionHash(value: string | undefined): value is `0x${string}` {
  return Boolean(value && /^0x[0-9a-fA-F]{64}$/.test(value));
}

function hasPolygonFinality(evidence: PolygonFinalityEvidence) {
  if (evidence.source !== "polygon-receipt" || evidence.chainId !== 137 || evidence.receiptStatus !== "success") return false;
  if (!isValidTransactionHash(evidence.transactionHash)) return false;
  if (!Number.isInteger(evidence.requiredConfirmations) || evidence.requiredConfirmations < 1) return false;
  if (evidence.receiptBlockNumber < 0n || evidence.observedBlockNumber < evidence.receiptBlockNumber) return false;
  return evidence.observedBlockNumber - evidence.receiptBlockNumber + 1n >= BigInt(evidence.requiredConfirmations);
}

export function SoundProvider({ children }: { children: React.ReactNode }) {
  // Sound stays opt-in. Browsers may reject playback until a real user gesture.
  const [enabled, setEnabledState] = useState(false);
  const [volume, setVolumeState] = useState(0.55);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const enabledRef = useRef(enabled);
  const volumeRef = useRef(volume);
  const contextRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const activeSourcesRef = useRef(new Set<AudioBufferSourceNode>());
  const playbackGenerationRef = useRef(0);
  const buffersRef = useRef<Partial<Record<SoundCue, AudioBuffer>>>({});
  const bufferPromisesRef = useRef<Partial<Record<SoundCue, Promise<AudioBuffer | null>>>>({});
  const fallbackAudioRef = useRef<Partial<Record<SoundCue, HTMLAudioElement>>>({});
  const submittedHashesRef = useRef(new Set<string>());
  const queuedFailuresRef = useRef<Array<"wallet-failure" | "tx-rejected" | "tx-failed">>([]);
  const failureTimerRef = useRef<number | null>(null);

  enabledRef.current = enabled;
  volumeRef.current = volume;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PREFERENCE_KEY);
      if (saved) {
        const preferences = JSON.parse(saved) as { enabled?: unknown; volume?: unknown };
        if (typeof preferences.enabled === "boolean") {
          enabledRef.current = preferences.enabled;
          setEnabledState(preferences.enabled);
        }
        if (typeof preferences.volume === "number" && Number.isFinite(preferences.volume)) {
          const restoredVolume = Math.min(1, Math.max(0, preferences.volume));
          volumeRef.current = restoredVolume;
          setVolumeState(restoredVolume);
        }
      }
    } catch {
      // Storage can be unavailable in private browsing; audio still works for this session.
    } finally {
      setPreferencesLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      window.localStorage.setItem(PREFERENCE_KEY, JSON.stringify({ enabled, volume }));
    } catch {
      // Keep the live controls usable if storage is blocked or full.
    }
  }, [enabled, volume, preferencesLoaded]);

  const getAudioContext = useCallback(() => {
    if (contextRef.current) return contextRef.current;
    const audioWindow = window as typeof window & { webkitAudioContext?: typeof AudioContext };
    const Context = window.AudioContext ?? audioWindow.webkitAudioContext;
    if (!Context) return null;
    try {
      const context = new Context();
      const gain = context.createGain();
      gain.gain.value = enabledRef.current ? volumeRef.current : 0;
      gain.connect(context.destination);
      masterGainRef.current = gain;
      contextRef.current = context;
      return context;
    } catch {
      return null;
    }
  }, []);

  const loadCue = useCallback((cue: SoundCue): Promise<AudioBuffer | null> => {
    if (buffersRef.current[cue]) return Promise.resolve(buffersRef.current[cue] ?? null);
    if (bufferPromisesRef.current[cue]) return bufferPromisesRef.current[cue] ?? Promise.resolve(null);
    const context = getAudioContext();
    if (!context) return Promise.resolve(null);

    const pending = fetch(SOUND_PATHS[cue], { cache: "force-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(`Audio load failed: ${cue}`);
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data.slice(0)))
      .then((buffer) => {
        buffersRef.current[cue] = buffer;
        return buffer;
      })
      .catch(() => null)
      .finally(() => {
        // Failed fetch/decode attempts must not poison this cue for the entire session.
        delete bufferPromisesRef.current[cue];
      });
    bufferPromisesRef.current[cue] = pending;
    return pending;
  }, [getAudioContext]);

  const playFallback = useCallback((cue: SoundCue) => {
    if (!enabledRef.current || volumeRef.current <= 0) return;
    try {
      const audio = fallbackAudioRef.current[cue] ?? new Audio(SOUND_PATHS[cue]);
      fallbackAudioRef.current[cue] = audio;
      audio.volume = volumeRef.current;
      audio.currentTime = 0;
      void audio.play().catch(() => undefined);
    } catch {
      // Audio is optional; keep gameplay and wallet flows working if media playback is unavailable.
    }
  }, []);

  const playCue = useCallback((cue: SoundCue) => {
    if (!enabledRef.current || volumeRef.current <= 0 || typeof window === "undefined") return;
    const generation = playbackGenerationRef.current;
    const context = getAudioContext();

    if (!context) {
      playFallback(cue);
      return;
    }

    void (async () => {
      try {
        if (context.state === "suspended") await context.resume();
        const buffer = await loadCue(cue);
        if (!enabledRef.current || volumeRef.current <= 0 || generation !== playbackGenerationRef.current) return;
        if (!buffer) {
          playFallback(cue);
          return;
        }
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(masterGainRef.current!);
        activeSourcesRef.current.add(source);
        source.onended = () => {
          activeSourcesRef.current.delete(source);
          source.disconnect();
        };
        source.start();
      } catch {
        if (generation === playbackGenerationRef.current) playFallback(cue);
      }
    })();
  }, [getAudioContext, loadCue, playFallback]);

  const stopPlayback = useCallback(() => {
    playbackGenerationRef.current += 1;
    for (const source of activeSourcesRef.current) {
      try { source.stop(); } catch { /* A source can finish just before mute. */ }
    }
    activeSourcesRef.current.clear();
    for (const audio of Object.values(fallbackAudioRef.current)) {
      audio.pause();
      audio.currentTime = 0;
    }
    if (failureTimerRef.current !== null) window.clearTimeout(failureTimerRef.current);
    failureTimerRef.current = null;
    queuedFailuresRef.current = [];
  }, []);

  const setEnabled = useCallback((nextEnabled: boolean) => {
    enabledRef.current = nextEnabled;
    if (masterGainRef.current) masterGainRef.current.gain.value = nextEnabled ? volumeRef.current : 0;
    if (!nextEnabled) stopPlayback();
    setEnabledState(nextEnabled);
    // The activating control also plays a short chess cue, so the user can verify sound immediately.
    if (nextEnabled) playCue("chess-move");
  }, [playCue, stopPlayback]);

  const setVolume = useCallback((nextVolume: number) => {
    const normalized = Number.isFinite(nextVolume) ? Math.min(1, Math.max(0, nextVolume)) : 0;
    volumeRef.current = normalized;
    if (masterGainRef.current) masterGainRef.current.gain.value = enabledRef.current ? normalized : 0;
    for (const audio of Object.values(fallbackAudioRef.current)) audio.volume = normalized;
    if (normalized === 0) stopPlayback();
    setVolumeState(normalized);
  }, [stopPlayback]);

  const queueFailure = useCallback((cue: "wallet-failure" | "tx-rejected" | "tx-failed") => {
    queuedFailuresRef.current.push(cue);
    if (failureTimerRef.current !== null) window.clearTimeout(failureTimerRef.current);
    failureTimerRef.current = window.setTimeout(() => {
      const selected = queuedFailuresRef.current.reduce((best, candidate) => FAILURE_PRIORITY[candidate] > FAILURE_PRIORITY[best] ? candidate : best);
      queuedFailuresRef.current = [];
      failureTimerRef.current = null;
      playCue(selected);
    }, 0);
  }, [playCue]);

  const playGameplay = useCallback((cue: Extract<SoundCue, `chess-${string}`>) => playCue(cue), [playCue]);

  const playWallet = useCallback((cue: "connected" | "failure") => {
    if (cue === "connected") playCue("wallet-connected");
    else queueFailure("wallet-failure");
  }, [playCue, queueFailure]);

  const playTransactionStatus = useCallback((status: TransactionStatusSound, transactionHash?: string) => {
    if (status === "pending") {
      if (!isValidTransactionHash(transactionHash)) return;
      const normalizedHash = transactionHash.toLowerCase();
      if (submittedHashesRef.current.has(normalizedHash)) return;
      submittedHashesRef.current.add(normalizedHash);
      playCue("tx-pending");
      return;
    }
    if (status === "rejected") {
      queueFailure("tx-rejected");
      return;
    }
    if (isValidTransactionHash(transactionHash)) queueFailure("tx-failed");
  }, [playCue, queueFailure]);

  // The demo has no transaction call site. Never call this for previews, wallet prompts,
  // submitted transactions, RPC acknowledgements or websocket updates; pass finalized receipt evidence only.
  const playFinancialConfirmation = useCallback((event: FinancialSoundEvent, evidence: PolygonFinalityEvidence) => {
    if (!hasPolygonFinality(evidence)) return;
    const cue: Record<FinancialSoundEvent, SoundCue> = {
      "deposit-confirmed": "tx-deposit-confirmed",
      "withdraw-confirmed": "tx-withdraw-confirmed",
      "funds-received": "tx-funds-received",
    };
    playCue(cue[event]);
  }, [playCue]);

  useEffect(() => {
    const handleFirstGesture = () => {
      const context = contextRef.current;
      if (enabledRef.current && context?.state === "suspended") void context.resume().catch(() => undefined);
    };
    document.addEventListener("pointerdown", handleFirstGesture, { passive: true });
    document.addEventListener("keydown", handleFirstGesture);
    return () => {
      document.removeEventListener("pointerdown", handleFirstGesture);
      document.removeEventListener("keydown", handleFirstGesture);
    };
  }, []);

  const value = useMemo<SoundContextValue>(() => ({
    enabled,
    volume,
    setEnabled,
    setVolume,
    playGameplay,
    playWallet,
    playTransactionStatus,
    playFinancialConfirmation,
  }), [enabled, volume, setEnabled, setVolume, playGameplay, playWallet, playTransactionStatus, playFinancialConfirmation]);

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSounds() {
  const value = useContext(SoundContext);
  if (!value) throw new Error("useSounds must be used inside SoundProvider");
  return value;
}
