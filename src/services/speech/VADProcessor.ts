export interface VADConfig {
  threshold: number;
  minSpeechDuration: number;
  maxSilenceDuration: number;
  preSpeechPadding: number;
  postSpeechPadding: number;
  sampleRate: number;
  frameSize: number;
}

export interface VADEvent {
  type: 'speech_start' | 'speech_end' | 'silence_start' | 'silence_end';
  timestamp: number;
  confidence: number;
  duration?: number;
}

export class VADProcessor {
  private config: VADConfig;
  private isSpeechDetected: boolean = false;
  private speechStartTime: number = 0;
  private silenceStartTime: number = 0;
  private audioBuffer: Float32Array[] = [];
  private preSpeechBuffer: Float32Array[] = [];
  private postSpeechBuffer: Float32Array[] = [];
  private onVADEvent: (event: VADEvent) => void;

  constructor(config: VADConfig, onVADEvent: (event: VADEvent) => void) {
    this.config = config;
    this.onVADEvent = onVADEvent;
  }

  processAudioFrame(audioData: Float32Array): void {
    const energy = this.calculateEnergy(audioData);
    const isSpeech = energy > this.config.threshold;
    const currentTime = Date.now();

    if (isSpeech && !this.isSpeechDetected) {
      // Speech started
      this.isSpeechDetected = true;
      this.speechStartTime = currentTime;
      this.silenceStartTime = 0;

      // Add pre-speech padding
      this.audioBuffer = [...this.preSpeechBuffer];
      this.preSpeechBuffer = [];

      this.onVADEvent({
        type: 'speech_start',
        timestamp: currentTime,
        confidence: energy,
        duration: 0
      });

    } else if (!isSpeech && this.isSpeechDetected) {
      // Speech ended
      this.isSpeechDetected = false;
      this.silenceStartTime = currentTime;

      // Add post-speech padding
      this.postSpeechBuffer = [...this.audioBuffer.slice(-this.config.postSpeechPadding)];
      this.audioBuffer = [];

      this.onVADEvent({
        type: 'speech_end',
        timestamp: currentTime,
        confidence: energy,
        duration: currentTime - this.speechStartTime
      });

    } else if (isSpeech && this.isSpeechDetected) {
      // Continue speech
      this.audioBuffer.push(new Float32Array(audioData));

    } else if (!isSpeech && !this.isSpeechDetected) {
      // Continue silence
      this.preSpeechBuffer.push(new Float32Array(audioData));
      
      // Keep only recent silence for pre-speech padding
      if (this.preSpeechBuffer.length > this.config.preSpeechPadding) {
        this.preSpeechBuffer.shift();
      }
    }

    // Check for long silence after speech
    if (!isSpeech && this.silenceStartTime > 0) {
      const silenceDuration = currentTime - this.silenceStartTime;
      if (silenceDuration > this.config.maxSilenceDuration) {
        this.silenceStartTime = 0;
        this.onVADEvent({
          type: 'silence_end',
          timestamp: currentTime,
          confidence: energy,
          duration: silenceDuration
        });
      }
    }
  }

  private calculateEnergy(audioData: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < audioData.length; i++) {
      sum += audioData[i] * audioData[i];
    }
    return Math.sqrt(sum / audioData.length);
  }

  getAudioBuffer(): Float32Array[] {
    return this.audioBuffer;
  }

  clearBuffers(): void {
    this.audioBuffer = [];
    this.preSpeechBuffer = [];
    this.postSpeechBuffer = [];
  }

  isCurrentlyDetectingSpeech(): boolean {
    return this.isSpeechDetected;
  }

  getSpeechDuration(): number {
    if (this.isSpeechDetected) {
      return Date.now() - this.speechStartTime;
    }
    return 0;
  }

  reset(): void {
    this.isSpeechDetected = false;
    this.speechStartTime = 0;
    this.silenceStartTime = 0;
    this.clearBuffers();
  }
}

export const createDefaultVADConfig = (): VADConfig => ({
  threshold: 0.01,
  minSpeechDuration: 200, // ms
  maxSilenceDuration: 1000, // ms
  preSpeechPadding: 10, // frames
  postSpeechPadding: 5, // frames
  sampleRate: 44100,
  frameSize: 1024
});
