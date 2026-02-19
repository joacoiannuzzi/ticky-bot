const MILLISECONDS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const THOUSANDS = 1000;
const MILLIONS = 1_000_000;

export const formatDuration = (ms: number | null): string => {
  if (ms === null || ms === 0) {
    return "-";
  }
  if (ms < MILLISECONDS_PER_SECOND) {
    return `${ms}ms`;
  }
  const seconds = ms / MILLISECONDS_PER_SECOND;
  if (seconds < SECONDS_PER_MINUTE) {
    return `${seconds.toFixed(1)}s`;
  }
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const remainingSeconds = Math.round(seconds % SECONDS_PER_MINUTE);
  return `${minutes}m ${remainingSeconds}s`;
};

export const formatTokens = (tokens: number): string => {
  if (tokens === 0) {
    return "0";
  }
  if (tokens < THOUSANDS) {
    return tokens.toLocaleString();
  }
  if (tokens < MILLIONS) {
    return `${(tokens / THOUSANDS).toFixed(1)}K`;
  }
  return `${(tokens / MILLIONS).toFixed(2)}M`;
};

export const formatCost = (microcents: number): string => {
  const dollars = microcents / MILLIONS;
  return `$${dollars.toFixed(4)}`;
};

export const formatDate = (date: Date | null): string => {
  if (!date) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
};

export const formatPercentage = (n: number): string =>
  `${(n * 100).toFixed(1)}%`;

export const formatNumber = (n: number): string => n.toLocaleString();
