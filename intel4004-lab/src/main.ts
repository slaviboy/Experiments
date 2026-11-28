import { initLabApp } from './ui/app.ts';
import { initCircuitTracer } from './circuit/tracer.ts';

function bootstrap(): void {
  initLabApp();
  initCircuitTracer();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
