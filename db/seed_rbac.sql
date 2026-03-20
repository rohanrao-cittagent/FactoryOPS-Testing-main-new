-- ============================================================
-- RBAC SEED SCRIPT - INITIAL ROLES & PERMISSIONS
-- ============================================================

USE energy_user_db;

-- ------------------------------------------------------------
-- 1. SEED PERMISSIONS
-- ------------------------------------------------------------
INSERT INTO permissions (id, code, module, resource, action, description) VALUES
-- Energy Monitoring
('p_en_dash_v', 'energy:dashboard:view', 'energy', 'dashboard', 'view', 'View live dashboard'),
('p_en_rep_v', 'energy:reports:view', 'energy', 'reports', 'view', 'View energy reports'),
('p_en_rep_x', 'energy:reports:export', 'energy', 'reports', 'export', 'Export reports'),
('p_en_rep_c', 'energy:reports:create', 'energy', 'reports', 'create', 'Create custom reports'),
('p_en_thr_cfg', 'energy:thresholds:configure', 'energy', 'thresholds', 'configure', 'Configure energy thresholds'),
('p_en_cost_v', 'energy:cost:view', 'energy', 'cost', 'view', 'View cost analysis'),
('p_en_tar_cfg', 'energy:tariff:configure', 'energy', 'tariff', 'configure', 'Configure tariff/billing'),

-- Predictive Maintenance
('p_pm_heal_v', 'maintenance:health:view', 'maintenance', 'health', 'view', 'View health scores'),
('p_pm_alrt_v', 'maintenance:alerts:view', 'maintenance', 'alerts', 'view', 'View alerts'),
('p_pm_alrt_ack', 'maintenance:alerts:acknowledge', 'maintenance', 'alerts', 'acknowledge', 'Acknowledge alerts'),
('p_pm_wo_c', 'maintenance:work_orders:create', 'maintenance', 'work_orders', 'create', 'Create work orders'),
('p_pm_wo_cl', 'maintenance:work_orders:close', 'maintenance', 'work_orders', 'close', 'Close work orders'),
('p_pm_mod_cfg', 'maintenance:models:configure', 'maintenance', 'models', 'configure', 'Configure ML models'),
('p_pm_pred_v', 'maintenance:predictions:view', 'maintenance', 'predictions', 'view', 'View predictions'),
('p_pm_sch_cfg', 'maintenance:schedule:configure', 'maintenance', 'schedule', 'configure', 'Configure maintenance schedule'),

-- Device & Asset Management
('p_dev_v', 'device:list:view', 'device', 'list', 'view', 'View devices'),
('p_dev_e', 'device:edit', 'device', 'asset', 'edit', 'Add/edit devices'),
('p_dev_d', 'device:delete', 'device', 'asset', 'delete', 'Delete devices'),
('p_dev_sens_cfg', 'device:sensors:configure', 'device', 'sensors', 'configure', 'Configure sensors'),
('p_dev_hist_v', 'device:history:view', 'device', 'history', 'view', 'View device history'),
('p_dev_ctrl', 'device:control', 'device', 'control', 'execute', 'Remote control device'),

-- Alerts & Notifications
('p_alrt_rules_cfg', 'alerts:rules:configure', 'alerts', 'rules', 'configure', 'Configure alert rules'),
('p_alrt_notif_cfg', 'alerts:notifications:configure', 'alerts', 'notifications', 'configure', 'Configure notifications'),
('p_alrt_esc_cfg', 'alerts:escalation:configure', 'alerts', 'escalation', 'configure', 'Escalation rules'),
('p_alrt_snz', 'alerts:snooze', 'alerts', 'snooze', 'execute', 'Snooze alerts'),

-- User Management
('p_user_c', 'user:create', 'user', 'account', 'create', 'Create users'),
('p_user_e', 'user:edit', 'user', 'account', 'edit', 'Edit users'),
('p_user_d', 'user:delete', 'user', 'account', 'delete', 'Delete users'),
('p_user_role_asn', 'user:roles:assign', 'user', 'roles', 'assign', 'Assign roles'),
('p_user_pwd_rst', 'user:password:reset', 'user', 'password', 'reset', 'Reset password'),
('p_user_audit_v', 'user:audit_logs:view', 'user', 'audit_logs', 'view', 'View audit logs'),
('p_user_api_cfg', 'user:api_keys:manage', 'user', 'api_keys', 'manage', 'Manage API keys')
ON DUPLICATE KEY UPDATE code=code;


-- ------------------------------------------------------------
-- 2. SEED ROLES
-- ------------------------------------------------------------
INSERT INTO roles (id, name, display_name, description, level, is_system_role) VALUES
('r_super_admin', 'super_admin', 'Super Admin', 'Full platform access', 100, TRUE),
('r_org_admin', 'org_admin', 'Org Admin', 'Organization Management', 80, TRUE),
('r_plant_manager', 'plant_manager', 'Plant Manager', 'Plant Operations Management', 60, TRUE),
('r_shift_super', 'shift_supervisor', 'Shift Supervisor', 'Shift Monitoring', 40, TRUE),
('r_maint_eng', 'maintenance_engineer', 'Maintenance Engineer', 'Asset Maintenance', 40, TRUE),
('r_operator', 'operator', 'Operator', 'Process Operator', 20, TRUE),
('r_energy_analyst', 'energy_analyst', 'Energy Analyst', 'Energy Optimization', 50, TRUE),
('r_viewer', 'viewer', 'Viewer', 'Read-only Access', 10, TRUE)
ON DUPLICATE KEY UPDATE name=name;


-- ------------------------------------------------------------
-- 3. LINK ROLES TO PERMISSIONS
-- ------------------------------------------------------------
DELETE FROM role_permissions;

-- Super Admin: Everything
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'r_super_admin', id FROM permissions;

-- Org Admin: Everything
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'r_org_admin', id FROM permissions;

-- Plant Manager
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'r_plant_manager', id FROM permissions WHERE code IN (
    'energy:dashboard:view', 'energy:reports:view', 'energy:reports:export', 'energy:reports:create', 'energy:thresholds:configure', 'energy:cost:view',
    'maintenance:health:view', 'maintenance:alerts:view', 'maintenance:alerts:acknowledge', 'maintenance:work_orders:create', 'maintenance:work_orders:close', 'maintenance:predictions:view', 'maintenance:schedule:configure',
    'device:list:view', 'device:edit', 'device:sensors:configure', 'device:history:view', 'device:control',
    'alerts:rules:configure', 'alerts:notifications:configure', 'alerts:escalation:configure', 'alerts:snooze',
    'user:create', 'user:edit', 'user:roles:assign', 'user:password:reset'
);

-- Shift Supervisor
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'r_shift_super', id FROM permissions WHERE code IN (
    'energy:dashboard:view', 'energy:reports:view', 'energy:reports:export',
    'maintenance:health:view', 'maintenance:alerts:view', 'maintenance:alerts:acknowledge', 'maintenance:work_orders:create', 'maintenance:predictions:view',
    'device:list:view', 'device:history:view',
    'alerts:notifications:configure', 'alerts:snooze',
    'user:password:reset'
);

-- Maintenance Engineer
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'r_maint_eng', id FROM permissions WHERE code IN (
    'maintenance:health:view', 'maintenance:alerts:view', 'maintenance:alerts:acknowledge', 'maintenance:work_orders:create', 'maintenance:work_orders:close', 'maintenance:predictions:view', 'maintenance:schedule:configure',
    'device:list:view', 'device:sensors:configure', 'device:history:view',
    'alerts:notifications:configure', 'alerts:snooze',
    'user:password:reset'
);

-- Operator
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'r_operator', id FROM permissions WHERE code IN (
    'energy:dashboard:view', 'energy:reports:view',
    'maintenance:health:view', 'maintenance:alerts:view', 'maintenance:alerts:acknowledge',
    'device:list:view', 'device:history:view',
    'user:password:reset'
);

-- Energy Analyst
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'r_energy_analyst', id FROM permissions WHERE code IN (
    'energy:dashboard:view', 'energy:reports:view', 'energy:reports:export', 'energy:reports:create', 'energy:cost:view',
    'maintenance:health:view', 'maintenance:alerts:view', 'maintenance:alerts:acknowledge',
    'device:list:view', 'device:history:view',
    'user:password:reset'
);

-- Viewer
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'r_viewer', id FROM permissions WHERE code IN (
    'energy:dashboard:view', 'energy:reports:view',
    'maintenance:health:view', 'maintenance:alerts:view',
    'device:list:view', 'device:history:view',
    'user:password:reset'
);
