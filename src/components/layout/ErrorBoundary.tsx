import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center">
        <p className="mb-2 text-[20px] font-semibold">Etwas ist schiefgelaufen</p>
        <p className="mb-6 text-[15px] text-label3">Deine Daten sind sicher gespeichert. Lade die Ansicht neu.</p>
        <pre className="mb-6 overflow-auto rounded-lg bg-fill/10 p-3 text-left text-[12px] text-label3">{this.state.error.message}</pre>
        <button className="h-11 rounded-xl bg-accent px-5 font-semibold text-white" onClick={() => { this.setState({ error: null }); location.hash = '#/'; location.reload(); }}>Neu laden</button>
      </div>
    );
  }
}
