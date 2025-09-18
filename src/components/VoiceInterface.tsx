'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { VoiceProcessor } from '../services/speech/VoiceProcessor';
import { StatusDisplay } from './StatusDisplay';
import { AudioVisualizer } from './AudioVisualizer';
import { SecurityConfirmation } from './SecurityConfirmation';
import { VoiceStatus, AutomationResult, ParsedIntent } from '../types/voice';

interface VoiceInterfaceProps {
  userId: string;
  onResult: (result: AutomationResult) => void;
  onError: (error: Error) => void;
  onSecurityConfirmation?: (intent: ParsedIntent) => Promise<boolean>;
}

export const VoiceInterface: React.FC<VoiceInterfaceProps> = ({ 
  userId, 
  onResult, 
  onError,
  onSecurityConfirmation
}) => {
  const [isListening, setIsListening] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>({ status: 'idle' });
  const [transcript, setTranscript] = useState('');
  const [confidence, setConfidence] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showSecurityConfirmation, setShowSecurityConfirmation] = useState(false);
  const [pendingIntent, setPendingIntent] = useState<ParsedIntent | null>(null);
  
  const voiceProcessorRef = useRef<VoiceProcessor | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const isInitialized = useRef(false);

  const initializeVoiceProcessor = useCallback(async () => {
    if (isInitialized.current) return;
    
    try {
      voiceProcessorRef.current = new VoiceProcessor({
        userId,
        onStatusUpdate: (newStatus) => {
          setStatus(newStatus);
          if (newStatus.status === 'processing') {
            setIsProcessing(true);
          } else if (newStatus.status === 'idle') {
            setIsProcessing(false);
          }
        },
        onTranscriptUpdate: (text, conf) => {
          setTranscript(text);
          setConfidence(conf);
        },
        onResult: async (result) => {
          if (result.requiresConfirmation && onSecurityConfirmation) {
            setPendingIntent(result.intent);
            setShowSecurityConfirmation(true);
          } else {
            onResult(result);
          }
        },
        onError: (error) => {
          console.error('Voice processor error:', error);
          onError(error);
          setIsListening(false);
          setIsProcessing(false);
        }
      });
      
      await voiceProcessorRef.current.initialize();
      isInitialized.current = true;
    } catch (error) {
      console.error('Failed to initialize voice processor:', error);
      onError(error as Error);
    }
  }, [userId, onResult, onError, onSecurityConfirmation]);

  useEffect(() => {
    initializeVoiceProcessor();
    
    return () => {
      if (voiceProcessorRef.current) {
        voiceProcessorRef.current.cleanup();
      }
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, [initializeVoiceProcessor]);

  const startListening = async () => {
    if (!voiceProcessorRef.current || isListening) return;
    
    try {
      setIsListening(true);
      setTranscript('');
      setConfidence(0);
      await voiceProcessorRef.current.startListening();
    } catch (error) {
      console.error('Failed to start listening:', error);
      setIsListening(false);
      onError(error as Error);
    }
  };

  const stopListening = async () => {
    if (!voiceProcessorRef.current || !isListening) return;
    
    try {
      await voiceProcessorRef.current.stopListening();
      setIsListening(false);
    } catch (error) {
      console.error('Failed to stop listening:', error);
      onError(error as Error);
    }
  };

  const handleSecurityConfirmation = async (confirmed: boolean) => {
    setShowSecurityConfirmation(false);
    
    if (confirmed && pendingIntent && voiceProcessorRef.current) {
      try {
        const result = await voiceProcessorRef.current.executeConfirmedIntent(pendingIntent);
        onResult(result);
      } catch (error) {
        onError(error as Error);
      }
    }
    
    setPendingIntent(null);
  };

  const getButtonText = () => {
    if (isProcessing) return 'Processing...';
    if (isListening) return 'Stop Listening';
    return 'Start Voice Command';
  };

  const getButtonClass = () => {
    const baseClass = 'voice-button px-6 py-3 rounded-lg font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2';
    
    if (isProcessing) {
      return `${baseClass} bg-yellow-500 text-white cursor-not-allowed`;
    }
    
    if (isListening) {
      return `${baseClass} bg-red-500 hover:bg-red-600 text-white focus:ring-red-500`;
    }
    
    return `${baseClass} bg-blue-500 hover:bg-blue-600 text-white focus:ring-blue-500`;
  };

  return (
    <div className="voice-interface-container max-w-4xl mx-auto p-6">
      <div className="bg-white rounded-xl shadow-lg p-8">
        <h2 className="text-2xl font-bold text-gray-800 mb-6 text-center">
          Voice-Controlled Financial Automation
        </h2>
        
        <div className="flex flex-col items-center space-y-6">
          {/* Audio Controls */}
          <div className="audio-controls">
            <button
              className={getButtonClass()}
              onClick={isListening ? stopListening : startListening}
              disabled={isProcessing}
            >
              {getButtonText()}
            </button>
          </div>
          
          {/* Status Display */}
          <StatusDisplay 
            status={status}
            transcript={transcript}
            confidence={confidence}
            isProcessing={isProcessing}
          />
          
          {/* Audio Visualizer */}
          <AudioVisualizer
            isActive={isListening}
            audioStream={audioStreamRef.current}
            className="w-full max-w-md"
          />
          
          {/* Instructions */}
          <div className="text-center text-gray-600 max-w-2xl">
            <p className="mb-2">
              <strong>Try saying:</strong> "Check my portfolio balance", "Buy 100 shares of Apple", 
              "Transfer $500 to savings", or "Show me my recent transactions"
            </p>
            <p className="text-sm">
              The system will process your voice command and execute the appropriate browser actions securely.
            </p>
          </div>
        </div>
      </div>
      
      {/* Security Confirmation Modal */}
      {showSecurityConfirmation && pendingIntent && (
        <SecurityConfirmation
          intent={pendingIntent}
          onConfirm={handleSecurityConfirmation}
          onCancel={() => setShowSecurityConfirmation(false)}
        />
      )}
    </div>
  );
};
