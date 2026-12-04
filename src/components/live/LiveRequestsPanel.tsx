import { useState } from "react";
import { ChevronRight, Music2 } from "lucide-react";
import { isSupabaseConfigured, supabase } from "../../api/supabaseClient";

type RequestStatus = "pending" | "played";
type GuestRequest = {
  id: number;
  title: string;
  artist: string;
  status: RequestStatus;
};

export default function LiveRequestsPanel() {
  const catalogUrl = import.meta.env.BASE_URL + "requests/";
  const [requests, setRequests] = useState<GuestRequest[]>([]);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Connect to load guest requests.");

  async function refresh() {
    setBusy(true);
    try {
      if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in to Supabase from Cloud Sync first.");
      const access = await supabase.from("dj_request_operators").select("user_id")
        .eq("user_id", user.id).maybeSingle();
      if (access.error) throw access.error;
      if (!access.data) throw new Error("This account does not have access to guest requests.");
      const { data, error } = await supabase.from("dj_guest_requests")
        .select("id, title, artist, status").order("created_at", { ascending: false })
        .order("id", { ascending: false }).limit(100);
      if (error) throw error;
      setRequests(data);
      setConnected(true);
      setMessage(data.length ? (data.length === 100 ? "Showing the latest 100 requests." : "") : "No guest requests yet.");
    } catch (error) {
      setConnected(false);
      setRequests([]);
      setMessage(error instanceof Error ? error.message : "Could not connect. Check the requests database setup.");
    } finally {
      setBusy(false);
    }
  }

  async function changeRequest(id: number, status: RequestStatus | "erase") {
    if (status === "erase" && !window.confirm("Erase this request?")) return;
    setBusy(true);
    try {
      const table = supabase.from("dj_guest_requests");
      const operation = status === "erase" ? table.delete() : table.update({ status });
      const { data, error } = await operation.eq("id", id).select("id").single();
      if (error || !data) throw error ?? new Error("Request unavailable");
      await refresh();
    } catch {
      setMessage("Could not save the change. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="live-requests">
      <summary>
        <Music2 size={18} aria-hidden="true" />
        <strong>Requests</strong>
        <ChevronRight className="live-requests__chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="live-requests__body">
        <div className="live-requests__actions">
          <button type="button" disabled={busy || connected} onClick={() => void refresh()}>
            {connected ? "Connected" : "Connect"}
          </button>
          <button type="button" disabled={busy || !connected} onClick={() => void refresh()}>Refresh</button>
          <a href={catalogUrl} target="_blank" rel="noopener">Open guest catalog</a>
        </div>
        <p role="status">{busy ? "Updating requests…" : message}</p>
        {requests.length > 0 && (
          <ul className="live-requests__list">
            {requests.map((request) => (
              <li key={request.id}>
                <div><strong>{request.title}</strong><div>{request.artist}</div></div>
                <div className="live-requests__actions">
                  <span className={"live-requests__status live-requests__status--" + request.status}>
                    {request.status === "played" ? "Played" : "Pending"}
                  </span>
                  <button type="button" disabled={busy || request.status === "played"} onClick={() => void changeRequest(request.id, "played")}>Played</button>
                  <button type="button" disabled={busy || request.status === "pending"} onClick={() => void changeRequest(request.id, "pending")}>Pending</button>
                  <button type="button" disabled={busy} onClick={() => void changeRequest(request.id, "erase")}>Erase</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
