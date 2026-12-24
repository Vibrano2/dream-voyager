import axios from 'axios';

// API base URL. Production runs same-origin on cPanel
// (dreamvoyagerg.com serves the site, /api is proxied to the Node app),
// so no absolute API host is baked into the bundle.
const getApiUrl = () => {
    const envUrl = import.meta.env.VITE_API_URL;
    if (envUrl && envUrl !== 'https://your-production-api.com/api') {
        return envUrl;
    }
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        return 'http://localhost:5000/api';
    }
    return '/api';
};

const api = axios.create({
    baseURL: getApiUrl(),
    headers: {
        'Content-Type': 'application/json'
    }
});

// Request interceptor to add auth token
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Access tokens are short-lived (15 min). On a 401, rotate the refresh
// token once and retry the original request; only clear the session if
// the refresh itself is rejected. Concurrent 401s share one refresh.
let refreshPromise: Promise<string> | null = null;

const refreshAccessToken = (): Promise<string> => {
    if (!refreshPromise) {
        refreshPromise = (async () => {
            const refreshToken = localStorage.getItem('refresh_token');
            if (!refreshToken) throw new Error('No refresh token');
            const response = await axios.post(`${getApiUrl()}/auth/refresh`, {
                refresh_token: refreshToken,
            });
            const session = response.data.session;
            localStorage.setItem('token', session.access_token);
            localStorage.setItem('refresh_token', session.refresh_token);
            return session.access_token as string;
        })().finally(() => {
            refreshPromise = null;
        });
    }
    return refreshPromise;
};

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const original = error.config;
        const isAuthEndpoint = original?.url?.includes('/auth/');
        if (error.response?.status === 401 && original && !original._retried && !isAuthEndpoint) {
            original._retried = true;
            try {
                const token = await refreshAccessToken();
                original.headers.Authorization = `Bearer ${token}`;
                return api(original);
            } catch {
                localStorage.removeItem('token');
                localStorage.removeItem('refresh_token');
            }
        } else if (error.response?.status === 401 && isAuthEndpoint) {
            // Login/refresh rejection: session is definitively dead only
            // for refresh; a failed login attempt must not clear a
            // still-valid stored session from another tab flow.
            if (original?.url?.includes('/auth/refresh')) {
                localStorage.removeItem('token');
                localStorage.removeItem('refresh_token');
            }
        }
        return Promise.reject(error);
    }
);

export default api;
