import { StrictMode, Component, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

class ErrorBoundary extends Component<{children:ReactNode},{error:string|null}> {
  state={error:null as string|null}
  static getDerivedStateFromError(error:unknown){return {error:error instanceof Error?error.message:'Unexpected error'}}
  render(){return this.state.error?<main className="p-6"><h1 className="text-xl font-bold">Range Day encountered an error</h1><p>{this.state.error}</p><button className="btn mt-4" onClick={()=>location.reload()}>Reload</button></main>:this.props.children}
}

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)
