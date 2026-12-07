import React from 'react'
import ReactDOM from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './styles.css'

// Check for a new service-worker build whenever the app opens. Combined with
// registerType: 'autoUpdate', this helps devices leave stale cached app shells.
registerSW({
  immediate: true,
  onRegisteredSW: (_swUrl, registration) => {
    if (!registration) return
    void registration.update().catch((error: unknown) => {
      console.warn('Service worker update check failed', error)
    })
  },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
