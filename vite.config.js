import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Dev proxy to avoid browser CORS errors when calling SiliconFlow
      '/api/siliconflow': {
        target: 'https://api.siliconflow.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/siliconflow/, ''),
      },
      // generated images come from S3 without CORS headers; fetch them through here
      "/img-proxy": {
        target: "https://s3.us-east-1.amazonaws.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/img-proxy/, ""),
    },
  }
}
})


