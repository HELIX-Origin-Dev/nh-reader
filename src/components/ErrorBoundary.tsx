import React from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#0b0c12',
            color: '#f8fafc',
            padding: 32,
          }}
        >
          <div
            style={{
              maxWidth: 540,
              background: '#121420',
              border: '1px solid rgba(237,37,83,0.45)',
              borderRadius: 14,
              padding: 24,
            }}
          >
            <h2 style={{ margin: '0 0 8px', color: '#ff3b69' }}>NH Reader UI Error</h2>
            <p style={{ margin: '0 0 14px', color: '#a5b1c8', fontSize: 13 }}>
              {this.state.error.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                background: '#ed2553',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '8px 16px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Reload Window
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
