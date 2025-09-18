'use client';

import React, { useState } from 'react';
import { ParsedIntent } from '../types/common';

interface SecurityConfirmationProps {
  intent: ParsedIntent;
  onConfirm: (confirmed: boolean) => void;
  onCancel: () => void;
}

export const SecurityConfirmation: React.FC<SecurityConfirmationProps> = ({
  intent,
  onConfirm,
  onCancel
}) => {
  const [isProcessing, setIsProcessing] = useState(false);

  const handleConfirm = async () => {
    setIsProcessing(true);
    try {
      await onConfirm(true);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCancel = () => {
    onConfirm(false);
  };

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'high':
        return 'text-red-600 bg-red-50 border-red-200';
      case 'medium':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'low':
        return 'text-green-600 bg-green-50 border-green-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getRiskIcon = (risk: string) => {
    switch (risk) {
      case 'high':
        return '⚠️';
      case 'medium':
        return '⚡';
      case 'low':
        return '✅';
      default:
        return 'ℹ️';
    }
  };

  const formatActions = (actions: any[]) => {
    return actions.map((action, index) => (
      <div key={index} className="flex items-center space-x-2 text-sm">
        <span className="w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-xs font-semibold">
          {index + 1}
        </span>
        <span className="text-gray-700">{action.description}</span>
      </div>
    ));
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-2xl font-bold text-gray-800">Security Confirmation Required</h3>
            <button
              onClick={onCancel}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Risk Assessment */}
          <div className={`p-4 rounded-lg border-2 mb-6 ${getRiskColor(intent.risk_assessment)}`}>
            <div className="flex items-center space-x-3">
              <span className="text-2xl">{getRiskIcon(intent.risk_assessment)}</span>
              <div>
                <h4 className="font-semibold text-lg">
                  {intent.risk_assessment.charAt(0).toUpperCase() + intent.risk_assessment.slice(1)} Risk Action
                </h4>
                <p className="text-sm opacity-80">
                  This action requires additional confirmation due to its risk level.
                </p>
              </div>
            </div>
          </div>

          {/* Intent Details */}
          <div className="space-y-4 mb-6">
            <div>
              <h4 className="font-semibold text-gray-700 mb-2">Command Description:</h4>
              <p className="text-gray-600 bg-gray-50 p-3 rounded-lg">
                {intent.description}
              </p>
            </div>

            <div>
              <h4 className="font-semibold text-gray-700 mb-2">Actions to be performed:</h4>
              <div className="space-y-2">
                {formatActions(intent.actions)}
              </div>
            </div>

            {intent.expected_results && intent.expected_results.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-700 mb-2">Expected Results:</h4>
                <ul className="list-disc list-inside space-y-1 text-gray-600">
                  {intent.expected_results.map((result, index) => (
                    <li key={index}>{result}</li>
                  ))}
                </ul>
              </div>
            )}

            {intent.context_requirements && intent.context_requirements.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-700 mb-2">Requirements:</h4>
                <ul className="list-disc list-inside space-y-1 text-gray-600">
                  {intent.context_requirements.map((requirement, index) => (
                    <li key={index}>{requirement}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Security Notice */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div className="flex items-start space-x-3">
              <span className="text-blue-500 text-xl">🔒</span>
              <div>
                <h4 className="font-semibold text-blue-800 mb-1">Security Notice</h4>
                <p className="text-blue-700 text-sm">
                  This action will be logged and monitored for security purposes. 
                  All financial transactions are subject to additional verification and compliance checks.
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex space-x-4">
            <button
              onClick={handleCancel}
              className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-semibold"
              disabled={isProcessing}
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              disabled={isProcessing}
              className={`flex-1 px-6 py-3 rounded-lg font-semibold transition-colors ${
                isProcessing
                  ? 'bg-gray-400 text-white cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              {isProcessing ? (
                <div className="flex items-center justify-center space-x-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  <span>Processing...</span>
                </div>
              ) : (
                'Confirm & Proceed'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
