import { apiRequest, authMode } from './api'

/** Khách tự đặt mật khẩu bằng token trong link kích hoạt (AUTH-02). Không cần đăng nhập. */
export async function activateAccount(token: string, password: string) {
  if (authMode === 'demo') return
  await apiRequest<void>('/auth/activate', undefined, {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  })
}
