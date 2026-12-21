import '@testing-library/jest-dom';
import { TextEncoder } from 'node:util';

// jsdom doesn't have TextEncoder, but react-router and the password check use it
if (!globalThis.TextEncoder) {
  Object.assign(globalThis, { TextEncoder });
}
