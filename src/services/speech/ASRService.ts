import { Deepgram } from '@deepgram/sdk';
import { TranscriptionResult, WordTiming } from '../../types/voice';

interface ASRConfig {
  apiKey: string;
  model: 'nova-3' | 'nova-2' | 'base';
  language: string;
  keywords?: string[];
  redact?: string[];
}

interface StreamingConnection {
  connection: any;
  isConnected: boolean;
  onTranscript: (result: TranscriptionResult) => void;
  onError: (error: Error) => void;
}

export class ASRService {
  private deepgram: Deepgram;
  private config: ASRConfig;
  private fallbackProviders: string[] = ['whisper-local', 'web-speech'];
  private streamingConnection: StreamingConnection | null = null;

  constructor(config: ASRConfig) {
    this.config = config;
    this.deepgram = new Deepgram(config.apiKey);
  }

  async initializeStreamingConnection(
    onTranscript: (result: TranscriptionResult) => void,
    onError: (error: Error) => void
  ): Promise<void> {
    try {
      const connection = this.deepgram.transcription.live({
        model: this.config.model,
        language: this.config.language,
        smart_format: true,
        interim_results: true,
        keywords: this.config.keywords || [],
        redact: this.config.redact || [],
        numerals: true,
        punctuate: true,
        endpointing: 300,
        vad_events: true,
        diarize: false,
        multichannel: false,
        alternatives: 1,
        profanity_filter: true,
        redaction: ['pii'],
        search: [],
        replace: [],
        tag: [],
        tier: 'nova'
      });

      connection.on('transcript', (data: any) => {
        try {
          const result = data.channel?.alternatives?.[0];
          if (result?.transcript && result.confidence > 0.5) {
            const transcriptionResult: TranscriptionResult = {
              text: result.transcript,
              confidence: result.confidence,
              isFinal: data.is_final || false,
              words: result.words?.map((word: any) => ({
                word: word.word,
                start: word.start,
                end: word.end,
                confidence: word.confidence
              })) || [],
              provider: 'deepgram',
              timestamp: new Date()
            };
            onTranscript(transcriptionResult);
          }
        } catch (error) {
          console.error('Error processing transcript:', error);
          onError(new Error('Failed to process transcript'));
        }
      });

      connection.on('error', (error: any) => {
        console.error('Deepgram connection error:', error);
        onError(new Error(`Deepgram error: ${error.message || 'Unknown error'}`));
      });

      connection.on('close', () => {
        console.log('Deepgram connection closed');
      });

      this.streamingConnection = {
        connection,
        isConnected: true,
        onTranscript,
        onError
      };

    } catch (error) {
      console.error('Failed to initialize streaming connection:', error);
      throw new Error(`Failed to initialize streaming: ${error.message}`);
    }
  }

  async transcribeAudio(audioData: ArrayBuffer): Promise<TranscriptionResult> {
    try {
      // Primary: Deepgram Nova-3
      const result = await this.deepgram.transcription.preRecorded(
        audioData,
        {
          model: this.config.model,
          smart_format: true,
          numerals: true,
          keywords: this.config.keywords || [],
          redact: this.config.redact || [],
          punctuate: true,
          profanity_filter: true,
          diarize: false,
          multichannel: false,
          alternatives: 1,
          tier: 'nova'
        }
      );

      if (this.validateTranscription(result)) {
        return this.formatTranscriptionResult(result);
      }

      throw new Error('Low confidence transcription from Deepgram');
    } catch (error) {
      console.warn('Deepgram transcription failed, trying fallbacks:', error);
      // Fallback to other providers
      return await this.transcribeWithFallbacks(audioData);
    }
  }

  private async transcribeWithFallbacks(audioData: ArrayBuffer): Promise<TranscriptionResult> {
    for (const provider of this.fallbackProviders) {
      try {
        const result = await this.getProvider(provider).transcribe(audioData);
        if (this.validateTranscription(result)) {
          return result;
        }
      } catch (error) {
        console.warn(`Provider ${provider} failed:`, error);
        continue;
      }
    }
    throw new Error('All transcription providers failed');
  }

  private getProvider(provider: string): any {
    switch (provider) {
      case 'whisper-local':
        return new WhisperLocalProvider();
      case 'web-speech':
        return new WebSpeechProvider();
      default:
        throw new Error(`Unknown provider: ${provider}`);
    }
  }

  private validateTranscription(result: any): boolean {
    return result && 
           result.results?.channels?.[0]?.alternatives?.[0]?.confidence > 0.6 &&
           result.results?.channels?.[0]?.alternatives?.[0]?.transcript?.length > 0;
  }

  private formatTranscriptionResult(result: any): TranscriptionResult {
    const alternative = result.results?.channels?.[0]?.alternatives?.[0];
    return {
      text: alternative.transcript || '',
      confidence: alternative.confidence || 0,
      isFinal: true,
      words: alternative.words?.map((word: any) => ({
        word: word.word,
        start: word.start,
        end: word.end,
        confidence: word.confidence
      })) || [],
      provider: 'deepgram',
      timestamp: new Date()
    };
  }

  sendAudio(audioData: ArrayBuffer): void {
    if (this.streamingConnection?.connection && this.streamingConnection.isConnected) {
      try {
        this.streamingConnection.connection.send(audioData);
      } catch (error) {
        console.error('Failed to send audio data:', error);
        this.streamingConnection?.onError(new Error('Failed to send audio data'));
      }
    }
  }

  closeConnection(): void {
    if (this.streamingConnection?.connection) {
      try {
        this.streamingConnection.connection.finish();
        this.streamingConnection.isConnected = false;
      } catch (error) {
        console.error('Error closing connection:', error);
      }
    }
  }

  isConnected(): boolean {
    return this.streamingConnection?.isConnected || false;
  }
}

// Fallback providers
class WhisperLocalProvider {
  async transcribe(audioData: ArrayBuffer): Promise<TranscriptionResult> {
    // This would integrate with a local Whisper model
    // For now, return a mock result
    throw new Error('Whisper local provider not implemented');
  }
}

class WebSpeechProvider {
  async transcribe(audioData: ArrayBuffer): Promise<TranscriptionResult> {
    // This would use the Web Speech API as a fallback
    // For now, return a mock result
    throw new Error('Web Speech provider not implemented');
  }
}
