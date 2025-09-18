export interface SecurityValidation {
  authorized: boolean;
  riskScore: number;
  requiresAdditionalConfirmation: boolean;
  mfaRequired: boolean;
  auditTrailId: string;
  complianceFlags: ComplianceFlag[];
  reason?: string;
}

export interface ComplianceFlag {
  type: 'PCI_DSS' | 'SOC2' | 'GDPR' | 'SOX' | 'FINRA';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  requiredAction?: string;
}

export interface RiskAssessment {
  score: number;
  factors: RiskFactor[];
  recommendation: 'proceed' | 'review' | 'block';
  confidence: number;
}

export interface RiskFactor {
  type: 'transaction_amount' | 'user_behavior' | 'time_of_day' | 'location' | 'device' | 'frequency';
  impact: number;
  description: string;
  value: any;
}

export interface AuditEvent {
  eventType: string;
  userId: string;
  sessionId: string;
  timestamp: Date;
  ipAddress: string;
  userAgent: string;
  action: string;
  result: 'success' | 'failure' | 'blocked';
  riskScore?: number;
  additionalData?: Record<string, any>;
}

export interface UserContext {
  userId: string;
  sessionId: string;
  ipAddress: string;
  userAgent: string;
  mfaVerified: boolean;
  riskProfile: RiskProfile;
  transactionLimits: TransactionLimits;
  lastActivity: Date;
}

export interface RiskProfile {
  level: 'low' | 'medium' | 'high';
  factors: string[];
  lastUpdated: Date;
  score: number;
}

export interface TransactionLimits {
  daily: {
    amount: number;
    count: number;
  };
  weekly: {
    amount: number;
    count: number;
  };
  monthly: {
    amount: number;
    count: number;
  };
  single: {
    amount: number;
  };
}

export interface SecurityConfig {
  hsmEndpoint: string;
  auditLogTable: string;
  maxTransactionAmount: number;
  requireMFAThreshold: number;
  sessionTimeout: number;
  maxFailedAttempts: number;
  lockoutDuration: number;
}

export interface EncryptionConfig {
  algorithm: string;
  keyLength: number;
  ivLength: number;
  saltRounds: number;
}

export interface SecurityError extends Error {
  code: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  userMessage: string;
  technicalDetails?: string;
}

export interface MFAChallenge {
  type: 'sms' | 'email' | 'totp' | 'push';
  challengeId: string;
  expiresAt: Date;
  attempts: number;
  maxAttempts: number;
}

export interface SecurityPolicy {
  id: string;
  name: string;
  description: string;
  rules: SecurityRule[];
  enabled: boolean;
  priority: number;
}

export interface SecurityRule {
  condition: string;
  action: 'allow' | 'block' | 'require_mfa' | 'log';
  parameters: Record<string, any>;
}
