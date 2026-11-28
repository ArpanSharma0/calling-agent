import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './old-style.css'
import './App.css'
import './theme.css'
import './brand.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
