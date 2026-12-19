import axios from "axios";

const API = axios.create({
  baseURL: "http://127.0.0.1:8000",
});

// Har request ke saath JWT token automatically attach karein
API.interceptors.request.use((config) => {
  const token = localStorage.getItem("mindpulse_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 401 (Session Timeout / Unauthorized) par auto clear
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem("mindpulse_token");
      localStorage.removeItem("mindpulse_user");
    }
    return Promise.reject(error);
  }
);

export default API;