// Enterprise Cybersecurity Fail-Safe Sandboxing & Threat Interceptor Engine
// Bhasha Deep Neo - Zero-Trust Architecture

export interface SecurityIncident {
  id: string;
  timestamp: number;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  category: 'INJECTION_ATTEMPT' | 'TAMPER_DETECTED' | 'UNAUTHORIZED_MUTATION' | 'ADMIN_FAILSAFE_TRIP' | 'SSRF_BLOCKED' | 'ANOMALOUS_QUOTA';
  source: string;
  description: string;
  payloadSnippet?: string;
  mitigated: boolean;
}

const STORAGE_LOCKDOWN_KEY = 'bhashadeep_security_failsafe_lockdown_v1';
const STORAGE_INCIDENTS_KEY = 'bhashadeep_security_incidents_v1';

// Known attack signatures
const INJECTION_PATTERNS = [
  /<\s*script[^>]*>/i,
  /javascript\s*:/i,
  /on(error|load|click|mouseover|submit)\s*=/i,
  /<\s*iframe[^>]*>/i,
  /__proto__/i,
  /constructor\s*\.\s*prototype/i,
  /prototype\s*\[/i,
  /union\s+select/i,
  /drop\s+table/i,
  /;\s*rm\s+-rf/i,
  /\bexec\s*\(/i,
  /\beval\s*\(/i
];

class SecuritySandbox {
  private isReadOnly: boolean = false;
  private lockdownReason: string | null = null;
  private lockdownTimestamp: number | null = null;
  private incidents: SecurityIncident[] = [];
  private listeners = new Set<() => void>();

  constructor() {
    this.init();
  }

  public init() {
    try {
      if (typeof window === 'undefined') return;

      const storedLockdown = localStorage.getItem(STORAGE_LOCKDOWN_KEY);
      if (storedLockdown) {
        const data = JSON.parse(storedLockdown);
        if (data.isReadOnly) {
          this.isReadOnly = true;
          this.lockdownReason = data.reason || 'Security threat detected. System in Fail-Safe Read-Only State.';
          this.lockdownTimestamp = data.timestamp || Date.now();
        }
      }

      const storedIncidents = localStorage.getItem(STORAGE_INCIDENTS_KEY);
      if (storedIncidents) {
        const list = JSON.parse(storedIncidents);
        if (Array.isArray(list)) {
          this.incidents = list.slice(0, 50); // Keep most recent 50
        }
      }
    } catch (e) {
      console.warn('SecuritySandbox init warning:', e);
    }
  }

  private persist() {
    try {
      if (typeof window === 'undefined') return;
      localStorage.setItem(STORAGE_LOCKDOWN_KEY, JSON.stringify({
        isReadOnly: this.isReadOnly,
        reason: this.lockdownReason,
        timestamp: this.lockdownTimestamp
      }));
      localStorage.setItem(STORAGE_INCIDENTS_KEY, JSON.stringify(this.incidents.slice(0, 50)));
      this.notifyListeners();
    } catch (e) {
      console.warn('SecuritySandbox persist warning:', e);
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach(l => l());
  }

  public isInReadOnlyMode(): boolean {
    return this.isReadOnly;
  }

  public getLockdownDetails(): { isReadOnly: boolean; reason: string | null; timestamp: number | null } {
    return {
      isReadOnly: this.isReadOnly,
      reason: this.lockdownReason,
      timestamp: this.lockdownTimestamp
    };
  }

  public getIncidents(): SecurityIncident[] {
    return [...this.incidents];
  }

  /**
   * Deep input sanitization and intrusion detection
   */
  public inspectInput(input: string, source: string): { safe: boolean; threat?: string } {
    if (!input || typeof input !== 'string') return { safe: true };

    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.test(input)) {
        const threatDesc = `Malicious pattern match (${pattern.source}) intercepted`;
        this.recordIncident({
          severity: 'HIGH',
          category: 'INJECTION_ATTEMPT',
          source,
          description: threatDesc,
          payloadSnippet: input.substring(0, 100),
          mitigated: true
        });

        // If aggressive script/proto payload, trip immediate lockdown
        if (pattern.source.includes('script') || pattern.source.includes('proto') || pattern.source.includes('prototype')) {
          this.triggerLockdown(`Critical Injection Attack Vector Detected from [${source}]`, {
            inputSnippet: input.substring(0, 80)
          });
        }

        return { safe: false, threat: threatDesc };
      }
    }

    return { safe: true };
  }

  /**
   * Immediately trip Fail-Safe lockdown to protect database and prevent mutations
   */
  public triggerLockdown(reason: string, details?: any) {
    this.isReadOnly = true;
    this.lockdownReason = reason;
    this.lockdownTimestamp = Date.now();

    this.recordIncident({
      severity: 'CRITICAL',
      category: 'ADMIN_FAILSAFE_TRIP',
      source: 'SecuritySandbox_Kernel',
      description: `FAIL-SAFE TRIPPED: ${reason}`,
      payloadSnippet: details ? JSON.stringify(details).substring(0, 150) : undefined,
      mitigated: true
    });

    this.persist();
    console.error(`🚨 [SECURITY SANDBOX ALERT]: System entered STRICT READ-ONLY FAIL-SAFE. Reason: ${reason}`);
  }

  /**
   * Disarm lockdown - Super Admin clearance required
   */
  public disarmLockdown(adminEmail: string): boolean {
    const clean = adminEmail ? adminEmail.trim().toLowerCase() : '';
    if (clean !== 'pranav19.inteal5@gmail.com') {
      this.recordIncident({
        severity: 'HIGH',
        category: 'UNAUTHORIZED_MUTATION',
        source: 'SecuritySandbox_Disarm',
        description: `Unauthorized attempt to disarm security lockdown by [${adminEmail}]`,
        mitigated: true
      });
      return false;
    }

    this.isReadOnly = false;
    this.lockdownReason = null;
    this.lockdownTimestamp = null;
    this.persist();
    console.info(`🛡️ [SECURITY SANDBOX]: Fail-Safe disarmed and normal operations restored by Super Admin ${adminEmail}`);
    return true;
  }

  public recordIncident(incident: Omit<SecurityIncident, 'id' | 'timestamp'>) {
    const newIncident: SecurityIncident = {
      id: `inc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      ...incident
    };
    this.incidents.unshift(newIncident);
    if (this.incidents.length > 50) this.incidents.pop();
    this.persist();
  }

  public clearIncidents(adminEmail: string): boolean {
    const clean = adminEmail ? adminEmail.trim().toLowerCase() : '';
    if (clean !== 'pranav19.inteal5@gmail.com') {
      return false;
    }
    this.incidents = [];
    this.persist();
    return true;
  }

  /**
   * Assert write permission. Throws error if lockdown is active or user unauthorized.
   */
  public assertWritePermission(actionDescription: string, userEmail?: string): void {
    if (this.isReadOnly) {
      throw new Error(`SECURITY FAIL-SAFE ACTIVE: System is in strict Read-Only mode (${this.lockdownReason || 'Quarantine active'}). Database mutations are locked.`);
    }

    if (userEmail) {
      const clean = userEmail.trim().toLowerCase();
      const isSuperAdmin = clean === 'pranav19.inteal5@gmail.com';
      // In strict RBAC, sensitive structural mutations require admin clearance
      if (actionDescription.includes('admin') && !isSuperAdmin) {
        this.recordIncident({
          severity: 'HIGH',
          category: 'UNAUTHORIZED_MUTATION',
          source: 'RBAC_Guard',
          description: `Unauthorized admin action attempted: ${actionDescription} by ${userEmail}`,
          mitigated: true
        });
        throw new Error(`Access Denied: Action [${actionDescription}] requires Super Admin authorization.`);
      }
    }
  }
}

export const securitySandbox = new SecuritySandbox();
