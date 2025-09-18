import { ElevenLabs } from 'elevenlabs';

interface TTSConfig {
  apiKey: string;
  model: string;
  voiceId: string;
  stability: number;
  similarityBoost: number;
}

export class TTSService {
  private elevenlabs: ElevenLabs;
  private config: TTSConfig;
  private isInitialized: boolean = false;
  private audioContext: AudioContext | null = null;

  constructor(config: TTSConfig) {
    this.config = config;
    this.elevenlabs = new ElevenLabs({
      apiKey: config.apiKey
    });
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Initialize audio context
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // Test the ElevenLabs connection
      await this.testConnection();
      
      this.isInitialized = true;
      console.log('TTS Service initialized successfully');
    } catch (error) {
      console.error('Failed to initialize TTS service:', error);
      throw new Error(`TTS initialization failed: ${error.message}`);
    }
  }

  async speakFeedback(text: string, priority: 'immediate' | 'normal' = 'normal'): Promise<void> {
    if (!this.isInitialized) {
      console.warn('TTS service not initialized');
      return;
    }

    try {
      // Generate speech audio
      const audioBuffer = await this.generateSpeech(text);
      
      // Play the audio
      await this.playAudio(audioBuffer);
      
    } catch (error) {
      console.error('Failed to speak feedback:', error);
      // Fallback to browser speech synthesis
      await this.fallbackSpeak(text);
    }
  }

  async generateSpeech(text: string): Promise<ArrayBuffer> {
    try {
      const response = await this.elevenlabs.generate({
        voice: this.config.voiceId,
        text: text,
        model_id: this.config.model,
        voice_settings: {
          stability: this.config.stability,
          similarity_boost: this.config.similarityBoost,
          style: 0.0,
          use_speaker_boost: true
        }
      });

      if (!response.ok) {
        throw new Error(`ElevenLabs API error: ${response.status} ${response.statusText}`);
      }

      return await response.arrayBuffer();
    } catch (error) {
      console.error('Failed to generate speech with ElevenLabs:', error);
      throw error;
    }
  }

  private async playAudio(audioBuffer: ArrayBuffer): Promise<void> {
    if (!this.audioContext) {
      throw new Error('Audio context not initialized');
    }

    try {
      const audioData = await this.audioContext.decodeAudioData(audioBuffer);
      const source = this.audioContext.createBufferSource();
      source.buffer = audioData;
      source.connect(this.audioContext.destination);
      source.start();

      // Wait for audio to finish playing
      await new Promise<void>((resolve) => {
        source.onended = () => resolve();
      });
    } catch (error) {
      console.error('Failed to play audio:', error);
      throw error;
    }
  }

  private async fallbackSpeak(text: string): Promise<void> {
    if (!('speechSynthesis' in window)) {
      console.warn('Speech synthesis not supported');
      return;
    }

    return new Promise<void>((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      utterance.volume = 0.8;

      utterance.onend = () => resolve();
      utterance.onerror = (error) => reject(error);

      speechSynthesis.speak(utterance);
    });
  }

  private async testConnection(): Promise<void> {
    try {
      // Test with a simple request
      const response = await this.elevenlabs.voices.getAll();
      if (!response.ok) {
        throw new Error(`Connection test failed: ${response.status}`);
      }
    } catch (error) {
      console.error('TTS connection test failed:', error);
      throw error;
    }
  }

  async getAvailableVoices(): Promise<any[]> {
    try {
      const response = await this.elevenlabs.voices.getAll();
      if (!response.ok) {
        throw new Error(`Failed to get voices: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Failed to get available voices:', error);
      return [];
    }
  }

  async updateVoiceSettings(settings: {
    stability?: number;
    similarityBoost?: number;
    style?: number;
    useSpeakerBoost?: boolean;
  }): Promise<void> {
    this.config = {
      ...this.config,
      ...settings
    };
  }

  isReady(): boolean {
    return this.isInitialized;
  }

  cleanup(): void {
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    this.isInitialized = false;
  }
}
