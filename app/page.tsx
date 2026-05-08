"use client";

import { useMemo, useState } from "react";

const FS_MHZ_DEFAULT = 25;

function sinc(x: number) {
  if (Math.abs(x) < 1e-12) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

// ∫₀^A sinc²(x) dx using composite Simpson's rule. sinc here is the
// normalized sinc (sin(πx)/(πx)), so ∫_{-∞}^{∞} sinc²(x) dx = 1.
function integrateSincSquared(A: number): number {
  if (A <= 0) return 0;
  const N = Math.max(2000, Math.ceil(A * 200)) & ~1; // even
  const h = A / N;
  let sum = 1 + sinc(A) ** 2; // sinc(0)^2 = 1
  for (let i = 1; i < N; i++) {
    const x = i * h;
    sum += (i % 2 === 0 ? 2 : 4) * sinc(x) ** 2;
  }
  return (sum * h) / 3;
}

// Energy fraction kept after IQ-domain decimation.
//   pulse:     N_c-cycle rectangular tone burst at f_0
//   τ = N_c/f_0,  baseband bandwidth half-width to first null = 1/τ = f_0/N_c
//   anti-alias filter cutoff after decimation = fs/(2D)
//   keep frequencies |f| < fs/(2D)
//   energy fraction = 2 ∫₀^A sinc²(x) dx, A = (fs/(2D)) · τ = N_c · fs / (2 D f_0)
function energyFraction(N_c: number, f0: number, D: number, fs: number) {
  const A = (N_c * fs) / (2 * D * f0);
  return 2 * integrateSincSquared(A);
}

function fmtPct(x: number) {
  return (x * 100).toFixed(2) + "%";
}

function tagFor(p: number) {
  if (p >= 0.95) return { cls: "good", label: "Safe" } as const;
  if (p >= 0.8) return { cls: "warn", label: "Marginal" } as const;
  return { cls: "bad", label: "Aggressive" } as const;
}

export default function Page() {
  const [Nc, setNc] = useState(3);
  const [f0, setF0] = useState(2.5); // MHz
  const [D, setD] = useState(4);
  const fs = FS_MHZ_DEFAULT;

  const energy = useMemo(
    () => energyFraction(Nc, f0, D, fs),
    [Nc, f0, D, fs]
  );

  const rows = useMemo(() => {
    const Ds = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32];
    return Ds.map((d) => ({ D: d, e: energyFraction(Nc, f0, d, fs) }));
  }, [Nc, f0, fs]);

  // Closed-form max D where the first null of the pulse just fits inside the
  // post-decimation Nyquist band: fs/(2D) ≥ f_0/N_c.
  const dMax = (fs * Nc) / (2 * f0);

  // Largest integer D that keeps ≥ 99% / 95% / 90% energy.
  const recommend = useMemo(() => {
    const result = { d99: 0, d95: 0, d90: 0 };
    for (let d = 1; d <= 64; d++) {
      const e = energyFraction(Nc, f0, d, fs);
      if (e >= 0.99) result.d99 = d;
      if (e >= 0.95) result.d95 = d;
      if (e >= 0.9) result.d90 = d;
    }
    return result;
  }, [Nc, f0, fs]);

  return (
    <main>
      <header>
        <h1>Decimation energy calculator</h1>
        <p>
          For an <em>N</em><sub>c</sub>-cycle RF pulse at carrier f<sub>0</sub>
          {" "}demodulated to IQ baseband, how much pulse energy survives a
          fast-time decimation by D from a {fs} MSPS ADC?
        </p>
      </header>

      <div className="grid">
        <section className="panel">
          <h2>Inputs</h2>

          <div className="field">
            <div className="field-row">
              <label htmlFor="nc">TX cycles N<sub>c</sub></label>
              <span className="field-value">
                <input
                  id="nc-num"
                  type="number"
                  min={1}
                  step={1}
                  value={Nc}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 1) setNc(v);
                  }}
                />
                <span className="unit">cycles</span>
              </span>
            </div>
            <input
              id="nc"
              type="range"
              min={1}
              max={20}
              step={1}
              value={Math.min(20, Math.max(1, Nc))}
              onChange={(e) => setNc(Number(e.target.value))}
            />
          </div>

          <div className="field">
            <div className="field-row">
              <label htmlFor="f0">Transmit frequency f<sub>0</sub></label>
              <span className="field-value">
                <input
                  id="f0-num"
                  type="number"
                  min={0.01}
                  step={0.1}
                  value={f0}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) setF0(v);
                  }}
                />
                <span className="unit">MHz</span>
              </span>
            </div>
            <input
              id="f0"
              type="range"
              min={0.5}
              max={12}
              step={0.1}
              value={Math.min(12, Math.max(0.5, f0))}
              onChange={(e) => setF0(Number(e.target.value))}
            />
          </div>

          <div className="field">
            <div className="field-row">
              <label htmlFor="d">Decimation factor D</label>
              <span className="field-value">
                <input
                  id="d-num"
                  type="number"
                  min={1}
                  step={1}
                  value={D}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 1) setD(Math.round(v));
                  }}
                />
                <span className="unit">×</span>
              </span>
            </div>
            <input
              id="d"
              type="range"
              min={1}
              max={32}
              step={1}
              value={Math.min(32, Math.max(1, D))}
              onChange={(e) => setD(Number(e.target.value))}
            />
          </div>
        </section>

        <section className="panel">
          <h2>Energy preserved</h2>
          <div className="metric">
            <div className="big" style={{ color: "var(--accent)" }}>
              {fmtPct(energy)}
            </div>
            <span className={`tag ${tagFor(energy).cls}`}>
              {tagFor(energy).label}
            </span>
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="bar">
              <div
                className="bar-fill"
                style={{ width: `${Math.min(100, energy * 100)}%` }}
              />
            </div>
          </div>

          <dl className="kv" style={{ marginTop: 18 }}>
            <dt>Pulse duration τ</dt>
            <dd>{(Nc / f0).toFixed(3)} µs</dd>
            <dt>Half-bandwidth (1st null)</dt>
            <dd>{(f0 / Nc).toFixed(3)} MHz</dd>
            <dt>Post-decim. sample rate</dt>
            <dd>{(fs / D).toFixed(3)} MSPS</dd>
            <dt>Anti-alias cutoff</dt>
            <dd>{(fs / (2 * D)).toFixed(3)} MHz</dd>
            <dt>D<sub>max</sub> (1st null fits)</dt>
            <dd>{dMax.toFixed(2)}</dd>
          </dl>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <h2>Spectrum vs anti-alias cutoff</h2>
        <Spectrum Nc={Nc} f0={f0} D={D} fs={fs} />
        <div className="legend">
          <span>
            <span className="swatch" style={{ background: "var(--accent-2)" }} />
            Pulse spectrum |P(f)|²
          </span>
          <span>
            <span className="swatch" style={{ background: "var(--good)" }} />
            Kept by anti-alias filter
          </span>
          <span>
            <span className="swatch" style={{ background: "var(--bad)" }} />
            Cutoff ±fs/(2D) = ±{(fs / (2 * D)).toFixed(2)} MHz
          </span>
        </div>
      </section>

      <section className="panel" style={{ marginTop: 16 }}>
        <h2>Energy preserved vs. D</h2>
        <table>
          <thead>
            <tr>
              <th>D</th>
              <th>Sample rate</th>
              <th>Energy kept</th>
              <th></th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const t = tagFor(r.e);
              return (
                <tr key={r.D} className={r.D === D ? "current" : ""}>
                  <td>{r.D}×</td>
                  <td>{(fs / r.D).toFixed(2)} MSPS</td>
                  <td>{fmtPct(r.e)}</td>
                  <td style={{ width: 220 }}>
                    <div className="bar">
                      <div
                        className="bar-fill"
                        style={{ width: `${Math.min(100, r.e * 100)}%` }}
                      />
                    </div>
                  </td>
                  <td>
                    <span className={`tag ${t.cls}`}>{t.label}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <p style={{ marginTop: 14, color: "var(--muted)", fontSize: 13 }}>
          For N<sub>c</sub>={Nc}, f<sub>0</sub>={f0.toFixed(2)} MHz, the largest D
          that keeps{" "}
          <strong style={{ color: "var(--good)" }}>≥99%</strong> energy is{" "}
          <strong>{recommend.d99 || "—"}</strong>,{" "}
          <strong style={{ color: "var(--good)" }}>≥95%</strong> →{" "}
          <strong>{recommend.d95 || "—"}</strong>,{" "}
          <strong style={{ color: "var(--warn)" }}>≥90%</strong> →{" "}
          <strong>{recommend.d90 || "—"}</strong>.
        </p>
      </section>

    </main>
  );
}

function Spectrum({
  Nc,
  f0,
  D,
  fs,
}: {
  Nc: number;
  f0: number;
  D: number;
  fs: number;
}) {
  const W = 920;
  const H = 220;
  const padL = 40;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const tau = Nc / f0;
  const cutoff = fs / (2 * D);
  // x-axis range: comfortably show the cutoff line and a few sinc lobes.
  const xMax = Math.max(cutoff * 1.2, (4 * f0) / Nc);
  const xMin = -xMax;

  const N = 600;
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const f = xMin + (i * (xMax - xMin)) / N;
    pts.push({ x: f, y: sinc(f * tau) ** 2 });
  }
  const yMax = 1.05;

  const xToPx = (x: number) =>
    padL + ((x - xMin) / (xMax - xMin)) * innerW;
  const yToPx = (y: number) => padT + (1 - y / yMax) * innerH;

  const linePath = pts
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${xToPx(p.x).toFixed(1)},${yToPx(p.y).toFixed(1)}`
    )
    .join(" ");

  const keptPts = pts.filter((p) => p.x >= -cutoff && p.x <= cutoff);
  const keptPath =
    keptPts.length > 1
      ? `M${xToPx(keptPts[0].x).toFixed(1)},${yToPx(0).toFixed(1)} ` +
        keptPts
          .map((p) => `L${xToPx(p.x).toFixed(1)},${yToPx(p.y).toFixed(1)}`)
          .join(" ") +
        ` L${xToPx(keptPts[keptPts.length - 1].x).toFixed(1)},${yToPx(0).toFixed(1)} Z`
      : "";

  const ticks: number[] = [];
  const step = Math.max(0.5, Math.round(xMax / 5));
  for (let v = -Math.floor(xMax / step) * step; v <= xMax; v += step) {
    ticks.push(Number(v.toFixed(2)));
  }

  return (
    <svg
      className="spectrum"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="Pulse spectrum and anti-alias passband"
    >
      <line
        x1={padL}
        x2={padL + innerW}
        y1={padT + innerH}
        y2={padT + innerH}
        stroke="var(--border)"
      />
      <line
        x1={padL}
        x2={padL}
        y1={padT}
        y2={padT + innerH}
        stroke="var(--border)"
      />

      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={xToPx(t)}
            x2={xToPx(t)}
            y1={padT + innerH}
            y2={padT + innerH + 4}
            stroke="var(--border)"
          />
          <text
            x={xToPx(t)}
            y={padT + innerH + 16}
            textAnchor="middle"
            fontSize="11"
            fill="var(--muted)"
          >
            {t}
          </text>
        </g>
      ))}
      <text
        x={padL + innerW}
        y={padT + innerH + 16}
        textAnchor="end"
        fontSize="11"
        fill="var(--muted)"
      >
        f (MHz, baseband)
      </text>

      {keptPath && (
        <path
          d={keptPath}
          fill="rgba(74,222,128,0.18)"
          stroke="rgba(74,222,128,0.6)"
          strokeWidth="1"
        />
      )}

      <path
        d={linePath}
        fill="none"
        stroke="var(--accent-2)"
        strokeWidth="1.6"
      />

      <line
        x1={xToPx(-cutoff)}
        x2={xToPx(-cutoff)}
        y1={padT}
        y2={padT + innerH}
        stroke="var(--bad)"
        strokeDasharray="4 3"
      />
      <line
        x1={xToPx(cutoff)}
        x2={xToPx(cutoff)}
        y1={padT}
        y2={padT + innerH}
        stroke="var(--bad)"
        strokeDasharray="4 3"
      />
    </svg>
  );
}
