import { createHash, createHmac } from 'crypto';
import { SecurityValidation, UserContext, RiskAssessment, AuditEvent, SecurityConfig, SecurityError, MFAChallenge } from '../../types/security';
import { ParsedIntent } from '../../types/common';
import { createSecurityConfig } from '../../config/services';

export class SecurityManager {
  private auditLogger: AuditLogger;
  private riskEngine: RiskAssessmentEngine;
  private complianceManager: ComplianceManager;
  private config: SecurityConfig;
  private mfaChallenges: Map<string, MFAChallenge> = new Map();

  constructor(config: SecurityConfig) {
    this.config = config;
    this.auditLogger = new AuditLogger(config.auditLogTable);
    this.riskEngine = new RiskAssessmentEngine();
    this.complianceManager = new ComplianceManager();
  }

  async validateFinancialAction(
    intent: ParsedIntent, 
    userContext: UserContext
  ): Promise<SecurityValidation> {
    try {
      // 1. Authentication validation
      const authResult = await this.validateAuthentication(userContext);
      if (!authResult.valid) {
        throw new SecurityError('Invalid authentication');
      }

      // 2. Risk assessment
      const riskScore = await this.riskEngine.assessIntent(intent, userContext);
      
      // 3. Transaction limits
      if (this.isFinancialTransaction(intent)) {
        await this.enforceTransactionLimits(intent, userContext);
      }

      // 4. Compliance validation
      await this.complianceManager.validateCompliance(intent, userContext);

      // 5. Multi-factor authentication requirement
      const requiresMFA = riskScore > 0.7 || 
                         this.detectHighValueTransaction(intent) ||
                         this.isPrivilegedOperation(intent);

      if (requiresMFA && !userContext.mfaVerified) {
        throw new MFARequiredError('Multi-factor authentication required');
      }

      // 6. Audit logging
      await this.auditLogger.logSecurityEvent({
        eventType: 'action_validation',
        userId: userContext.userId,
        sessionId: userContext.sessionId,
        timestamp: new Date(),
        ipAddress: userContext.ipAddress,
        userAgent: userContext.userAgent,
        action: 'validate_financial_action',
        result: 'success',
        riskScore,
        additionalData: {
          actions: intent.actions.map(a => a.type),
          requiresConfirmation: intent.requires_confirmation,
          intentType: intent.intent_type
        }
      });

      return {
        authorized: true,
        riskScore,
        requiresAdditionalConfirmation: requiresMFA || riskScore > 0.6,
        mfaRequired: requiresMFA,
        auditTrailId: this.generateAuditId(),
        complianceFlags: await this.complianceManager.getFlags(intent)
      };
    } catch (error) {
      await this.auditLogger.logSecurityEvent({
        eventType: 'action_validation',
        userId: userContext.userId,
        sessionId: userContext.sessionId,
        timestamp: new Date(),
        ipAddress: userContext.ipAddress,
        userAgent: userContext.userAgent,
        action: 'validate_financial_action',
        result: 'failure',
        additionalData: {
          error: error.message,
          intentType: intent.intent_type
        }
      });

      throw error;
    }
  }

  async initiateMFAChallenge(userId: string, type: 'sms' | 'email' | 'totp' | 'push'): Promise<MFAChallenge> {
    const challengeId = this.generateChallengeId();
    const challenge: MFAChallenge = {
      type,
      challengeId,
      expiresAt: new Date(Date.now() + 300000), // 5 minutes
      attempts: 0,
      maxAttempts: 3
    };

    this.mfaChallenges.set(challengeId, challenge);

    // Send challenge based on type
    await this.sendMFAChallenge(userId, challenge);

    return challenge;
  }

  async verifyMFAChallenge(challengeId: string, code: string): Promise<boolean> {
    const challenge = this.mfaChallenges.get(challengeId);
    
    if (!challenge) {
      throw new SecurityError('Invalid challenge ID');
    }

    if (challenge.expiresAt < new Date()) {
      this.mfaChallenges.delete(challengeId);
      throw new SecurityError('Challenge expired');
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      this.mfaChallenges.delete(challengeId);
      throw new SecurityError('Maximum attempts exceeded');
    }

    challenge.attempts++;

    const isValid = await this.validateMFACode(challenge, code);
    
    if (isValid) {
      this.mfaChallenges.delete(challengeId);
    }

    return isValid;
  }

  private async validateAuthentication(userContext: UserContext): Promise<{ valid: boolean; reason?: string }> {
    // Implementation would validate JWT token, session, etc.
    // For now, return valid for demo purposes
    return { valid: true };
  }

  private async enforceTransactionLimits(
    intent: ParsedIntent, 
    userContext: UserContext
  ): Promise<void> {
    const transactionAmount = this.extractTransactionAmount(intent);
    if (!transactionAmount) return;

    const limits = await this.getUserTransactionLimits(userContext.userId);
    const usage = await this.getCurrentTransactionUsage(userContext.userId);

    // Daily limit check
    if (usage.daily + transactionAmount > limits.daily.amount) {
      throw new TransactionLimitError(
        `Daily limit exceeded: $${usage.daily + transactionAmount} > $${limits.daily.amount}`
      );
    }

    // Weekly limit check
    if (usage.weekly + transactionAmount > limits.weekly.amount) {
      throw new TransactionLimitError(
        `Weekly limit exceeded: $${usage.weekly + transactionAmount} > $${limits.weekly.amount}`
      );
    }

    // Single transaction limit
    if (transactionAmount > limits.single.amount) {
      throw new TransactionLimitError(
        `Single transaction limit exceeded: $${transactionAmount} > $${limits.single.amount}`
      );
    }
  }

  private isFinancialTransaction(intent: ParsedIntent): boolean {
    const financialKeywords = ['buy', 'sell', 'transfer', 'payment', 'withdraw', 'trade', 'deposit'];
    const intentText = JSON.stringify(intent).toLowerCase();
    return financialKeywords.some(keyword => intentText.includes(keyword));
  }

  private detectHighValueTransaction(intent: ParsedIntent): boolean {
    const amount = this.extractTransactionAmount(intent);
    return amount !== null && amount > 1000; // $1000 threshold
  }

  private isPrivilegedOperation(intent: ParsedIntent): boolean {
    const privilegedKeywords = ['admin', 'settings', 'security', 'account', 'profile'];
    const intentText = JSON.stringify(intent).toLowerCase();
    return privilegedKeywords.some(keyword => intentText.includes(keyword));
  }

  private extractTransactionAmount(intent: ParsedIntent): number | null {
    const text = JSON.stringify(intent);
    const amountMatch = text.match(/\$?([\d,]+\.?\d*)/);
    return amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : null;
  }

  private async getUserTransactionLimits(userId: string): Promise<any> {
    // Implementation would fetch from database
    return {
      daily: { amount: 10000, count: 50 },
      weekly: { amount: 50000, count: 200 },
      monthly: { amount: 200000, count: 1000 },
      single: { amount: 5000 }
    };
  }

  private async getCurrentTransactionUsage(userId: string): Promise<any> {
    // Implementation would fetch from database
    return {
      daily: 0,
      weekly: 0,
      monthly: 0
    };
  }

  private async sendMFAChallenge(userId: string, challenge: MFAChallenge): Promise<void> {
    // Implementation would send SMS, email, etc.
    console.log(`Sending ${challenge.type} challenge to user ${userId}: ${challenge.challengeId}`);
  }

  private async validateMFACode(challenge: MFAChallenge, code: string): Promise<boolean> {
    // Implementation would validate the MFA code
    // For demo purposes, accept any 6-digit code
    return /^\d{6}$/.test(code);
  }

  private generateAuditId(): string {
    return createHash('sha256')
      .update(Date.now().toString() + Math.random().toString())
      .digest('hex')
      .substring(0, 16);
  }

  private generateChallengeId(): string {
    return createHash('sha256')
      .update(Date.now().toString() + Math.random().toString())
      .digest('hex')
      .substring(0, 12);
  }
}

// Supporting classes
class AuditLogger {
  constructor(private tableName: string) {}

  async logSecurityEvent(event: AuditEvent): Promise<void> {
    // Implementation would log to database
    console.log('Security event logged:', {
      table: this.tableName,
      event: event.eventType,
      userId: event.userId,
      timestamp: event.timestamp,
      result: event.result
    });
  }
}

class RiskAssessmentEngine {
  async assessIntent(intent: ParsedIntent, userContext: UserContext): Promise<number> {
    let riskScore = 0;

    // Base risk from intent type
    if (intent.intent_type === 'transaction') riskScore += 0.3;
    if (intent.risk_assessment === 'high') riskScore += 0.4;
    if (intent.risk_assessment === 'medium') riskScore += 0.2;

    // User risk profile
    if (userContext.riskProfile?.level === 'high') riskScore += 0.2;
    if (userContext.riskProfile?.level === 'medium') riskScore += 0.1;

    // Transaction amount
    const amount = this.extractAmount(intent);
    if (amount && amount > 1000) riskScore += 0.2;
    if (amount && amount > 5000) riskScore += 0.3;

    // Time-based risk
    const hour = new Date().getHours();
    if (hour < 6 || hour > 22) riskScore += 0.1; // Off-hours

    return Math.min(riskScore, 1.0);
  }

  private extractAmount(intent: ParsedIntent): number | null {
    const text = JSON.stringify(intent);
    const match = text.match(/\$?([\d,]+\.?\d*)/);
    return match ? parseFloat(match[1].replace(/,/g, '')) : null;
  }
}

class ComplianceManager {
  async validateCompliance(intent: ParsedIntent, userContext: UserContext): Promise<void> {
    // Implementation would check PCI DSS, SOC 2, GDPR compliance
    console.log('Compliance validation for intent:', intent.intent_type);
  }

  async getFlags(intent: ParsedIntent): Promise<any[]> {
    // Implementation would return compliance flags
    return [];
  }
}

// Error classes
class TransactionLimitError extends SecurityError {
  constructor(message: string) {
    super(message);
    this.name = 'TransactionLimitError';
  }
}

class MFARequiredError extends SecurityError {
  constructor(message: string) {
    super(message);
    this.name = 'MFARequiredError';
  }
}
