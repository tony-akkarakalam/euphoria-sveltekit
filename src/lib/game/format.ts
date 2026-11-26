const number = new Intl.NumberFormat();
export const formatScore = (value: number) => number.format(value);
export const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
