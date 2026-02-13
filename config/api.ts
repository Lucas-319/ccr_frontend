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
          emitApiError({ message: 'Sessao expirada. Faca login novamente.', status: 401, action: 'login' });
          notified = true;
          throw new Error('Sessao expirada. Faca login novamente.');
        }
        emitApiError({ message: 'Nao autorizado.', status: 401 });
        notified = true;
        throw new Error('Nao autorizado.');
      }

      if (response.status === 403) {
        emitApiError({ message: 'Acesso negado.', status: 403 });
        notified = true;
        throw new Error('Acesso negado.');
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        let details: string[] | undefined;
        let message = errorData.message || 'Ocorreu um erro na requisicao.';
        if (Array.isArray(errorData.errors) && errorData.errors.length > 0) {
          details = errorData.errors
            .map((item: { field?: string; message?: string }) => `${item.field || 'campo'}: ${item.message || 'invalido'}`)
            .filter(Boolean);
          if (details.length > 0) {
            message = errorData.message || 'Validation failed';
          }
        }
        emitApiError({ message, status: response.status, details });
        notified = true;
        throw new Error(message);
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
          emitApiError({ message: 'Nao foi possivel conectar ao servidor. Verifique sua conexao.' });
          notified = true;
          throw new Error('Nao foi possivel conectar ao servidor. Verifique sua conexao.');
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
