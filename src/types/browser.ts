export interface BrowserAction {
  type: 'navigate' | 'click' | 'type' | 'wait' | 'extract' | 'scroll' | 'select' | 'upload';
  selector?: string;
  text?: string;
  coordinates?: { x: number; y: number };
  description: string;
  validation?: {
    expectedResult: string;
    timeout: number;
  };
  retryAttempts?: number;
  fallbackActions?: BrowserAction[];
}

export interface ActionResult {
  success: boolean;
  action: string;
  data?: any;
  error?: string;
  executionTime: number;
  screenshot?: string;
  fallbackUsed?: boolean;
}

export interface AutomationResult {
  success: boolean;
  results?: ActionResult[];
  extractedData?: Record<string, any>;
  screenshot?: string;
  executionTime: number;
  actionsCompleted: number;
  error?: string;
  partialResults?: ActionResult[];
  recoveryOptions?: RecoveryOption[];
}

export interface RecoveryOption {
  type: 'retry' | 'fallback' | 'manual' | 'abort';
  description: string;
  confidence: number;
  estimatedTime: number;
}

export interface BrowserSession {
  id: string;
  userId: string;
  createdAt: Date;
  lastActivity: Date;
  currentUrl?: string;
  authenticatedSites: string[];
  formData: Record<string, any>;
  cookies: Record<string, string>;
  localStorage: Record<string, any>;
}

export interface BrowserState {
  currentUrl: string | null;
  previousUrls: string[];
  formData: Record<string, any>;
  authenticatedSites: string[];
  pageTitle?: string;
  viewport: {
    width: number;
    height: number;
  };
}

export interface PageContext {
  url: string;
  title: string;
  elements: ElementInfo[];
  forms: FormInfo[];
  tables: TableInfo[];
  lastUpdated: Date;
}

export interface ElementInfo {
  selector: string;
  text: string;
  tagName: string;
  attributes: Record<string, string>;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  isVisible: boolean;
  isInteractable: boolean;
}

export interface FormInfo {
  id?: string;
  name?: string;
  action?: string;
  method?: string;
  fields: FormField[];
}

export interface FormField {
  name: string;
  type: string;
  value?: string;
  required: boolean;
  placeholder?: string;
  label?: string;
}

export interface TableInfo {
  headers: string[];
  rows: string[][];
  caption?: string;
}
