export interface ServicesConfig {
  deepgram: {
    apiKey: string;
    model: 'nova-3' | 'nova-2' | 'base';
    language: string;
    keywords: string[];
    redact: string[];
  };
  openai: {
    apiKey: string;
    model: string;
    temperature: number;
    maxTokens: number;
    timeout: number;
  };
  browserbase: {
    apiKey: string;
    projectId: string;
    headless: boolean;
    viewport: {
      width: number;
      height: number;
    };
  };
  elevenlabs: {
    apiKey: string;
    model: string;
    voiceId: string;
    stability: number;
    similarityBoost: number;
  };
  aws: {
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bedrockModelId: string;
  };
}

export const createServicesConfig = (): ServicesConfig => ({
  deepgram: {
    apiKey: process.env.DEEPGRAM_API_KEY || '',
    model: (process.env.DEEPGRAM_MODEL as 'nova-3' | 'nova-2' | 'base') || 'nova-3',
    language: process.env.DEEPGRAM_LANGUAGE || 'en-US',
    keywords: [
      'trade:5', 'buy:5', 'sell:5', 'portfolio:3', 
      'balance:3', 'transfer:4', 'payment:4', 'order:3',
      'position:3', 'market:3', 'price:3', 'volume:3'
    ],
    redact: ['pii', 'ssn', 'credit_card', 'bank_account'],
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4o',
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE || '0.1'),
    maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS || '2000'),
    timeout: parseInt(process.env.OPENAI_TIMEOUT || '5000'),
  },
  browserbase: {
    apiKey: process.env.BROWSERBASE_API_KEY || '',
    projectId: process.env.BROWSERBASE_PROJECT_ID || '',
    headless: process.env.BROWSERBASE_HEADLESS === 'true',
    viewport: {
      width: parseInt(process.env.BROWSERBASE_VIEWPORT_WIDTH || '1920'),
      height: parseInt(process.env.BROWSERBASE_VIEWPORT_HEIGHT || '1080'),
    },
  },
  elevenlabs: {
    apiKey: process.env.ELEVENLABS_API_KEY || '',
    model: process.env.ELEVENLABS_MODEL || 'eleven_flash_v2_5',
    voiceId: process.env.ELEVENLABS_VOICE_ID || 'default',
    stability: parseFloat(process.env.ELEVENLABS_STABILITY || '0.5'),
    similarityBoost: parseFloat(process.env.ELEVENLABS_SIMILARITY_BOOST || '0.8'),
  },
  aws: {
    region: process.env.AWS_REGION || 'us-west-2',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    bedrockModelId: process.env.AWS_BEDROCK_MODEL_ID || 'anthropic.claude-3-sonnet-20240229-v1:0',
  },
});

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  skipSuccessfulRequests: boolean;
  skipFailedRequests: boolean;
  keyGenerator?: (req: any) => string;
}

export const createRateLimitConfig = (): RateLimitConfig => ({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'), // 15 minutes
  maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
  skipSuccessfulRequests: false,
  skipFailedRequests: false,
  keyGenerator: (req) => req.ip || 'unknown',
});

export interface SecurityConfig {
  jwtSecret: string;
  encryptionKey: string;
  hsmEndpoint: string;
  sessionTimeout: number;
  maxFailedAttempts: number;
  lockoutDuration: number;
  corsOrigin: string;
  helmetEnabled: boolean;
}

export const createSecurityConfig = (): SecurityConfig => ({
  jwtSecret: process.env.JWT_SECRET || '',
  encryptionKey: process.env.ENCRYPTION_KEY || '',
  hsmEndpoint: process.env.HSM_ENDPOINT || '',
  sessionTimeout: parseInt(process.env.SESSION_TIMEOUT || '3600000'), // 1 hour
  maxFailedAttempts: parseInt(process.env.MAX_FAILED_ATTEMPTS || '5'),
  lockoutDuration: parseInt(process.env.LOCKOUT_DURATION || '900000'), // 15 minutes
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  helmetEnabled: process.env.HELMET_CSP_ENABLED === 'true',
});
