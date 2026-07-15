import { useRef, useState } from 'react';
import { CheckCircle2, LoaderCircle, Play, Square, TriangleAlert } from 'lucide-react';
import { strings } from '@/app/i18n';
import type { VipsProofReport } from '@/export/vips-proof.types';

type ProofState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'passed'; report: VipsProofReport }
  | { status: 'failed'; message: string };

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
const capabilityKeys = [
  'crossOriginIsolated',
  'sharedArrayBuffer',
  'wasmSimd',
  'wasmExceptionHandling',
  'opfs',
  'syncAccessHandle',
] as const satisfies readonly (keyof VipsProofReport['capabilities'])[];

export function EngineDiagnostics() {
  const [proof, setProof] = useState<ProofState>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);

  const runProof = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setProof({ status: 'running' });
    try {
      const { runVipsProof } = await import('@/export/vips-proof-client');
      setProof({ status: 'passed', report: await runVipsProof(controller.signal) });
    } catch (error) {
      setProof(
        controller.signal.aborted
          ? { status: 'idle' }
          : { status: 'failed', message: errorMessage(error) },
      );
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  const statusText = {
    idle: strings.properties.engineIdle,
    running: strings.properties.engineRunning,
    passed: strings.properties.enginePassed,
    failed:
      proof.status === 'failed'
        ? `${strings.properties.engineFailed}：${proof.message}`
        : strings.properties.engineFailed,
  }[proof.status];

  return (
    <div className="engine-diagnostics">
      <div
        className={`engine-proof-status engine-proof-status--${proof.status}`}
        aria-live="polite"
        data-testid="proof-status"
      >
        {proof.status === 'running' && <LoaderCircle className="spinner" size={15} />}
        {proof.status === 'passed' && <CheckCircle2 size={15} />}
        {proof.status === 'failed' && <TriangleAlert size={15} />}
        {proof.status === 'idle' && <span className="status-dot" aria-hidden="true" />}
        <span>{statusText}</span>
      </div>
      {proof.status === 'passed' && <EngineReport report={proof.report} />}
      {proof.status === 'running' ? (
        <button type="button" onClick={() => controllerRef.current?.abort()}>
          <Square size={13} fill="currentColor" />
          {strings.properties.cancelEngineProof}
        </button>
      ) : (
        <button type="button" onClick={() => void runProof()}>
          <Play size={13} fill="currentColor" />
          {strings.properties.runEngineProof}
        </button>
      )}
    </div>
  );
}

function EngineReport({ report }: { report: VipsProofReport }) {
  return (
    <div className="engine-report" data-testid="proof-details">
      <dl>
        <div>
          <dt>{strings.properties.engineVersion}</dt>
          <dd>
            libvips {report.engine.libvips} / Emscripten {report.engine.emscripten}
          </dd>
        </div>
        <div>
          <dt>{strings.properties.engineOutput}</dt>
          <dd>
            {report.output.width} × {report.output.height} px ·{' '}
            {report.output.bitsPerSample.join(' / ')} bit RGB
          </dd>
        </div>
        <div>
          <dt>{strings.properties.engineCompression}</dt>
          <dd>{report.output.compression}（Deflate）</dd>
        </div>
        <div>
          <dt>{strings.properties.enginePpi}</dt>
          <dd>
            {report.output.ppiX.toFixed(0)} × {report.output.ppiY.toFixed(0)} PPI
          </dd>
        </div>
        <div>
          <dt>{strings.properties.engineIcc}</dt>
          <dd>{report.output.iccBytes.toLocaleString()} bytes</dd>
        </div>
      </dl>
      <div className="engine-capabilities">
        {capabilityKeys.map((key) => {
          const available = report.capabilities[key];
          return (
            <span key={key} data-supported={available}>
              {available ? <CheckCircle2 size={11} /> : <TriangleAlert size={11} />}
              {strings.properties.capabilities[key]}
            </span>
          );
        })}
      </div>
    </div>
  );
}
