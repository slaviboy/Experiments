import { initLabApp } from './ui/app.ts';
import { initCircuitTracer } from './circuit/tracer.ts';
import { initSchematicsViewer } from './ui/schematics.ts';
import { initBusicomSimulator } from './ui/busicom.ts';

function bootstrap(): void {
  initLabApp();
  initCircuitTracer();
  initSchematicsViewer();
  initBusicomSimulator();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
