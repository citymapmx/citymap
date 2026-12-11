import React from 'react';
import {ErrorBoundary} from './ErrorBoundary.jsx';
import LoadFailureView from './LoadFailureView.jsx';
import {hasCachedHomeContent} from '../lib/loadRecovery.js';

export class GlobalErrorBoundary extends ErrorBoundary {
  render() {
    return this.state.hasError
      ? (
        <LoadFailureView
          error={this.state.error}
          recovering={this.state.autoReloading}
          autoRetry={!this.state.autoReloading}
          hasCachedContent={hasCachedHomeContent()}
          fullPage
        />
      )
      : this.props.children;
  }
}
