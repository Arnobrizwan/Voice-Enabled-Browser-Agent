'use client';

import React from 'react';
import { VoiceStatus } from '../types/voice';

interface StatusDisplayProps {
  status: VoiceStatus;
  transcript: string;
  confidence: number;
  isProcessing?: boolean;
}

export const StatusDisplay: React.FC<StatusDisplayProps> = ({
  status,
  transcript,
  confidence,
  isProcessing = false
}) => {
  const getStatusColor = () => {
    switch (status.status) {
      case 'idle':
        return 'text-gray-500';
      case 'listening':
        return 'text-blue-500';
      case 'processing':
        return 'text-yellow-500';
      case 'executing':
        return 'text-purple-500';
      case 'error':
        return 'text-red-500';
      default:
        return 'text-gray-500';
    }
  };

  const getStatusIcon = () => {
    switch (status.status) {
      case 'idle':
        return '🎤';
      case 'listening':
        return '🔴';
      case 'processing':
        return '⚙️';
      case 'executing':
        return '🚀';
      case 'error':
        return '❌';
      default:
        return '🎤';
    }
  };

  const getStatusText = () => {
    if (status.message) return status.message;
    
    switch (status.status) {
      case 'idle':
        return 'Ready to listen';
      case 'listening':
        return 'Listening...';
      case 'processing':
        return 'Processing your command...';
      case 'executing':
        return 'Executing actions...';
      case 'error':
        return 'An error occurred';
      default:
        return 'Ready';
    }
  };

  const getConfidenceColor = (conf: number) => {
    if (conf >= 0.8) return 'text-green-500';
    if (conf >= 0.6) return 'text-yellow-500';
    return 'text-red-500';
  };

  const getConfidenceText = (conf: number) => {
    if (conf >= 0.8) return 'High';
    if (conf >= 0.6) return 'Medium';
    return 'Low';
  };

  return (
    <div className="status-display w-full max-w-2xl">
      {/* Main Status */}
      <div className="flex items-center justify-center space-x-3 mb-4">
        <span className="text-2xl">{getStatusIcon()}</span>
        <span className={`text-lg font-semibold ${getStatusColor()}`}>
          {getStatusText()}
        </span>
        {isProcessing && (
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-yellow-500"></div>
        )}
      </div>

      {/* Transcript Display */}
      {transcript && (
        <div className="bg-gray-50 rounded-lg p-4 mb-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Transcript:</span>
            {confidence > 0 && (
              <span className={`text-sm font-medium ${getConfidenceColor(confidence)}`}>
                {getConfidenceText(confidence)} Confidence ({Math.round(confidence * 100)}%)
              </span>
            )}
          </div>
          <p className="text-gray-800 text-lg leading-relaxed">
            "{transcript}"
          </p>
        </div>
      )}

      {/* Confidence Bar */}
      {confidence > 0 && (
        <div className="w-full bg-gray-200 rounded-full h-2 mb-4">
          <div 
            className={`h-2 rounded-full transition-all duration-300 ${
              confidence >= 0.8 ? 'bg-green-500' : 
              confidence >= 0.6 ? 'bg-yellow-500' : 'bg-red-500'
            }`}
            style={{ width: `${confidence * 100}%` }}
          ></div>
        </div>
      )}

      {/* Additional Status Message */}
      {status.message && status.status !== 'idle' && (
        <div className="text-center text-sm text-gray-600">
          {status.message}
        </div>
      )}

      {/* Error Message */}
      {status.status === 'error' && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mt-4">
          <div className="flex items-center">
            <span className="text-red-500 mr-2">⚠️</span>
            <span className="text-red-700 font-medium">Error occurred</span>
          </div>
          {status.message && (
            <p className="text-red-600 text-sm mt-1">{status.message}</p>
          )}
        </div>
      )}
    </div>
  );
};
