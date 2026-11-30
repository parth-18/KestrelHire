import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

export default function ApplicationsList() {
  const [applications, setApplications] = useState([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    stage: '',
    job: '',
    search: '',
    page: 1,
    limit: 20,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,
  });
  const navigate = useNavigate();

  const fetchApplications = async () => {
    try {
      setError('');
      const token = localStorage.getItem('token');
      const params = new URLSearchParams();
      if (filters.stage) params.append('stage', filters.stage);
      if (filters.job) params.append('job', filters.job);
      if (filters.search) params.append('search', filters.search);
      params.append('page', filters.page.toString());
      params.append('limit', filters.limit.toString());
      // Send the Prisma field explicitly for compatibility with deployed APIs
      // that still default to the legacy `created_at` column name.
      params.append('sortBy', 'createdAt');
      params.append('sortOrder', 'desc');

      const response = await axios.get(`/api/v1/applications?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setApplications(response.data.applications);
      setPagination(response.data.pagination);
    } catch (error) {
      console.error('Failed to fetch applications:', error);
      setError('Could not load applications. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, [filters]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    axios.get('/api/v1/jobs', { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => setJobs(response.data))
      .catch((error) => console.error('Failed to fetch jobs:', error));
  }, []);

  const handleCreateApplication = () => {
    navigate('/applications/create');
  };

  const handleViewApplication = (id: string) => {
    navigate(`/applications/${id}`);
  };

  const stages = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Applications</h1>
        <button
          onClick={handleCreateApplication}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
        >
          Create Application
        </button>
      </div>

      {error && <div role="alert" className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Stage</label>
            <select
              value={filters.stage}
              onChange={(e) => setFilters({ ...filters, stage: e.target.value, page: 1 })}
              className="w-full p-2 border border-gray-300 rounded"
            >
              <option value="">All Stages</option>
              {stages.map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Job</label>
            <select
              value={filters.job}
              onChange={(e) => setFilters({ ...filters, job: e.target.value, page: 1 })}
              className="w-full p-2 border border-gray-300 rounded"
            >
              <option value="">All Jobs</option>
              {jobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
            </select>
          </div>
          <div className="flex items-end">
            <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
            <input
              type="text"
              placeholder="Search candidates or jobs..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
              className="w-full p-2 border border-gray-300 rounded"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-sm font-medium text-gray-600">Candidate</th>
                <th className="px-6 py-3 text-sm font-medium text-gray-600">Job</th>
                <th className="px-6 py-3 text-sm font-medium text-gray-600">Stage</th>
                <th className="px-6 py-3 text-sm font-medium text-gray-600">Owner</th>
                <th className="px-6 py-3 text-sm font-medium text-gray-600">Applied Date</th>
                <th className="px-6 py-3 text-sm font-medium text-gray-600">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {applications.map((app: any) => (
                <tr key={app.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => handleViewApplication(app.id)}>
                  <td className="px-6 py-4">
                    <div className="font-medium">{app.candidate?.fullName || 'N/A'}</div>
                    <div className="text-sm text-gray-500">{app.candidate?.email || app.candidate?.phone || ''}</div>
                  </td>
                  <td className="px-6 py-4">{app.job?.title || 'N/A'}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${app.currentStage === 'applied' ? 'bg-blue-100 text-blue-700' : app.currentStage === 'screening' ? 'bg-yellow-100 text-yellow-700' : app.currentStage === 'interview' ? 'bg-purple-100 text-purple-700' : app.currentStage === 'offer' ? 'bg-green-100 text-green-700' : app.currentStage === 'hired' ? 'bg-green-200 text-green-800' : 'bg-gray-100 text-gray-700'}`}>
                      {app.currentStage}
                    </span>
                  </td>
                  <td className="px-6 py-4">{app.ownerRecruiter?.fullName || 'N/A'}</td>
                  <td className="px-6 py-4">{new Date(app.createdAt).toLocaleDateString()}</td>
                  <td className="px-6 py-4">
                    <button className="text-blue-600 hover:text-blue-700 text-sm">View</button>
                  </td>
                </tr>
              ))}
              {applications.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                    No applications found
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {pagination.totalPages > 1 && (
            <div className="px-6 py-4 bg-gray-50 flex justify-between items-center">
              <div className="text-sm text-gray-600">
                Showing {((pagination.page - 1) * pagination.limit) + 1} to {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total} results
              </div>
              <div className="flex gap-2">
                {pagination.page > 1 && (
                  <button
                    onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                    className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-100"
                  >
                    Previous
                  </button>
                )}
                {pagination.page < pagination.totalPages && (
                  <button
                    onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
                    className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-100"
                  >
                    Next
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
