export function SafetyProgress({ label, value, total, loading = false, detail }) {
  const safeTotal = Number.isFinite(total) && total > 0 ? total : 0;
  const safeValue = Number.isFinite(value)
    ? Math.max(0, Math.min(value, safeTotal))
    : 0;
  const percentage = safeTotal ? Math.round((safeValue / safeTotal) * 100) : 0;

  return (
    <div className="safety-progress">
      <div className="safety-progress-heading">
        <b>{label}</b>
        <span>{loading ? "—" : `${safeValue} / ${safeTotal}`}</span>
      </div>
      <div
        className="safety-progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeTotal || 1}
        aria-valuenow={safeValue}
      >
        <span style={{ width: `${loading ? 0 : percentage}%` }} />
      </div>
      <small>{loading ? "Memuat data..." : detail || `${percentage}% tercapai`}</small>
    </div>
  );
}

export function SafetyRiskBadge({ value }) {
  const normalized = String(value || "").trim().toLowerCase();
  const tone = ({
    low: "low",
    rendah: "low",
    medium: "medium",
    sedang: "medium",
    high: "high",
    tinggi: "high",
    extreme: "critical",
    ekstrem: "critical",
    critical: "critical",
    kritis: "critical",
  })[normalized] || "unrated";

  return (
    <span className={`safety-risk-badge ${tone}`}>
      {value || "—"}
    </span>
  );
}

export function SafetyActivityTimeline({ items, emptyMessage }) {
  if (!items.length) {
    return <p className="safety-timeline-empty">{emptyMessage}</p>;
  }

  return (
    <ol className="safety-activity-timeline">
      {items.map((item) => (
        <li key={item.activity}>
          <span className={`safety-timeline-marker ${item.statusClass}`} aria-hidden="true" />
          <div className="safety-timeline-content">
            <div className="safety-timeline-meta">
              <time>{item.date}</time>
              <span>{item.module}</span>
            </div>
            <b>{item.activity}</b>
            <span className={`activity-status ${item.statusClass}`}>{item.status}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
