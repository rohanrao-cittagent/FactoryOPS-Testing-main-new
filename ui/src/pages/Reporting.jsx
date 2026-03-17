import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Download,
    ChevronDown,
    Check,
    BarChart3,
    Clock,
    Layers,
    FileText,
    Send,
    Zap,
    Loader2,
    CheckCircle2,
    AlertCircle
} from 'lucide-react';
import api from '../api/client';
import './Reporting.css';

const Reporting = () => {
    const [devicesList, setDevicesList] = useState([]);
    const [loadingDevices, setLoadingDevices] = useState(true);
    const [devices, setDevices] = useState('All Machines');
    const [range, setRange] = useState('Last 30 Days');
    const [format, setFormat] = useState('PDF');
    const [schedule, setSchedule] = useState('One-time');
    const [email, setEmail] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [isComplete, setIsComplete] = useState(false);
    const [selectedType, setSelectedType] = useState('Compressors');
    const [startDate, setStartDate] = useState(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
    const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
    const [reportHistory, setReportHistory] = useState([]);
    const [pollingInterval, setPollingInterval] = useState(null);
    const [activeDateTab, setActiveDateTab] = useState('Presets');
    const [selectedDevicesList, setSelectedDevicesList] = useState(['All']);
    const [groupBy, setGroupBy] = useState('Daily');
    const [reportResult, setReportResult] = useState(null);
    const [currentReportId, setCurrentReportId] = useState(null);

    const presetsList = ['Today', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'Last 90 Days'];
    const monthsGrid = [
        'Mar 26', 'Feb 26', 'Jan 26', 'Dec 25',
        'Nov 25', 'Oct 25', 'Sept 25', 'Aug 25',
        'Jul 25', 'Jun 25', 'May 25', 'Apr 25'
    ];

    // Fetch devices and report history on mount
    useEffect(() => {
        const fetchData = async () => {
            try {
                const [devicesRes, historyRes] = await Promise.all([
                    api.getEquipment(),
                    api.getReports()
                ]);
                setDevicesList(devicesRes.data || []);
                setReportHistory(historyRes.reports || []);
            } catch (error) {
                console.error('Failed to fetch initial data:', error);
            } finally {
                setLoadingDevices(false);
            }
        };

        fetchData();
    }, []);

    // Helper to map UI range to dates
    const getDatesFromRange = (r) => {
        const end = new Date();
        let start = new Date();

        switch (r) {
            case 'Last 24 Hours':
                start.setDate(end.getDate() - 1);
                break;
            case 'Last 7 Days':
                start.setDate(end.getDate() - 7);
                break;
            case 'Last 30 Days':
                start.setDate(end.getDate() - 30);
                break;
            case 'Custom Range':
                return { start: startDate, end: endDate };
            default:
                start.setDate(end.getDate() - 30);
        }

        return {
            start: start.toISOString().split('T')[0],
            end: end.toISOString().split('T')[0]
        };
    };

    const pollReportStatus = async (reportId) => {
        const interval = setInterval(async () => {
            try {
                const statusRes = await api.getReportStatus(reportId);
                console.log(`[Reporting] Status for ${reportId}: ${statusRes.status}`);

                if (statusRes.status === 'completed') {
                    clearInterval(interval);
                    setPollingInterval(null);

                    // Fetch real result JSON
                    const resultData = await api.getReportResult(reportId);

                    if (resultData && resultData.summary) {
                        const summary = resultData.summary;
                        setCurrentReportId(reportId);
                        setReportResult({
                            kpis: [
                                { label: 'Total kWh', value: summary.total_kwh?.toFixed(1) || '0.0', theme: 'blue' },
                                { label: 'Peak kW', value: summary.peak_demand_kw?.toFixed(1) || '0.0', theme: 'green' },
                                { label: 'Load Factor', value: summary.load_factor_pct ? `${summary.load_factor_pct.toFixed(1)}%` : '0.0%', theme: 'purple' },
                                { label: 'Est. Cost', value: `${summary.currency || 'INR'} ${summary.total_cost?.toFixed(0) || '0'}`, theme: 'orange' }
                            ],
                            insights: resultData.insights || []
                        });
                    }

                    // Auto-trigger download (optional, user can also click the button)
                    // await api.downloadReport(reportId);

                    setIsGenerating(false);
                    setIsComplete(true);
                    setTimeout(() => setIsComplete(false), 3000);

                    // Refresh history
                    const historyRes = await api.getReports();
                    setReportHistory(historyRes.reports || []);

                } else if (statusRes.status === 'failed') {
                    clearInterval(interval);
                    setPollingInterval(null);
                    setIsGenerating(false);
                    alert(`Report generation failed: ${statusRes.error_message || 'Unknown error'}`);
                }
            } catch (error) {
                console.error('Polling error:', error);
                clearInterval(interval);
                setPollingInterval(null);
                setIsGenerating(false);
            }
        }, 3000);
        setPollingInterval(interval);
    };

    const handleGenerate = async () => {
        if (isGenerating) return;

        setIsGenerating(true);
        setReportResult(null); // Clear previous results

        try {
            const { start, end } = getDatesFromRange(range);
            let deviceId = 'ALL';

            if (devices === 'Specific Devices') {
                // If specific devices are selected, we might want to send a comma-separated list or handle "ALL"
                // The backend /consumption endpoint expects a single device_id or "ALL"
                // If multiple are selected in UI, we might need to decide how to pass them.
                // For now, let's take the first one or use ALL if none selected.
                deviceId = selectedDevicesList.length > 0 ? selectedDevicesList[0] : 'ALL';
                // Note: If the backend supports multiple, we'd adjust here. 
                // Currently it seems to use resolved_device_ids internally if device_id is ALL.
            } else if (devices === 'Device Type') {
                deviceId = 'ALL'; // Type filtering happens on backend or we resolve here
            }

            const reportConfig = {
                device_id: deviceId,
                start_date: start,
                end_date: end,
                report_name: `${deviceId}_Report_${range.replace(/ /g, '_')}`
            };

            console.log('[Reporting] Triggering report:', reportConfig);
            const response = await api.generateReport(reportConfig);

            if (response.report_id) {
                console.log(`[Reporting] Report started: ${response.report_id}`);
                await pollReportStatus(response.report_id);
            } else {
                throw new Error('No report ID returned');
            }
        } catch (error) {
            console.error('Report generation failed:', error);
            setIsGenerating(false);
            alert('Failed to start report generation. Please check if the reporting service is running.');
        }
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: { staggerChildren: 0.1, delayChildren: 0.2 }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: {
            opacity: 1,
            y: 0,
            transition: { type: 'spring', damping: 25, stiffness: 200 }
        }
    };

    return (
        <motion.div
            className="reporting-container redesigned"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
        >
            <header className="reporting-header-minimal">
                <div className="title-stack">
                    <h1>Operations Reports</h1>
                    <p>Generate detailed analysis and efficiency reports</p>
                </div>
                <div className="header-actions">
                    <button className="btn-history-toggle">
                        <Clock size={16} />
                        <span>HISTORY</span>
                    </button>
                </div>
            </header>

            <div className="reporting-workspace-split">
                <main className="reporting-config-panel">

                    {/* STEP 1: SELECT DEVICES */}
                    <section className="config-section-card">
                        <div className="section-header">
                            <Layers size={18} className="section-icon blue" />
                            <div className="text">
                                <h3>Select Devices</h3>
                                <p>Determine the breadth of hardware inclusion</p>
                            </div>
                        </div>

                        <div className="interactive-mode-row">
                            {['All Machines', 'Device Type', 'Specific Devices'].map(mode => (
                                <button
                                    key={mode}
                                    className={`mode-btn-card ${devices === mode ? 'active' : ''}`}
                                    onClick={() => setDevices(mode)}
                                >
                                    <div className="radio-orb" />
                                    <span>{mode}</span>
                                </button>
                            ))}
                        </div>

                        <AnimatePresence>
                            {devices === 'Device Type' && (
                                <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="config-sub-area"
                                >
                                    <label className="sub-label">TARGET DEVICE TYPE</label>
                                    <div className="premium-select-box">
                                        <select
                                            value={selectedType}
                                            onChange={(e) => setSelectedType(e.target.value)}
                                        >
                                            <option value="Compressors">Compressors</option>
                                            <option value="Boilers">Boilers</option>
                                            <option value="Pumps">Pumps</option>
                                            <option value="Generators">Generators</option>
                                        </select>
                                        <ChevronDown size={16} className="arrow" />
                                    </div>
                                </motion.div>
                            )}
                            {devices === 'Specific Devices' && (
                                <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="config-sub-area"
                                >
                                    <div className="device-selection-scroll">
                                        {devicesList.map(dev => (
                                            <div
                                                key={dev.id}
                                                className={`device-select-row ${selectedDevicesList.includes(dev.id) ? 'active' : ''}`}
                                                onClick={() => {
                                                    setSelectedDevicesList(prev =>
                                                        prev.includes(dev.id) ? prev.filter(id => id !== dev.id) : [...prev, dev.id]
                                                    );
                                                }}
                                            >
                                                <div className="check-box">
                                                    {selectedDevicesList.includes(dev.id) && <Check size={12} />}
                                                </div>
                                                <span className="name">{dev.name}</span>
                                                <span className="type">{dev.type}</span>
                                            </div>
                                        ))}
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </section>

                    {/* STEP 2: TIME RANGE */}
                    <section className="config-section-card">
                        <div className="section-header">
                            <Clock size={18} className="section-icon purple" />
                            <div className="text">
                                <h3>Date Range</h3>
                                <p>Set the data lookback and granularity</p>
                            </div>
                        </div>

                        <div className="tab-navigation-premium">
                            {['Presets', 'Month Picker', 'Custom'].map(tab => (
                                <button
                                    key={tab}
                                    className={`tab-under-btn ${activeDateTab === tab ? 'active' : ''}`}
                                    onClick={() => setActiveDateTab(tab)}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>

                        <div className="tab-pane-content">
                            {activeDateTab === 'Presets' && (
                                <div className="pills-grid">
                                    {presetsList.map(p => (
                                        <button
                                            key={p}
                                            className={`preset-pill ${range === p ? 'active' : ''}`}
                                            onClick={() => setRange(p)}
                                        >
                                            {p}
                                        </button>
                                    ))}
                                </div>
                            )}
                            {activeDateTab === 'Month Picker' && (
                                <div className="months-grid-config">
                                    {monthsGrid.map(m => (
                                        <button key={m} className="month-lite-btn">{m}</button>
                                    ))}
                                </div>
                            )}
                            {activeDateTab === 'Custom' && (
                                <div className="custom-date-row">
                                    <div className="date-field-stack">
                                        <label>Start Date</label>
                                        <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                                    </div>
                                    <div className="date-field-stack">
                                        <label>End Date</label>
                                        <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                                    </div>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* STEP 3: GROUPING */}
                    <section className="config-section-card">
                        <div className="section-header">
                            <Zap size={18} className="section-icon amber" />
                            <div className="text">
                                <h3>Grouping Options</h3>
                                <p>Set data aggregation granularity</p>
                            </div>
                        </div>

                        <div className="group-logic-row">
                            <label className="sub-label">GROUP BY</label>
                            <div className="radio-options">
                                {['Daily', 'Weekly'].map(opt => (
                                    <label key={opt} className="radio-item">
                                        <input
                                            type="radio"
                                            name="groupby"
                                            checked={groupBy === opt}
                                            onChange={() => setGroupBy(opt)}
                                        />
                                        <div className="radio-circle" />
                                        <span>{opt}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    </section>

                    {/* GENERATE ACTION */}
                    <div className="action-footer-sticky">
                        <button
                            className={`btn-primary-heavy ${isGenerating ? 'loading' : ''}`}
                            onClick={handleGenerate}
                            disabled={isGenerating}
                        >
                            {isGenerating ? (
                                <>
                                    <Loader2 className="spinner" size={16} />
                                    <span>GENERATING...</span>
                                </>
                            ) : (
                                <>
                                    <Send size={14} />
                                    <span>GENERATE REPORT</span>
                                </>
                            )}
                        </button>
                    </div>
                </main>

                {/* RIGHT PANEL — results */}
                <aside className="results-dashboard-panel">
                    <AnimatePresence mode="wait">
                        {!reportResult && !isGenerating && (
                            <motion.div
                                key="empty"
                                className="results-empty-state"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                            >
                                <div className="empty-icon-ring">
                                    <BarChart3 size={28} />
                                </div>
                                <p className="empty-title">No report yet</p>
                                <p className="empty-sub">Configure your parameters on the left and hit Generate Report to see results here.</p>
                            </motion.div>
                        )}
                        {isGenerating && (
                            <motion.div
                                key="loading"
                                className="results-loading-state"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                            >
                                <Loader2 className="spinner big-spinner" size={36} />
                                <p className="loading-title">Generating report…</p>
                                <p className="loading-sub">This may take a few seconds</p>
                            </motion.div>
                        )}
                        {reportResult && (
                            <motion.div
                                key="results"
                                initial={{ opacity: 0, x: 30 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                            >
                                <div className="results-section-divider">
                                    <span>Report Results</span>
                                </div>
                                <div className="kpi-banner-grid">
                                    {reportResult.kpis.map(kpi => (
                                        <div key={kpi.label} className={`kpi-report-box ${kpi.theme}`}>
                                            <span className="v">{kpi.value}</span>
                                            <span className="l">{kpi.label}</span>
                                        </div>
                                    ))}
                                </div>

                                <div className="alert-notes-strip">
                                    <AlertCircle size={14} />
                                    <span>Note: duplicate timestamp samples skipped during integration.</span>
                                </div>

                                <div className="insights-result-card">
                                    <h3>Key Insights</h3>
                                    <div className="insights-stack">
                                        {(reportResult.insights || []).map((ins, i) => (
                                            <div key={i} className="insight-row">
                                                {ins}
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <button
                                    className="btn-download-full"
                                    onClick={() => {
                                        if (currentReportId) {
                                            api.downloadReport(currentReportId);
                                        }
                                    }}
                                    disabled={!currentReportId}
                                >
                                    <Download size={16} />
                                    <span>DOWNLOAD PDF REPORT</span>
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </aside>

            </div>
        </motion.div>
    );
};

export default Reporting;
