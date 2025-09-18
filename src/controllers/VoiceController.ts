import { Request, Response } from 'express';
import WebSocket from 'ws';
import { ASRService } from '../services/speech/ASRService';
import { IntentParser } from '../services/nlp/IntentParser';
import { BrowserAutomation } from '../services/browser/BrowserAutomation';
import { SecurityManager } from '../services/security/SecurityManager';
import { TTSService } from '../services/feedback/TTSService';
import { ContextManager } from '../services/nlp/ContextManager';
import { MonitoringService } from '../services/monitoring/MonitoringService';
import { createServicesConfig, createSecurityConfig } from '../config/services';
import { ParsedIntent, SessionContext } from '../types/common';
import { AutomationResult, TranscriptionResult } from '../types/voice';
import { UserContext } from '../types/security';

export class VoiceController {
  private asrService!: ASRService;
  private intentParser!: IntentParser;
  private browserAutomation!: BrowserAutomation;
  private securityManager!: SecurityManager;
  private ttsService!: TTSService;
  private contextManager!: ContextManager;
  private monitoring!: MonitoringService;
  private servicesConfig: any;
  private securityConfig: any;

  constructor() {
    this.servicesConfig = createServicesConfig();
    this.securityConfig = createSecurityConfig();
    this.initializeServices();
  }

  private async initializeServices(): Promise<void> {
    try {
      // Initialize ASR service
      this.asrService = new ASRService({
        apiKey: this.servicesConfig.deepgram.apiKey,
        model: this.servicesConfig.deepgram.model,
        language: this.servicesConfig.deepgram.language,
        keywords: this.servicesConfig.deepgram.keywords,
        redact: this.servicesConfig.deepgram.redact
      });

      // Initialize intent parser
      this.intentParser = new IntentParser();

      // Initialize browser automation
      this.browserAutomation = new BrowserAutomation({
        browserbaseApiKey: this.servicesConfig.browserbase.apiKey,
        browserbaseProjectId: this.servicesConfig.browserbase.projectId,
        headless: this.servicesConfig.browserbase.headless,
        viewport: this.servicesConfig.browserbase.viewport
      });

      // Initialize security manager
      this.securityManager = new SecurityManager({
        hsmEndpoint: this.securityConfig.hsmEndpoint,
        auditLogTable: 'security_events',
        maxTransactionAmount: 100000,
        requireMFAThreshold: 0.7,
        sessionTimeout: this.securityConfig.sessionTimeout,
        maxFailedAttempts: this.securityConfig.maxFailedAttempts,
        lockoutDuration: this.securityConfig.lockoutDuration
      });

      // Initialize TTS service
      this.ttsService = new TTSService({
        apiKey: this.servicesConfig.elevenlabs.apiKey,
        model: this.servicesConfig.elevenlabs.model,
        voiceId: this.servicesConfig.elevenlabs.voiceId,
        stability: this.servicesConfig.elevenlabs.stability,
        similarityBoost: this.servicesConfig.elevenlabs.similarityBoost
      });

      // Initialize context manager
      this.contextManager = new ContextManager({
        redis: {
          host: process.env.REDIS_HOST || 'localhost',
          port: parseInt(process.env.REDIS_PORT || '6379'),
          password: process.env.REDIS_PASSWORD
        },
        bedrock: {
          region: this.servicesConfig.aws.region,
          accessKeyId: this.servicesConfig.aws.accessKeyId,
          secretAccessKey: this.servicesConfig.aws.secretAccessKey
        }
      });

      // Initialize monitoring
      this.monitoring = new MonitoringService();

      // Initialize all services
      await Promise.all([
        this.asrService.initializeStreamingConnection(
          this.handleTranscript.bind(this),
          this.handleError.bind(this)
        ),
        this.intentParser,
        this.browserAutomation.initialize(),
        this.ttsService.initialize(),
        this.contextManager.initialize(),
        this.monitoring.initialize()
      ]);

      console.log('All services initialized successfully');
    } catch (error) {
      console.error('Failed to initialize services:', error);
      throw error;
    }
  }

  // REST endpoint for voice command processing
  async processVoiceCommand(req: Request, res: Response): Promise<void> {
    const { userId, audioData, sessionId } = req.body;
    
    try {
      const result = await this.executeVoiceWorkflow(userId, audioData, sessionId, req);
      res.json({ success: true, result });
    } catch (error) {
      console.error('Voice command processing failed:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message,
        recoveryOptions: this.generateRecoveryOptions(error)
      });
    }
  }

  // WebSocket handler for real-time voice streaming
  handleWebSocketConnection(ws: WebSocket, userId: string): void {
    let sessionId: string;
    let streamingConnection: any;

    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message.toString());
        
        switch (data.type) {
          case 'init':
            sessionId = await this.initializeVoiceSession(userId);
            streamingConnection = await this.asrService.initializeStreamingConnection(
              this.handleTranscript.bind(this),
              this.handleError.bind(this)
            );
            ws.send(JSON.stringify({ type: 'ready', sessionId }));
            break;
            
          case 'audio_chunk':
            if (streamingConnection) {
              streamingConnection.send(Buffer.from(data.audioData, 'base64'));
            }
            break;
            
          case 'stop_listening':
            if (streamingConnection) {
              streamingConnection.finish();
            }
            break;
            
          case 'get_status':
            const status = await this.getSessionStatus(sessionId);
            ws.send(JSON.stringify({ type: 'status', status }));
            break;
        }
      } catch (error) {
        ws.send(JSON.stringify({ 
          type: 'error', 
          error: error.message 
        }));
      }
    });

    ws.on('close', () => {
      if (streamingConnection) {
        streamingConnection.finish();
      }
      this.cleanupSession(sessionId);
    });
  }

  private async executeVoiceWorkflow(
    userId: string, 
    audioData: string, 
    sessionId: string | null,
    req: Request
  ): Promise<AutomationResult> {
    const startTime = Date.now();
    
    return await this.monitoring.trackOperation('voice_workflow', async () => {
      // 1. Get or create session context
      const context = sessionId 
        ? await this.contextManager.getContext(sessionId)
        : await this.contextManager.createSession(userId);

      // 2. Speech-to-text transcription
      const transcription = await this.asrService.transcribeAudio(
        Buffer.from(audioData, 'base64')
      );

      if (transcription.confidence < 0.7) {
        throw new LowConfidenceError('Speech recognition confidence too low');
      }

      // 3. Provide immediate feedback
      await this.ttsService.speakFeedback(
        `I heard: ${transcription.text}. Processing your request.`
      );

      // 4. Parse intent
      const intent = await this.intentParser.parseVoiceCommand(
        transcription.text,
        context
      );

      // 5. Security validation
      const securityValidation = await this.securityManager.validateFinancialAction(
        intent,
        { 
          userId, 
          sessionId: context.sessionId,
          ipAddress: req.ip || 'unknown',
          userAgent: req.get('User-Agent') || 'unknown',
          mfaVerified: false,
          riskProfile: context.riskProfile,
          transactionLimits: context.userPreferences?.securitySettings || {},
          lastActivity: context.lastActivity
        }
      );

      if (!securityValidation.authorized) {
        throw new SecurityError('Action not authorized');
      }

      // 6. User confirmation for high-risk actions
      if (securityValidation.requiresAdditionalConfirmation) {
        await this.requestUserConfirmation(intent, securityValidation);
      }

      // 7. Execute browser automation
      await this.ttsService.speakFeedback(`Executing: ${intent.description}`);
      
      const automationResult = await this.browserAutomation.executeAutomationSequence(
        intent,
        context
      );

      // 8. Update conversation context
      await this.contextManager.addToConversationHistory(context.sessionId, {
        type: 'voice_command',
        timestamp: new Date(),
        content: {
          transcript: transcription.text,
          intent,
          result: automationResult
        },
        metadata: {
          confidence: transcription.confidence,
          executionTime: Date.now() - startTime,
          securityRiskScore: securityValidation.riskScore
        }
      });

      // 9. Provide success feedback
      const resultSummary = this.generateResultSummary(automationResult);
      await this.ttsService.speakFeedback(`Completed: ${resultSummary}`);

      return {
        ...automationResult,
        transcription,
        intent,
        securityValidation,
        executionTime: Date.now() - startTime
      };
    });
  }

  private async initializeVoiceSession(userId: string): Promise<string> {
    const context = await this.contextManager.createSession(userId);
    return context.sessionId;
  }

  private async getSessionStatus(sessionId: string): Promise<any> {
    return await this.contextManager.getSessionStatus(sessionId);
  }

  private async cleanupSession(sessionId: string): Promise<void> {
    // Cleanup session resources
    console.log('Cleaning up session:', sessionId);
  }

  private async requestUserConfirmation(
    intent: ParsedIntent, 
    security: any
  ): Promise<void> {
    const riskDescription = this.describeRisk(intent, security);
    const confirmationMessage = `This action has a ${security.riskScore.toFixed(1)} risk score. ${riskDescription}. Please say "yes, proceed" to continue or "cancel" to stop.`;
    
    await this.ttsService.speakFeedback(confirmationMessage, 'immediate');
    
    // Wait for user response (implement timeout handling)
    const response = await this.waitForConfirmationResponse(10000);
    
    if (!this.isConfirmationPositive(response)) {
      throw new UserCancellationError('User cancelled the high-risk action');
    }
  }

  private async waitForConfirmationResponse(timeoutMs: number): Promise<string> {
    // Implementation would wait for user voice input
    // For now, return a mock response
    return 'yes, proceed';
  }

  private isConfirmationPositive(response: string): boolean {
    const positiveResponses = ['yes', 'proceed', 'continue', 'confirm', 'ok'];
    return positiveResponses.some(positive => 
      response.toLowerCase().includes(positive)
    );
  }

  private describeRisk(intent: ParsedIntent, security: any): string {
    if (intent.intent_type === 'transaction') {
      return 'This involves a financial transaction that requires additional verification.';
    }
    if (security.riskScore > 0.8) {
      return 'This is a high-risk operation that could affect your account security.';
    }
    return 'This action requires additional confirmation due to its complexity.';
  }

  private generateResultSummary(result: AutomationResult): string {
    if (!result.success) {
      return `Failed: ${result.error}`;
    }

    const actionCount = result.results?.length || 0;
    const hasData = result.extractedData && Object.keys(result.extractedData).length > 0;
    
    return `${actionCount} actions completed${hasData ? ' with data extracted' : ''}`;
  }

  private generateRecoveryOptions(error: Error): any[] {
    return [
      {
        type: 'retry',
        description: 'Try again',
        confidence: 0.8
      },
      {
        type: 'manual',
        description: 'Manual intervention required',
        confidence: 1.0
      }
    ];
  }

  private handleTranscript(result: TranscriptionResult): void {
    console.log('Transcript received:', result.text);
  }

  private handleError(error: Error): void {
    console.error('Voice processing error:', error);
  }
}

// Error classes
class LowConfidenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LowConfidenceError';
  }
}

class SecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecurityError';
  }
}

class UserCancellationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserCancellationError';
  }
}
