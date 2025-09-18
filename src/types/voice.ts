export interface VoiceStatus {
  status: 'idle' | 'listening' | 'processing' | 'executing' | 'error';
  message?: string;
  confidence?: number;
  transcript?: string;
}

export interface TranscriptionResult {
  text: string;
  confidence: number;
  isFinal: boolean;
  words?: WordTiming[];
  provider: 'deepgram' | 'whisper-local' | 'web-speech';
  timestamp: Date;
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
  confidence: number;
}

export interface VoiceProcessorConfig {
  userId: string;
  onStatusUpdate: (status: VoiceStatus) => void;
  onTranscriptUpdate: (text: string, confidence: number) => void;
  onResult: (result: AutomationResult) => void;
  onError: (error: Error) => void;
}

export interface AudioCaptureConfig {
  sampleRate: number;
  channels: number;
  bufferSize: number;
  enableNoiseSuppression: boolean;
  enableEchoCancellation: boolean;
}

export interface VADConfig {
  threshold: number;
  minSpeechDuration: number;
  maxSilenceDuration: number;
  preSpeechPadding: number;
  postSpeechPadding: number;
}

export interface VoiceCommand {
  transcript: string;
  confidence: number;
  timestamp: Date;
  sessionId: string;
  userId: string;
}

export interface VoiceResponse {
  text: string;
  audioUrl?: string;
  confidence: number;
  timestamp: Date;
  isFinal: boolean;
}

export interface AutomationResult {
  success: boolean;
  results?: any[];
  extractedData?: Record<string, any>;
  screenshot?: string;
  executionTime: number;
  actionsCompleted: number;
  error?: string;
  partialResults?: any[];
  recoveryOptions?: any[];
  requiresConfirmation?: boolean;
  intent?: any;
  securityValidation?: any;
  transcription?: TranscriptionResult;
}

export interface ParsedIntent {
  actions: any[];
  confidence: number;
  intent_type: 'navigation' | 'transaction' | 'data_extraction' | 'analysis' | 'authentication';
  risk_assessment: 'low' | 'medium' | 'high';
  requires_confirmation: boolean;
  expected_results?: string[];
  context_requirements?: string[];
  description: string;
  estimated_duration?: number;
  dependencies?: string[];
}
