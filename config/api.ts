export const API_BASE_URL = 'http://localhost:8080';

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

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, config);

      if (response.status === 401 || response.status === 403) {
        this.clearToken();
        window.location.hash = '#/login'; // Force redirect using hash router
        throw new Error('Sessão expirada. Por favor, faça login novamente.');
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'Ocorreu um erro na requisição.');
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
        if (message.includes('failed to fetch') || message.includes('networkerror')) {
          throw new Error('Nao foi possivel conectar ao servidor. Verifique sua conexao.');
        }
      }
      throw error;
    }
  }
}

export const api = ApiService.getInstance();
