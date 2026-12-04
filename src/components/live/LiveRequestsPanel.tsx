import { ChevronRight, Music2 } from "lucide-react";

export default function LiveRequestsPanel() {
  const catalogUrl = import.meta.env.BASE_URL + "requests/";

  return (
    <details className="live-requests">
      <summary>
        <Music2 size={18} aria-hidden="true" />
        <strong>Requests</strong>
        <ChevronRight className="live-requests__chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="live-requests__body">
        <p>Guest requests will appear here once sending is connected.</p>
        <a href={catalogUrl} target="_blank" rel="noopener">Open guest catalog</a>
      </div>
    </details>
  );
}
