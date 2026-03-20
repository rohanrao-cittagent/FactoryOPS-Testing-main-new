CREATE DATABASE IF NOT EXISTS energy_device_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_rule_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_analytics_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_export_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_reporting_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS ai_factoryops CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS energy_user_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

GRANT ALL PRIVILEGES ON energy_device_db.* TO 'energy'@'%';
GRANT ALL PRIVILEGES ON energy_rule_db.* TO 'energy'@'%';
GRANT ALL PRIVILEGES ON energy_analytics_db.* TO 'energy'@'%';
GRANT ALL PRIVILEGES ON energy_export_db.* TO 'energy'@'%';
GRANT ALL PRIVILEGES ON energy_reporting_db.* TO 'energy'@'%';
GRANT ALL PRIVILEGES ON ai_factoryops.* TO 'energy'@'%';
GRANT ALL PRIVILEGES ON energy_user_db.* TO 'energy'@'%';

-- Copilot service readonly access
CREATE USER IF NOT EXISTS 'copilot_reader'@'%' IDENTIFIED BY 'copilot_readonly_pass';
GRANT SELECT ON ai_factoryops.* TO 'copilot_reader'@'%';
GRANT SELECT ON energy_device_db.* TO 'copilot_reader'@'%';
GRANT SELECT ON energy_rule_db.* TO 'copilot_reader'@'%';
GRANT SELECT ON energy_analytics_db.* TO 'copilot_reader'@'%';
GRANT SELECT ON energy_reporting_db.* TO 'copilot_reader'@'%';
GRANT SELECT ON energy_user_db.* TO 'copilot_reader'@'%';

FLUSH PRIVILEGES;
