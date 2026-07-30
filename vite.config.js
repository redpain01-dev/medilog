import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// medilog.hyperdoctor.app 은 서브도메인 루트에 배포되므로 base는 '/' 입니다.
export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
});
