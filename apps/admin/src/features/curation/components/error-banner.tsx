interface ErrorBannerProps {
  message: string;
}

export const ErrorBanner = ({ message }: ErrorBannerProps) => {
  return (
    <p
      role="alert"
      className="shrink-0 border-red-200 border-b bg-red-50 px-6 py-2 text-red-700 text-sm"
    >
      {message}
    </p>
  );
};
