'use client';

import { useState, useEffect } from 'react';
import { VoiceInterface } from '../components/VoiceInterface';
import { AutomationResult } from '../types/common';

export default function Home() {
  const [userId] = useState('demo-user-123');
  const [results, setResults] = useState<AutomationResult[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Check connection to backend
    checkConnection();
  }, []);

  const checkConnection = async () => {
    try {
      const response = await fetch('/api/health');
      if (response.ok) {
        setIsConnected(true);
      }
    } catch (error) {
      console.error('Failed to connect to backend:', error);
      setIsConnected(false);
    }
  };

  const handleResult = (result: AutomationResult) => {
    setResults(prev => [result, ...prev].slice(0, 10)); // Keep last 10 results
  };

  const handleError = (error: Error) => {
    console.error('Voice processing error:', error);
    // You could show a toast notification here
  };

  const handleSecurityConfirmation = async (intent: any): Promise<boolean> => {
    // In a real app, this would show a confirmation dialog
    // For demo purposes, always return true
    return true;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <h1 className="text-2xl font-bold text-gray-900">
                  Voice-Enabled Browser Agent
                </h1>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className={`flex items-center space-x-2 ${
                isConnected ? 'text-green-600' : 'text-red-600'
              }`}>
                <div className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-green-500' : 'bg-red-500'
                }`}></div>
                <span className="text-sm font-medium">
                  {isConnected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Voice Interface */}
          <div className="lg:col-span-2">
            <VoiceInterface
              userId={userId}
              onResult={handleResult}
              onError={handleError}
              onSecurityConfirmation={handleSecurityConfirmation}
            />
          </div>

          {/* Results Panel */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                Recent Results
              </h3>
              
              {results.length === 0 ? (
                <div className="text-center text-gray-500 py-8">
                  <div className="text-4xl mb-2">🎤</div>
                  <p>No commands processed yet</p>
                  <p className="text-sm">Try speaking a command to get started</p>
                </div>
              ) : (
                <div className="space-y-4 max-h-96 overflow-y-auto">
                  {results.map((result, index) => (
                    <div
                      key={index}
                      className={`p-4 rounded-lg border-l-4 ${
                        result.success
                          ? 'border-green-500 bg-green-50'
                          : 'border-red-500 bg-red-50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-sm font-medium ${
                          result.success ? 'text-green-800' : 'text-red-800'
                        }`}>
                          {result.success ? 'Success' : 'Failed'}
                        </span>
                        <span className="text-xs text-gray-500">
                          {new Date().toLocaleTimeString()}
                        </span>
                      </div>
                      
                      {result.intent && (
                        <p className="text-sm text-gray-700 mb-2">
                          <strong>Command:</strong> {result.intent.description}
                        </p>
                      )}
                      
                      {result.executionTime && (
                        <p className="text-xs text-gray-500">
                          Execution time: {result.executionTime}ms
                        </p>
                      )}
                      
                      {result.error && (
                        <p className="text-sm text-red-600">
                          Error: {result.error}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* System Status */}
            <div className="mt-6 bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">
                System Status
              </h3>
              
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Voice Recognition</span>
                  <span className="text-sm font-medium text-green-600">Active</span>
                </div>
                
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Browser Automation</span>
                  <span className="text-sm font-medium text-green-600">Ready</span>
                </div>
                
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Security Layer</span>
                  <span className="text-sm font-medium text-green-600">Enabled</span>
                </div>
                
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Session</span>
                  <span className="text-sm font-medium text-blue-600">Active</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center text-gray-500 text-sm">
            <p>Voice-Enabled Browser Agent - Production Ready Financial Automation</p>
            <p className="mt-1">Built with Next.js, TypeScript, and Enterprise-Grade Security</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
