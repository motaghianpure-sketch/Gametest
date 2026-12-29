import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'خطایی در اجرای بازی رخ داد. لطفاً صفحه را دوباره بارگذاری کنید.';
    try {
      const parsed = JSON.parse(error.message) as { operationType?: string };
      if (parsed?.operationType) {
        message = 'ارتباط با فضای ابری اکانت با مشکل دسترسی روبرو شد. مجدداً وارد اکانت شوید.';
      }
    } catch {
      // plain runtime error
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error): void {
    console.error('App ErrorBoundary caught:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="flex h-full w-full items-center justify-center bg-[#071321] p-4 text-white"
        >
          <div className="frost-glass max-w-md rounded-3xl p-6 text-center shadow-2xl">
            <h2 className="text-xl font-black text-amber-300">خطای غیرمنتظره</h2>
            <p className="mt-2 text-sm text-sky-100/85">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 rounded-2xl bg-sky-500 px-5 py-2.5 text-sm font-black text-slate-950 transition active:scale-95"
            >
              بارگذاری مجدد بازی
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
