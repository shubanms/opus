import React from 'react';

export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="full-screen">
        <h1>Something broke</h1>
        <p className="soft">Your data is safe.</p>
        <button type="button" className="primary" onClick={() => window.location.assign(import.meta.env.BASE_URL)}>
          Reload OPUS
        </button>
      </div>
    );
  }
}
