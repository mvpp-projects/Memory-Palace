export async function api(path, { method = 'GET', body, signal, emptyResponse = false } = {}) {
  const headers = { Accept: 'application/json' };
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD'].includes(method)) {
    const csrf = await api('/auth/csrf');
    headers['X-CSRF-TOKEN'] = csrf.token;
  }
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method, headers, credentials: 'same-origin', signal,
      ...(body === undefined ? {} : { body: multipart ? body : JSON.stringify(body) }),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot reach the server. Please try again.');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const error = new Error(data.detail || data.message || ({
      401: 'Please sign in with a valid email and password.',
      403: 'Your request could not be verified. Please try again.',
      409: 'This email is already registered.',
    }[response.status]) || 'The request failed. Please try again.');
    error.status = response.status;
    throw error;
  }
  if (response.status === 204 || emptyResponse) return null;
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The API is unavailable. Check that the backend is running.');
  }
  return response.json();
}
