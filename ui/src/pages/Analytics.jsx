import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
    Activity,
    CheckCircle2,
    AlertTriangle,
    Download,
    Play,
    Database,
    Cpu,
    Zap,
    ChevronDown,
    Search,
    FileText,
    Loader2,
    Calendar
} from 'lucide-react';
import AnomalyChart from '../components/Analytics/AnomalyChart';
import api from '../api/client';
import './Analytics.css';

const Analytics = () => {
    const [devices, setDevices] = useState([]);
    const [loadingDevices, setLoadingDevices] = useState(true);

    const [config, setConfig] = useState({
        machine: '',
        analysisType: 'Anomaly Detection',
        dateRange: '7days',
        startDate: '',
        endDate: ''
    });

    const [showCustomDate, setShowCustomDate] = useState(false);

    const [jobStatus, setJobStatus] = useState({
        id: '---',
        status: 'idle' // idle, running, completed
    });

    const [results, setResults] = useState({
        totalPoints: 0,
        totalAnomalies: 0,
        anomalyPercentage: '0%'
    });

    const [chartData, setChartData] = useState([]);
    const [tableData, setTableData] = useState([]);

    // Fetch Devices on Mount
    useEffect(() => {
        const fetchDevices = async () => {
            try {
                const response = await api.getEquipment();
                setDevices(response.data);
                if (response.data.length > 0) {
                    setConfig(prev => ({ ...prev, machine: response.data[0].name }));
                }
            } catch (error) {
                console.error("Failed to fetch devices:", error);
            } finally {
                setLoadingDevices(false);
            }
        };

        fetchDevices();
    }, []);

    // Calculate date range based on selection
    const getDateRange = () => {
        const now = new Date();
        let startTime, endTime = now;

        switch (config.dateRange) {
            case '24hours':
                startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
                break;
            case '7days':
                startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                break;
            case '30days':
                startTime = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
                break;
            case 'custom':
                startTime = config.startDate ? new Date(config.startDate) : new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                endTime = config.endDate ? new Date(config.endDate) : now;
                break;
            default:
                startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        }

        return { startTime, endTime };
    };

    // Fetch telemetry data and process for anomaly detection
    const generateBatchData = async (count = 100) => {
        try {
            const selectedDevice = devices.find(d => d.name === config.machine);
            if (!selectedDevice) {
                throw new Error('Device not found');
            }

            // Get date range for telemetry query
            const { startTime, endTime } = getDateRange();

            console.log('Fetching telemetry with date range:', {
                device: selectedDevice.id,
                startTime: startTime.toISOString(),
                endTime: endTime.toISOString(),
                dateRange: config.dateRange
            });

            // Fetch real telemetry data with date range
            const telemetryResponse = await api.getTelemetry(
                selectedDevice.id, 
                { 
                    startTime: startTime.toISOString(),
                    endTime: endTime.toISOString(),
                    limit: count
                }
            );
            const telemetryData = telemetryResponse.data || [];

            console.log('Fetched telemetry data:', telemetryData.length, 'records');
            if (telemetryData.length > 0) {
                console.log('Sample data point:', telemetryData[0]);
                console.log('Temperature range:', {
                    min: Math.min(...telemetryData.map(t => parseFloat(t.temperature) || 0)),
                    max: Math.max(...telemetryData.map(t => parseFloat(t.temperature) || 0)),
                    avg: telemetryData.reduce((sum, t) => sum + (parseFloat(t.temperature) || 0), 0) / telemetryData.length
                });
                console.log('Pressure range:', {
                    min: Math.min(...telemetryData.map(t => parseFloat(t.pressure) || 0)),
                    max: Math.max(...telemetryData.map(t => parseFloat(t.pressure) || 0)),
                    avg: telemetryData.reduce((sum, t) => sum + (parseFloat(t.pressure) || 0), 0) / telemetryData.length
                });
                console.log('Voltage range:', {
                    min: Math.min(...telemetryData.map(t => parseFloat(t.voltage) || 0)),
                    max: Math.max(...telemetryData.map(t => parseFloat(t.voltage) || 0)),
                    avg: telemetryData.reduce((sum, t) => sum + (parseFloat(t.voltage) || 0), 0) / telemetryData.length
                });
            }

            if (telemetryData.length === 0) {
                throw new Error('No telemetry data available for the selected date range');
            }

            // Calculate statistics for dynamic threshold
            const temps = telemetryData.map(t => parseFloat(t.temperature) || 0);
            const pressures = telemetryData.map(t => parseFloat(t.pressure) || 0);
            const voltages = telemetryData.map(t => parseFloat(t.voltage) || 0);

            const tempMean = temps.reduce((a, b) => a + b, 0) / temps.length;
            const pressureMean = pressures.reduce((a, b) => a + b, 0) / pressures.length;
            const voltageMean = voltages.reduce((a, b) => a + b, 0) / voltages.length;

            const tempStdDev = Math.sqrt(temps.map(x => Math.pow(x - tempMean, 2)).reduce((a, b) => a + b) / temps.length);
            const pressureStdDev = Math.sqrt(pressures.map(x => Math.pow(x - pressureMean, 2)).reduce((a, b) => a + b) / pressures.length);
            const voltageStdDev = Math.sqrt(voltages.map(x => Math.pow(x - voltageMean, 2)).reduce((a, b) => a + b) / voltages.length);

            console.log('Statistics:', {
                temp: { mean: tempMean.toFixed(2), stddev: tempStdDev.toFixed(2) },
                pressure: { mean: pressureMean.toFixed(2), stddev: pressureStdDev.toFixed(2) },
                voltage: { mean: voltageMean.toFixed(2), stddev: voltageStdDev.toFixed(2) }
            });

            // Process telemetry data into anomaly detection format
            const data = telemetryData.map((t, idx) => {
                const temp = parseFloat(t.temperature) || 0;
                const pressure = parseFloat(t.pressure) || 0;
                const voltage = parseFloat(t.voltage) || 0;
                
                // Statistical anomaly detection: values outside 2 standard deviations
                const tempZScore = Math.abs(temp - tempMean) / (tempStdDev || 1);
                const pressureZScore = Math.abs(pressure - pressureMean) / (pressureStdDev || 1);
                const voltageZScore = Math.abs(voltage - voltageMean) / (voltageStdDev || 1);
                
                const tempAnomaly = tempZScore > 2 ? 1 : 0;
                const pressureAnomaly = pressureZScore > 2 ? 1 : 0;
                const voltageAnomaly = voltageZScore > 2 ? 1 : 0;
                
                const score = (tempAnomaly + pressureAnomaly + voltageAnomaly) / 3;

                return {
                    timestamp: new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                    value: temp,
                    score: score.toFixed(4),
                    isAnomaly: score > 0,
                    metrics: {
                        temperature: temp,
                        pressure: pressure,
                        voltage: voltage
                    }
                };
            });

            const anomalies = data.filter(d => d.isAnomaly);
            const anomalyCount = anomalies.length;

            console.log('Analysis results:', {
                totalPoints: data.length,
                anomalies: anomalyCount,
                percentage: ((anomalyCount / data.length) * 100).toFixed(2) + '%'
            });

            return { data, anomalies, anomalyCount };
        } catch (error) {
            console.error('Error generating batch data:', error);
            // Fall back to mock data if real data fails
            const data = [];
            const anomalies = [];
            const baseTimestamp = Date.now();
            let anomalyCount = 0;

            for (let i = 0; i < count; i++) {
                const baseValue = Math.sin((baseTimestamp - i * 60000) / 10000) * 0.05;
                const isAnomaly = Math.random() > 0.92;

                let value = baseValue + (Math.random() * 0.02 - 0.01);
                let score = (Math.random() * 0.05 - 0.025);

                if (isAnomaly) {
                    value += (Math.random() > 0.5 ? 0.1 : -0.1);
                    score = (Math.random() * 0.15 + 0.05);
                    anomalyCount++;
                }

                const point = {
                    timestamp: new Date(baseTimestamp - (count - i) * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    value: value,
                    score: score,
                    isAnomaly: score > 0.04
                };

                data.push(point);
                if (isAnomaly) anomalies.push(point);
            }

            return { data, anomalies, anomalyCount };
        }
    };

    const handleRunAnalysis = async () => {
        if (jobStatus.status === 'running') return;

        // Reset
        setJobStatus({ id: '---', status: 'running' });
        setChartData([]);
        setTableData([]);
        setResults({ totalPoints: 0, totalAnomalies: 0, anomalyPercentage: '0%' });

        // Generate Job ID
        const jobId = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : (
            'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
                var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
                return v.toString(16);
            })
        );
        setJobStatus(prev => ({ ...prev, id: jobId }));

        try {
            // Generate batch data (either from real telemetry or mock)
            const { data, anomalies, anomalyCount } = await generateBatchData(150);

            setChartData(data);

            // Format Table Data
            const tableRows = data.slice().reverse().map(point => ({
                timestamp: point.timestamp,
                status: point.isAnomaly ? 'Anomaly' : 'Normal',
                score: point.score
            }));
            setTableData(tableRows);

            // Update Results
            setResults({
                totalPoints: data.length,
                totalAnomalies: anomalyCount,
                anomalyPercentage: ((anomalyCount / data.length) * 100).toFixed(2) + '%'
            });

            setJobStatus(prev => ({ ...prev, status: 'completed' }));
        } catch (error) {
            console.error('Analysis failed:', error);
            setJobStatus(prev => ({ ...prev, status: 'failed' }));
            // Optionally show error notification here
        }
    };

    return (
        <div className="analytics-page-root">
            <header className="analytics-header">
                <div>
                    <h1>Analytics</h1>
                    <p>Run AI-powered analytics on your machine data</p>
                </div>
            </header>

            {/* Analysis Configuration */}
            <section className="analytics-section config-section">
                <div className="section-header">
                    <h2>Analysis Configuration</h2>
                    <button className="btn-secondary" disabled={jobStatus.status !== 'completed'}>Export Results</button>
                </div>

                <div className="config-grid">
                    <div className="form-group">
                        <label>Machine</label>
                        <div className="select-wrapper">
                            <select
                                value={config.machine}
                                onChange={(e) => setConfig({ ...config, machine: e.target.value })}
                                disabled={loadingDevices || jobStatus.status === 'running'}
                            >
                                {loadingDevices ? (
                                    <option>Loading devices...</option>
                                ) : (
                                    devices.map(device => (
                                        <option key={device.id} value={device.name}>
                                            {device.name}
                                        </option>
                                    ))
                                )}
                            </select>
                            <ChevronDown size={16} className="select-icon" />
                        </div>
                    </div>

                    <div className="form-group">
                        <label>Analysis Type</label>
                        <div className="select-wrapper">
                            <select
                                value={config.analysisType}
                                onChange={(e) => setConfig({ ...config, analysisType: e.target.value })}
                                disabled={jobStatus.status === 'running'}
                            >
                                <option>Anomaly Detection</option>
                                <option>Predictive Maintenance</option>
                            </select>
                            <ChevronDown size={16} className="select-icon" />
                        </div>
                    </div>

                    <div className="date-range-section">
                        <label>Select Date Range</label>
                        <p className="date-range-label">How much telemetry data?</p>
                        
                        <div className="date-range-grid">
                            <div 
                                className={`date-range-card ${config.dateRange === '24hours' ? 'selected' : ''}`}
                                onClick={() => {
                                    setConfig({ ...config, dateRange: '24hours' });
                                    setShowCustomDate(false);
                                }}
                            >
                                <span className="card-tag">QUICK</span>
                                <h4>Last 24 Hours</h4>
                                <p className="date-subtitle">{new Date(Date.now() - 24*60*60*1000).toISOString().split('T')[0]} → {new Date().toISOString().split('T')[0]}</p>
                            </div>

                            <div 
                                className={`date-range-card recommended ${config.dateRange === '7days' ? 'selected' : ''}`}
                                onClick={() => {
                                    setConfig({ ...config, dateRange: '7days' });
                                    setShowCustomDate(false);
                                }}
                            >
                                <span className="card-tag">RECOMMENDED</span>
                                <h4>Last 7 Days</h4>
                                <p className="date-subtitle">{new Date(Date.now() - 7*24*60*60*1000).toISOString().split('T')[0]} → {new Date().toISOString().split('T')[0]}</p>
                            </div>

                            <div 
                                className={`date-range-card ${config.dateRange === '30days' ? 'selected' : ''}`}
                                onClick={() => {
                                    setConfig({ ...config, dateRange: '30days' });
                                    setShowCustomDate(false);
                                }}
                            >
                                <span className="card-tag">DEEP</span>
                                <h4>Last 30 Days</h4>
                                <p className="date-subtitle">{new Date(Date.now() - 30*24*60*60*1000).toISOString().split('T')[0]} → {new Date().toISOString().split('T')[0]}</p>
                            </div>

                            <div 
                                className={`date-range-card ${config.dateRange === 'custom' ? 'selected' : ''}`}
                                onClick={() => setShowCustomDate(!showCustomDate)}
                            >
                                <span className="card-tag">CUSTOM</span>
                                <h4>Custom</h4>
                                <p className="date-subtitle">{config.startDate || 'YYYY-MM-DD'} → {config.endDate || 'YYYY-MM-DD'}</p>
                            </div>
                        </div>

                        {showCustomDate && (
                            <div className="custom-date-inputs">
                                <div className="form-group">
                                    <label>FROM</label>
                                    <input
                                        type="date"
                                        value={config.startDate}
                                        onChange={(e) => setConfig({ ...config, startDate: e.target.value })}
                                        className="date-input"
                                    />
                                </div>
                                <div className="form-group">
                                    <label>TO</label>
                                    <input
                                        type="date"
                                        value={config.endDate}
                                        onChange={(e) => setConfig({ ...config, endDate: e.target.value })}
                                        className="date-input"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <div className="action-row">
                    <button
                        className="btn-primary"
                        onClick={handleRunAnalysis}
                        disabled={jobStatus.status === 'running'}
                    >
                        {jobStatus.status === 'running' ? (
                            <>
                                <Loader2 size={18} className="animate-spin" style={{ marginRight: '8px' }} />
                                Running Analysis...
                            </>
                        ) : 'Run Analysis'}
                    </button>
                </div>
            </section>

            {/* Job Status */}
            <section className="analytics-section job-status-section">
                <h2>Job Status</h2>
                <div className="job-details">
                    <div className="job-id">
                        <span className="label">Job ID:</span>
                        <span className="value">{jobStatus.id}</span>
                    </div>
                    <div className="job-state">
                        <span className="label">Status:</span>
                        <div className={`status-badge-container ${jobStatus.status}`}>
                            {jobStatus.status === 'running' && <Loader2 size={14} className="animate-spin" />}
                            <span className={`status-badge ${jobStatus.status}`}>
                                {jobStatus.status}
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* Analysis Results */}
            <section className="analytics-section results-section">
                <h2>Analysis Results</h2>

                <div className="results-cards">
                    <div className="result-card">
                        <span className="card-label">Total points</span>
                        <span className="card-value">{results.totalPoints}</span>
                    </div>
                    <div className="result-card">
                        <span className="card-label">Total anomalies</span>
                        <span className="card-value">{results.totalAnomalies}</span>
                    </div>
                    <div className="result-card">
                        <span className="card-label">Anomaly percentage</span>
                        <span className="card-value">{results.anomalyPercentage}</span>
                    </div>
                </div>

                <div className="chart-wrapper-main">
                    <h3>Anomaly Detection Results</h3>
                    {chartData.length > 0 ? (
                        <div style={{ width: '100%', height: '400px' }}>
                            <AnomalyChart data={chartData} title="" />
                        </div>
                    ) : (
                        <div className="empty-chart-state">
                            {jobStatus.status === 'running' ? (
                                <div className="loading-state">
                                    <Loader2 size={32} className="animate-spin" />
                                    <p>Analyzing dataset...</p>
                                </div>
                            ) : (
                                <p>Select a configuration and run analysis to view results.</p>
                            )}
                        </div>
                    )}
                </div>

                <div className="data-table-wrapper">
                    <table className="analytics-table">
                        <thead>
                            <tr>
                                <th>Timestamp</th>
                                <th>Status</th>
                                <th>Score</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tableData.length > 0 ? (
                                tableData.map((row, index) => (
                                    <tr key={index} className="fade-in">
                                        <td>{row.timestamp}</td>
                                        <td>
                                            <span className={`status-pill ${row.status.toLowerCase()}`}>
                                                {row.status}
                                            </span>
                                        </td>
                                        <td>{row.score}</td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="3" style={{ textAlign: 'center', padding: '2rem' }}>No analysis data available.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
};

export default Analytics;
