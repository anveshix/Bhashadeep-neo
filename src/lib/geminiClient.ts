import { getPilotClientSessionId } from './clientSessionId';
import { getAuthHeaders } from './authSession';

export interface GenerateContentParams {
  model?: string;
  contents: any;
  config?: any;
}

export interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
  cachedContentTokenCount?: number;
  thinkingTokenCount?: number;
  thoughtsTokenCount?: number;
}

export interface GeminiResponse {
  text: string;
  usage?: GeminiUsageMetadata;
  usageMetadata?: GeminiUsageMetadata;
}

export interface GeminiClient {
  models: {
    generateContent: (params: GenerateContentParams, signal?: AbortSignal) => Promise<GeminiResponse>;
    generateContentStream: (params: GenerateContentParams, signal?: AbortSignal) => AsyncGenerator<GeminiResponse, void, unknown>;
  };
}

export function createGeminiClient(getCustomKey?: () => string): GeminiClient {
  return {
    models: {
      generateContent: async (params: GenerateContentParams, signal?: AbortSignal) => {
        const customKey = getCustomKey ? getCustomKey() : '';
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-client-session-id': getPilotClientSessionId(),
        };
        if (customKey) {
          headers['x-custom-gemini-key'] = customKey;
        }

        Object.assign(headers, await getAuthHeaders());
        const res = await fetch('/api/gemini/generate', {
          method: 'POST',
          headers,
          body: JSON.stringify(params),
          signal,
        });

        if (!res.ok) {
          let errorMsg = `Server error ${res.status}`;
          let errorCode: string | undefined;
          try {
            const errData = await res.json();
            errorMsg = errData.error || errorMsg;
            errorCode = errData.code;
          } catch {}
          const errorObj = new Error(errorMsg);
          (errorObj as any).status = res.status;
          (errorObj as any).code = errorCode;
          throw errorObj;
        }

        const data = await res.json();
        return { text: data.text || '', usage: data.usage, usageMetadata: data.usage };
      },

      generateContentStream: async function* (params: GenerateContentParams, signal?: AbortSignal) {
        const customKey = getCustomKey ? getCustomKey() : '';
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-client-session-id': getPilotClientSessionId(),
        };
        if (customKey) {
          headers['x-custom-gemini-key'] = customKey;
        }

        Object.assign(headers, await getAuthHeaders());
        const res = await fetch('/api/gemini/stream', {
          method: 'POST',
          headers,
          body: JSON.stringify(params),
          signal,
        });

        if (!res.ok) {
          let errorMsg = `Server error ${res.status}`;
          let errorCode: string | undefined;
          try {
            const errData = await res.json();
            errorMsg = errData.error || errorMsg;
            errorCode = errData.code;
          } catch {}
          const errorObj = new Error(errorMsg);
          (errorObj as any).status = res.status;
          (errorObj as any).code = errorCode;
          throw errorObj;
        }

        if (!res.body) {
          throw new Error('No response body returned from server streaming endpoint.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const dataStr = trimmed.slice(5).trim();
            if (dataStr === '[DONE]') {
              return;
            }
            try {
              const parsed = JSON.parse(dataStr);
              if (parsed.error) {
                throw new Error(parsed.error);
              }
              if (parsed.text !== undefined || parsed.usage !== undefined) {
                yield { text: parsed.text || '', usage: parsed.usage };
              }
            } catch (e: any) {
              if (e.message && !e.message.includes('Unexpected token')) {
                throw e;
              }
            }
          }
        }

        if (buffer.trim()) {
          const trimmed = buffer.trim();
          if (trimmed.startsWith('data:')) {
            const dataStr = trimmed.slice(5).trim();
            if (dataStr !== '[DONE]') {
              try {
                const parsed = JSON.parse(dataStr);
                if (parsed.error) throw new Error(parsed.error);
                if (parsed.text !== undefined || parsed.usage !== undefined) {
                  yield { text: parsed.text || '', usage: parsed.usage };
                }
              } catch {}
            }
          }
        }
      },
    },
  };
}
