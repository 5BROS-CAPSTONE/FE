// Worker chỉ chạy cho /assets/*, /fonts/*, /images/* (xem run_worker_first trong wrangler.jsonc).
// Mọi đường dẫn khác đi thẳng tới file tĩnh, không qua đây.
//
// Chế độ single-page-application trả index.html cho đường dẫn không có file. Với trang của
// React Router thì đúng, nhưng với một chunk JS đã bị xoá sau lần deploy mới thì trình duyệt
// nhận HTML ở chỗ chờ JavaScript và báo "Failed to fetch dynamically imported module".
// Trong ba thư mục này không có trang HTML nào, nên gặp HTML nghĩa là file không tồn tại: trả 404.
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request)
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.startsWith('text/html')) {
      return new Response('Not found', { status: 404 })
    }
    return response
  },
}
