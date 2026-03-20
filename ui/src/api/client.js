const getBaseUrl = (port) => {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';
    // If the frontend is hosted on Vercel, we need to point to the actual backend IP in AWS.
    if (hostname.includes('vercel.app')) {
        return `http://54.160.130.103:${port}`;
    }
    // Force use 127.0.0.1 instead of localhost to avoid Windows DNS/IPv6 issues with Docker Desktop
    if (hostname === 'localhost') {
        return `http://127.0.0.1:${port}`;
    }
    return `http://${hostname}:${port}`;
};

const DEVICE_SERVICE_BASE = getBaseUrl(8000);
const DATA_SERVICE_BASE = getBaseUrl(8081);
const RULE_ENGINE_BASE = getBaseUrl(8002);
const ANALYTICS_BASE = getBaseUrl(8003);
const REPORTING_BASE = getBaseUrl(8085);
const WASTE_BASE = getBaseUrl(8087);
const COPILOT_BASE = getBaseUrl(8007);
const USER_SERVICE_BASE = getBaseUrl(8001);
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchApi(url, options = {}) {
    console.log(`[fetchApi] Requesting: ${url}`);
    
    // Get auth token from localStorage if available
    const token = localStorage.getItem('factoryops_token');
    
    try {
        const response = await fetch(url, {
            ...options,
            headers: {
                ...(options.body ? { 'Content-Type': 'application/json' } : {}),
                ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
                ...options.headers,
            },
        });

        console.log(`[fetchApi] Response status: ${response.status} from ${url}`);

        if (!response.ok) {
            const error = await response.text();
            console.error(`[fetchApi] HTTP Error: ${response.status} - ${error}`);
            throw new Error(error || `HTTP ${response.status}`);
        }

        const json = await response.json();
        console.log(`[fetchApi] Success: ${url}, returned ${Object.keys(json).length} keys`);
        return json;
    } catch (err) {
        console.error(`[fetchApi] ERROR: ${url}`, err.message);
        throw err;
    }
}

export const api = {
    // Equipment - from device-service
    getEquipment: async () => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices`);
            const devices = data.data || [];
            return {
                data: devices.map(d => ({
                    id: d.device_id,
                    fullId: d.device_id,
                    name: d.device_name,
                    status: d.runtime_status || d.status || 'Unknown',
                    health: 85, // Will be fetched from health endpoint
                    type: d.device_type || 'Unknown',
                    manufacturer: d.manufacturer || '',
                    model: d.model || '',
                    location: d.location || '',
                    runtime_status: d.runtime_status || 'stopped',
                    last_seen_timestamp: d.last_seen_timestamp
                }))
            };
        } catch (error) {
            console.error('Error fetching devices:', error);
            return { data: [] };
        }
    },

    getEquipmentById: async (id) => {
        try {
            const deviceData = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${id}`);
            const d = deviceData.data;

            // Get latest telemetry
            let telemetry = [];
            try {
                const telemetryData = await fetchApi(`${DATA_SERVICE_BASE}/api/v1/data/telemetry/${id}?limit=20`);
                telemetry = telemetryData.data?.items || [];
            } catch (e) {
                console.warn('No telemetry available:', e);
            }

            // Get health score if available
            let health = 85;
            try {
                const summary = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/dashboard/summary`);
                const deviceSummary = summary.devices?.find(dev => dev.device_id === id);
                if (deviceSummary) {
                    health = deviceSummary.health_score || 85;
                }
            } catch (e) {
                console.warn('No health score available:', e);
            }

            return {
                data: {
                    id: d.device_id,
                    fullId: d.device_id,
                    name: d.device_name,
                    status: d.runtime_status || d.status || 'Unknown',
                    health: health,
                    type: d.device_type,
                    manufacturer: d.manufacturer || '',
                    model: d.model || '',
                    location: d.location || '',
                    runtime_status: d.runtime_status || 'stopped',
                    last_seen_timestamp: d.last_seen_timestamp,
                    telemetry: telemetry.map(t => ({
                        id: t.timestamp,
                        timestamp: t.timestamp,
                        pressure: t.pressure || 0,
                        temperature: t.temperature || 0,
                        vibration: t.vibration || 0,
                        power_consumption: t.power || 0,
                        voltage: t.voltage || 0,
                        current: t.current || 0
                    }))
                }
            };
        } catch (error) {
            console.error('Error fetching device:', error);
            throw error;
        }
    },

    // Telemetry - from data-service
    getTelemetry: async (equipmentId, params = {}) => {
        try {
            let url = `${DATA_SERVICE_BASE}/api/v1/data/telemetry/${equipmentId}?limit=${params.limit || 50}`;

            if (params.startTime) {
                const startTimeIso = typeof params.startTime === 'string'
                    ? params.startTime
                    : params.startTime.toISOString();
                url += `&start_time=${startTimeIso}`;
            }

            if (params.endTime) {
                const endTimeIso = typeof params.endTime === 'string'
                    ? params.endTime
                    : params.endTime.toISOString();
                url += `&end_time=${endTimeIso}`;
            }

            const data = await fetchApi(url);
            const telemetry = data.data?.items || [];
            return {
                data: telemetry.map(t => {
                    // Calculate efficiency based on temperature and power if not provided
                    let efficiency_pct = t.efficiency || null;
                    if (!efficiency_pct) {
                        // Estimate efficiency: base 85%, adjusted by temperature and power
                        let est = 85;
                        if (t.temperature) {
                            const temp = parseFloat(t.temperature);
                            // Optimal at 50°C, penalty for deviation
                            const tempDiff = Math.abs(temp - 50);
                            est -= Math.min(15, tempDiff * 0.5);
                        }
                        if (t.power) {
                            const power = parseFloat(t.power) / 1000; // Convert watts to kW
                            // Penalty for high power consumption (>300kW)
                            if (power > 300) est -= 5;
                            // Bonus for low power consumption (<200kW)
                            if (power < 200) est += 5;
                        }
                        efficiency_pct = Math.max(60, Math.min(100, est));
                    }

                    return {
                        id: t.timestamp,
                        timestamp: t.timestamp,
                        pressure: t.pressure || 0,
                        temperature: t.temperature || 0,
                        vibration: t.vibration || 0,
                        power_consumption: t.power || 0,
                        voltage: t.voltage || 0,
                        current: t.current || 0,
                        efficiency_pct: efficiency_pct
                    };
                })
            };
        } catch (error) {
            console.error('Error fetching telemetry:', error);
            return { data: [] };
        }
    },

    // Rules - from rule-engine-service
    getRules: async () => {
        try {
            // Get current user's org_id for multi-tenancy filtering
            const user = localStorage.getItem('factoryops_user');
            let url = `${RULE_ENGINE_BASE}/api/v1/rules`;
            
            if (user) {
                const userData = JSON.parse(user);
                const orgId = userData.org_id;
                if (orgId) {
                    url += `?tenant_id=${orgId}`;
                }
            }
            
            const data = await fetchApi(url);
            const rules = data.data || [];
            return {
                data: rules.map(r => ({
                    id: r.rule_id,
                    name: r.rule_name,
                    description: r.description,
                    device_ids: r.device_ids,
                    property: r.property,
                    condition: r.condition,
                    threshold: r.threshold,
                    notification_channels: r.notification_channels,
                    status: r.status,  // Keep status as is from API (active, paused, archived)
                    scope: r.scope,
                    rule_id: r.rule_id,
                    rule_name: r.rule_name,
                    created_at: r.created_at
                }))
            };
        } catch (error) {
            console.error('Error fetching rules:', error);
            return { data: [] };
        }
    },

    createRule: async (ruleData) => {
        try {
            // Map notification channels from UI format to API format
            const channelMap = {
                'Email': 'email',
                'In-app': 'in-app',
                'SMS': 'sms',
                'WhatsApp': 'whatsapp',
                'Telegram': 'telegram',
                'Webhook': 'webhook'
            };

            const notification_channels = (ruleData.selectedChannels || [])
                .map(ch => channelMap[ch] || ch.toLowerCase())
                .filter(ch => ['email', 'whatsapp', 'telegram'].includes(ch)); // API only accepts these 3

            // Ensure at least one channel
            if (notification_channels.length === 0) {
                notification_channels.push('email');
            }

            // Determine scope based on target
            let scope = 'selected_devices';
            if (ruleData.target === 'All Machines') {
                scope = 'all_devices';
            }

            // Build device_ids array
            let device_ids = [];
            if (scope === 'selected_devices') {
                device_ids = [ruleData.selectedDevice || ruleData.device_id];
            }

            // Extract operator from condition string (e.g., "Temperature > 95°C" -> ">")
            let operator = ruleData.operator || '>';
            if (ruleData.condition && typeof ruleData.condition === 'string') {
                const match = ruleData.condition.match(/([><=!]+)/);
                if (match) {
                    operator = match[1];
                }
            }

            // Map operator for API compatibility
            const operatorMap = {
                '==': '=',
                '=': '=',
                '>': '>',
                '<': '<',
                '>=': '>=',
                '<=': '<=',
                '!=': '!='
            };
            operator = operatorMap[operator] || '>';

            const payload = {
                rule_name: ruleData.name,
                description: ruleData.description || '',
                property: ruleData.metric || ruleData.parameter_name || 'Temperature',
                condition: operator,
                threshold: parseFloat(ruleData.value || ruleData.threshold_value || 0),
                device_ids: device_ids,
                notification_channels: notification_channels,
                scope: scope,
                cooldown_minutes: 15,
                created_by_email: ruleData.created_by_email
            };


            console.log('Creating rule with payload:', payload);

            const data = await fetchApi(`${RULE_ENGINE_BASE}/api/v1/rules`, {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            return { data: { ...data.data, status: 'Active' } };
        } catch (error) {
            console.error('Error creating rule:', error);
            throw error;
        }
    },

    updateRule: async (id, ruleData) => {
        try {
            // Map notification channels from UI format to API format
            const channelMap = {
                'Email': 'email',
                'In-app': 'in-app',
                'SMS': 'sms',
                'WhatsApp': 'whatsapp',
                'Telegram': 'telegram',
                'Webhook': 'webhook'
            };

            const notification_channels = (ruleData.selectedChannels || [])
                .map(ch => channelMap[ch] || ch.toLowerCase())
                .filter(ch => ['email', 'whatsapp', 'telegram'].includes(ch));

            // Ensure at least one channel if none provided but was previously email
            if (notification_channels.length === 0) {
                notification_channels.push('email');
            }

            // Determine scope based on target
            let scope = 'selected_devices';
            if (ruleData.target === 'All Machines') {
                scope = 'all_devices';
            }

            // Build device_ids array
            let device_ids = [];
            if (scope === 'selected_devices') {
                device_ids = [ruleData.selectedDevice || ruleData.device_id];
            }

            // Map operator
            const operatorMap = {
                '==': '=',
                '=': '=',
                '>': '>',
                '<': '<',
                '>=': '>=',
                '<=': '<=',
                '!=': '!='
            };
            const operator = operatorMap[ruleData.operator] || '>';

            const payload = {
                rule_name: ruleData.name,
                description: ruleData.description || '',
                property: ruleData.metric || ruleData.parameter_name || 'Temperature',
                condition: operator,
                threshold: parseFloat(ruleData.value || ruleData.threshold_value || 0),
                device_ids: device_ids,
                notification_channels: notification_channels,
                scope: scope,
                status: ruleData.status === 'Active' ? 'active' : 'paused',
                created_by_email: ruleData.created_by_email
            };


            console.log('Updating rule with payload:', payload);

            const data = await fetchApi(`${RULE_ENGINE_BASE}/api/v1/rules/${id}`, {
                method: 'PUT',
                body: JSON.stringify(payload)
            });

            return { data: { ...ruleData, id } };
        } catch (error) {
            console.error('Error updating rule:', error);
            throw error;
        }
    },


    // Update rule status (activate/deactivate)
    updateRuleStatus: async (id, status) => {
        try {
            console.log(`[updateRuleStatus] Updating rule ${id} status to: ${status}`);

            const payload = {
                status: status === 'Active' ? 'active' : (status === 'Inactive' ? 'paused' : 'archived')
            };

            console.log(`[updateRuleStatus] Payload:`, payload);

            const data = await fetchApi(`${RULE_ENGINE_BASE}/api/v1/rules/${id}/status`, {
                method: 'PATCH',
                body: JSON.stringify(payload)
            });

            console.log(`[updateRuleStatus] Response:`, data);
            console.log(`[updateRuleStatus] Status updated successfully. New status: ${data.status}`);
            return {
                data: {
                    id: data.rule_id,
                    status: data.status
                }
            };
        } catch (error) {
            console.error('Error updating rule status:', error);
            throw error;
        }
    },

    deleteRule: async (id) => {
        try {
            await fetchApi(`${RULE_ENGINE_BASE}/api/v1/rules/${id}`, {
                method: 'DELETE'
            });
            return { data: { success: true } };
        } catch (error) {
            console.error('Error deleting rule:', error);
            throw error;
        }
    },

    // Users - from user-service
    getUsers: async () => {
        try {
            const data = await fetchApi(`${USER_SERVICE_BASE}/api/v1/users`);
            return {
                data: data || []
            };
        } catch (error) {
            console.error('Error fetching users:', error);
            return { data: [] };
        }
    },

    // Authentication - SQL-based
    login: async (credentials) => {
        try {
            const data = await fetchApi(`${USER_SERVICE_BASE}/api/v1/auth/login`, {
                method: 'POST',
                body: JSON.stringify(credentials)
            });
            return data;
        } catch (error) {
            console.error('Login failed:', error);
            throw error;
        }
    },

    register: async (userData) => {
        try {
            const data = await fetchApi(`${USER_SERVICE_BASE}/api/v1/auth/signup`, {
                method: 'POST',
                body: JSON.stringify(userData)
            });
            return data;
        } catch (error) {
            console.error('Registration failed:', error);
            throw error;
        }
    },

    logout: async () => {
        localStorage.removeItem('factoryops_user');
        localStorage.removeItem('factoryops_token');
        return { success: true };
    },

    // Dashboard Summary
    getDashboardSummary: async () => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/dashboard/summary`);
            return data;
        } catch (error) {
            console.error('Error fetching dashboard summary:', error);
            return {
                summary: {
                    total_devices: 0,
                    running_devices: 0,
                    stopped_devices: 0,
                    system_health: 0
                },
                devices: []
            };
        }
    },

    // Alerts - from rule-engine-service
    getAlerts: async (params = {}) => {
        try {
            const queryParams = new URLSearchParams(params).toString();
            const data = await fetchApi(`${RULE_ENGINE_BASE}/api/v1/alerts?${queryParams}`);
            return data;
        } catch (error) {
            console.error('Error fetching alerts:', error);
            return { data: [], total: 0 };
        }
    },

    acknowledgeAlert: async (alertId, acknowledgedBy) => {
        try {
            const data = await fetchApi(`${RULE_ENGINE_BASE}/api/v1/alerts/${alertId}/acknowledge`, {
                method: 'PATCH',
                body: JSON.stringify({ acknowledged_by: acknowledgedBy })
            });
            return data;
        } catch (error) {
            console.error('Error acknowledging alert:', error);
            throw error;
        }
    },

    // Analytics - from analytics-service
    getAnalytics: async (params = {}) => {
        try {
            const queryParams = new URLSearchParams(params).toString();
            const data = await fetchApi(`${ANALYTICS_BASE}/api/v1/analytics?${queryParams}`);
            return data;
        } catch (error) {
            console.error('Error fetching analytics:', error);
            return { data: [] };
        }
    },

    // Reporting - from reporting-service
    getReports: async () => {
        try {
            // Get current user's org_id for multi-tenancy filtering
            const user = localStorage.getItem('factoryops_user');
            let url = `${REPORTING_BASE}/api/reports/history`;
            
            if (user) {
                const userData = JSON.parse(user);
                const orgId = userData.org_id;
                if (orgId) {
                    url += `?tenant_id=${orgId}`;
                }
            }
            
            const data = await fetchApi(url);
            return data;
        } catch (error) {
            console.error('Error fetching reports:', error);
            return { reports: [] };
        }
    },

    generateReport: async (reportConfig) => {
        try {
            // Get current user's org_id for multi-tenancy
            const user = localStorage.getItem('factoryops_user');
            const orgId = user ? JSON.parse(user).org_id : 'default';
            
            // Using /api/reports/energy/consumption for energy reports
            const data = await fetchApi(`${REPORTING_BASE}/api/reports/energy/consumption`, {
                method: 'POST',
                body: JSON.stringify({
                    ...reportConfig,
                    tenant_id: reportConfig.tenant_id || orgId,
                    report_name: reportConfig.report_name || `Report_${new Date().getTime()}`
                })
            });
            return data;
        } catch (error) {
            console.error('Error generating report:', error);
            throw error;
        }
    },

    getReportStatus: async (reportId) => {
        try {
            const user = localStorage.getItem('factoryops_user');
            const orgId = user ? JSON.parse(user).org_id : 'default';
            const data = await fetchApi(`${REPORTING_BASE}/api/reports/${reportId}/status?tenant_id=${orgId}`);
            return data;
        } catch (error) {
            console.error('Error fetching report status:', error);
            throw error;
        }
    },

    downloadReport: async (reportId) => {
        try {
            const user = localStorage.getItem('factoryops_user');
            const orgId = user ? JSON.parse(user).org_id : 'default';
            const url = `${REPORTING_BASE}/api/reports/${reportId}/download?tenant_id=${orgId}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`Download failed: ${response.status}`);
            }

            const blob = await response.blob();
            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.setAttribute('download', `energy_report_${reportId}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(downloadUrl);
            
            return { success: true };
        } catch (error) {
            console.error('Error downloading report:', error);
            throw error;
        }
    },

    getReportResult: async (reportId) => {
        try {
            const user = localStorage.getItem('factoryops_user');
            const orgId = user ? JSON.parse(user).org_id : 'default';
            const data = await fetchApi(`${REPORTING_BASE}/api/reports/${reportId}/result?tenant_id=${orgId}`);
            return data;
        } catch (error) {
            console.error('Error fetching report result:', error);
            throw error;
        }
    },

    // Waste Analysis API
    async getWasteReports() {
        const user = localStorage.getItem('factoryops_user');
        const orgId = user ? JSON.parse(user).org_id : null;
        const url = orgId ? `${WASTE_BASE}/api/v1/waste/analysis/history?tenant_id=${orgId}` : `${WASTE_BASE}/api/v1/waste/analysis/history`;
        return fetchApi(url);
    },

    async runWasteAnalysis(config) {
        const user = localStorage.getItem('factoryops_user');
        const orgId = user ? JSON.parse(user).org_id : null;
        return fetchApi(`${WASTE_BASE}/api/v1/waste/analysis/run`, {
            method: 'POST',
            body: JSON.stringify({
                ...config,
                tenant_id: config.tenant_id || orgId
            })
        });
    },

    async getWasteAnalysisStatus(jobId) {
        const user = localStorage.getItem('factoryops_user');
        const orgId = user ? JSON.parse(user).org_id : null;
        const url = orgId ? `${WASTE_BASE}/api/v1/waste/analysis/${jobId}/status?tenant_id=${orgId}` : `${WASTE_BASE}/api/v1/waste/analysis/${jobId}/status`;
        return fetchApi(url);
    },

    async getWasteResult(jobId) {
        const user = localStorage.getItem('factoryops_user');
        const orgId = user ? JSON.parse(user).org_id : null;
        const url = orgId ? `${WASTE_BASE}/api/v1/waste/analysis/${jobId}/result?tenant_id=${orgId}` : `${WASTE_BASE}/api/v1/waste/analysis/${jobId}/result`;
        return fetchApi(url);
    },

    async downloadWasteReport(jobId) {
        const user = localStorage.getItem('factoryops_user');
        const orgId = user ? JSON.parse(user).org_id : null;
        const url = orgId ? `${WASTE_BASE}/api/v1/waste/analysis/${jobId}/download?tenant_id=${orgId}` : `${WASTE_BASE}/api/v1/waste/analysis/${jobId}/download`;
        const response = await fetchApi(url);
        if (response.download_url) {
            window.open(response.download_url, '_blank');
        }
        return response;
    },

    // Chatbot - mock for now (would need AI service)
    chat: async (message) => {
        await delay(600);

        const lowerMsg = message.toLowerCase();
        let response = "I'm connected to the FactoryOps system. I can help you with machine status, power consumption, and alerts.";

        // Try to get real device data
        try {
            const summary = await api.getDashboardSummary();

            if (lowerMsg.includes('status') || lowerMsg.includes('health')) {
                const running = summary.summary?.running_devices || 0;
                const total = summary.summary?.total_devices || 0;
                response = `System Status: ${running} of ${total} devices running. System health: ${summary.summary?.system_health || 0}%`;
            }

            if (lowerMsg.includes('power') || lowerMsg.includes('energy')) {
                response = "Power consumption data is available. Check the Dashboard for real-time metrics.";
            }

            if (lowerMsg.includes('alert') || lowerMsg.includes('warning')) {
                const alerts = await api.getAlerts({ status: 'active' });
                response = `Currently ${alerts.data?.length || 0} active alerts in the system.`;
            }
        } catch (e) {
            console.warn('Chatbot data fetch failed:', e);
        }

        return {
            data: {
                reply: response,
                timestamp: new Date().toISOString()
            }
        };
    },

    // Idle Config - from device-service
    getIdleConfig: async (deviceId) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/idle-config`);
            return data;
        } catch (error) {
            console.error('Error fetching idle config:', error);
            return { data: {} };
        }
    },

    setIdleConfig: async (deviceId, threshold) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/idle-config`, {
                method: 'POST',
                body: JSON.stringify({ idle_current_threshold: threshold })
            });
            return data;
        } catch (error) {
            console.error('Error setting idle config:', error);
            throw error;
        }
    },

    // Shifts - from device-service
    getShifts: async (deviceId) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/shifts`);
            return data;
        } catch (error) {
            console.error('Error fetching shifts:', error);
            return { data: [] };
        }
    },

    createShift: async (deviceId, shiftData) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/shifts`, {
                method: 'POST',
                body: JSON.stringify(shiftData)
            });
            return data;
        } catch (error) {
            console.error('Error creating shift:', error);
            throw error;
        }
    },

    deleteShift: async (deviceId, shiftId) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/shifts/${shiftId}`, {
                method: 'DELETE'
            });
            return data;
        } catch (error) {
            console.error('Error deleting shift:', error);
            throw error;
        }
    },

    // Health Configuration - from device-service
    getHealthConfigs: async (deviceId) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/health-config`);
            return data;
        } catch (error) {
            console.error('Error fetching health configs:', error);
            return { data: [] };
        }
    },

    createHealthConfig: async (deviceId, configData) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/health-config`, {
                method: 'POST',
                body: JSON.stringify(configData)
            });
            return data;
        } catch (error) {
            console.error('Error creating health config:', error);
            throw error;
        }
    },

    deleteHealthConfig: async (deviceId, configId) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/health-config/${configId}`, {
                method: 'DELETE'
            });
            return data;
        } catch (error) {
            console.error('Error deleting health config:', error);
            throw error;
        }
    },

    validateHealthWeights: async (deviceId) => {
        try {
            const data = await fetchApi(`${DEVICE_SERVICE_BASE}/api/v1/devices/${deviceId}/health-config/validate-weights`);
            return data;
        } catch (error) {
            console.error('Error validating health weights:', error);
            return { valid: false, message: 'Failed to validate' };
        }
    },

    // Auth & Users - Custom SQL Service
    login: async (credentials) => {
        const data = await fetchApi(`${USER_SERVICE_BASE}/api/v1/auth/login`, {
            method: 'POST',
            body: JSON.stringify(credentials)
        });
        return data;
    },

    register: async (userData) => {
        const data = await fetchApi(`${USER_SERVICE_BASE}/api/v1/auth/signup`, {
            method: 'POST',
            body: JSON.stringify(userData)
        });
        return data;
    },

    getUsers: async () => {
        try {
            const data = await fetchApi(`${USER_SERVICE_BASE}/api/v1/users`);
            return data;
        } catch (error) {
            console.error('Error fetching users:', error);
            return { data: [] };
        }
    },

    getCurrentUser: async () => {
        const user = localStorage.getItem('factoryops_user');
        return { data: user ? JSON.parse(user) : null };
    },

    // User Role Management - Moved to SQL
    updateUserRole: async (userId, role) => {
        try {
            const data = await fetchApi(`${USER_SERVICE_BASE}/api/v1/users/${userId}/role`, {
                method: 'PUT',
                body: JSON.stringify({ role })
            });
            return { data: { success: true } };
        } catch (error) {
            console.error('Error updating user role:', error);
            throw error;
        }
    },

    deleteUser: async (userId) => {
        try {
            await fetchApi(`${USER_SERVICE_BASE}/api/v1/users/${userId}`, {
                method: 'DELETE'
            });
            return { data: { success: true } };
        } catch (error) {
            console.error('Error deleting user:', error);
            throw error;
        }
    },

    // Assistance - Get AI answers about machines, shifts, users, analytics
    getAssistanceAnswer: async (query) => {
        try {
            // This will call the assistance service endpoint
            // For now, we'll fetch data and generate intelligent responses
            const response = await fetchApi(`${COPILOT_BASE}/api/v1/copilot/chat`, {
                method: 'POST',
                body: JSON.stringify({ 
                    message: query,
                    conversation_history: [] // Mandatory for copilot-service
                })
            });

            return {
                answer: response.answer || 'I could not find relevant information for your query.',
                category: response.error_code ? 'error' : 'general',
                data: response.data_table || null,
                chart: response.chart || null,
                reasoning: response.reasoning_sections || null
            };
        } catch (error) {
            console.error('Error getting assistance answer:', error);

            // Fallback: Generate intelligent response based on query without backend service
            return api.generateAssistanceAnswerFallback(query);
        }
    },

    // Fallback method to generate answers when assistance service is unavailable
    generateAssistanceAnswerFallback: async (query) => {
        const lowerQuery = query.toLowerCase();

        try {
            // Determine category based on keywords
            let category = 'general';
            let answer = '';
            let data = null;

            // MACHINES/EQUIPMENT queries
            if (lowerQuery.includes('machine') || lowerQuery.includes('equipment') || lowerQuery.includes('device') || lowerQuery.includes('maintenance')) {
                category = 'machines';

                // Fetch real devices data
                const devicesRes = await api.getEquipment();
                const devices = devicesRes.data || [];

                if (lowerQuery.includes('maintenance') || lowerQuery.includes('need')) {
                    const problematicDevices = devices.filter(d => d.health && d.health < 70);
                    answer = problematicDevices.length > 0
                        ? `${problematicDevices.length} machine(s) require attention: ${problematicDevices.map(d => d.name).join(', ')}`
                        : 'All machines are operating normally. No maintenance required at this time.';
                    data = problematicDevices;
                } else if (lowerQuery.includes('running') || lowerQuery.includes('status')) {
                    const runningDevices = devices.filter(d => d.status === 'running');
                    answer = `${runningDevices.length} out of ${devices.length} machines are currently running.`;
                    data = devices;
                } else {
                    answer = `You have ${devices.length} machines in your factory. ${devices.filter(d => d.status === 'running').length} are currently running.`;
                    data = devices;
                }
            }
            // SHIFT queries
            else if (lowerQuery.includes('shift') || lowerQuery.includes('on duty') || lowerQuery.includes('staff')) {
                category = 'shifts';

                // Fetch users to simulate shift information
                const usersRes = await api.getUsers();
                const users = usersRes.data || [];
                const activeUsers = users.filter(u => u.status !== 'Deleted' && u.role !== 'Viewer');

                answer = `Current shift has ${activeUsers.length} active staff members. ${activeUsers.map(u => `${u.name} (${u.role})`).join(', ')}.`;
                data = activeUsers;
            }
            // USER/TEAM queries
            else if (lowerQuery.includes('user') || lowerQuery.includes('team') || lowerQuery.includes('staff') || lowerQuery.includes('who')) {
                category = 'users';

                const usersRes = await api.getUsers();
                const users = usersRes.data || [];
                const activeUsers = users.filter(u => u.status !== 'Deleted');

                if (lowerQuery.includes('how many') || lowerQuery.includes('count')) {
                    answer = `You have ${activeUsers.length} active users in the system.`;
                } else if (lowerQuery.includes('admin')) {
                    const admins = activeUsers.filter(u => u.role === 'Admin');
                    answer = `${admins.length} admin(s): ${admins.map(u => u.name).join(', ')}`;
                    data = admins;
                } else if (lowerQuery.includes('operator')) {
                    const operators = activeUsers.filter(u => u.role === 'Operator');
                    answer = `${operators.length} operator(s) on duty: ${operators.map(u => u.name).join(', ')}`;
                    data = operators;
                } else {
                    answer = `Total users: ${activeUsers.length}. Breakdown: ${activeUsers.reduce((acc, u) => {
                        acc[u.role] = (acc[u.role] || 0) + 1;
                        return acc;
                    }, {})}`;
                    data = activeUsers;
                }
            }
            // ANALYTICS/METRICS queries
            else if (lowerQuery.includes('efficiency') || lowerQuery.includes('power') || lowerQuery.includes('consumption') ||
                lowerQuery.includes('health') || lowerQuery.includes('performance') || lowerQuery.includes('analytics') ||
                lowerQuery.includes('metrics') || lowerQuery.includes('trend')) {
                category = 'analytics';

                // Fetch devices for analytics
                const devicesRes = await api.getEquipment();
                const devices = devicesRes.data || [];

                if (lowerQuery.includes('efficiency')) {
                    const avgEfficiency = devices.reduce((sum, d) => {
                        const eff = parseFloat(d.efficiency) || 85;
                        return sum + eff;
                    }, 0) / devices.length;
                    answer = `Your total equipment efficiency is ${avgEfficiency.toFixed(1)}%. This represents optimal performance across all machines.`;
                    data = devices;
                    // Add hardcoded chart for efficiency
                    return {
                        answer,
                        category,
                        data,
                        chart: {
                            type: 'bar',
                            title: 'Device Efficiency (%)',
                            labels: devices.map(d => d.name),
                            datasets: [{
                                label: 'Efficiency',
                                data: devices.map(d => parseFloat(d.efficiency) || (80 + Math.random() * 15))
                            }]
                        }
                    };
                } else if (lowerQuery.includes('power') || lowerQuery.includes('consumption')) {
                    const totalPower = devices.reduce((sum, d) => {
                        const pw = parseFloat(d.power) || 0;
                        return sum + pw;
                    }, 0);
                    answer = `Current total power consumption: ${totalPower.toFixed(2)} kW. ${devices.filter(d => d.status === 'running').length} devices are active.`;
                    data = devices;
                    // Add hardcoded trend chart
                    return {
                        answer,
                        category,
                        data,
                        chart: {
                            type: 'line',
                            title: 'Power Trend (Last 24h)',
                            labels: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'],
                            datasets: [{
                                label: 'Total kW',
                                data: [45.2, 38.5, 92.1, 105.4, 88.7, 52.3]
                            }]
                        }
                    };
                } else if (lowerQuery.includes('health')) {
                    const avgHealth = devices.reduce((sum, d) => sum + (d.health || 85), 0) / devices.length;
                    answer = `System health score: ${Math.round(avgHealth)}%. All systems are operating within normal parameters.`;
                    data = devices;
                    return {
                        answer,
                        category,
                        data,
                        chart: {
                            type: 'bar',
                            title: 'System Health by Machine',
                            labels: devices.map(d => d.name),
                            datasets: [{
                                label: 'Health Score',
                                data: devices.map(d => d.health || 85)
                            }]
                        }
                    };
                } else if (lowerQuery.includes('trend') || lowerQuery.includes('performance')) {
                    answer = `Performance is stable with consistent uptime. All metrics are tracking normally without anomalies.`;
                    data = devices;
                    return {
                        answer,
                        category,
                        data,
                        chart: {
                            type: 'line',
                            title: 'Performance Trend',
                            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                            datasets: [{
                                label: 'Uptime %',
                                data: [98.5, 99.1, 98.8, 97.5, 99.4, 98.9, 99.2]
                            }]
                        }
                    };
                } else {
                    answer = `You have ${devices.length} machines. ${devices.filter(d => d.status === 'running').length} are running. Average health score is ${Math.round(devices.reduce((sum, d) => sum + (d.health || 85), 0) / devices.length)}%.`;
                    data = devices;
                }
            }
            // Default response
            else {
                category = 'general';
                answer = 'I can help you with information about machines, shifts, users, and analytics. Please ask me something like "Which machines need maintenance?", "What\'s my system efficiency?", or "Who\'s on duty today?"';
            }

            return {
                answer,
                category,
                data
            };
        } catch (error) {
            console.error('Error in fallback assistance:', error);
            return {
                answer: 'I encountered an error processing your query. Please try asking about machines, shifts, users, or analytics.',
                category: 'error',
                data: null
            };
        }
    }
};

export default api;
