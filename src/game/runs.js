export const newRun = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
export const isRun = (value) => typeof value === 'string' && /^[a-z0-9]{8}$/.test(value);
