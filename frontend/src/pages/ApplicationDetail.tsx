import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';

export default function ApplicationDetail() {
  const { id } = useParams();
  const [application, setApplication] = useState<any>(null);
  const [resumeStatus, setResumeStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [transitions, setTransitions] = useState<string[]>([]);
  const [nextStage, setNextStage] = useState('');
  const [transitionReason, setTransitionReason] = useState('');
  const [stageError, setStageError] = useState('');
  const [stageNotice, setStageNotice] = useState('');
  const [savingStage, setSavingStage] = useState(false);
  const [interviewers, setInterviewers] = useState<any[]>([]);
  const [assignment, setAssignment] = useState<any>(null);
  const [selectedInterviewer, setSelectedInterviewer] = useState('');
  const [assignmentError, setAssignmentError] = useState('');
  const [assignmentNotice, setAssignmentNotice] = useState('');
  const [savingAssignment, setSavingAssignment] = useState(false);
  const navigate = useNavigate();

  const fetchApplication = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`/api/v1/applications/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setApplication(response.data);
      const transitionResponse = await axios.get(`/api/v1/applications/${id}/transitions`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      });
      setTransitions(transitionResponse.data.allowedTransitions ?? []);
      setNextStage(transitionResponse.data.allowedTransitions?.[0] ?? '');
    } catch (error) {
      console.error('Failed to fetch application:', error);
      navigate('/applications');
    } finally {
      setLoading(false);
    }
  };

  const fetchResumeStatus = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`/api/v1/applications/${id}/resume/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setResumeStatus(response.data);
    } catch (error) {
      console.error('Failed to fetch resume status:', error);
    }
  };

  const fetchInterviewAssignment = async () => {
    const token = localStorage.getItem('token');
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const response = await axios.get(`/api/v1/applications/${id}/assignment`, { headers });
      setAssignment(response.data);
      setSelectedInterviewer(response.data.interviewerId || response.data.interviewer?.id || '');
    } catch (error: any) {
      if (error.response?.status === 404) {
        setAssignment(null);
        setSelectedInterviewer('');
      } else {
        setAssignmentError(error.response?.data?.error || 'Could not load interviewer assignment.');
      }
    }
    try {
      const response = await axios.get('/api/v1/users?role=interviewer&status=active&limit=100', { headers });
      setInterviewers(response.data.users || []);
    } catch (error: any) {
      setAssignmentError(error.response?.data?.error || 'Could not load interviewers.');
    }
  };

  const saveAssignment = async () => {
    if (!selectedInterviewer) {
      setAssignmentError('Choose an interviewer first.');
      return;
    }
    setSavingAssignment(true);
    setAssignmentError('');
    setAssignmentNotice('');
    try {
      const response = await axios.post(`/api/v1/applications/${id}/assign`, {
        interviewerId: selectedInterviewer,
      }, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      setAssignment(response.data.assignment);
      setAssignmentNotice(response.data.message || 'Interviewer assigned successfully.');
      await fetchInterviewAssignment();
    } catch (error: any) {
      setAssignmentError(error.response?.data?.error || 'Could not assign the interviewer.');
    } finally {
      setSavingAssignment(false);
    }
  };

  const downloadResume = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(`/api/v1/applications/${id}/resume`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'resume.pdf');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Failed to download resume:', error);
    }
  };

  const reprocessResume = async () => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`/api/v1/applications/${id}/resume/reprocess`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchResumeStatus();
    } catch (error) {
      console.error('Failed to reprocess resume:', error);
    }
  };

  const changeStage = async () => {
    if (!nextStage) return;
    if (nextStage === 'rejected' && !transitionReason.trim()) {
      setStageError('Add a reason before rejecting this application.');
      return;
    }
    setSavingStage(true); setStageError(''); setStageNotice('');
    try {
      const response = await axios.patch(`/api/v1/applications/${id}/stage`, {
        newStage: nextStage,
        ...(transitionReason.trim() ? { reason: transitionReason.trim() } : {}),
      }, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
      setApplication((previous: any) => ({ ...previous, ...response.data.application }));
      setTransitions([]); setTransitionReason(''); setStageNotice(response.data.message || 'Application stage updated.');
      await fetchApplication();
    } catch (error: any) { setStageError(error.response?.data?.error || 'Could not update the application stage.'); }
    finally { setSavingStage(false); }
  };

  useEffect(() => {
    if (id) {
      fetchApplication();
      fetchResumeStatus();
      fetchInterviewAssignment();
    }
  }, [id]);

  const stageBadges: Record<string, string> = {
    applied: 'bg-blue-100 text-blue-700',
    screening: 'bg-yellow-100 text-yellow-700',
    interview: 'bg-purple-100 text-purple-700',
    offer: 'bg-green-100 text-green-700',
    hired: 'bg-green-200 text-green-800',
    rejected: 'bg-red-100 text-red-700',
    withdrawn: 'bg-gray-100 text-gray-700',
  };

  const processingStatusBadges: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-700',
    processing: 'bg-blue-100 text-blue-700 animate-pulse',
    completed: 'bg-green-100 text-green-700',
    failed: 'bg-red-100 text-red-700',
  };
  let role = '';
  try { const part = localStorage.getItem('token')?.split('.')[1]; role = part ? JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))).role : ''; } catch { /* The API remains the source of truth for permissions. */ }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!application) return null;

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{application.candidate?.fullName || 'Candidate'}</h1>
          <p className="text-gray-600">{application.job?.title || 'Job Title'}</p>
        </div>
      <div className={`px-3 py-1 rounded-full text-sm font-medium ${stageBadges[application.currentStage] || 'bg-gray-100 text-gray-700'}`}>
        {application.currentStage}
      </div>
      </div>

      {role !== 'interviewer' && (transitions.length > 0 || stageError || stageNotice) && <section className="mb-6 rounded-2xl border border-kestrel-line bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-[Manrope] text-lg font-bold text-kestrel-ink">Move application forward</h2><p className="mt-1 text-sm text-kestrel-muted">Choose a permitted next stage. Rejection requires a reason.</p></div>{transitions.length > 0 && <div className="flex flex-wrap items-center gap-2"><select aria-label="Next application stage" value={nextStage} onChange={e => setNextStage(e.target.value)} className="rounded-xl border border-kestrel-line bg-white px-3 py-2 text-sm capitalize">{transitions.map(stage => <option key={stage} value={stage}>{stage}</option>)}</select><button disabled={savingStage} onClick={() => void changeStage()} className="btn-primary disabled:opacity-60">{savingStage ? 'Saving…' : 'Update stage'}</button></div>}</div>{nextStage === 'rejected' && transitions.length > 0 && <label className="mt-4 block text-sm font-semibold text-kestrel-ink">Rejection reason<textarea value={transitionReason} onChange={e => setTransitionReason(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-kestrel-line px-3 py-2 font-normal" placeholder="Add context for the decision…" /></label>}{stageError && <p role="alert" className="mt-3 text-sm text-rose-700">{stageError}</p>}{stageNotice && <p role="status" className="mt-3 text-sm text-emerald-700">{stageNotice}</p>}</section>}

      {role !== 'interviewer' && <section className="mb-6 rounded-2xl border border-kestrel-line bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-[Manrope] text-lg font-bold text-kestrel-ink">Interviewer assignment</h2><p className="mt-1 text-sm text-kestrel-muted">Assign an active interviewer before moving this application to Interview.</p>{assignment?.interviewer && <p className="mt-2 text-sm text-kestrel-ink">Currently assigned: <span className="font-semibold">{assignment.interviewer.fullName}</span></p>}</div><div className="flex flex-wrap items-center gap-2"><select aria-label="Select interviewer" value={selectedInterviewer} onChange={e => setSelectedInterviewer(e.target.value)} className="min-w-52 rounded-xl border border-kestrel-line bg-white px-3 py-2 text-sm" disabled={interviewers.length === 0}><option value="">{interviewers.length ? 'Choose an interviewer' : 'No active interviewers found'}</option>{interviewers.map(user => <option key={user.id} value={user.id}>{user.fullName} ({user.email})</option>)}</select><button disabled={savingAssignment || !selectedInterviewer} onClick={() => void saveAssignment()} className="btn-primary disabled:opacity-60">{savingAssignment ? 'Saving…' : assignment ? 'Reassign interviewer' : 'Assign interviewer'}</button></div></div>{assignmentError && <p role="alert" className="mt-3 text-sm text-rose-700">{assignmentError}</p>}{assignmentNotice && <p role="status" className="mt-3 text-sm text-emerald-700">{assignmentNotice}</p>}</section>}

      {/* Resume Processing Status */}
      {resumeStatus && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Résumé Processing</h2>
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-4">
                <span className={`px-2 py-1 rounded-full text-sm font-medium ${processingStatusBadges[resumeStatus.resumeProcessingStatus] || 'bg-gray-100 text-gray-700'}`}>
                  {resumeStatus.resumeProcessingStatus}
                </span>
                {resumeStatus.resumeProcessingError && (
                  <span className="text-sm text-red-600">{resumeStatus.resumeProcessingError}</span>
                )}
              </div>
              {resumeStatus.resumeFilename && (
                <div className="flex items-center gap-2 text-sm text-gray-600 mb-4">
                  <span className="font-medium">File:</span>
                  <span>{resumeStatus.resumeFilename}</span>
                </div>
              )}
              <div className="flex gap-4">
                {resumeStatus.resumeStorageKey && (
                  <button
                    onClick={downloadResume}
                    className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
                  >
                    📄 Download Résumé
                  </button>
                )}
                {resumeStatus.resumeProcessingStatus === 'failed' && (
                  <button
                    onClick={reprocessResume}
                    className="text-orange-600 hover:text-orange-700 text-sm font-medium flex items-center gap-1"
                  >
                    🔄 Reprocess
                  </button>
                )}
              </div>
            </div>

            {/* Confidence Scores */}
            {resumeStatus.extractionConfidence && (
              <div className="w-full md:w-1/3 space-y-4">
                <h3 className="text-sm font-medium text-gray-700 uppercase tracking-wider">Confidence Scores</h3>
                <div className="space-y-3">
                  {Object.entries(resumeStatus.extractionConfidence as Record<string, number>).map(([key, value]) => (
                    <div key={key} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-500 capitalize">{key}</span>
                        <span className="font-medium">{((value || 0) * 100).toFixed(0)}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${Math.max(0, Math.min(100, (value || 0) * 100))}%` }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4">Candidate Information</h2>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-500">Email:</span>
              <span>{application.candidate?.email || 'Not provided'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Phone:</span>
              <span>{application.candidate?.phone || 'Not provided'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Skills:</span>
              <span>{Array.isArray(application.candidate?.skills) ? application.candidate.skills.join(', ') : 'N/A'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Job Family:</span>
              <span>{application.candidate?.jobFamily || 'Not specified'}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold mb-4">Application Details</h2>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-500">Job:</span>
              <span>{application.job?.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Owner:</span>
              <span>{application.ownerRecruiter?.fullName || 'Not assigned'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Applied:</span>
              <span>{new Date(application.createdAt).toLocaleDateString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Last Stage Change:</span>
              <span>{application.stageChangedAt ? new Date(application.stageChangedAt).toLocaleDateString() : 'N/A'}</span>
            </div>
          </div>
        </div>
      </div>

      {application.feedbacks && application.feedbacks.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Interview Feedback</h2>
          <div className="space-y-4">
            {application.feedbacks.map((fb: any) => (
              <div key={fb.id} className="border-l-4 border-blue-500 pl-4 py-2 bg-blue-50">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{fb.score}/5</span>
                  <span className="text-gray-500">{new Date(fb.submittedAt).toLocaleDateString()}</span>
                </div>
                <p className="mt-1">{fb.notes}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {application.stageHistory && application.stageHistory.length > 0 && (
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Stage History</h2>
          <div className="space-y-3">
            {application.stageHistory.map((sh: any) => (
              <div key={sh.id} className="flex justify-between items-center text-sm border-b border-gray-100 pb-2">
                <div>
                  <span className="font-medium">{sh.previousStage || 'Initial'} → {sh.newStage}</span>
                  <br />
                  <span className="text-gray-500 text-xs">{new Date(sh.createdAt).toLocaleDateString()}</span>
                </div>
                {sh.reason && <span className="text-gray-500">{sh.reason}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2 mt-8">
        <button onClick={() => navigate('/applications')} className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-100">
          Back to Applications
        </button>
      </div>
    </div>
  );
}
