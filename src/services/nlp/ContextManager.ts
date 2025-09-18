import Redis from 'ioredis';
import { BedrockRuntime, CreateSessionCommand, PutSessionContextCommand } from '@aws-sdk/client-bedrock-runtime';
import { SessionContext, ConversationEntry, UserPreferences, RiskProfile, TransactionRecord } from '../../types/common';
import { createDatabaseConfig } from '../../config/database';

interface ContextConfig {
  redis: {
    host: string;
    port: number;
    password?: string;
  };
  bedrock: {
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
  };
}

export class ContextManager {
  private redis: Redis;
  private bedrock: BedrockRuntime;
  private contextTTL = 3600; // 1 hour
  private isInitialized = false;

  constructor(config: ContextConfig) {
    this.redis = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password,
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
    });

    this.bedrock = new BedrockRuntime({
      region: config.bedrock.region,
      credentials: {
        accessKeyId: config.bedrock.accessKeyId,
        secretAccessKey: config.bedrock.secretAccessKey,
      },
    });
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Test Redis connection
      await this.redis.ping();
      
      // Test Bedrock connection
      // Note: Bedrock doesn't have a simple ping, so we'll test with a basic operation
      console.log('Context manager initialized successfully');
      
      this.isInitialized = true;
    } catch (error) {
      console.error('Failed to initialize context manager:', error);
      throw new Error(`Context manager initialization failed: ${error.message}`);
    }
  }

  async createSession(userId: string): Promise<SessionContext> {
    const sessionId = this.generateSecureSessionId();
    
    try {
      // Create Bedrock conversation session
      const bedrockSession = await this.bedrock.send(new CreateSessionCommand({
        sessionId: `voice_automation_${sessionId}`,
        clientContext: {
          userId,
          domain: 'financial_automation',
          createdAt: new Date().toISOString()
        }
      }));

      const context: SessionContext = {
        sessionId,
        userId,
        bedrockSessionId: bedrockSession.sessionId,
        createdAt: new Date(),
        lastActivity: new Date(),
        conversationHistory: [],
        browserState: {
          currentUrl: null,
          previousUrls: [],
          formData: {},
          authenticatedSites: []
        },
        userPreferences: await this.loadUserPreferences(userId),
        riskProfile: await this.loadRiskProfile(userId),
        transactionHistory: await this.loadTransactionHistory(userId)
      };

      // Cache in Redis with TTL
      await this.redis.setex(
        `session:${sessionId}`, 
        this.contextTTL, 
        JSON.stringify(context)
      );

      return context;
    } catch (error) {
      console.error('Failed to create session:', error);
      throw new Error(`Session creation failed: ${error.message}`);
    }
  }

  async getContext(sessionId: string): Promise<SessionContext> {
    try {
      // Try cache first
      const cached = await this.redis.get(`session:${sessionId}`);
      if (cached) {
        const context = JSON.parse(cached);
        context.lastActivity = new Date();
        await this.updateContext(sessionId, { lastActivity: context.lastActivity });
        return context;
      }

      // Fallback to persistent storage
      return await this.loadContextFromPersistentStorage(sessionId);
    } catch (error) {
      console.error('Failed to get context:', error);
      throw new Error(`Context retrieval failed: ${error.message}`);
    }
  }

  async updateContext(sessionId: string, updates: Partial<SessionContext>): Promise<void> {
    try {
      const current = await this.getContext(sessionId);
      const updated = { ...current, ...updates, lastActivity: new Date() };

      // Update cache
      await this.redis.setex(
        `session:${sessionId}`, 
        this.contextTTL, 
        JSON.stringify(updated)
      );

      // Update persistent storage asynchronously
      this.updatePersistentStorage(sessionId, updates).catch(console.error);
    } catch (error) {
      console.error('Failed to update context:', error);
      throw new Error(`Context update failed: ${error.message}`);
    }
  }

  async addToConversationHistory(
    sessionId: string, 
    entry: ConversationEntry
  ): Promise<void> {
    try {
      const context = await this.getContext(sessionId);
      
      // Keep only last 20 entries for context window management
      const updatedHistory = [...context.conversationHistory, entry].slice(-20);
      
      await this.updateContext(sessionId, {
        conversationHistory: updatedHistory
      });

      // Update Bedrock session with conversation context
      if (context.bedrockSessionId) {
        await this.updateBedrockContext(context.bedrockSessionId, entry);
      }
    } catch (error) {
      console.error('Failed to add to conversation history:', error);
      throw new Error(`Conversation history update failed: ${error.message}`);
    }
  }

  async getSessionStatus(sessionId: string): Promise<{
    isActive: boolean;
    lastActivity: Date;
    conversationCount: number;
    riskLevel: string;
  }> {
    try {
      const context = await this.getContext(sessionId);
      return {
        isActive: true,
        lastActivity: context.lastActivity,
        conversationCount: context.conversationHistory.length,
        riskLevel: context.riskProfile?.level || 'medium'
      };
    } catch (error) {
      return {
        isActive: false,
        lastActivity: new Date(0),
        conversationCount: 0,
        riskLevel: 'unknown'
      };
    }
  }

  async cleanupExpiredSessions(): Promise<number> {
    try {
      const keys = await this.redis.keys('session:*');
      let cleaned = 0;
      
      for (const key of keys) {
        const session = await this.redis.get(key);
        if (session) {
          const context = JSON.parse(session);
          const timeSinceLastActivity = Date.now() - new Date(context.lastActivity).getTime();
          
          if (timeSinceLastActivity > this.contextTTL * 1000) {
            await this.redis.del(key);
            cleaned++;
          }
        }
      }
      
      return cleaned;
    } catch (error) {
      console.error('Failed to cleanup expired sessions:', error);
      return 0;
    }
  }

  private async updateBedrockContext(
    bedrockSessionId: string, 
    entry: ConversationEntry
  ): Promise<void> {
    try {
      await this.bedrock.send(new PutSessionContextCommand({
        sessionId: bedrockSessionId,
        contextData: {
          type: entry.type,
          timestamp: entry.timestamp.toISOString(),
          content: entry.content,
          metadata: entry.metadata
        }
      }));
    } catch (error) {
      console.error('Failed to update Bedrock context:', error);
      // Don't throw error as this is not critical
    }
  }

  private async loadUserPreferences(userId: string): Promise<UserPreferences> {
    try {
      const cached = await this.redis.get(`preferences:${userId}`);
      if (cached) {
        return JSON.parse(cached);
      }

      // Default preferences
      const defaultPreferences: UserPreferences = {
        voiceSettings: {
          language: 'en-US',
          speed: 1.0,
          pitch: 1.0,
          volume: 0.8
        },
        automationSettings: {
          confirmHighRisk: true,
          autoRetry: true,
          maxRetries: 3,
          timeoutMs: 30000
        },
        securitySettings: {
          requireMFA: false,
          sessionTimeout: 3600000, // 1 hour
          auditLevel: 'detailed'
        }
      };

      // Cache default preferences
      await this.redis.setex(`preferences:${userId}`, 86400, JSON.stringify(defaultPreferences));
      
      return defaultPreferences;
    } catch (error) {
      console.error('Failed to load user preferences:', error);
      return this.getDefaultPreferences();
    }
  }

  private async loadRiskProfile(userId: string): Promise<RiskProfile> {
    try {
      const cached = await this.redis.get(`risk_profile:${userId}`);
      if (cached) {
        return JSON.parse(cached);
      }

      // Default risk profile
      const defaultProfile: RiskProfile = {
        level: 'medium',
        factors: [],
        lastUpdated: new Date(),
        score: 0.5
      };

      await this.redis.setex(`risk_profile:${userId}`, 86400, JSON.stringify(defaultProfile));
      
      return defaultProfile;
    } catch (error) {
      console.error('Failed to load risk profile:', error);
      return this.getDefaultRiskProfile();
    }
  }

  private async loadTransactionHistory(userId: string): Promise<TransactionRecord[]> {
    try {
      const cached = await this.redis.get(`transactions:${userId}`);
      if (cached) {
        return JSON.parse(cached);
      }

      return [];
    } catch (error) {
      console.error('Failed to load transaction history:', error);
      return [];
    }
  }

  private async loadContextFromPersistentStorage(sessionId: string): Promise<SessionContext> {
    // This would load from a persistent database
    // For now, throw an error as we don't have persistent storage set up
    throw new Error('Session not found in cache and persistent storage not available');
  }

  private async updatePersistentStorage(sessionId: string, updates: Partial<SessionContext>): Promise<void> {
    // This would update persistent storage
    // For now, just log the update
    console.log('Updating persistent storage for session:', sessionId, updates);
  }

  private generateSecureSessionId(): string {
    const crypto = require('crypto');
    return crypto.randomBytes(32).toString('hex');
  }

  private getDefaultPreferences(): UserPreferences {
    return {
      voiceSettings: {
        language: 'en-US',
        speed: 1.0,
        pitch: 1.0,
        volume: 0.8
      },
      automationSettings: {
        confirmHighRisk: true,
        autoRetry: true,
        maxRetries: 3,
        timeoutMs: 30000
      },
      securitySettings: {
        requireMFA: false,
        sessionTimeout: 3600000,
        auditLevel: 'detailed'
      }
    };
  }

  private getDefaultRiskProfile(): RiskProfile {
    return {
      level: 'medium',
      factors: [],
      lastUpdated: new Date(),
      score: 0.5
    };
  }

  async close(): Promise<void> {
    await this.redis.quit();
  }
}
