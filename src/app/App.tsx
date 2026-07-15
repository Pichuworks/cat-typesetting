import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  LoaderCircle,
  Play,
  ShieldCheck,
  Square,
  TriangleAlert,
} from 'lucide-react';
import type { VipsProofReport } from '@/export/vips-proof.types';
import { strings } from './strings';

type ProofState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'passed'; report: VipsProofReport }
  | { status: 'failed'; message: string };

const capabilityLabels: Readonly<Record<keyof VipsProofReport['capabilities'], string>> = {
  crossOriginIsolated: '跨源隔离',
  sharedArrayBuffer: '共享内存',
  wasmSimd: 'WASM SIMD',
  wasmExceptionHandling: 'WASM 异常处理',
  opfs: 'OPFS',
  syncAccessHandle: '同步文件句柄',
};

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function App() {
  const [proof, setProof] = useState<ProofState>({ status: 'idle' });
  const controllerRef = useRef<AbortController | null>(null);

  const runProof = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setProof({ status: 'running' });
    try {
      const { runVipsProof } = await import('@/export/vips-proof-client');
      const report = await runVipsProof(controller.signal);
      setProof({ status: 'passed', report });
    } catch (error) {
      if (controller.signal.aborted) {
        setProof({ status: 'idle' });
      } else {
        setProof({ status: 'failed', message: errorMessage(error) });
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  const cancelProof = () => controllerRef.current?.abort();
  const isRunning = proof.status === 'running';

  return (
    <div className="app-shell">
      <header className="titlebar">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            PS
          </span>
          <div>
            <h1>{strings.appName}</h1>
            <p>{strings.appSubtitle}</p>
          </div>
        </div>
        <span className="privacy-badge">
          <ShieldCheck size={15} />
          {strings.localOnly}
        </span>
      </header>

      <main aria-label={strings.appName}>
        <section className="diagnostic-panel" aria-labelledby="engine-heading">
          <div className="panel-heading">
            <div className="panel-title">
              <span className="section-icon">
                <Cpu size={19} />
              </span>
              <div>
                <h2 id="engine-heading">{strings.phaseTitle}</h2>
                <p>{strings.phaseDescription}</p>
              </div>
            </div>
            {isRunning ? (
              <button className="secondary-button" type="button" onClick={cancelProof}>
                <Square size={15} fill="currentColor" />
                {strings.cancelProof}
              </button>
            ) : (
              <button className="primary-button" type="button" onClick={() => void runProof()}>
                <Play size={16} fill="currentColor" />
                {strings.runProof}
              </button>
            )}
          </div>

          <div
            className={`proof-status proof-status--${proof.status}`}
            role="status"
            data-testid="proof-status"
          >
            {proof.status === 'running' && <LoaderCircle className="spinner" size={19} />}
            {proof.status === 'passed' && <CheckCircle2 size={19} />}
            {proof.status === 'failed' && <TriangleAlert size={19} />}
            {proof.status === 'idle' && <span className="status-dot" aria-hidden="true" />}
            <span>
              {proof.status === 'idle' && strings.idleStatus}
              {proof.status === 'running' && strings.runningStatus}
              {proof.status === 'passed' && strings.passedStatus}
              {proof.status === 'failed' && `${strings.failedStatus}：${proof.message}`}
            </span>
          </div>

          {proof.status === 'passed' && <ProofDetails report={proof.report} />}
        </section>
      </main>

      <footer className="statusbar">
        <span>{strings.footer}</span>
        <span>libvips 8.18 · LittleCMS 2.19</span>
      </footer>
    </div>
  );
}

function ProofDetails({ report }: { report: VipsProofReport }) {
  return (
    <div className="proof-details" data-testid="proof-details">
      <dl>
        <div>
          <dt>{strings.engine}</dt>
          <dd>
            libvips {report.engine.libvips} / Emscripten {report.engine.emscripten}
          </dd>
        </div>
        <div>
          <dt>{strings.output}</dt>
          <dd>
            {report.output.width} × {report.output.height} px
          </dd>
        </div>
        <div>
          <dt>{strings.bits}</dt>
          <dd>{report.output.bitsPerSample.join(' / ')} bit RGB</dd>
        </div>
        <div>
          <dt>{strings.compression}</dt>
          <dd>{report.output.compression}（Deflate）</dd>
        </div>
        <div>
          <dt>{strings.resolution}</dt>
          <dd>
            {report.output.ppiX.toFixed(0)} × {report.output.ppiY.toFixed(0)} PPI
          </dd>
        </div>
        <div>
          <dt>{strings.profile}</dt>
          <dd>{report.output.iccBytes.toLocaleString()} bytes</dd>
        </div>
      </dl>
      <div className="capability-list" aria-label={strings.capabilities}>
        {Object.entries(report.capabilities).map(([key, available]) => (
          <span
            className={available ? 'capability capability--yes' : 'capability capability--no'}
            key={key}
          >
            {available ? <CheckCircle2 size={13} /> : <TriangleAlert size={13} />}
            {capabilityLabels[key as keyof typeof capabilityLabels]}
          </span>
        ))}
      </div>
    </div>
  );
}
