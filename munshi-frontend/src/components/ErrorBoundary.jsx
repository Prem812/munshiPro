import React from 'react';

/** One broken page shows a message with a retry, instead of blanking the whole app. */
export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) { return { error }; }

  componentDidCatch(error, info) { console.error('[munshiPro] page crashed:', error, info?.componentStack); }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-8">
        <h2 className="text-xl font-black text-slate-800 dark:text-slate-100 mb-2">Is page mein kuch gadbad ho gayi</h2>
        <p className="text-slate-500 dark:text-slate-400 text-sm mb-5">Aapka data safe hai. Dobara try karein ya koi doosra page kholein.</p>
        <button onClick={() => this.setState({ error: null })} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl font-bold text-sm">
          Dobara try karein
        </button>
      </div>
    );
  }
}
