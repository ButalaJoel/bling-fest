import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App'

const root = document.getElementById('root')!
const app = <StrictMode><App /></StrictMode>
// Prerendered pages arrive with their HTML already inside #root: attach to it instead of redrawing.
if (root.hasChildNodes()) hydrateRoot(root, app)
else createRoot(root).render(app)
