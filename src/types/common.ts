export interface ParsedIntent {
  actions: BrowserAction[];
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

export interface SessionContext {
  sessionId: string;
  userId: string;
  bedrockSessionId?: string;
  createdAt: Date;
  lastActivity: Date;
  conversationHistory: ConversationEntry[];
  browserState: BrowserState;
  userPreferences: UserPreferences;
  riskProfile: RiskProfile;
  transactionHistory: TransactionRecord[];
}

export interface ConversationEntry {
  type: 'voice_command' | 'system_response' | 'user_confirmation' | 'error';
  timestamp: Date;
  content: any;
  metadata?: Record<string, any>;
}

export interface UserPreferences {
  voiceSettings: {
    language: string;
    speed: number;
    pitch: number;
    volume: number;
  };
  automationSettings: {
    confirmHighRisk: boolean;
    autoRetry: boolean;
    maxRetries: number;
    timeoutMs: number;
  };
  securitySettings: {
    requireMFA: boolean;
    sessionTimeout: number;
    auditLevel: 'basic' | 'detailed' | 'comprehensive';
  };
}

export interface TransactionRecord {
  id: string;
  type: string;
  amount?: number;
  currency?: string;
  timestamp: Date;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  description: string;
  riskScore: number;
  auditTrailId: string;
}

export interface MonitoringMetrics {
  voiceProcessingLatency: number;
  browserActionSuccessRate: number;
  securityEventCount: number;
  systemUptime: number;
  errorRate: number;
  activeSessions: number;
  memoryUsage: number;
  cpuUsage: number;
}

export interface AlertConfig {
  type: 'performance' | 'security' | 'error' | 'capacity';
  threshold: number;
  duration: number;
  enabled: boolean;
  channels: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  components: ComponentHealth[];
  lastChecked: Date;
  uptime: number;
  version: string;
}

export interface ComponentHealth {
  name: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  responseTime?: number;
  lastChecked: Date;
  error?: string;
  metrics?: Record<string, number>;
}

export interface ErrorInfo {
  code: string;
  message: string;
  stack?: string;
  context?: Record<string, any>;
  timestamp: Date;
  userId?: string;
  sessionId?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface APIResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: Date;
  requestId: string;
  executionTime?: number;
}

export interface PaginationParams {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> extends APIResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface Configuration {
  environment: 'development' | 'staging' | 'production';
  version: string;
  features: Record<string, boolean>;
  limits: {
    maxSessionsPerUser: number;
    maxConcurrentSessions: number;
    maxVoiceCommandLength: number;
    maxBrowserActionsPerCommand: number;
  };
  timeouts: {
    voiceProcessing: number;
    browserAction: number;
    session: number;
    api: number;
  };
}
