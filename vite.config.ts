import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/RangeDay/',
  plugins: [react(), tailwindcss(), VitePWA({
    registerType:'prompt',
    devOptions:{enabled:false},
    manifest:{name:'Range Day',short_name:'Range Day',description:'Precision rifle match logging',theme_color:'#0f172a',background_color:'#0f172a',display:'standalone',start_url:'./',scope:'./',icons:[{src:'pwa-192x192.png',sizes:'192x192',type:'image/png'},{src:'pwa-512x512.png',sizes:'512x512',type:'image/png'},{src:'pwa-maskable-512x512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]},
    workbox:{maximumFileSizeToCacheInBytes:4*1024*1024},
  })],
})
