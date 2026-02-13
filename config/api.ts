export const API_BASE_URL = 'http://localhost:8080';

type ApiErrorPayload = {
  message: string;
  status?: number;
  action?: 'login';
  details?: string[];
};

const emitApiError = (payload: ApiErrorPayload) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ApiErrorPayload>('api-error', { detail: payload }));
};

const translateApiMessage = (message: string, status?: number): string => {
  const raw = (message || '').trim();
  if (!raw) return raw;
  const lower = raw.toLowerCase();

  // Keep already-PT messages as-is.
  const hasPtHints = /nao|não|voce|você|sessao|sessão|acesso|senha|usuario|usuário|possivel|possível/.test(lower);
  if (hasPtHints) return raw;

  if (status === 401) {
    if (lower.includes('invalid') && lower.includes('credential')) return 'Credenciais inválidas.';
    if (lower.includes('bad credentials')) return 'Credenciais inválidas.';
  }

  if (status === 403) {
    if (lower.includes('access denied') || lower.includes('forbidden')) return 'Acesso negado.';
  }

  if (status === 404) {
    if (lower.includes('not found')) return 'Recurso não encontrado.';
  }

  if (status === 409) {
    if (lower.includes('attendance already registered')) {
      return 'Presença já registrada para esta criança nesta data/turno.';
    }
    if (lower.includes('already registered') && lower.includes('shift')) {
      return 'Você já marcou disponibilidade para este turno.';
    }
    if (lower.includes('no slots') || lower.includes('no more slots') || lower.includes('slots available')) {
      return 'Não há mais vagas disponíveis para este turno.';
    }
  }

  if (status === 400) {
    if (lower.includes('current password') && (lower.includes('invalid') || lower.includes('incorrect') || lower.includes('wrong'))) {
      return 'Senha atual incorreta.';
    }
    if (lower.includes('currentpassword') && (lower.includes('invalid') || lower.includes('incorrect') || lower.includes('wrong'))) {
      return 'Senha atual incorreta.';
    }
    if (lower === 'validation failed') return 'Falha de validação.';
    if (lower.includes('invalid value') && lower.includes('allowed values')) {
      return raw
        .replace(/Invalid value\.?/i, 'Valor inválido.')
        .replace(/Allowed values:/i, 'Valores aceitos:');
    }
  }

  return raw;
};

class ApiService {
  private static instance: ApiService;
  private token: string | null = localStorage.getItem('ccr_token');

  private constructor() { }

  public static getInstance(): ApiService {
    if (!ApiService.instance) {
      ApiService.instance = new ApiService();
    }
    return ApiService.instance;
  }

  public setToken(token: string) {
    this.token = token;
    localStorage.setItem('ccr_token', token);
  }

  public clearToken() {
    this.token = null;
    localStorage.removeItem('ccr_token');
  }

  public getToken(): string | null {
    return this.token;
  }

  private async checkTokenHealth(): Promise<boolean> {
    if (!this.token) return true;
    try {
      const response = await fetch(`${API_BASE_URL}/users/health`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.token}`,
        },
      });
      if (response.status === 204) return false;
      if (response.status === 401) return true;
      return false;
    } catch (e) {
      return false;
    }
  }

  public async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers);

    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    headers.set('Content-Type', 'application/json');

    const config: RequestInit = {
      ...options,
      headers,
    };

    let notified = false;

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

      if (response.status === 401) {
        const isExpired = await this.checkTokenHealth();
        if (isExpired) {
          this.clearToken();
          emitApiError({ message: 'Sessão expirada. Faça login novamente.', status: 401, action: 'login' });
          notified = true;
          throw new Error('Sessão expirada. Faça login novamente.');
        }
        emitApiError({ message: 'Não autorizado.', status: 401 });
        notified = true;
        throw new Error('Não autorizado.');
      }

      if (response.status === 403) {
        emitApiError({ message: 'Acesso negado.', status: 403 });
        notified = true;
        throw new Error('Acesso negado.');
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        let details: string[] | undefined;
        let message = errorData.message || 'Ocorreu um erro na requisição.';
        if (Array.isArray(errorData.errors) && errorData.errors.length > 0) {
          details = errorData.errors
            .map((item: { field?: string; message?: string }) => `${item.field || 'campo'}: ${item.message || 'inválido'}`)
            .filter(Boolean);
          if (details.length > 0) {
            message = errorData.message || 'Validation failed';
          }
        }

        const translatedMessage = translateApiMessage(message, response.status);
        emitApiError({ message: translatedMessage, status: response.status, details });
        notified = true;
        throw new Error(translatedMessage);
      }

      // Handle 204 No Content
      if (response.status === 204) {
        return {} as T;
      }

      return await response.json();
    } catch (error) {
      console.error(`API Request failed: ${endpoint}`, error);
      if (error instanceof Error) {
        const message = error.message.toLowerCase();
        if (!notified && (message.includes('failed to fetch') || message.includes('networkerror'))) {
          emitApiError({ message: 'Não foi possível conectar ao servidor. Verifique sua conexão.' });
          notified = true;
          throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão.');
        }
      }
      if (!notified && error instanceof Error) {
        emitApiError({ message: error.message || 'Ocorreu um erro inesperado.' });
      }
      throw error;
    }
  }
}

export const api = ApiService.getInstance();
