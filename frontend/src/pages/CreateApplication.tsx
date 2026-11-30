import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

export default function CreateApplication() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingCandidates, setLoadingCandidates] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [createdApplicationId, setCreatedApplicationId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchJobs = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('/api/v1/jobs', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setJobs(response.data);
    } catch (error) {
      console.error('Failed to fetch jobs:', error);
    } finally {
      setLoadingJobs(false);
    }
  };

  const fetchCandidates = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get('/api/v1/candidates', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setCandidates(response.data.candidates);
    } catch (error) {
      console.error('Failed to fetch candidates:', error);
    } finally {
      setLoadingCandidates(false);
    }
  };

  useEffect(() => {
    fetchJobs();
    fetchCandidates();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type !== 'application/pdf') {
        setError('Only PDF files are allowed');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError('File size must be less than 10 MB');
        return;
      }
      setResumeFile(file);
      setError('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedJobId || !selectedCandidateId) {
      setError('Please select a job and candidate');
      return;
    }

    if (!resumeFile) {
      setError('Please upload a résumé PDF');
      return;
    }

    setUploading(true);
    let applicationId = createdApplicationId;

    try {
      const token = localStorage.getItem('token');
      if (!applicationId) {
        const response = await axios.post('/api/v1/applications', {
          jobId: selectedJobId,
          candidateId: selectedCandidateId,
        }, {
          headers: { Authorization: `Bearer ${token}` },
        });
        applicationId = response.data.id;
        setCreatedApplicationId(applicationId);
      }

      const formData = new FormData();
      formData.append('resume', resumeFile);
      await axios.post(`/api/v1/applications/${applicationId}/resume`, formData, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setSuccess('Application created and résumé uploaded successfully.');
      navigate(`/applications/${applicationId}`);
    } catch (error: any) {
      const detail = error.response?.data?.error || 'Please try again.';
      setError(applicationId
        ? `The application is saved, but its résumé could not be uploaded. ${detail} You can retry the upload.`
        : detail);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Create Application</h1>
        <button
          onClick={() => navigate('/applications')}
          className="text-gray-600 hover:text-gray-800 text-sm font-medium"
        >
          ← Back to Applications
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
          {error}
        </div>
      )}

      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded mb-6">
          {success}
        </div>
      )}

      <div className="bg-white rounded-lg shadow p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Job *</label>
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              disabled={loadingJobs || uploading || Boolean(createdApplicationId)}
              className="w-full p-2 border border-gray-300 rounded disabled:bg-gray-50"
            >
              <option value="">Select a job</option>
              {loadingJobs ? (
                <option>Loading jobs...</option>
              ) : (
                jobs.map((job: any) => (
                  <option key={job.id} value={job.id}>
                    {job.title} ({job.department || 'General'})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Candidate *</label>
            <select
              value={selectedCandidateId}
              onChange={(e) => setSelectedCandidateId(e.target.value)}
              disabled={loadingCandidates || uploading || Boolean(createdApplicationId)}
              className="w-full p-2 border border-gray-300 rounded disabled:bg-gray-50"
            >
              <option value="">Select a candidate</option>
              {loadingCandidates ? (
                <option>Loading candidates...</option>
              ) : (
                candidates.map((candidate: any) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.fullName} - {candidate.email || candidate.phone || 'No contact'}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Résumé Upload *</label>
            <div className="flex items-center space-x-3">
              <input
                type="file"
                accept=".pdf"
                onChange={handleFileChange}
                disabled={uploading}
                className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
              />
              <span className="text-sm text-gray-500">
                {resumeFile?.name || 'No file selected'}
              </span>
              <span className="text-xs text-gray-400">PDF only, max 10 MB</span>
            </div>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              disabled={!selectedJobId || !selectedCandidateId || !resumeFile || uploading}
              className="w-full bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition"
            >
              {uploading ? (createdApplicationId ? 'Uploading résumé...' : 'Creating Application...') : createdApplicationId ? 'Retry résumé upload' : 'Create Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
