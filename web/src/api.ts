async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { message?: string; error?: string }).message ?? (data as { error?: string }).error ?? `Request failed (${res.status})`;
    const err = new Error(msg) as Error & { code?: string; payload?: unknown };
    err.code = (data as { code?: string }).code;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export const api = {
  getProfile: () => apiFetch<{ profile: import("./types").Profile }>("/api/profile"),
  updateProfile: (body: Partial<import("./types").Profile>) =>
    apiFetch<{ profile: import("./types").Profile }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  register: (body: {
    email: string;
    password: string;
    name: string;
    city: string;
    address?: string;
    diet: import("./types").Diet;
    allergens: string[];
    defaultBudget?: number | null;
  }) =>
    apiFetch<{ profile: import("./types").Profile }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  login: (body: { email: string; password: string }) =>
    apiFetch<{ profile: import("./types").Profile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  logout: () => apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  forgotPassword: (email: string) =>
    apiFetch<{ ok: boolean; message: string; emailConfigured?: boolean }>(
      "/api/auth/forgot-password",
      {
        method: "POST",
        body: JSON.stringify({ email }),
      }
    ),
  resetPassword: (body: { email: string; otp: string; newPassword: string }) =>
    apiFetch<{ ok: boolean; message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getCart: () => apiFetch<import("./types").CartState>("/api/cart"),
  updateCartItem: (body: { dish_id: string; quantity: number; mode: "add" | "set" }) =>
    apiFetch<import("./types").CartState>("/api/cart/items", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  previewOrder: () =>
    apiFetch<import("./types").OrderPreview>("/api/orders/preview", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  placeOrder: (body: {
    confirmation_id: string;
    acknowledge_over_budget?: boolean;
    high_value_confirmation_id?: string;
  }) =>
    apiFetch<{ order_id: string; status: string; total: number; eta_minutes: number }>("/api/orders", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listOrders: () => apiFetch<{ orders: import("./types").OrderSummary[] }>("/api/orders"),
  trackOrder: (id: string) => apiFetch<import("./types").OrderDetail>(`/api/orders/${id}`),
  cancelOrder: (id: string) =>
    apiFetch<{ order_id: string; status: string }>(`/api/orders/${id}/cancel`, {
      method: "POST",
    }),

  listTokens: () =>
    apiFetch<{
      tokens: Array<{
        id: string;
        label: string;
        expiresAt: string;
        revokedAt: string | null;
        createdAt: string;
      }>;
    }>("/api/tokens"),
  createToken: (label: string) =>
    apiFetch<{ id: string; label: string; token: string; expiresAt: string }>("/api/tokens", {
      method: "POST",
      body: JSON.stringify({ label }),
    }),
  revokeToken: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/tokens/${id}`, { method: "DELETE" }),

  getUsuals: () =>
    apiFetch<{
      usuals: Array<{
        restaurantId: string;
        restaurantName: string;
        count: number;
        items: Array<{ dishId: string; dishName: string; quantity: number }>;
      }>;
    }>("/api/profile/usuals"),

  sendChat: (body: { message: string; conversationId?: string; confirmAction?: boolean }) =>
    apiFetch<{
      conversationId: string;
      reply: string;
      toolTrace: import("./types").ToolTraceEntry[];
      preview: import("./types").OrderPreview | null;
      orderPlaced: { order_id: string; status: string; total: number; eta_minutes: number } | null;
      needsHighValueConfirmation: boolean;
    }>("/api/chat", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
