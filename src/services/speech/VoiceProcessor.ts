import { ASRService } from './ASRService';
import { TTSService } from '../feedback/TTSService';
import { VoiceProcessorConfig, VoiceStatus, TranscriptionResult, AutomationResult } from '../../types/voice';
import { ParsedIntent } from '../../types/common';
import { createServicesConfig } from '../../config/services';

export class VoiceProcessor {
  private asrService: ASRService;
  private ttsService: TTSService;
  private config: VoiceProcessorConfig;
  private isListening: boolean = false;
  private isInitialized: boolean = false;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array | null = null;
  private animationId: number | null = null;

  constructor(config: VoiceProcessorConfig) {
    this.config = config;
    const servicesConfig = createServicesConfig();
    
    this.asrService = new ASRService({
      apiKey: servicesConfig.deepgram.apiKey,
      model: servicesConfig.deepgram.model,
      language: servicesConfig.deepgram.language,
      keywords: servicesConfig.deepgram.keywords,
      redact: servicesConfig.deepgram.redact
    });

    this.ttsService = new TTSService({
      apiKey: servicesConfig.elevenlabs.apiKey,
      model: servicesConfig.elevenlabs.model,
      voiceId: servicesConfig.elevenlabs.voiceId,
      stability: servicesConfig.elevenlabs.stability,
      similarityBoost: servicesConfig.elevenlabs.similarityBoost
    });
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Initialize audio context
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      // Initialize TTS service
      await this.ttsService.initialize();

      // Initialize ASR streaming connection
      await this.asrService.initializeStreamingConnection(
        this.handleTranscript.bind(this),
        this.handleError.bind(this)
      );

      this.isInitialized = true;
      this.updateStatus({ status: 'idle', message: 'Voice processor ready' });
    } catch (error) {
      console.error('Failed to initialize voice processor:', error);
      this.handleError(error as Error);
    }
  }

  async startListening(): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('Voice processor not initialized');
    }

    if (this.isListening) {
      console.warn('Already listening');
      return;
    }

    try {
      // Request microphone access
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 44100,
          channelCount: 1
        }
      });

      // Set up audio processing
      await this.setupAudioProcessing();

      this.isListening = true;
      this.updateStatus({ 
        status: 'listening', 
        message: 'Listening for voice commands...' 
      });

      // Start audio visualization
      this.startAudioVisualization();

    } catch (error) {
      console.error('Failed to start listening:', error);
      this.handleError(new Error(`Microphone access denied: ${error.message}`));
    }
  }

  async stopListening(): Promise<void> {
    if (!this.isListening) return;

    try {
      // Stop audio stream
      if (this.mediaStream) {
        this.mediaStream.getTracks().forEach(track => track.stop());
        this.mediaStream = null;
      }

      // Stop audio visualization
      this.stopAudioVisualization();

      // Close ASR connection
      this.asrService.closeConnection();

      this.isListening = false;
      this.updateStatus({ 
        status: 'idle', 
        message: 'Stopped listening' 
      });

    } catch (error) {
      console.error('Failed to stop listening:', error);
      this.handleError(error as Error);
    }
  }

  async executeConfirmedIntent(intent: ParsedIntent): Promise<AutomationResult> {
    // This would be implemented to execute the confirmed intent
    // For now, return a mock result
    return {
      success: true,
      results: [],
      executionTime: 1000,
      actionsCompleted: intent.actions.length
    };
  }

  cleanup(): void {
    this.stopListening();
    
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }

    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  private async setupAudioProcessing(): Promise<void> {
    if (!this.audioContext || !this.mediaStream) return;

    const source = this.audioContext.createMediaStreamSource(this.mediaStream);
    this.analyser = this.audioContext.createAnalyser();
    
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.8;
    
    source.connect(this.analyser);
    this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    // Start processing audio data
    this.processAudioData();
  }

  private processAudioData(): void {
    if (!this.analyser || !this.dataArray || !this.isListening) return;

    this.analyser.getByteFrequencyData(this.dataArray);
    
    // Send audio data to ASR service
    this.sendAudioToASR();

    // Continue processing
    this.animationId = requestAnimationFrame(() => this.processAudioData());
  }

  private async sendAudioToASR(): Promise<void> {
    if (!this.mediaStream || !this.audioContext) return;

    try {
      // Convert audio to the format expected by Deepgram
      const audioBuffer = await this.audioContext.decodeAudioData(
        await this.mediaStream.getAudioTracks()[0].getSettings()
      );
      
      // Convert to ArrayBuffer
      const arrayBuffer = audioBuffer.getChannelData(0).buffer;
      this.asrService.sendAudio(arrayBuffer);
    } catch (error) {
      console.error('Failed to send audio to ASR:', error);
    }
  }

  private startAudioVisualization(): void {
    // Audio visualization is handled by the AudioVisualizer component
    // This method can be used for additional processing if needed
  }

  private stopAudioVisualization(): void {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  private handleTranscript(result: TranscriptionResult): void {
    this.config.onTranscriptUpdate(result.text, result.confidence);
    
    if (result.isFinal && result.confidence > 0.7) {
      this.updateStatus({ 
        status: 'processing', 
        message: 'Processing your command...' 
      });
      
      // Process the final transcript
      this.processFinalTranscript(result);
    }
  }

  private async processFinalTranscript(result: TranscriptionResult): Promise<void> {
    try {
      // This would integrate with the intent parser and browser automation
      // For now, create a mock result
      const mockResult: AutomationResult = {
        success: true,
        results: [],
        executionTime: 1000,
        actionsCompleted: 0,
        requiresConfirmation: false
      };

      this.config.onResult(mockResult);
      this.updateStatus({ 
        status: 'idle', 
        message: 'Command processed successfully' 
      });

    } catch (error) {
      this.handleError(error as Error);
    }
  }

  private handleError(error: Error): void {
    console.error('Voice processor error:', error);
    this.updateStatus({ 
      status: 'error', 
      message: error.message 
    });
    this.config.onError(error);
  }

  private updateStatus(status: VoiceStatus): void {
    this.config.onStatusUpdate(status);
  }
}
