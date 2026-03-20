-- Assign existing device to MTECHPVT organization
USE energy_device_db;

UPDATE devices 
SET tenant_id = 'MTECHPVT' 
WHERE device_id = 'COMPRESSOR-001';

SELECT device_id, device_name, tenant_id FROM devices WHERE device_id = 'COMPRESSOR-001';
