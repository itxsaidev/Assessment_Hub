import { Component } from 'react'
import type { ReactNode } from 'react'
import { EmptyState } from './states'
import { Button } from './ui/button'

/** Shows a way forward when a page fails to load or crashes, instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert">
        <EmptyState art="problem" heading="h1" title="This page didn’t load" action={<Button onClick={() => window.location.reload()}>Reload the page</Button>}>
          The app may have been updated, or your connection dropped. Anything you’ve saved is safe, and so is an exam in progress.
        </EmptyState>
      </div>
    )
  }
}
