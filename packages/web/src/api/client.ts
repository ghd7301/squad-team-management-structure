import axios from 'axios';

const client = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// 请求拦截：自动附加 token
client.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('st_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 响应拦截：统一错误处理
client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      // 已在登录页时不刷新（登录失败也会返回 401）
      if (window.location.pathname !== '/login') {
        sessionStorage.removeItem('st_token');
        sessionStorage.removeItem('st_user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  },
);

export default client;
