export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: any) { super(message); }
}

async function parse(res: Response) {
  const text = await res.text();
  try { return text ? JSON.parse(text) : null; } catch { return text; }
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      credentials: 'include', ...rest,
      headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, 'Falha de conexão com o servidor');
  }
  const body = await parse(res);
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/login')) window.location.href = '/';
  if (!res.ok) throw new ApiError(res.status, (body && body.message && String(body.message)) || `Erro ${res.status}`, body);
  return body as T;
}

export const qs = (o: Record<string, string | undefined | null>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => { if (v) p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : '';
};
