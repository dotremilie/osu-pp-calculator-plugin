import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import ErrorNotice from './ErrorNotice'

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Failed to display calculator', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <main className="h-[600px] w-[520px] p-3">
          <ErrorNotice
            visible
            panel
            title="Couldn't display the calculator"
            description="An unexpected display error occurred. Reload the calculator to try again."
            action={{ kind: 'retry', onClick: () => window.location.reload() }}
          />
        </main>
      )
    }

    return this.props.children
  }
}

export default AppErrorBoundary
