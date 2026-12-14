import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  // 读取全部环境变量（含 VITE_API_BASE_URL），供代理使用
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [vue()],
    css: {
      preprocessorOptions: {
        scss: {
          api: 'modern-compiler'
        }
      }
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    server: {
      port: 3000,
      proxy: {
        // 实时语音识别 WebSocket：同源代理转发到后端，保证登录 cookie 随握手携带。
        // 跨域 WebSocket（前端 3001 直连 8080）时 cookie 不一定发送，会导致后端 401。
        '/api/v1/asr': {
          target: env.VITE_API_BASE_URL,
          changeOrigin: true,
          ws: true // 转发 WebSocket upgrade（不 rewrite，保留完整路径）
        },
        '/api': {
          target: env.VITE_API_BASE_URL,
          changeOrigin: true
          // 后端接口本身带 /api/v1 前缀，代理时不能再删除 /api
        },
        // 头像等后端静态资源走同源代理，规避后端 helmet 的 CORP/CSP 对跨源加载的限制
        '/uploads': {
          target: env.VITE_API_BASE_URL,
          changeOrigin: true
        }
      }
    },
    build: {
      rollupOptions: {
        output: {
          entryFileNames: 'js/[name]-[hash].js',
          chunkFileNames: 'js/[name]-[hash].js',
          assetFileNames: (assetInfo) => {
            const name = assetInfo.names?.[0] ?? assetInfo.name ?? ''
            if (name.endsWith('.css')) return 'css/[name]-[hash][extname]'
            if (/\.(png|jpe?g|gif|svg|webp|ico)$/.test(name)) {
              return 'images/[name]-[hash][extname]'
            }
            return 'assets/[name]-[hash][extname]'
          }
        }
      }
    }
  }
})
