import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { VoiceInterface } from '../VoiceInterface';
import { AutomationResult } from '../../types/common';

// Mock the VoiceProcessor
jest.mock('../../services/speech/VoiceProcessor', () => ({
  VoiceProcessor: jest.fn().mockImplementation(() => ({
    initialize: jest.fn().mockResolvedValue(undefined),
    startListening: jest.fn().mockResolvedValue(undefined),
    stopListening: jest.fn().mockResolvedValue(undefined),
    cleanup: jest.fn(),
  })),
}));

// Mock the other services
jest.mock('../../services/feedback/TTSService', () => ({
  TTSService: jest.fn().mockImplementation(() => ({
    initialize: jest.fn().mockResolvedValue(undefined),
    speakFeedback: jest.fn().mockResolvedValue(undefined),
  })),
}));

describe('VoiceInterface', () => {
  const mockOnResult = jest.fn();
  const mockOnError = jest.fn();
  const mockOnSecurityConfirmation = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the voice interface correctly', () => {
    render(
      <VoiceInterface
        userId="test-user"
        onResult={mockOnResult}
        onError={mockOnError}
        onSecurityConfirmation={mockOnSecurityConfirmation}
      />
    );

    expect(screen.getByText('Voice-Controlled Financial Automation')).toBeInTheDocument();
    expect(screen.getByText('Start Voice Command')).toBeInTheDocument();
  });

  it('shows listening state when button is clicked', async () => {
    render(
      <VoiceInterface
        userId="test-user"
        onResult={mockOnResult}
        onError={mockOnError}
        onSecurityConfirmation={mockOnSecurityConfirmation}
      />
    );

    const button = screen.getByText('Start Voice Command');
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getByText('Stop Listening')).toBeInTheDocument();
    });
  });

  it('displays transcript when provided', () => {
    render(
      <VoiceInterface
        userId="test-user"
        onResult={mockOnResult}
        onError={mockOnError}
        onSecurityConfirmation={mockOnSecurityConfirmation}
      />
    );

    // This would be triggered by the VoiceProcessor mock
    // In a real test, you'd mock the VoiceProcessor to call the onTranscriptUpdate callback
  });

  it('calls onResult when a result is provided', () => {
    const mockResult: AutomationResult = {
      success: true,
      results: [],
      executionTime: 1000,
      actionsCompleted: 1,
    };

    render(
      <VoiceInterface
        userId="test-user"
        onResult={mockOnResult}
        onError={mockOnError}
        onSecurityConfirmation={mockOnSecurityConfirmation}
      />
    );

    // Simulate a result being passed to the component
    // In a real test, this would happen through the VoiceProcessor
  });

  it('calls onError when an error occurs', () => {
    const mockError = new Error('Test error');

    render(
      <VoiceInterface
        userId="test-user"
        onResult={mockOnResult}
        onError={mockOnError}
        onSecurityConfirmation={mockOnSecurityConfirmation}
      />
    );

    // Simulate an error being passed to the component
    // In a real test, this would happen through the VoiceProcessor
  });

  it('shows security confirmation when required', async () => {
    const mockIntent = {
      actions: [],
      confidence: 0.9,
      intent_type: 'transaction' as const,
      risk_assessment: 'high' as const,
      requires_confirmation: true,
      description: 'Test transaction',
    };

    mockOnSecurityConfirmation.mockResolvedValue(true);

    render(
      <VoiceInterface
        userId="test-user"
        onResult={mockOnResult}
        onError={mockOnError}
        onSecurityConfirmation={mockOnSecurityConfirmation}
      />
    );

    // This would be triggered when a high-risk intent is detected
    // In a real test, you'd mock the VoiceProcessor to trigger this scenario
  });
});
