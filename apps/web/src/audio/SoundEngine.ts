import { voiceClipFile, type VoiceClipRef } from './voice-clip.ts';

export interface AudioChannelSettings {
  master: number;
  sfx: number;
  music: number;
  muted: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioChannelSettings = {
  master: 0.8,
  sfx: 0.9,
  music: 0.4,
  muted: false
};

interface NoteStep {
  freq: number;
  durationSec: number;
  type: OscillatorType;
}

const STAGE_MELODIES: Record<1 | 2 | 3, readonly number[]> = {
  1: [
    261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 392.0, 349.23, 392.0, 440.0, 493.88, 440.0,
    349.23, 392.0, 440.0, 392.0
  ],
  2: [
    293.66, 369.99, 440.0, 369.99, 329.63, 415.3, 493.88, 415.3, 440.0, 493.88, 554.37, 493.88,
    415.3, 466.16, 523.25, 466.16
  ],
  3: [
    329.63, 440.0, 523.25, 493.88, 392.0, 440.0, 587.33, 523.25, 392.0, 523.25, 659.25, 587.33,
    493.88, 523.25, 698.46, 659.25
  ]
};

const SPEECH_LANG: Record<string, string> = {
  'es-UY': 'es-UY',
  en: 'en',
  'pt-BR': 'pt-BR',
  fr: 'fr',
  it: 'it',
  de: 'de',
  ru: 'ru',
  'zh-Hans': 'zh-CN',
  uk: 'uk'
};

function noteSteps(parts: ReadonlyArray<readonly [number, number, OscillatorType]>): NoteStep[] {
  return parts.map(([freq, durationSec, type]) => ({ freq, durationSec, type }));
}

/**
 * Procedural Web Audio API synthesizer + 3-stage arcade loop (CAP-09).
 * Works 100% offline with zero external audio dependencies and unlocks on first gesture.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioChannelSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private musicTimerId: number | null = null;
  private musicStage: 1 | 2 | 3 = 1;
  private musicStepIndex = 0;
  private musicPlaying = false;
  private musicPaused = false;
  private speechPrimed = false;
  private speechToken = 0;
  private voiceAudio: HTMLAudioElement | null = null;
  private voiceFilesPromise: Promise<ReadonlySet<string>> | null = null;
  private readonly cueVariant = new Map<string, number>();

  getSettings(): AudioChannelSettings {
    return { ...this.settings };
  }

  applySettings(next: AudioChannelSettings): void {
    this.settings = {
      master: Math.max(0, Math.min(1, next.master)),
      sfx: Math.max(0, Math.min(1, next.sfx)),
      music: Math.max(0, Math.min(1, next.music)),
      muted: next.muted
    };
    if (this.speechSilenced()) {
      this.cancelSpeech();
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      try {
        this.ctx = new AudioCtor();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Ignore autoplay policy rejection until next user gesture
      });
    }
    this.primeSpeech();
  }

  speak(text: string, locale: string, clip?: VoiceClipRef): void {
    if (typeof window === 'undefined') return;
    if (this.speechSilenced()) {
      this.cancelSpeech();
      return;
    }
    const clipped = text.replace(/\s+/g, ' ').trim().slice(0, 140);
    if (!clipped) return;
    this.stopVoiceAudio();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    const token = ++this.speechToken;
    if (locale === 'es-UY' && clip) {
      void this.playVoiceFileOrSynth(voiceClipFile(clip.group, clip.variantIndex), clipped, locale, token);
      return;
    }
    this.speakSynth(clipped, locale, token);
  }

  cancelSpeech(): void {
    this.speechToken += 1;
    this.stopVoiceAudio();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  private async playVoiceFileOrSynth(
    file: string,
    text: string,
    locale: string,
    token: number
  ): Promise<void> {
    const files = await this.loadVoiceFiles();
    if (token !== this.speechToken || this.speechSilenced()) return;
    if (!files.has(file)) {
      this.speakSynth(text, locale, token);
      return;
    }
    const audio = new Audio(`./assets/voice/es-UY/${file}`);
    audio.preload = 'auto';
    audio.volume = Math.max(0, Math.min(1, this.settings.master));
    this.voiceAudio = audio;
    try {
      await audio.play();
    } catch {
      if (token !== this.speechToken || this.speechSilenced() || this.voiceAudio !== audio) return;
      this.stopVoiceAudio();
      this.speakSynth(text, locale, token);
    }
  }

  private loadVoiceFiles(): Promise<ReadonlySet<string>> {
    if (!this.voiceFilesPromise) {
      this.voiceFilesPromise = fetch('./assets/voice/es-UY/index.json')
        .then((response) => (response.ok ? response.json() : { files: [] }))
        .then((doc: unknown) => voiceFileSet(doc))
        .catch(() => new Set<string>());
    }
    return this.voiceFilesPromise;
  }

  private stopVoiceAudio(): void {
    const audio = this.voiceAudio;
    this.voiceAudio = null;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  private speakSynth(text: string, locale: string, token: number): void {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const synth = window.speechSynthesis;
    const lang = SPEECH_LANG[locale] ?? 'es-UY';
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    const voice = pickSpeechVoice(synth.getVoices(), lang);
    if (voice) utter.voice = voice;
    // Chrome drops speak() issued in the same turn as cancel().
    synth.cancel();
    window.setTimeout(() => {
      if (token !== this.speechToken || this.speechSilenced()) return;
      synth.speak(utter);
    }, 40);
  }

  playCue(cueId: string | undefined): void {
    if (!cueId || this.settings.muted || this.settings.master <= 0 || this.settings.sfx <= 0) {
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') {
      return;
    }

    const sfxGain = this.settings.master * this.settings.sfx * 0.22;
    if (sfxGain <= 0.001) return;

    const pattern = this.patternForCue(cueId);
    let offset = 0;
    for (const step of pattern) {
      this.scheduleTone(step.freq, step.durationSec, step.type, sfxGain, offset);
      offset += step.durationSec * 0.85;
    }
  }

  setMusicStage(stage: 1 | 2 | 3): void {
    if (this.musicStage === stage) return;
    this.musicStage = stage;
    if (this.musicPlaying && !this.musicPaused) {
      this.restartMusicInterval();
    }
  }

  startMusic(stage: 1 | 2 | 3 = 1): void {
    this.musicStage = stage;
    this.musicPlaying = true;
    this.musicPaused = false;
    this.restartMusicInterval();
  }

  setMusicPaused(paused: boolean): void {
    this.musicPaused = paused;
    if (!this.musicPlaying) return;
    if (paused) {
      this.clearMusicInterval();
    } else {
      this.restartMusicInterval();
    }
  }

  stopMusic(): void {
    this.musicPlaying = false;
    this.musicPaused = false;
    this.musicStepIndex = 0;
    this.clearMusicInterval();
  }

  private restartMusicInterval(): void {
    this.clearMusicInterval();
    if (typeof window === 'undefined') return;
    const intervalMs = this.musicStage === 1 ? 360 : this.musicStage === 2 ? 290 : 235;
    this.musicTimerId = window.setInterval(() => {
      this.tickMusicNote();
    }, intervalMs);
  }

  private clearMusicInterval(): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private tickMusicNote(): void {
    if (
      !this.musicPlaying ||
      this.musicPaused ||
      this.settings.muted ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const gain = this.settings.master * this.settings.music * 0.08;
    if (gain <= 0.001) return;

    const melody = STAGE_MELODIES[this.musicStage];
    const freq = melody[this.musicStepIndex % melody.length] ?? 261.63;
    this.musicStepIndex += 1;
    this.scheduleTone(freq, 0.14, 'triangle', gain, 0);
  }

  private scheduleTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec: number
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private speechSilenced(): boolean {
    return this.settings.muted || this.settings.master <= 0 || this.settings.sfx <= 0;
  }

  private primeSpeech(): void {
    if (this.speechPrimed || typeof window === 'undefined' || !window.speechSynthesis) return;
    this.speechPrimed = true;
    const synth = window.speechSynthesis;
    synth.getVoices();
    synth.addEventListener('voiceschanged', () => {
      synth.getVoices();
    });
    const warmup = new SpeechSynthesisUtterance('\u200b');
    warmup.volume = 0;
    warmup.rate = 2;
    synth.speak(warmup);
  }

  private patternForCue(cueId: string): NoteStep[] {
    const options = this.patternOptions(cueId);
    const first = options[0] ?? [{ freq: 587.33, durationSec: 0.07, type: 'sine' as const }];
    if (options.length < 2) return first;
    const n = this.cueVariant.get(cueId) ?? 0;
    this.cueVariant.set(cueId, n + 1);
    return options[n % options.length] ?? first;
  }

  private patternOptions(cueId: string): NoteStep[][] {
    switch (cueId) {
      case 'sfx.food.collect':
        return [
          noteSteps([
            [523.25, 0.08, 'sine'],
            [659.25, 0.11, 'sine']
          ]),
          noteSteps([
            [659.25, 0.05, 'triangle'],
            [783.99, 0.05, 'triangle'],
            [1046.5, 0.1, 'sine']
          ]),
          noteSteps([
            [392, 0.07, 'sine'],
            [523.25, 0.09, 'sine'],
            [659.25, 0.14, 'sine']
          ])
        ];
      case 'sfx.food.avoid':
        return [
          noteSteps([
            [440, 0.06, 'triangle'],
            [587.33, 0.09, 'triangle']
          ]),
          noteSteps([
            [349.23, 0.05, 'sine'],
            [440, 0.05, 'sine'],
            [523.25, 0.1, 'triangle']
          ]),
          noteSteps([
            [587.33, 0.12, 'triangle'],
            [440, 0.08, 'triangle']
          ])
        ];
      case 'sfx.food.error':
        return [
          noteSteps([
            [220, 0.11, 'sawtooth'],
            [164.81, 0.16, 'sawtooth']
          ]),
          noteSteps([
            [196, 0.07, 'square'],
            [146.83, 0.07, 'square'],
            [110, 0.14, 'sawtooth']
          ]),
          noteSteps([
            [246.94, 0.14, 'triangle'],
            [185, 0.18, 'sawtooth']
          ])
        ];
      case 'sfx.food.inspect':
        return [
          noteSteps([
            [493.88, 0.08, 'triangle'],
            [659.25, 0.1, 'triangle']
          ]),
          noteSteps([
            [523.25, 0.05, 'sine'],
            [659.25, 0.05, 'sine'],
            [783.99, 0.09, 'triangle']
          ]),
          noteSteps([
            [440, 0.12, 'triangle'],
            [554.37, 0.08, 'sine']
          ])
        ];
      case 'sfx.food.pura':
        return [
          noteSteps([
            [523.25, 0.08, 'sine'],
            [659.25, 0.08, 'sine'],
            [783.99, 0.14, 'sine']
          ]),
          noteSteps([
            [392, 0.06, 'triangle'],
            [493.88, 0.06, 'triangle'],
            [587.33, 0.06, 'sine'],
            [783.99, 0.12, 'sine']
          ]),
          noteSteps([
            [659.25, 0.1, 'sine'],
            [880, 0.14, 'triangle']
          ])
        ];
      case 'sfx.combo.10':
        return [
          noteSteps([
            [523.25, 0.07, 'triangle'],
            [659.25, 0.07, 'triangle'],
            [783.99, 0.07, 'triangle'],
            [1046.5, 0.16, 'sine']
          ]),
          noteSteps([
            [392, 0.06, 'sine'],
            [523.25, 0.06, 'sine'],
            [659.25, 0.06, 'sine'],
            [783.99, 0.06, 'sine'],
            [1046.5, 0.14, 'triangle']
          ]),
          noteSteps([
            [659.25, 0.05, 'square'],
            [880, 0.05, 'square'],
            [1174.66, 0.16, 'sine']
          ])
        ];
      case 'sfx.character.martin.trip':
        return [
          noteSteps([
            [330, 0.07, 'square'],
            [247, 0.09, 'square'],
            [185, 0.12, 'square']
          ]),
          noteSteps([
            [277.18, 0.05, 'sawtooth'],
            [220, 0.05, 'square'],
            [164.81, 0.14, 'triangle']
          ]),
          noteSteps([
            [369.99, 0.1, 'square'],
            [196, 0.14, 'sawtooth']
          ])
        ];
      case 'sfx.character.caroina.warn':
        return [
          noteSteps([
            [587.33, 0.08, 'triangle'],
            [493.88, 0.11, 'triangle']
          ]),
          noteSteps([
            [698.46, 0.05, 'sine'],
            [587.33, 0.05, 'sine'],
            [493.88, 0.1, 'triangle']
          ]),
          noteSteps([
            [523.25, 0.12, 'triangle'],
            [659.25, 0.08, 'sine']
          ])
        ];
      case 'sfx.character.diego.rescue':
      case 'sfx.character.emma.miracle':
        return [
          noteSteps([
            [587.33, 0.09, 'sine'],
            [783.99, 0.09, 'sine'],
            [987.77, 0.16, 'sine']
          ]),
          noteSteps([
            [523.25, 0.06, 'triangle'],
            [659.25, 0.06, 'triangle'],
            [880, 0.12, 'sine']
          ]),
          noteSteps([
            [659.25, 0.08, 'sine'],
            [880, 0.08, 'sine'],
            [1046.5, 0.08, 'sine'],
            [1318.51, 0.14, 'triangle']
          ])
        ];
      case 'sfx.character.delivery':
        return [
          noteSteps([
            [392, 0.07, 'triangle'],
            [523.25, 0.07, 'triangle'],
            [659.25, 0.12, 'triangle']
          ]),
          noteSteps([
            [349.23, 0.05, 'square'],
            [440, 0.05, 'square'],
            [523.25, 0.1, 'triangle']
          ]),
          noteSteps([
            [466.16, 0.1, 'sine'],
            [622.25, 0.12, 'triangle']
          ])
        ];
      case 'sfx.round.end':
        return [
          noteSteps([
            [440, 0.1, 'triangle'],
            [554.37, 0.1, 'triangle'],
            [659.25, 0.2, 'sine']
          ])
        ];
      case 'sfx.ui.confirm':
      default:
        return [noteSteps([[587.33, 0.07, 'sine']])];
    }
  }
}

function voiceFileSet(doc: unknown): Set<string> {
  if (!doc || typeof doc !== 'object' || !('files' in doc) || !Array.isArray(doc.files)) {
    return new Set();
  }
  return new Set(doc.files.filter((name): name is string => typeof name === 'string'));
}

function pickSpeechVoice(voices: readonly SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const wanted = lang.toLowerCase();
  const prefix = wanted.split('-')[0] ?? wanted;
  const exact = voices.find((voice) => voice.lang.toLowerCase() === wanted);
  if (exact) return exact;
  const sameLanguage = voices.find((voice) => voice.lang.toLowerCase().startsWith(prefix));
  if (sameLanguage) return sameLanguage;
  if (prefix !== 'es') {
    const spanish = voices.find((voice) => voice.lang.toLowerCase().startsWith('es'));
    if (spanish) return spanish;
  }
  return voices[0] ?? null;
}
