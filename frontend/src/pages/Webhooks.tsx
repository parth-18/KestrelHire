import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

interface Webhook {
  id: string;
  url: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
  _count?: {
    webhookDeliveries: number;
  };
}

interface WebhookDelivery {
  id: string;
  event: string;
  status: string;
  responseCode: number | null;
  attemptCount: number;
  lastError: string | null;
  nextRetryAt: string | null;
  createdAt: string;
}

const AVAILABLE_EVENTS = [
  { id: 'application.stage_changed', label: 'Application Stage Changed' },
  { id: 'application.hired', label: 'Application Hired' },
];

export default function Webhooks() {
  const [webhooks, setWebhooks] = useState<Webhook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Registration form state
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([
    'application.stage_changed',
    'application.hired',
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Deliveries drawer/modal state
  const [selectedWebhook, setSelectedWebhook] = useState<Webhook | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);
  const [retrying, setRetrying] = useState(false);

  // Manual summary trigger state
  const [summaryType, setSummaryType] = useState<'all' | 'interviewer' | 'recruiter'>('all');
  const [triggeringSummary, setTriggeringSummary] = useState(false);

  const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
  });

  const fetchWebhooks = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await axios.get('/api/v1/webhooks', { headers: authHeaders() });
      setWebhooks(response.data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load webhooks');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWebhooks();
  }, [fetchWebhooks]);

  const handleToggleEvent = (eventId: string) => {
    setSelectedEvents((prev) =>
      prev.includes(eventId) ? prev.filter((e) => e !== eventId) : [...prev, eventId]
    );
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!url.trim()) {
      setError('Webhook URL is required');
      return;
    }
    if (selectedEvents.length === 0) {
      setError('Select at least one event');
      return;
    }

    try {
      setSubmitting(true);
      await axios.post(
        '/api/v1/webhooks',
        {
          url: url.trim(),
          events: selectedEvents,
          ...(secret.trim() ? { secret: secret.trim() } : {}),
        },
        { headers: authHeaders() }
      );
      setUrl('');
      setSecret('');
      setSuccess('Webhook registered successfully');
      await fetchWebhooks();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to register webhook');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (webhook: Webhook) => {
    setError(null);
    setSuccess(null);
    try {
      await axios.patch(
        `/api/v1/webhooks/${webhook.id}`,
        { isActive: !webhook.isActive },
        { headers: authHeaders() }
      );
      setSuccess(`Webhook ${webhook.isActive ? 'disabled' : 'enabled'}`);
      await fetchWebhooks();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to update webhook');
    }
  };

  const handleDelete = async (webhookId: string) => {
    setError(null);
    setSuccess(null);
    try {
      await axios.delete(`/api/v1/webhooks/${webhookId}`, { headers: authHeaders() });
      if (selectedWebhook?.id === webhookId) {
        setSelectedWebhook(null);
        setDeliveries([]);
      }
      setSuccess('Webhook deleted');
      await fetchWebhooks();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete webhook');
    }
  };

  const handleViewDeliveries = async (webhook: Webhook) => {
    setSelectedWebhook(webhook);
    setLoadingDeliveries(true);
    setError(null);
    try {
      const response = await axios.get(`/api/v1/webhooks/${webhook.id}/deliveries`, {
        headers: authHeaders(),
      });
      setDeliveries(response.data.deliveries || []);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load deliveries');
    } finally {
      setLoadingDeliveries(false);
    }
  };

  const handleRetryFailed = async () => {
    setRetrying(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await axios.post(
        '/api/v1/webhooks/deliveries/retry',
        {},
        { headers: authHeaders() }
      );
      setSuccess(response.data.message || 'Retry completed');
      if (selectedWebhook) {
        await handleViewDeliveries(selectedWebhook);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to retry deliveries');
    } finally {
      setRetrying(false);
    }
  };

  const handleTriggerSummary = async () => {
    setTriggeringSummary(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await axios.post(
        '/api/v1/notifications/trigger-summary',
        { summaryType },
        { headers: authHeaders() }
      );
      setSuccess(response.data.message || 'Summary emails triggered');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to trigger summary emails');
    } finally {
      setTriggeringSummary(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Webhooks & Notifications</h1>
        <button
          onClick={handleRetryFailed}
          disabled={retrying}
          className="px-4 py-2 text-sm font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 disabled:opacity-50"
        >
          {retrying ? 'Retrying...' : 'Retry Failed Deliveries'}
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-md text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="p-4 bg-green-50 border border-green-200 text-green-700 rounded-md text-sm">
          {success}
        </div>
      )}

      {/* Register Webhook Form */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Register Webhook</h2>
        <form onSubmit={handleRegister} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Endpoint URL
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/webhooks/kestrel"
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Signing Secret (optional)
              </label>
              <input
                type="text"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="Optional HMAC-SHA256 secret"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Subscribed Events
            </label>
            <div className="flex flex-wrap gap-4">
              {AVAILABLE_EVENTS.map((ev) => (
                <label key={ev.id} className="inline-flex items-center space-x-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={selectedEvents.includes(ev.id)}
                    onChange={() => handleToggleEvent(ev.id)}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>{ev.label} ({ev.id})</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Registering...' : 'Register Webhook'}
          </button>
        </form>
      </div>

      {/* Registered Webhooks List */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Registered Webhooks</h2>
        </div>
        {loading ? (
          <div className="p-6 text-center text-gray-500">Loading webhooks...</div>
        ) : webhooks.length === 0 ? (
          <div className="p-6 text-center text-gray-500">
            No webhooks registered yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">URL</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Events</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Deliveries</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {webhooks.map((wh) => (
                  <tr key={wh.id}>
                    <td className="px-6 py-4 text-sm text-gray-900 break-all">{wh.url}</td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      <div className="flex flex-wrap gap-1">
                        {(Array.isArray(wh.events) ? wh.events : []).map((ev) => (
                          <span
                            key={ev}
                            className="px-2 py-0.5 text-xs bg-gray-100 text-gray-700 rounded"
                          >
                            {ev}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          wh.isActive
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {wh.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {wh._count?.webhookDeliveries ?? 0}
                    </td>
                    <td className="px-6 py-4 text-right text-sm space-x-3 whitespace-nowrap">
                      <button
                        onClick={() => handleViewDeliveries(wh)}
                        className="text-blue-600 hover:text-blue-800 font-medium"
                      >
                        Deliveries
                      </button>
                      <button
                        onClick={() => handleToggleActive(wh)}
                        className="text-amber-600 hover:text-amber-800 font-medium"
                      >
                        {wh.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        onClick={() => handleDelete(wh.id)}
                        className="text-red-600 hover:text-red-800 font-medium"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delivery History */}
      {selectedWebhook && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900">
              Deliveries for {selectedWebhook.url}
            </h2>
            <button
              onClick={() => setSelectedWebhook(null)}
              className="text-sm text-gray-500 hover:text-gray-700"
            >
              Close
            </button>
          </div>
          {loadingDeliveries ? (
            <div className="p-6 text-center text-gray-500">Loading deliveries...</div>
          ) : deliveries.length === 0 ? (
            <div className="p-6 text-center text-gray-500">No deliveries recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Event</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">HTTP Code</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Attempts</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Error</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Created</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="px-6 py-4 text-sm text-gray-900">{d.event}</td>
                      <td className="px-6 py-4 text-sm">
                        <span
                          className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                            d.status === 'succeeded'
                              ? 'bg-green-100 text-green-800'
                              : d.status === 'failed'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-yellow-100 text-yellow-800'
                          }`}
                        >
                          {d.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">{d.responseCode ?? '-'}</td>
                      <td className="px-6 py-4 text-sm text-gray-600">{d.attemptCount}</td>
                      <td className="px-6 py-4 text-sm text-red-600 max-w-xs truncate">
                        {d.lastError ?? '-'}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        {new Date(d.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Manual Summary Email Trigger (Admin Testing) */}
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-2">Summary Email Testing</h2>
        <p className="text-sm text-gray-600 mb-4">
          Manually trigger daily interviewer pending-feedback and recruiter stale-application summary emails to Mailpit.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={summaryType}
            onChange={(e) => setSummaryType(e.target.value as 'all' | 'interviewer' | 'recruiter')}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm"
          >
            <option value="all">All Summaries</option>
            <option value="interviewer">Interviewer Pending Feedback</option>
            <option value="recruiter">Recruiter Stale Applications</option>
          </select>
          <button
            onClick={handleTriggerSummary}
            disabled={triggeringSummary}
            className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700 disabled:opacity-50"
          >
            {triggeringSummary ? 'Triggering...' : 'Trigger Summary Emails'}
          </button>
        </div>
      </div>
    </div>
  );
}
