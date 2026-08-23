import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true, // Send and receive HTTP-Only cookies
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.error?.message ||
      error.message ||
      'An unexpected error occurred.';
    const code = error.response?.data?.error?.code || 'UNKNOWN_ERROR';
    return Promise.reject({ ...error, customMessage: message, code });
  }
);
