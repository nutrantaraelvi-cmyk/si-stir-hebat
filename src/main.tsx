import React from 'react'
import ReactDOM from 'react-dom/client'
import './styles/tokens.css'
import './styles/tailwind.css'
import './styles/global.css'
import './styles/school-theme.css'
import './styles/features.css'
import './styles/tailwind-components.css'
import './styles/theme-playful.css'
import './styles/motion-modern.css'
import './styles/theme-pop.css'
// Gaya bersama dimuat lebih dulu; tiap komponen mengimpor CSS miliknya sendiri.
import App from './app/App'
import { registerServiceWorker } from './register-sw'
import { startClientErrorReporting } from './lib/client-error-reporting'
startClientErrorReporting()
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)

registerServiceWorker()
