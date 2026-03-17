import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Recycle,
    Download,
    TrendingDown,
    AlertCircle,
    Calendar,
    ChevronRight,
    Loader2,
    CheckCircle2,
    Clock,
    Filter,
    BarChart2,
    FileText,
    History,
    Search,
    Send
} from 'lucide-react';
import api from '../api/client';
import './WasteAnalysis.css';

const WasteAnalysis = () => {
    const [devicesList, setDevicesList] = useState([]);
    const [loadingDevices, setLoadingDevices] = useState(true);
    const [selectedDevice, setSelectedDevice] = useState('All');
    const [startDate, setStartDate] = useState(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
    const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
    const [granularity, setGranularity] = useState('daily');
    const [jobName, setJobName] = useState('Weekly Waste Report');
    const [isGenerating, setIsGenerating] = useState(false);
    const [history, setHistory] = useState([]);
    const [isComplete, setIsComplete] = useState(false);
    const [activeJobId, setActiveJobId] = useState(null);
    const [jobProgress, setJobProgress] = useState({ pct: 0, stage: '' });

    useEffect(() => {
        const loadInitialData = async () => {
            try {
                const [devRes, histRes] = await Promise.all([
                    api.getEquipment(),
                    api.getWasteReports()
                ]);
                setDevicesList(devRes.data || []);
                setHistory(histRes.items || []);
            } catch (error) {
                console.error('Failed to load waste analysis data:', error);
            } finally {
                setLoadingDevices(false);
            }
        };

        loadInitialData();
    }, []);

    const pollJobStatus = async (jobId) => {
        const interval = setInterval(async () => {
            try {
                const status = await api.getWasteAnalysisStatus(jobId);
                setJobProgress({ pct: status.progress_pct, stage: status.stage });

                if (status.status === 'completed') {
                    clearInterval(interval);
                    setIsGenerating(false);
                    setIsComplete(true);
                    setActiveJobId(null);
                    setTimeout(() => setIsComplete(false), 5000);

                    // Trigger download
                    await api.downloadWasteReport(jobId);

                    // Refresh history
                    const histRes = await api.getWasteReports();
                    setHistory(histRes.items || []);
                } else if (status.status === 'failed') {
                    clearInterval(interval);
                    setIsGenerating(false);
                    alert(`Analysis failed: ${status.error_message || 'Unknown error'}`);
                }
            } catch (error) {
                console.error('Polling error:', error);
                clearInterval(interval);
                setIsGenerating(false);
            }
        }, 2000);
    };

    const handleRunAnalysis = async () => {
        setIsGenerating(true);
        setJobProgress({ pct: 0, stage: 'Initializing...' });

        try {
            const config = {
                job_name: jobName,
                scope: selectedDevice === 'All' ? 'all' : 'selected',
                device_ids: selectedDevice === 'All' ? [] : [selectedDevice],
                start_date: startDate,
                end_date: endDate,
                granularity: granularity
            };

            const response = await api.runWasteAnalysis(config);
            setActiveJobId(response.job_id);
            pollJobStatus(response.job_id);
        } catch (error) {
            console.error('Run analysis error:', error);
            setIsGenerating(false);
            alert('Failed to start waste analysis.');
        }
    };

    return (
        <div className="waste-refined-container">
            <header className="waste-header-minimal">
                <div className="title-area">
                    <h1>Waste Energy Analysis</h1>
                    <p>Configure and generate waste analysis reports</p>
                </div>
            </header>

            <section className="waste-section-card config-section">
                <h2>
                    <Filter size={18} className="section-header-icon" style={{ color: 'var(--accent-primary)' }} />
                    Configure Analysis
                </h2>

                <div className="form-grid">
                    <div className="field-group">
                        <label>Scope</label>
                        <select
                            value={selectedDevice}
                            onChange={(e) => setSelectedDevice(e.target.value)}
                        >
                            <option value="All">All Devices</option>
                            {devicesList.map(dev => (
                                <option key={dev.id} value={dev.id}>{dev.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className="field-group">
                        <label>Granularity</label>
                        <select
                            value={granularity}
                            onChange={(e) => setGranularity(e.target.value)}
                        >
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                            <option value="monthly">Monthly</option>
                        </select>
                    </div>

                    <div className="field-group">
                        <label>Start Date</label>
                        <div className="date-input-wrapper">
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="field-group">
                        <label>End Date</label>
                        <div className="date-input-wrapper">
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                            />
                        </div>
                    </div>
                </div>

                <div className="field-group full-width">
                    <label>Job Name (optional)</label>
                    <input
                        type="text"
                        value={jobName}
                        onChange={(e) => setJobName(e.target.value)}
                        placeholder="Weekly Waste Report"
                    />
                </div>

                <button
                    className={`run-wastage-btn ${isGenerating ? 'loading' : ''}`}
                    onClick={handleRunAnalysis}
                    disabled={isGenerating}
                >
                    {isGenerating ? (
                        <>
                            <Loader2 className="spinning" size={16} />
                            <span>Processing {jobProgress.pct}%...</span>
                        </>
                    ) : (
                        <>
                            <Send size={14} />
                            <span>Run Wastage Analysis</span>
                        </>
                    )}
                </button>
            </section>

            <section className="waste-section-card history-section">
                <h2>
                    <History size={18} className="section-header-icon" style={{ color: 'var(--accent-primary)' }} />
                    Analysis History
                </h2>
                <div className="table-responsive">
                    <table className="enterprise-table">
                        <thead>
                            <tr>
                                <th>Created</th>
                                <th>Job</th>
                                <th>Status</th>
                                <th>Reason</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {history.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="empty-cell">No analysis history available.</td>
                                </tr>
                            ) : (
                                history.map(job => (
                                    <tr key={job.job_id}>
                                        <td className="created-cell">
                                            {new Date(job.created_at).toLocaleString('en-IN', {
                                                day: 'numeric',
                                                month: 'short',
                                                year: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit',
                                                second: '2-digit',
                                                hour12: true
                                            })} IST
                                        </td>
                                        <td className="job-cell">{job.job_id?.substring(0, 8)}</td>
                                        <td className="status-cell">
                                            <div className="status-pill-group">
                                                <span className={`status-text ${job.status}`}>
                                                    {job.status.charAt(0).toUpperCase() + job.status.slice(1)}
                                                </span>
                                                {job.status === 'completed' && job.progress_pct === 100 && (
                                                    <span className="warning-indicator" title="Check JSON for details">⚠</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="reason-cell">
                                            {job.status === 'failed' ? (job.error_message || 'Internal Error') :
                                                (job.progress_pct < 100 ? 'In Progress' : 'Check report for details')}
                                        </td>
                                        <td className="actions-cell">
                                            <button
                                                className="link-btn"
                                                onClick={() => api.downloadWasteReport(job.job_id)}
                                            >
                                                Download PDF
                                            </button>
                                            <button
                                                className="link-btn secondary"
                                                onClick={async () => {
                                                    const res = await api.getWasteResult(job.job_id);
                                                    const jsonStr = JSON.stringify(res, null, 2);
                                                    const blob = new Blob([jsonStr], { type: 'application/json' });
                                                    const url = URL.createObjectURL(blob);
                                                    window.open(url, '_blank');
                                                }}
                                            >
                                                View JSON
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            <AnimatePresence>
                {isComplete && (
                    <motion.div
                        className="refined-success-toast"
                        initial={{ opacity: 0, x: 100 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 100 }}
                    >
                        <CheckCircle2 size={18} />
                        <span>Analysis completed and report downloaded.</span>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default WasteAnalysis;
